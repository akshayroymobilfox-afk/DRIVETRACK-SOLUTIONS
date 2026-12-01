import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { AuthUser } from '../types';

export type LoginPortalType = 'admin' | 'dealer' | 'customer';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  requiresBootstrap: boolean;
  refreshBootstrapStatus: () => Promise<void>;
  loginWithPassword: (email: string, password: string, portalType?: LoginPortalType) => Promise<void>;
  claimSuperAdmin: (fullName: string, email: string, password: string) => Promise<void>;
  loginWithGoogle: (portalType?: LoginPortalType) => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Token kept strictly in React state memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [requiresBootstrap, setRequiresBootstrap] = useState(false);
  const interactiveGoogleFlowRef = useRef(false);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/bootstrap-status');
      if (res.ok) {
        const data = await res.json();
        setRequiresBootstrap(Boolean(data.requiresBootstrap));
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    refreshBootstrapStatus();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (interactiveGoogleFlowRef.current) {
        setLoading(false);
        return;
      }
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/firebase-sync', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'Content-Type': 'application/json',
            },
          });
          if (res.ok) {
            const data = await res.json();
            setToken(idToken);
            setUser(data.user);
          }
        } catch {
          // Ignore sync failure
        }
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshBootstrapStatus]);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, init?: RequestInit): Promise<T> => {
      const headers = new Headers(init?.headers || {});
      if (!headers.has('Content-Type') && init?.body && typeof init.body === 'string') {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...init, headers });
      const text = await res.text();
      let json: unknown = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = { error: text || 'Unexpected server response' };
      }
      if (!res.ok) {
        const errMsg = (json as { error?: string })?.error || `Request failed (${res.status})`;
        throw new Error(errMsg);
      }
      return json as T;
    },
    [token]
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string, portalType?: LoginPortalType) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, portalType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      setToken(data.token);
      setUser(data.user);
    },
    []
  );

  const claimSuperAdmin = useCallback(
    async (fullName: string, email: string, password: string) => {
      const res = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Admin setup failed');
      setToken(data.token);
      setUser(data.user);
      setRequiresBootstrap(false);
    },
    []
  );

  const loginWithGoogle = useCallback(
    async (portalType?: LoginPortalType) => {
      interactiveGoogleFlowRef.current = true;
      try {
        const cred = await signInWithPopup(auth, googleAuthProvider);
        const idToken = await cred.user.getIdToken();
        const res = await fetch('/api/auth/firebase-sync', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ portalType }),
        });
        const data = await res.json();
        if (!res.ok) {
          await signOut(auth).catch(() => {});
          setToken(null);
          setUser(null);
          throw new Error(data.error || 'Google sign-in sync failed');
        }
        setToken(idToken);
        setUser(data.user);
        await refreshBootstrapStatus();
      } finally {
        interactiveGoogleFlowRef.current = false;
      }
    },
    [refreshBootstrapStatus]
  );

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed in via Firebase
    }
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        requiresBootstrap,
        refreshBootstrapStatus,
        loginWithPassword,
        claimSuperAdmin,
        loginWithGoogle,
        logout,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
