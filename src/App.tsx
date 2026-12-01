/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { DashboardPortal } from './components/DashboardPortal';
import { OfflineIndicator } from './components/PWAWidgets';
import { PublicWebsite, type PublicPageTab } from './components/PublicWebsite';
import { AuthProvider, useAuth } from './context/AuthContext';

function AppShell() {
  const { user } = useAuth();
  const [view, setView] = useState<'public' | 'portal'>('public');
  const [publicTab, setPublicTab] = useState<PublicPageTab>('home');
  const [initialVerifyQuery, setInitialVerifyQuery] = useState<string | undefined>(undefined);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthModalMode>('customer_login');

  // Detect QR verification (?verify=...) or direct portal (/admin, /super-admin, /dealer, /customer or ?portal=...) on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyParam = params.get('verify');
    if (verifyParam) {
      setInitialVerifyQuery(verifyParam);
      setPublicTab('verify');
      setView('public');
    }
    const portalParam = params.get('portal');
    const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    if (portalParam === 'admin' || path === '/admin' || path === '/super-admin') {
      setAuthMode('admin_login');
      setAuthModalOpen(true);
    } else if (portalParam === 'dealer' || path === '/dealer') {
      setAuthMode('dealer_login');
      setAuthModalOpen(true);
    } else if (portalParam === 'customer' || path === '/customer') {
      setAuthMode('customer_login');
      setAuthModalOpen(true);
    }
  }, []);

  const handleOpenAuth = (mode: AuthModalMode) => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  return (
    <>
      {view === 'portal' && user ? (
        <DashboardPortal onGoPublicWebsite={() => setView('public')} />
      ) : (
        <PublicWebsite
          activeTab={publicTab}
          onTabChange={setPublicTab}
          initialVerifyQuery={initialVerifyQuery}
          onOpenAuth={handleOpenAuth}
          onEnterPortal={() => setView('portal')}
        />
      )}

      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          initialMode={authMode}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={() => setView('portal')}
        />
      )}

      <OfflineIndicator />
    </>
  );
}

export default function App() {
  const [quotaReached, setQuotaReached] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaReached(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''}
      libraries={['marker']}
      language="en"
      region="IN"
    >
      {quotaReached && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </APIProvider>
  );
}
