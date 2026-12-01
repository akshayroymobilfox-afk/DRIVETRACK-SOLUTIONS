import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  Cpu,
  CreditCard,
  FileCheck2,
  Globe,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Truck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AlertRecord, AuditLogRecord, LogoConfig, PaymentRecord } from '../types';
import { CertificatesPanel } from './CertificatesPanel';
import { LiveTrackingPanel } from './LiveTrackingPanel';
import { LogoManagerPanel } from './LogoManagerPanel';
import {
  CustomersPanel,
  DealersPanel,
  DevicesPanel,
  VehiclesPanel,
} from './OperationsManagers';
import { PWAInstallButton } from './PWAWidgets';
import {
  ApiIntegrationsPanel,
  PaymentsPanel,
  ReportsPanel,
} from './ReportsAndSettingsPanel';
import { VehicleOnboardingModal, type OnboardingTab } from './VehicleOnboardingModal';

type PortalTab =
  | 'overview'
  | 'tracking'
  | 'customers'
  | 'vehicles'
  | 'devices'
  | 'certificates'
  | 'logos'
  | 'dealers'
  | 'alerts'
  | 'reports'
  | 'payments'
  | 'integrations'
  | 'users'
  | 'profile';

interface DashboardStatsResponse {
  kpis: {
    totalCustomers: number;
    totalVehicles: number;
    totalDevices: number;
    activeDevices: number;
    expiredDevices: number;
    totalDealers: number;
    certificatesGenerated: number;
    activeCertificates: number;
    expiringCertificates: number;
    expiredCertificates: number;
    upcomingExpiry: number;
    totalRevenue: number;
    unreadAlerts: number;
  };
  recentAlerts: AlertRecord[];
  recentPayments: PaymentRecord[];
  dashboardLogos: LogoConfig[];
}

interface SystemUserRow {
  id: number;
  email: string;
  fullName: string;
  mobile: string | null;
  roleName: string;
  dealerId: number | null;
  customerId: number | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface ContactInquiryRow {
  id: number;
  name: string;
  companyName: string | null;
  mobile: string;
  email: string | null;
  serviceInterest: string;
  city: string | null;
  message: string;
  status: string;
  createdAt: string;
}

interface SubscriptionRow {
  id: number;
  customerId: number;
  vehicleId: number;
  deviceId: number;
  planName: string;
  startDate: string;
  renewalDate: string;
  amount: string;
  status: string;
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Operations Admin',
  dealer: 'Authorized Dealer',
  customer: 'Fleet Customer',
};

function formatInr(val: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);
}

export const DashboardPortal: React.FC<{ onGoPublicWebsite: () => void }> = ({
  onGoPublicWebsite,
}) => {
  const { user, logout, apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<PortalTab>(
    user?.roleName === 'customer' ? 'certificates' : 'overview'
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [customerUnreadAlerts, setCustomerUnreadAlerts] = useState(0);
  const [loadingStats, setLoadingStats] = useState(true);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingTab, setOnboardingTab] = useState<OnboardingTab>('transporter');
  const [refreshSignal, setRefreshSignal] = useState(0);

  const openOnboarding = useCallback((tab: OnboardingTab = 'transporter') => {
    setOnboardingTab(tab);
    setOnboardingOpen(true);
  }, []);

  const loadStats = useCallback(async () => {
    if (!user) return;
    if (user.roleName === 'customer') {
      try {
        const myAlerts = await apiFetch<AlertRecord[]>('/api/alerts');
        setCustomerUnreadAlerts(myAlerts.filter((a) => !a.isRead).length);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingStats(false);
      }
      return;
    }
    try {
      const data = await apiFetch<DashboardStatsResponse>('/api/dashboard/stats');
      setStats(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingStats(false);
    }
  }, [apiFetch, user]);

  useEffect(() => {
    loadStats();
  }, [loadStats, activeTab]);

  useEffect(() => {
    if (!user) return;
    const adminOnlyTabs: PortalTab[] = ['logos', 'dealers', 'integrations', 'users'];
    if (user.roleName === 'customer' && (activeTab === 'overview' || activeTab === 'tracking' || activeTab === 'customers' || adminOnlyTabs.includes(activeTab))) {
      setActiveTab('certificates');
    } else if (user.roleName === 'dealer' && adminOnlyTabs.includes(activeTab)) {
      setActiveTab('overview');
    }
  }, [user, activeTab]);

  if (!user) return null;

  const isAdmin = user.roleName === 'super_admin' || user.roleName === 'admin';
  const isDealer = user.roleName === 'dealer';
  const isCustomer = user.roleName === 'customer';
  const canAccessFleetDashboard = isAdmin || isDealer;

  const navItems: Array<{
    id: PortalTab;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
    badge?: number;
  }> = [
    {
      id: 'overview',
      label: 'Fleet Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
      visible: canAccessFleetDashboard,
    },
    {
      id: 'tracking',
      label: 'Live GPS Tracking',
      icon: <MapPin className="w-4 h-4" />,
      visible: canAccessFleetDashboard,
    },
    {
      id: 'customers',
      label: 'Customers',
      icon: <Users className="w-4 h-4" />,
      visible: isAdmin || isDealer,
    },
    {
      id: 'vehicles',
      label: isCustomer ? 'My Vehicles' : 'Vehicles & Permits',
      icon: <Truck className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'devices',
      label: isCustomer ? 'My GPS Devices' : 'GPS Devices & SIM',
      icon: <Cpu className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'certificates',
      label: 'Fitment Certificates',
      icon: <FileCheck2 className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'alerts',
      label: 'Expiry & Alerts',
      icon: <Bell className="w-4 h-4" />,
      visible: true,
      badge: isCustomer ? customerUnreadAlerts : stats?.kpis.unreadAlerts,
    },
    {
      id: 'logos',
      label: 'Logo Manager (1–4)',
      icon: <ImageIcon className="w-4 h-4" />,
      visible: isAdmin,
    },
    {
      id: 'dealers',
      label: 'Dealers',
      icon: <Building2 className="w-4 h-4" />,
      visible: isAdmin,
    },
    {
      id: 'reports',
      label: 'Reports & Export',
      icon: <BarChart3 className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'payments',
      label: 'Invoices & Billing',
      icon: <CreditCard className="w-4 h-4" />,
      visible: true,
    },
    {
      id: 'integrations',
      label: 'GPS API Settings',
      icon: <KeyRound className="w-4 h-4" />,
      visible: isAdmin,
    },
    {
      id: 'users',
      label: 'Users & Inquiries',
      icon: <UserCog className="w-4 h-4" />,
      visible: isAdmin,
    },
    {
      id: 'profile',
      label: 'Plan & Profile',
      icon: <ShieldCheck className="w-4 h-4" />,
      visible: isCustomer || isDealer,
    },
  ];

  const visibleNav = navItems.filter((item) => item.visible);
  const mobileBottomNav: Array<{ id: PortalTab; label: string; icon: React.ReactNode }> = canAccessFleetDashboard
    ? [
        { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'tracking', label: 'Live Map', icon: <MapPin className="w-4 h-4" /> },
        { id: 'certificates', label: 'Certs', icon: <FileCheck2 className="w-4 h-4" /> },
        { id: 'alerts', label: 'Alerts', icon: <Bell className="w-4 h-4" /> },
      ]
    : [
        { id: 'certificates', label: 'Certs', icon: <FileCheck2 className="w-4 h-4" /> },
        { id: 'vehicles', label: 'Vehicles', icon: <Truck className="w-4 h-4" /> },
        { id: 'devices', label: 'Devices', icon: <Cpu className="w-4 h-4" /> },
        { id: 'alerts', label: 'Alerts', icon: <Bell className="w-4 h-4" /> },
      ];

  const activeTitle = visibleNav.find((n) => n.id === activeTab)?.label || 'Portal';
  const primaryLogo = stats?.dashboardLogos?.[0];
  const customerTransportId =
    user.transportId ||
    user.username ||
    (user.customerId ? `TRP-${String(user.customerId).padStart(4, '0')}` : 'TRP-CLIENT');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#0B1E3B] text-white shrink-0 border-r border-slate-800">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-3">
          <img
            src={primaryLogo?.imageDataUrl || '/assets/aistudio/WhatsApp_Image_2026-12-01_at_12.19.30_83b991e0.jpeg'}
            alt={primaryLogo?.label || 'DriveTrack Solutions'}
            className="h-9 w-auto max-w-[116px] rounded-lg bg-white p-1 object-contain shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display font-bold text-sm leading-tight truncate">
              {isAdmin ? 'ADMIN PORTAL' : isDealer ? 'DEALER PORTAL' : 'DRIVETRACK'}
            </p>
            <p className="text-[11px] text-emerald-400 truncate font-mono">
              {isCustomer ? `Transport ID: ${customerTransportId}` : ROLE_LABELS[user.roleName] || user.roleName}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-amber-300 font-bold ml-2">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <button
            type="button"
            onClick={onGoPublicWebsite}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            <span>Public Website</span>
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-red-300 hover:bg-red-950/60 hover:text-red-200 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Menu */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#0B1E3B] text-white h-full flex flex-col z-10 shadow-2xl">
            <div className="px-4 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <p className="font-display font-bold text-sm">
                  {isAdmin ? 'ADMIN & SUPER ADMIN' : isDealer ? 'DEALER PORTAL' : 'DRIVETRACK PORTAL'}
                </p>
                <p className="text-[11px] text-emerald-400 font-mono">
                  {isCustomer ? `Transport ID: ${customerTransportId}` : ROLE_LABELS[user.roleName] || user.roleName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3 rounded-lg text-xs font-semibold ${
                    activeTab === item.id
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="text-xs font-mono tabular-nums text-amber-300 font-bold">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="p-3 border-t border-slate-800 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  onGoPublicWebsite();
                }}
                className="w-full min-h-[44px] flex items-center gap-2 px-3 rounded-lg text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <Globe className="w-4 h-4" />
                <span>Public Website</span>
              </button>
              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[44px] flex items-center gap-2 px-3 rounded-lg text-xs font-semibold text-red-300 hover:bg-red-950/60"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-6">
        {/* Top Utility Header */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Open portal navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold font-display text-[#0B1E3B] truncate">
                {activeTitle}
              </h1>
              <p className="text-xs text-slate-500 truncate font-mono">
                {isCustomer
                  ? `Transport ID: ${customerTransportId}`
                  : `${user.fullName} · ${ROLE_LABELS[user.roleName] || user.roleName} · ${user.email}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {stats?.dashboardLogos && stats.dashboardLogos.length > 1 && (
              <div className="hidden xl:flex items-center gap-2 pr-2 border-r border-slate-200">
                {stats.dashboardLogos.map((logo) => (
                  <img
                    key={logo.id}
                    src={logo.imageDataUrl}
                    alt={logo.label}
                    className="h-7 w-auto object-contain rounded border border-slate-200 bg-white px-1"
                  />
                ))}
              </div>
            )}
            {canAccessFleetDashboard && (
              <button
                type="button"
                onClick={() => openOnboarding('transporter')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-3 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Vehicle Add</span>
              </button>
            )}
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onGoPublicWebsite}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Website</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Active Module View */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && canAccessFleetDashboard && (
            <OverviewSection
              roleName={user.roleName}
              stats={stats}
              loading={loadingStats}
              onRefresh={loadStats}
              onNavigate={setActiveTab}
              onOpenOnboarding={openOnboarding}
              apiFetch={apiFetch}
            />
          )}
          {activeTab === 'tracking' && canAccessFleetDashboard && (
            <LiveTrackingPanel canManageGeofence={true} />
          )}
          {activeTab === 'customers' && (isAdmin || isDealer) && (
            <CustomersPanel
              canManage={true}
              canDelete={isAdmin}
              refreshKey={refreshSignal}
              onOpenOnboarding={() => openOnboarding('transporter')}
            />
          )}
          {activeTab === 'vehicles' && (
            <VehiclesPanel
              canManage={!isCustomer}
              refreshKey={refreshSignal}
              onOpenOnboarding={canAccessFleetDashboard ? () => openOnboarding('vehicle') : undefined}
            />
          )}
          {activeTab === 'devices' && (
            <DevicesPanel
              canManage={!isCustomer}
              refreshKey={refreshSignal}
              onOpenOnboarding={canAccessFleetDashboard ? () => openOnboarding('device') : undefined}
            />
          )}
          {activeTab === 'certificates' && (
            <CertificatesPanel canIssue={!isCustomer} />
          )}
          {activeTab === 'logos' && isAdmin && <LogoManagerPanel />}
          {activeTab === 'dealers' && isAdmin && <DealersPanel />}
          {activeTab === 'alerts' && (
            <AlertsCenterPanel isAdmin={isAdmin} onStatsChanged={loadStats} />
          )}
          {activeTab === 'reports' && <ReportsPanel roleName={user.roleName} />}
          {activeTab === 'payments' && <PaymentsPanel canCreate={!isCustomer} />}
          {activeTab === 'integrations' && isAdmin && <ApiIntegrationsPanel />}
          {activeTab === 'users' && isAdmin && (
            <UsersAndInquiriesPanel canCreateUsers={user.roleName === 'super_admin'} />
          )}
          {activeTab === 'profile' && (isCustomer || isDealer) && (
            <ProfileAndPlanPanel onNavigate={setActiveTab} />
          )}
        </main>
      </div>

      {/* Mobile PWA Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-5 gap-1 shadow-lg"
      >
        {mobileBottomNav.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold ${
                active ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold text-slate-600"
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {canAccessFleetDashboard && (
        <VehicleOnboardingModal
          open={onboardingOpen}
          initialTab={onboardingTab}
          onClose={() => setOnboardingOpen(false)}
          onSaved={() => {
            setRefreshSignal((s) => s + 1);
            loadStats();
          }}
        />
      )}
    </div>
  );
};

// ============================================================================
// OVERVIEW KPIs, EXPIRY HEALTH & QUICK ACTIONS
// ============================================================================

const OverviewSection: React.FC<{
  roleName: string;
  stats: DashboardStatsResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: PortalTab) => void;
  onOpenOnboarding: (tab: OnboardingTab) => void;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
}> = ({ roleName, stats, loading, onRefresh, onNavigate, onOpenOnboarding, apiFetch }) => {
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [runningSync, setRunningSync] = useState(false);

  const isAdmin = roleName === 'super_admin' || roleName === 'admin';

  const handleRunExpiryCheck = async () => {
    setRunningSync(true);
    setSyncMsg(null);
    try {
      const res = await apiFetch<{
        activeCount: number;
        expiringCount: number;
        expiredCount: number;
        alertsCreated: number;
      }>('/api/alerts/run-expiry-check', { method: 'POST' });
      setSyncMsg(
        `Expiry check complete: ${res.activeCount} active, ${res.expiringCount} expiring soon, ${res.expiredCount} expired (${res.alertsCreated} new alerts).`
      );
      onRefresh();
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : 'Expiry check failed.');
    } finally {
      setRunningSync(false);
    }
  };

  if (loading && !stats) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
        Loading DriveTrack fleet telemetry and compliance overview...
      </div>
    );
  }

  const k = stats?.kpis;
  const certTotal = Math.max(1, k?.certificatesGenerated || 0);
  const activePct = Math.round(((k?.activeCertificates || 0) / certTotal) * 100);
  const expiringPct = Math.round(((k?.expiringCertificates || 0) / certTotal) * 100);
  const expiredPct = Math.max(0, 100 - activePct - expiringPct);

  return (
    <div className="space-y-6">
      {/* Quick Action Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-[#0B1E3B]">
            DriveTrack Operations &amp; AIS-140 Compliance Summary
          </p>
          <p className="text-xs text-slate-500">
            आपकी गाड़ी, हमारी जिम्मेदारी! · Real-time telemetry, certificate validity, and revenue
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenOnboarding('transporter')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Vehicle Add (Transporter · Device · Vehicle)</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tracking')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Open Live Map</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('certificates')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Certificates</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleRunExpiryCheck}
              disabled={runningSync}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{runningSync ? 'Checking...' : 'Run Expiry Alerts'}</span>
            </button>
          )}
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {syncMsg}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {roleName !== 'customer' && (
          <KpiCard
            label="Total Customers"
            value={String(k?.totalCustomers ?? 0)}
            sub="Active fleet & transport accounts"
          />
        )}
        <KpiCard
          label="Total Vehicles"
          value={String(k?.totalVehicles ?? 0)}
          sub="Commercial trucks, buses & cabs"
        />
        <KpiCard
          label="GPS Devices"
          value={String(k?.totalDevices ?? 0)}
          sub={`${k?.activeDevices ?? 0} Active · ${k?.expiredDevices ?? 0} Expired`}
        />
        <KpiCard
          label="Certificates Generated"
          value={String(k?.certificatesGenerated ?? 0)}
          sub={`${k?.activeCertificates ?? 0} Active · ${k?.expiringCertificates ?? 0} Expiring`}
        />
        <KpiCard
          label="Upcoming Expiry (30d)"
          value={String(k?.upcomingExpiry ?? 0)}
          sub={`${k?.expiredCertificates ?? 0} Expired require renewal`}
          highlight={Boolean(k && k.upcomingExpiry > 0)}
        />
        {isAdmin && (
          <KpiCard
            label="Total Dealers"
            value={String(k?.totalDealers ?? 0)}
            sub="Authorized fitment partners"
          />
        )}
        <KpiCard
          label="Revenue Recorded"
          value={formatInr(k?.totalRevenue ?? 0)}
          sub="Paid fitment & renewal invoices"
        />
        <KpiCard
          label="Unread Alerts"
          value={String(k?.unreadAlerts ?? 0)}
          sub="SOS, overspeed & expiry notices"
          highlight={Boolean(k && k.unreadAlerts > 0)}
        />
      </div>

      {/* Certificate Validity Distribution + Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0B1E3B]">
              Certificate Validity Health
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('certificates')}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Manage All
            </button>
          </div>

          <div className="h-4 w-full rounded-md overflow-hidden bg-slate-100 flex">
            <div
              className="bg-emerald-600 h-full transition-all"
              style={{ width: `${activePct}%` }}
              title={`Active: ${k?.activeCertificates ?? 0}`}
            />
            <div
              className="bg-amber-500 h-full transition-all"
              style={{ width: `${expiringPct}%` }}
              title={`Expiring Soon: ${k?.expiringCertificates ?? 0}`}
            />
            <div
              className="bg-red-600 h-full transition-all"
              style={{ width: `${expiredPct}%` }}
              title={`Expired: ${k?.expiredCertificates ?? 0}`}
            />
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-bold text-emerald-700">ACTIVE</p>
              <p className="text-xl font-bold font-display text-[#0B1E3B] tabular-nums mt-0.5">
                {k?.activeCertificates ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-bold text-amber-700">EXPIRING SOON</p>
              <p className="text-xl font-bold font-display text-[#0B1E3B] tabular-nums mt-0.5">
                {k?.expiringCertificates ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-bold text-red-700">EXPIRED</p>
              <p className="text-xl font-bold font-display text-[#0B1E3B] tabular-nums mt-0.5">
                {k?.expiredCertificates ?? 0}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
            Automated expiry reminders are triggered at <strong>30 days</strong>,{' '}
            <strong>15 days</strong>, <strong>7 days</strong>, and on the{' '}
            <strong>expiry date</strong>.
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0B1E3B]">
              Recent Fleet &amp; Expiry Alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Open Alert Center
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {(stats?.recentAlerts || []).length === 0 ? (
              <p className="py-6 text-xs text-slate-500">No recent alerts recorded.</p>
            ) : (
              stats?.recentAlerts.slice(0, 5).map((alert) => (
                <div key={alert.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-bold uppercase ${
                          alert.severity === 'critical'
                            ? 'text-red-700'
                            : alert.severity === 'warning'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {alert.alertType.replace(/_/g, ' ')}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 tabular-nums">
                        {new Date(alert.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 mt-0.5">{alert.message}</p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      alert.isRead ? 'text-slate-400' : 'text-emerald-700'
                    }`}
                  >
                    {alert.isRead ? 'Read' : 'Unread'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Payments Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0B1E3B]">Recent Revenue &amp; Renewal Ledger</h2>
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            View All Invoices
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-2.5 px-4 font-bold">Invoice</th>
                <th className="py-2.5 px-4 font-bold">Purpose</th>
                <th className="py-2.5 px-4 font-bold">Mode</th>
                <th className="py-2.5 px-4 font-bold">Total (INR)</th>
                <th className="py-2.5 px-4 font-bold">Status</th>
                <th className="py-2.5 px-4 font-bold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(stats?.recentPayments || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No invoice records available.
                  </td>
                </tr>
              ) : (
                stats?.recentPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1E3B]">
                      {p.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{p.purpose}</td>
                    <td className="py-2.5 px-4 text-slate-600 uppercase">{p.paymentMode}</td>
                    <td className="py-2.5 px-4 font-mono font-bold tabular-nums text-[#0B1E3B]">
                      {formatInr(Number(p.totalAmount))}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-emerald-700 uppercase">
                      {p.paymentStatus}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                      {new Date(p.paidAt).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}> = ({ label, value, sub, highlight = false }) => (
  <div className="bg-white border border-slate-200 rounded-xl p-4">
    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
    <p
      className={`mt-1.5 text-2xl font-bold font-display tabular-nums ${
        highlight ? 'text-amber-700' : 'text-[#0B1E3B]'
      }`}
    >
      {value}
    </p>
    <p className="mt-1 text-xs text-slate-500">{sub}</p>
  </div>
);

// ============================================================================
// ALERTS & EXPIRY NOTIFICATIONS CENTER
// ============================================================================

const AlertsCenterPanel: React.FC<{
  isAdmin: boolean;
  onStatsChanged: () => void;
}> = ({ isAdmin, onStatsChanged }) => {
  const { apiFetch } = useAuth();
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'EXPIRY' | 'SAFETY'>('ALL');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    try {
      const rows = await apiFetch<AlertRecord[]>('/api/alerts');
      setAlerts(rows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const markRead = async (id: number) => {
    try {
      await apiFetch(`/api/alerts/${id}/read`, { method: 'PATCH' });
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, isRead: true } : a)));
      onStatsChanged();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to mark alert as read.');
    }
  };

  const runExpirySync = async () => {
    setMsg(null);
    try {
      const res = await apiFetch<{
        activeCount: number;
        expiringCount: number;
        expiredCount: number;
        alertsCreated: number;
      }>('/api/alerts/run-expiry-check', { method: 'POST' });
      setMsg(
        `Scanned certificates: ${res.activeCount} ACTIVE, ${res.expiringCount} EXPIRING SOON, ${res.expiredCount} EXPIRED (${res.alertsCreated} new alerts created).`
      );
      await loadAlerts();
      onStatsChanged();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Expiry scan failed.');
    }
  };

  const filtered = alerts.filter((a) => {
    if (filter === 'EXPIRY') return a.alertType.includes('EXPIR');
    if (filter === 'SAFETY') return !a.alertType.includes('EXPIR');
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
          {(['ALL', 'EXPIRY', 'SAFETY'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                filter === tab
                  ? 'bg-white text-[#0B1E3B] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'ALL'
                ? 'All Alerts'
                : tab === 'EXPIRY'
                ? '30/15/7/0d Expiry'
                : 'SOS, Overspeed & Geofence'}
            </button>
          ))}
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={runExpirySync}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-4 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Run 30/15/7/0-Day Expiry Check</span>
          </button>
        )}
      </div>

      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading alerts...</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">No alerts match the selected filter.</div>
        ) : (
          filtered.map((a) => (
            <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {a.severity === 'critical' ? (
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span
                    className={`font-bold uppercase ${
                      a.severity === 'critical'
                        ? 'text-red-700'
                        : a.severity === 'warning'
                        ? 'text-amber-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {a.alertType.replace(/_/g, ' ')}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500 tabular-nums">
                    {new Date(a.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-sm text-slate-800">{a.message}</p>
              </div>
              {!a.isRead ? (
                <button
                  type="button"
                  onClick={() => markRead(a.id)}
                  className="self-start sm:self-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  Mark as Read
                </button>
              ) : (
                <span className="text-xs text-slate-400 font-semibold shrink-0">Acknowledged</span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ============================================================================
// USERS, CONTACT INQUIRIES & AUDIT LOGS (ADMIN / SUPER ADMIN)
// ============================================================================

const UsersAndInquiriesPanel: React.FC<{ canCreateUsers: boolean }> = ({ canCreateUsers }) => {
  const { apiFetch } = useAuth();
  const [subTab, setSubTab] = useState<'users' | 'inquiries' | 'audit'>('users');
  const [usersList, setUsersList] = useState<SystemUserRow[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiryRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    password: '',
    roleName: 'admin',
  });

  const loadAll = useCallback(async () => {
    try {
      const [u, inq, logs] = await Promise.all([
        apiFetch<SystemUserRow[]>('/api/users'),
        apiFetch<ContactInquiryRow[]>('/api/inquiries'),
        apiFetch<AuditLogRecord[]>('/api/audit-logs'),
      ]);
      setUsersList(u);
      setInquiries(inq);
      setAuditLogs(logs);
    } catch (err) {
      console.error(err);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setFeedback(`Created ${form.roleName} login for ${form.email}.`);
      setForm({ fullName: '', email: '', mobile: '', password: '', roleName: 'admin' });
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to create user.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subTab === 'users' ? 'bg-white text-[#0B1E3B] shadow-sm' : 'text-slate-600'
            }`}
          >
            Platform Users ({usersList.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('inquiries')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subTab === 'inquiries' ? 'bg-white text-[#0B1E3B] shadow-sm' : 'text-slate-600'
            }`}
          >
            Website Inquiries ({inquiries.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subTab === 'audit' ? 'bg-white text-[#0B1E3B] shadow-sm' : 'text-slate-600'
            }`}
          >
            Audit Logs ({auditLogs.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {subTab === 'users' && (
        <div className="space-y-4">
          {canCreateUsers && (
            <form
              onSubmit={handleCreateUser}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role *</label>
                <select
                  value={form.roleName}
                  onChange={(e) => setForm({ ...form, roleName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="admin">Admin</option>
                  <option value="super_admin">Super Admin</option>
                  <option value="dealer">Dealer</option>
                  <option value="customer">Customer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
              >
                Create User
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <th className="py-3 px-4 font-bold">Name</th>
                  <th className="py-3 px-4 font-bold">Email</th>
                  <th className="py-3 px-4 font-bold">Role</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Last Login</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#0B1E3B]">{u.fullName}</td>
                    <td className="py-2.5 px-4 text-slate-700">{u.email}</td>
                    <td className="py-2.5 px-4 font-bold text-emerald-700 uppercase">
                      {ROLE_LABELS[u.roleName] || u.roleName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {u.isActive ? 'Active' : 'Suspended'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'inquiries' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-3 px-4 font-bold">Lead</th>
                <th className="py-3 px-4 font-bold">Mobile / Email</th>
                <th className="py-3 px-4 font-bold">Service</th>
                <th className="py-3 px-4 font-bold">Message</th>
                <th className="py-3 px-4 font-bold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inquiries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No website inquiries submitted yet.
                  </td>
                </tr>
              ) : (
                inquiries.map((inq) => (
                  <tr key={inq.id}>
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#0B1E3B]">{inq.name}</p>
                      <p className="text-slate-500">{inq.companyName || inq.city || '—'}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-mono text-slate-800">{inq.mobile}</p>
                      <p className="text-slate-500">{inq.email || '—'}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-emerald-700">
                      {inq.serviceInterest}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md">{inq.message}</td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {new Date(inq.createdAt).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-3 px-4 font-bold">Action</th>
                <th className="py-3 px-4 font-bold">Actor</th>
                <th className="py-3 px-4 font-bold">Entity</th>
                <th className="py-3 px-4 font-bold">Details</th>
                <th className="py-3 px-4 font-bold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono font-bold text-[#0B1E3B]">{log.action}</td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {log.userEmail} ({log.roleName})
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
                  </td>
                  <td className="py-2.5 px-4 text-slate-800">{log.details}</td>
                  <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// CUSTOMER & DEALER PROFILE / RENEWAL SUBSCRIPTIONS VIEW
// ============================================================================

const ProfileAndPlanPanel: React.FC<{ onNavigate: (tab: PortalTab) => void }> = ({
  onNavigate,
}) => {
  const { user, apiFetch } = useAuth();
  const [subs, setSubs] = useState<SubscriptionRow[]>([]);

  useEffect(() => {
    apiFetch<SubscriptionRow[]>('/api/subscriptions')
      .then(setSubs)
      .catch(() => {});
  }, [apiFetch]);

  if (!user) return null;

  const customerTransportId =
    user.transportId ||
    user.username ||
    (user.customerId ? `TRP-${String(user.customerId).padStart(4, '0')}` : 'TRP-CLIENT');

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {user.roleName === 'customer' ? (
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Transport ID
            </p>
            <h2 className="text-xl font-bold font-mono text-[#0B1E3B] mt-1">
              {customerTransportId}
            </h2>
          </div>
        ) : (
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              {ROLE_LABELS[user.roleName] || user.roleName}
            </p>
            <h2 className="text-xl font-bold font-display text-[#0B1E3B] mt-1">
              {user.fullName}
            </h2>
            <p className="text-xs text-slate-600 mt-1">{user.email}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <a
            href="tel:+919560914436"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-4 py-2 text-xs font-semibold"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Renewal Desk (+91 9560914436)</span>
          </a>
          <button
            type="button"
            onClick={() => onNavigate('certificates')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Download Certificates</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#0B1E3B]">
            Tracking Subscriptions &amp; Renewal Dates
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <th className="py-2.5 px-4 font-bold">Plan Name</th>
                <th className="py-2.5 px-4 font-bold">Start Date</th>
                <th className="py-2.5 px-4 font-bold">Renewal Date</th>
                <th className="py-2.5 px-4 font-bold">Fee (INR)</th>
                <th className="py-2.5 px-4 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No active subscription records linked to this account yet.
                  </td>
                </tr>
              ) : (
                subs.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#0B1E3B]">{s.planName}</td>
                    <td className="py-2.5 px-4 tabular-nums">{s.startDate}</td>
                    <td className="py-2.5 px-4 tabular-nums font-bold text-emerald-700">
                      {s.renewalDate}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums">
                      {formatInr(Number(s.amount))}
                    </td>
                    <td className="py-2.5 px-4 font-bold uppercase text-slate-700">{s.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
