import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FileCheck2,
  Globe,
  MapPin,
  Menu,
  Navigation,
  Phone,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { LogoConfig } from '../types';
import type { AuthModalMode } from './AuthModal';
import { FleetGoogleMap, type MapVehiclePin } from './FleetGoogleMap';
import { PWAInstallButton } from './PWAWidgets';

export type PublicPageTab = 'home' | 'about' | 'services' | 'verify' | 'contact';

interface PublicOverviewResponse {
  websiteLogos: LogoConfig[];
  demoFleet: MapVehiclePin[];
  stats: {
    activeVehicles: number;
    activeDevices: number;
    certificatesIssued: number;
  };
}

interface VerifiedCertResponse {
  verified: boolean;
  certificate: {
    certificateNumber: string;
    installationDate: string;
    validFromDate: string;
    validTillDate: string;
    status: 'ACTIVE' | 'EXPIRING SOON' | 'EXPIRED';
    daysLeft: number;
    qrVerifyToken: string;
    rtoCode: string;
    authorizedSignatory: string;
  };
  customer: { customerName: string; companyName: string; city: string; state: string } | null;
  vehicle: {
    registrationNumber: string;
    vehicleType: string;
    vehicleModel: string;
    chassisNumber: string;
    engineNumber: string;
    state: string;
  } | null;
  device: { imei: string; manufacturer: string; model: string } | null;
  logos: LogoConfig[];
}

interface StateServiceEntry {
  state: string;
  region: string;
  ais140Vltd: string;
  panicButton: string;
  mining: string;
  fci: string;
  anajKharid: string;
}

const STATE_SERVICE_MATRIX: StateServiceEntry[] = [
  {
    state: 'Haryana',
    region: 'North India',
    ais140Vltd: 'Haryana Transport VAHAN / VLTD Dual-IP',
    panicButton: 'Haryana Dial 112 & ERSS SOS Panic Sync',
    mining: 'Haryana Mines e-Rawaana GPS Integration',
    fci: 'FCI Haryana Region Depot-to-Godown Tracking',
    anajKharid: 'HAFED & Meri Fasal Mera Byora Anaj Kharid',
  },
  {
    state: 'Uttar Pradesh',
    region: 'North India',
    ais140Vltd: 'UP Transport VAHAN / VLTD Backend',
    panicButton: 'UP 112 Emergency Panic Button Compliance',
    mining: 'UP Bhootatva & Khanij e-MM11 Mining GPS',
    fci: 'FCI UP Region & PDS Supply Chain Tracking',
    anajKharid: 'UP e-Kharid / Food & Civil Supplies Mandi GPS',
  },
  {
    state: 'Rajasthan',
    region: 'West / North India',
    ais140Vltd: 'Rajasthan Transport VAHAN VLTD Server',
    panicButton: 'Rajasthan Police 112 SOS Panic Switch',
    mining: 'DMG Rajasthan e-Ravanna Mining Portal GPS',
    fci: 'FCI Rajasthan Region Grain Transit Tracking',
    anajKharid: 'RajFed & MSP Mandi Anaj Kharid Tracking',
  },
  {
    state: 'Madhya Pradesh',
    region: 'Central India',
    ais140Vltd: 'MP Transport VAHAN / VLTD Approved Server',
    panicButton: 'MP Dial 100 / 112 Panic Button Sync',
    mining: 'MP e-Khanij Sand & Mineral Mining GPS',
    fci: 'FCI Madhya Pradesh Region PDS Tracking',
    anajKharid: 'MP e-Uparjan Wheat & Paddy Anaj Kharid',
  },
  {
    state: 'Punjab',
    region: 'North India',
    ais140Vltd: 'Punjab Transport VAHAN VLTD Push',
    panicButton: 'Punjab ERSS 112 Emergency SOS Compliance',
    mining: 'Punjab Mining & Crusher Transit GPS',
    fci: 'FCI Punjab Region Silo & Railhead Tracking',
    anajKharid: 'Punjab Anaaj Kharid Mandi Procurement GPS',
  },
  {
    state: 'Bihar',
    region: 'East India',
    ais140Vltd: 'Bihar Transport VAHAN VLTD Server',
    panicButton: 'Bihar ERSS 112 Cabin SOS Panic Button',
    mining: 'Bihar Mines & Geology Sand Ghat GPS',
    fci: 'FCI Bihar & BSFC PDS Grain Tracking',
    anajKharid: 'Bihar PACS & Cooperative Anaj Kharid GPS',
  },
  {
    state: 'Jharkhand',
    region: 'East India',
    ais140Vltd: 'Jharkhand Transport VAHAN VLTD Backend',
    panicButton: 'Jharkhand 112 Emergency Panic Sync',
    mining: 'Jharkhand JIMMS Mining Transport GPS',
    fci: 'FCI Jharkhand Region Depot & Godown GPS',
    anajKharid: 'Jharkhand e-Procurement Dhan / Anaj Kharid',
  },
  {
    state: 'Odisha',
    region: 'East India',
    ais140Vltd: 'Odisha STA VAHAN VLTD Server',
    panicButton: 'Odisha 112 Panic SOS Response Integration',
    mining: 'Odisha i3MS Iron Ore & Coal Mining GPS',
    fci: 'FCI Odisha Region & OSCSC Transit Tracking',
    anajKharid: 'Odisha P-PAS Paddy & Anaj Kharid GPS',
  },
  {
    state: 'Chhattisgarh',
    region: 'Central India',
    ais140Vltd: 'CG Transport VAHAN VLTD Compliance',
    panicButton: 'CG Dial 112 SOS Panic Switch Sync',
    mining: 'Chhattisgarh Khanij Online Mining GPS',
    fci: 'FCI Chhattisgarh Region PDS & Milling GPS',
    anajKharid: 'CG MARKFED Dhan & Anaj Kharidi Tracking',
  },
  {
    state: 'Maharashtra',
    region: 'West India',
    ais140Vltd: 'Maharashtra VAHAN VLTD Dual-IP Server',
    panicButton: 'Maharashtra 112 Panic Button Integration',
    mining: 'Maharashtra MahaKhanij e-TP Mining GPS',
    fci: 'FCI Maharashtra Region Depot-Port Tracking',
    anajKharid: 'MahaFood & NAFED Anaj Kharid Tracking',
  },
  {
    state: 'Gujarat',
    region: 'West India',
    ais140Vltd: 'Gujarat RTO VAHAN VLTD Backend',
    panicButton: 'Gujarat 112 SOS Panic Switch Sync',
    mining: 'Gujarat CGM e-Royalty Mining GPS',
    fci: 'FCI Gujarat Region Depot & Port Tracking',
    anajKharid: 'Gujarat Civil Supplies Anaj Kharid GPS',
  },
  {
    state: 'Karnataka',
    region: 'South India',
    ais140Vltd: 'Karnataka Transport VAHAN VLTD Push',
    panicButton: 'Karnataka 112 Emergency Panic Button',
    mining: 'Karnataka DMG e-Permit Mining GPS',
    fci: 'FCI Karnataka Region PDS Transit Tracking',
    anajKharid: 'Karnataka MSP & Mandi Procurement GPS',
  },
  {
    state: 'West Bengal',
    region: 'East India',
    ais140Vltd: 'WB Transport VAHAN VLTD Approved Server',
    panicButton: 'West Bengal 112 SOS Panic Compliance',
    mining: 'WBMDTCL Sand & Quarry Transit GPS',
    fci: 'FCI West Bengal Region Food Grain Tracking',
    anajKharid: 'WB e-Paddy & Mandi Anaj Kharid Tracking',
  },
  {
    state: 'Uttarakhand',
    region: 'North India',
    ais140Vltd: 'Uttarakhand Transport VAHAN VLTD Push',
    panicButton: 'Uttarakhand 112 Hill Corridor SOS Sync',
    mining: 'Uttarakhand e-Rawanna Mining Portal GPS',
    fci: 'FCI Uttarakhand Region Depot Tracking',
    anajKharid: 'Uttarakhand e-Kharid & Mandi GPS Tracking',
  },
  {
    state: 'Delhi NCR',
    region: 'North India',
    ais140Vltd: 'Delhi Transport VAHAN VLTD Server',
    panicButton: 'Delhi 112 Emergency Panic Button Sync',
    mining: 'NCR C&D Waste & Aggregate Carrier GPS',
    fci: 'FCI Delhi Region & Narela Depot Tracking',
    anajKharid: 'Narela & Najafgarh Mandi Grain Tracking',
  },
];

export const PublicWebsite: React.FC<{
  activeTab: PublicPageTab;
  onTabChange: (tab: PublicPageTab) => void;
  initialVerifyQuery?: string;
  onOpenAuth: (mode: AuthModalMode) => void;
  onEnterPortal: () => void;
}> = ({ activeTab, onTabChange, initialVerifyQuery, onOpenAuth, onEnterPortal }) => {
  const { user } = useAuth();
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);
  const [selectedDemoId, setSelectedDemoId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Verify QR state
  const [verifyInput, setVerifyInput] = useState(initialVerifyQuery || 'DTS-CERT-2026-1001');
  const [verifyResult, setVerifyResult] = useState<VerifiedCertResponse | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // Services state-wise filter state
  const [selectedServiceState, setSelectedServiceState] = useState<string>('ALL');
  const [selectedServiceCategory, setSelectedServiceCategory] = useState<
    'ALL' | 'ais140' | 'mining' | 'fci' | 'anaj'
  >('ALL');
  const [stateSearch, setStateSearch] = useState('');

  // Contact Form state
  const [contactForm, setContactForm] = useState({
    name: '',
    companyName: '',
    mobile: '',
    email: '',
    serviceInterest: 'AIS-140 GPS & VLTD Device',
    city: '',
    message: '',
  });
  const [contactStatus, setContactStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submittingContact, setSubmittingContact] = useState(false);

  useEffect(() => {
    fetch('/api/public/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setOverview(data);
          if (data.demoFleet?.[0]) setSelectedDemoId(data.demoFleet[0].vehicleId);
        }
      })
      .catch(() => {});
  }, []);

  const runVerification = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);
    try {
      const res = await fetch(`/api/public/verify-certificate/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setVerifyError(data.error || 'Certificate not found.');
      } else {
        setVerifyResult(data);
      }
    } catch {
      setVerifyError('Unable to reach verification server.');
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (initialVerifyQuery) {
      setVerifyInput(initialVerifyQuery);
      runVerification(initialVerifyQuery);
    }
  }, [initialVerifyQuery]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingContact(true);
    setContactStatus(null);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit inquiry.');
      setContactStatus({
        type: 'ok',
        text: `Thank you! Your inquiry (#${data.inquiryId}) has been received by our Gurgaon & Greater Noida dispatch team.`,
      });
      setContactForm({
        name: '',
        companyName: '',
        mobile: '',
        email: '',
        serviceInterest: 'AIS-140 GPS Fitment',
        city: '',
        message: '',
      });
    } catch (err) {
      setContactStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Submission error.',
      });
    } finally {
      setSubmittingContact(false);
    }
  };

  const primaryWebsiteLogo = overview?.websiteLogos?.[0];
  const [selectedOfficeIdx, setSelectedOfficeIdx] = useState<0 | 1>(0);

  const navItems: Array<{ id: PublicPageTab; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'about', label: 'About Us' },
    { id: 'services', label: 'Services' },
    { id: 'verify', label: 'Verify QR' },
    { id: 'contact', label: 'Contact' },
  ];

  const offices = [
    {
      lat: 28.4421,
      lng: 77.0156,
      title: 'DriveTrack Solutions — Head Office (Gurgaon)',
      shortLabel: 'Office 1: Gurgaon HQ',
      address:
        'H.N 2, First Floor, Office No. 2, Nitin Vihar Colony, Sector 33, Near Hero Honda Chowk, Gurgaon, Haryana',
    },
    {
      lat: 28.6078,
      lng: 77.4292,
      title: 'DriveTrack Solutions — Greater Noida Office',
      shortLabel: 'Office 2: Greater Noida',
      address: 'Sector 4, Gaur City Chowk, Greater Noida, Uttar Pradesh 201318',
    },
  ];

  const officePin = offices[selectedOfficeIdx];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Official DriveTrack Brand Logo */}
          <button
            type="button"
            onClick={() => onTabChange('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={primaryWebsiteLogo?.imageDataUrl || '/assets/aistudio/WhatsApp_Image_2026-12-01_at_12.19.30_83b991e0.jpeg'}
              alt="DriveTrack Solutions"
              className="h-10 w-auto object-contain rounded"
            />
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'border-emerald-700 text-[#0B1E3B] font-semibold'
                    : 'border-transparent hover:text-[#0B1E3B]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => (user ? onEnterPortal() : onOpenAuth('customer_login'))}
              className="px-4 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user
                ? user.roleName === 'dealer'
                  ? 'Open Dealer Portal'
                  : user.roleName === 'customer'
                  ? 'Open Customer Portal'
                  : 'Open Admin Portal'
                : 'Customer Login'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onTabChange(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                  activeTab === item.id ? 'bg-slate-100 text-[#0B1E3B] font-semibold' : 'text-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main Page Router */}
      <main className="flex-1">
        {activeTab === 'home' && (
          <>
            {/* Hero Section */}
            <section className="bg-[#0B1E3B] text-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                  <p className="text-xs sm:text-sm font-semibold text-emerald-400">
                    AIS-140 Certified · MoRTH &amp; State RTO Approved · Pan-India Fleet Telematics
                  </p>
                  <h1 className="font-display font-bold text-[clamp(2.1rem,4vw,3.5rem)] leading-[1.1] tracking-tight text-balance">
                    Commercial Vehicle GPS Tracking &amp; Fitment Compliance
                  </h1>
                  <p className="text-lg sm:text-xl font-semibold text-emerald-300">
                    “आपकी गाड़ी, हमारी जिम्मेदारी!”
                  </p>
                  <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
                    DriveTrack Solutions equips commercial trucks, tankers, buses, and fleet operators across India with ARAI-certified AIS-140 GPS devices, dual SOS panic buttons, instant QR fitment certificates, and 24×7 live highway monitoring.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => (user ? onEnterPortal() : onOpenAuth('customer_login'))}
                      className="px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {user
                        ? user.roleName === 'customer'
                          ? 'Open Customer Portal'
                          : user.roleName === 'dealer'
                          ? 'Open Dealer Portal'
                          : 'Go to Admin Dashboard'
                        : 'Customer Login'}
                    </button>
                    <PWAInstallButton compact />
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-white/15 bg-slate-900">
                    <img
                      src="/src/assets/images/hero_indian_highway_fleet_1796106939931.jpg"
                      alt="Indian commercial cargo trucks monitored by DriveTrack Solutions on expressway"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>
              </div>

              {/* 4-Column Proof Strip */}
              <div className="border-t border-white/10 bg-[#08172E]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6">
                  <div>
                    <p className="text-2xl font-bold font-mono tabular-nums text-white">
                      {overview?.stats.activeVehicles ?? 6}+
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">Active Commercial Vehicles Tracked</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                      AIS-140
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">Dual-Server RTO &amp; SOS Compliant</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold font-mono tabular-nums text-white">
                      {overview?.stats.certificatesIssued ?? 6}+
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">QR-Verified Fitment Certificates</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                      30 / 15 / 7d
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">Automated Expiry &amp; Permit Alerts</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Services Overview */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-4">
                  <p className="text-xs font-semibold text-emerald-700">Complete Fleet &amp; Compliance Suite</p>
                  <h2 className="text-2xl sm:text-3xl font-bold font-display text-[#0B1E3B]">
                    Engineered for Indian Commercial Transport
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    From certified AIS-140 VLTD installation to RTO permit and fitness renewal assistance, DriveTrack Solutions keeps every truck, bus, tanker, and logistics fleet road-ready.
                  </p>
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                    <img
                      src="/src/assets/images/ais140_gps_hardware_1796106939697.jpg"
                      alt="AIS-140 GPS Tracker with SOS Panic Button"
                      className="w-full h-56 object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onTabChange('services')}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <span>Explore All 9 Services</span>
                    <Navigation className="w-4 h-4" />
                  </button>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      num: '01.',
                      title: 'AIS-140 & VLTD Device',
                      desc: 'ARAI/ICAT certified AIS-140 VLTD GPS units with IRNSS + GPS lock, dual-SIM M2M, and state VAHAN server sync.',
                    },
                    {
                      num: '02.',
                      title: 'Emergency Panic Button',
                      desc: 'Cabin SOS panic switches wired to 112 / state transport emergency servers with instant control room alerts.',
                    },
                    {
                      num: '03.',
                      title: 'All State Mining GPS',
                      desc: 'State-wise Mining portal integration (e-Rawaana, e-MM11, e-Khanij, i3MS, JIMMS, MahaKhanij) for tippers & dumpers.',
                    },
                    {
                      num: '04.',
                      title: 'FCI GPS Tracking',
                      desc: 'Food Corporation of India (FCI) approved GPS tracking with depot-to-godown geofencing and PDS route compliance.',
                    },
                    {
                      num: '05.',
                      title: 'Anaj Kharid GPS Tracking',
                      desc: 'State Anaj Kharid & Mandi grain procurement tracking (HAFED, e-Kharid, e-Uparjan, Anaaj Kharid) with trip logs.',
                    },
                    {
                      num: '06.',
                      title: 'RTO Fitment Certification',
                      desc: 'Instant PDF Fitment Certificates with unique certificate ID, scannable QR verification, and digital seal.',
                    },
                    {
                      num: '07.',
                      title: 'Permit & Fitness Assistance',
                      desc: 'National Permit, State Permit, and annual Vehicle Fitness renewal tracking with 30/15/7-day alerts.',
                    },
                    {
                      num: '08.',
                      title: 'Real-Time Fleet & Renewals',
                      desc: 'Live highway tracking, M2M SIM recharge, geofence monitoring, and GST Tax Invoice PDF generation.',
                    },
                  ].map((s) => (
                    <div
                      key={s.num}
                      className="rounded-xl bg-white border border-slate-200 p-5 hover:border-emerald-600/50 transition-colors"
                    >
                      <h3 className="font-display font-bold text-base text-[#0B1E3B]">
                        {s.num} {s.title}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">{s.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Live Tracking Demo Section */}
            <section className="bg-white border-y border-slate-200 py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">
                      Interactive Preview · Demo Highway Telemetry
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-bold font-display text-[#0B1E3B] mt-1">
                      Live GPS Fleet Tracking Demo
                    </h2>
                    <p className="text-sm text-slate-600 mt-1">
                      Click any commercial vehicle pin across India to inspect live speed, ignition status, and highway corridor telemetry.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onTabChange('verify')}
                      className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      Verify Fitment Certificate
                    </button>
                    <button
                      type="button"
                      onClick={() => (user ? onEnterPortal() : onOpenAuth('customer_login'))}
                      className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                    >
                      {user ? 'Open Portal' : 'Customer Login'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                    {(overview?.demoFleet || []).map((veh) => (
                      <button
                        key={veh.vehicleId}
                        type="button"
                        onClick={() => setSelectedDemoId(veh.vehicleId)}
                        className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                          selectedDemoId === veh.vehicleId
                            ? 'border-emerald-700 bg-emerald-50/60'
                            : 'border-slate-200 bg-slate-50 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-sm text-[#0B1E3B]">
                            {veh.registrationNumber}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              veh.ignitionOn ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {veh.ignitionOn ? 'Ignition ON' : 'Ignition OFF'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {veh.vehicleModel} · {veh.vehicleType}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                          <span className="truncate max-w-[200px]">{veh.locationName}</span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            {Math.round(veh.speed)} km/h
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="lg:col-span-8">
                    <FleetGoogleMap
                      pins={overview?.demoFleet || []}
                      selectedVehicleId={selectedDemoId}
                      onSelectVehicle={setSelectedDemoId}
                      zoom={5}
                      heightClass="h-[440px]"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Google Maps Office Location & Direct Contact Strip */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-5 rounded-2xl bg-[#0B1E3B] text-white p-7 flex flex-col justify-between">
                  <div className="space-y-4">
                    <p className="text-xs font-semibold text-emerald-400">
                      Pan-India Fitment &amp; Support · Director: Akshay
                    </p>
                    <h2 className="text-2xl font-bold font-display">
                      Partner with DriveTrack Solutions
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Whether you manage 5 trucks or 500 tankers, or operate an RTO fitment dealership, connect with our Gurgaon or Greater Noida operations desk immediately.
                    </p>
                    <div className="space-y-3 pt-2 text-xs sm:text-sm">
                      <button
                        type="button"
                        onClick={() => setSelectedOfficeIdx(0)}
                        className={`w-full text-left flex items-start gap-2.5 rounded-lg p-2.5 border transition-colors cursor-pointer ${
                          selectedOfficeIdx === 0
                            ? 'bg-white/10 border-emerald-400 text-white'
                            : 'border-white/15 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <MapPin className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <span>
                          <strong className="block text-emerald-300 text-xs">Address 1 (Head Office — Gurgaon):</strong>
                          {offices[0].address}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOfficeIdx(1)}
                        className={`w-full text-left flex items-start gap-2.5 rounded-lg p-2.5 border transition-colors cursor-pointer ${
                          selectedOfficeIdx === 1
                            ? 'bg-white/10 border-emerald-400 text-white'
                            : 'border-white/15 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <MapPin className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <span>
                          <strong className="block text-emerald-300 text-xs">Address 2 (Greater Noida Office):</strong>
                          {offices[1].address}
                        </span>
                      </button>
                      <p className="flex items-center gap-2.5 font-mono pt-1">
                        <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>+91 9560914436 · +91 9319408566</span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-6 flex flex-wrap gap-3">
                    <a
                      href="tel:+919560914436"
                      className="inline-flex items-center gap-2 rounded-lg bg-white text-[#0B1E3B] px-4 py-2.5 text-xs font-bold hover:bg-slate-100 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call 9560914436</span>
                    </a>
                    <a
                      href="tel:+919319408566"
                      className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 text-white px-4 py-2.5 text-xs font-bold hover:bg-white/20 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call 9319408566</span>
                    </a>
                    <a
                      href="https://wa.me/919560914436?text=Hello%20DriveTrack%20Solutions%2C%20I%20need%20AIS-140%20GPS%20tracking%20details."
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold hover:bg-emerald-700 whitespace-nowrap"
                    >
                      <span>WhatsApp Us</span>
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-7 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1E3B]">
                      Viewing: {officePin.title}
                    </span>
                    <div className="flex gap-1.5">
                      {offices.map((o, idx) => (
                        <button
                          key={o.shortLabel}
                          type="button"
                          onClick={() => setSelectedOfficeIdx(idx as 0 | 1)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            selectedOfficeIdx === idx
                              ? 'bg-[#0B1E3B] text-white'
                              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {o.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                  <FleetGoogleMap pins={[]} officePin={officePin} zoom={14} heightClass="h-[360px]" />
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'about' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <p className="text-xs font-semibold text-emerald-700">About DriveTrack Solutions</p>
                <h1 className="text-3xl sm:text-4xl font-bold font-display text-[#0B1E3B]">
                  Building Safer, Compliant Indian Freight Corridors
                </h1>
                <p className="text-base font-semibold text-emerald-700">“आपकी गाड़ी, हमारी जिम्मेदारी!”</p>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Founded and led by <strong>Akshay</strong>, DriveTrack Solutions is an Indian commercial vehicle telematics and RTO compliance organization dedicated to empowering fleet owners, transport syndicates, school bus operators, and authorized fitment dealers across Gurgaon, Greater Noida, Delhi NCR, and Pan-India with dependable AIS-140 GPS hardware and cloud software.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="rounded-xl bg-white border border-slate-200 p-5">
                    <h3 className="font-display font-bold text-[#0B1E3B]">Our Mission</h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Deliver 99.9% uptime GPS visibility, instant emergency SOS alerting, and paperless QR-verified fitment certification across every Indian state RTO.
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200 p-5">
                    <h3 className="font-display font-bold text-[#0B1E3B]">Our Vision</h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Eliminate transit blind spots, permit delays, and manual compliance bottlenecks for India’s commercial transport ecosystem.
                    </p>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-6">
                <div className="rounded-2xl overflow-hidden border border-slate-200">
                  <img
                    src="/src/assets/images/fleet_control_center_1796106940460.jpg"
                    alt="DriveTrack Solutions 24x7 Fleet Control Center"
                    className="w-full h-80 object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
              <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200">
                <img
                  src="/src/assets/images/commercial_vehicle_fitment_1796106942392.jpg"
                  alt="Technician installing AIS-140 GPS in Indian commercial truck"
                  className="w-full h-64 object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="lg:col-span-7 space-y-3">
                <h2 className="text-2xl font-bold font-display text-[#0B1E3B]">
                  Certified Fitment Centers &amp; Dealer Network
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Our authorized dealers across Maharashtra, Gujarat, Delhi NCR, Karnataka, and West Bengal perform standardized AIS-140 installations, tamper-proof wiring harnesses, emergency panic button tests, and instant VAHAN/RTO fitment certificate issuance.
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  {(!user || user.roleName !== 'customer') && (
                    <button
                      type="button"
                      onClick={() => (user ? onEnterPortal() : onOpenAuth('dealer_login'))}
                      className="px-4 py-2.5 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                    >
                      {user?.roleName === 'dealer' ? 'Open Dealer Portal' : 'Dealer Portal Login'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onTabChange('contact')}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    Contact Operations Team
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'services' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold text-emerald-700">DriveTrack Service Catalog</p>
              <h1 className="text-3xl sm:text-4xl font-bold font-display text-[#0B1E3B] mt-1">
                AIS-140, VLTD, Panic Button, Mining, FCI &amp; Anaj Kharid GPS
              </h1>
              <p className="text-sm text-slate-600 mt-2">
                Pan-India state-wise telematics hardware, certified installations, and multi-portal server integration for commercial transport, mining fleets, and food grain supply chains.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: ShieldCheck,
                  title: '01. AIS-140 Certified GPS',
                  desc: 'ARAI & ICAT approved dual-IP AIS-140 tracking units with internal battery backup, tamper alert, and IRNSS + GPS satellite lock.',
                },
                {
                  icon: Cpu,
                  title: '02. VLTD Device (VAHAN Ready)',
                  desc: 'Government-approved Vehicle Location Tracking Device (VLTD) with dual eSIM / M2M connectivity and instant VAHAN backend activation.',
                },
                {
                  icon: ShieldAlert,
                  title: '03. Emergency Panic Button (SOS)',
                  desc: 'High-visibility cabin SOS panic switch wired directly to state 112 ERSS servers and fleet owner emergency control room.',
                },
                {
                  icon: Truck,
                  title: '04. All State Mining GPS Tracking',
                  desc: 'Approved GPS integration for state mining portals (Haryana e-Rawaana, UP e-MM11, Rajasthan e-Ravanna, MP e-Khanij, Odisha i3MS, JIMMS).',
                },
                {
                  icon: Navigation,
                  title: '05. FCI GPS Tracking',
                  desc: 'Food Corporation of India (FCI) compliant GPS tracking with depot-to-godown geofencing, PDS transit monitoring, and stoppage alerts.',
                },
                {
                  icon: MapPin,
                  title: '06. Anaj Kharid GPS Tracking',
                  desc: 'State Anaj Kharid & Mandi grain procurement GPS integration with live weighbridge-to-warehouse trip logs and distance reports.',
                },
                {
                  icon: FileCheck2,
                  title: '07. Vehicle Fitment & QR Certificate',
                  desc: 'On-site installation with weatherproof connectors and instant PDF RTO Fitment Certificate with scannable QR verification.',
                },
                {
                  icon: CheckCircle2,
                  title: '08. Permit & Fitness Assistance',
                  desc: 'Digital document vault and 30/15/7-day expiry tracking for National Permits, State Permits, Fitness Certificates, and Insurance.',
                },
                {
                  icon: Globe,
                  title: '09. Fleet Renewals & GST Billing',
                  desc: 'Unified multi-vehicle dashboard, M2M SIM recharge, coin & trip MIS reports, and instant GST Tax Invoice PDF downloads.',
                },
              ].map((srv) => (
                <div key={srv.title} className="rounded-xl bg-white border border-slate-200 p-6 space-y-3">
                  <srv.icon className="w-6 h-6 text-emerald-700" />
                  <h2 className="font-display font-bold text-lg text-[#0B1E3B]">{srv.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{srv.desc}</p>
                </div>
              ))}
            </div>

            {/* State-Wise Compliance & Service Directory */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    State-Wise Portal Coverage
                  </p>
                  <h2 className="text-2xl font-bold font-display text-[#0B1E3B] mt-1">
                    State-Wise AIS-140, VLTD, Mining, FCI &amp; Anaj Kharid Services
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    Select any state or service category to check active government portal integrations supported by DriveTrack Solutions.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={stateSearch}
                      onChange={(e) => setStateSearch(e.target.value)}
                      placeholder="Search state or portal..."
                      className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <select
                    value={selectedServiceState}
                    onChange={(e) => setSelectedServiceState(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0B1E3B] bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="ALL">All States ({STATE_SERVICE_MATRIX.length})</option>
                    {STATE_SERVICE_MATRIX.map((entry) => (
                      <option key={entry.state} value={entry.state}>
                        {entry.state}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Category Filter Buttons */}
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'ALL' as const, label: 'All State Services' },
                  { id: 'ais140' as const, label: 'AIS-140 / VLTD & Panic Button' },
                  { id: 'mining' as const, label: 'All State Mining' },
                  { id: 'fci' as const, label: 'FCI GPS Tracking' },
                  { id: 'anaj' as const, label: 'Anaj Kharid GPS' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedServiceCategory(cat.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      selectedServiceCategory === cat.id
                        ? 'bg-[#0B1E3B] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* State Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {STATE_SERVICE_MATRIX.filter((item) => {
                  if (selectedServiceState !== 'ALL' && item.state !== selectedServiceState) return false;
                  const q = stateSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    item.state.toLowerCase().includes(q) ||
                    item.ais140Vltd.toLowerCase().includes(q) ||
                    item.panicButton.toLowerCase().includes(q) ||
                    item.mining.toLowerCase().includes(q) ||
                    item.fci.toLowerCase().includes(q) ||
                    item.anajKharid.toLowerCase().includes(q)
                  );
                }).map((item) => (
                  <div
                    key={item.state}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between gap-4 hover:border-emerald-600/50 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                        <div>
                          <h3 className="font-display font-bold text-base text-[#0B1E3B]">
                            {item.state}
                          </h3>
                          <p className="text-[11px] text-slate-500">{item.region}</p>
                        </div>
                        <span className="text-[11px] font-bold text-emerald-700 uppercase">
                          Active
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        {(selectedServiceCategory === 'ALL' || selectedServiceCategory === 'ais140') && (
                          <>
                            <div>
                              <span className="font-bold text-[#0B1E3B] block">AIS-140 / VLTD Device</span>
                              <span className="text-slate-600">{item.ais140Vltd}</span>
                            </div>
                            <div>
                              <span className="font-bold text-[#0B1E3B] block">Panic Button (SOS)</span>
                              <span className="text-slate-600">{item.panicButton}</span>
                            </div>
                          </>
                        )}
                        {(selectedServiceCategory === 'ALL' || selectedServiceCategory === 'mining') && (
                          <div>
                            <span className="font-bold text-amber-800 block">State Mining GPS</span>
                            <span className="text-slate-700">{item.mining}</span>
                          </div>
                        )}
                        {(selectedServiceCategory === 'ALL' || selectedServiceCategory === 'fci') && (
                          <div>
                            <span className="font-bold text-emerald-800 block">FCI GPS Tracking</span>
                            <span className="text-slate-700">{item.fci}</span>
                          </div>
                        )}
                        {(selectedServiceCategory === 'ALL' || selectedServiceCategory === 'anaj') && (
                          <div>
                            <span className="font-bold text-blue-800 block">Anaj Kharid GPS</span>
                            <span className="text-slate-700">{item.anajKharid}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setContactForm((f) => ({
                          ...f,
                          city: item.state,
                          serviceInterest:
                            selectedServiceCategory === 'mining'
                              ? 'All State Mining GPS Tracking'
                              : selectedServiceCategory === 'fci'
                              ? 'FCI GPS Tracking'
                              : selectedServiceCategory === 'anaj'
                              ? 'Anaj Kharid GPS Tracking'
                              : 'AIS-140 GPS & VLTD Device',
                          message: `Need ${item.state} GPS fitment & portal activation.`,
                        }));
                        onTabChange('contact');
                      }}
                      className="w-full rounded-lg bg-[#0B1E3B] hover:bg-slate-800 text-white py-2 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Book {item.state} Fitment
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {activeTab === 'verify' && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <div className="text-center space-y-2">
              <p className="text-xs font-semibold text-emerald-700">Public Registry Lookup</p>
              <h1 className="text-3xl font-bold font-display text-[#0B1E3B]">
                Verify AIS-140 Fitment Certificate
              </h1>
              <p className="text-sm text-slate-600">
                Enter a Certificate Number (e.g. <span className="font-mono">DTS-CERT-2026-1001</span>) or scan a QR verification token to check real-time validity.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runVerification(verifyInput);
              }}
              className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-xl border border-slate-200"
            >
              <div className="relative flex-1">
                <QrCode className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={verifyInput}
                  onChange={(e) => setVerifyInput(e.target.value)}
                  placeholder="Enter Certificate Number or QR Token"
                  className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={verifying}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#0B1E3B] text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <Search className="w-4 h-4" />
                <span>{verifying ? 'Checking...' : 'Verify Certificate'}</span>
              </button>
            </form>

            {verifyError && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700 font-medium">
                {verifyError}
              </div>
            )}

            {verifyResult && (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs text-slate-500">Certificate Number</p>
                    <h2 className="text-xl font-bold font-mono text-[#0B1E3B]">
                      {verifyResult.certificate.certificateNumber}
                    </h2>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block text-sm font-bold ${
                        verifyResult.certificate.status === 'ACTIVE'
                          ? 'text-emerald-700'
                          : verifyResult.certificate.status === 'EXPIRING SOON'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      STATUS: {verifyResult.certificate.status}
                    </span>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      Valid Till {verifyResult.certificate.validTillDate}
                    </p>
                  </div>
                </div>

                {verifyResult.logos.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {verifyResult.logos.map((l) => (
                      <img
                        key={l.slotNumber}
                        src={l.imageDataUrl}
                        alt={l.label}
                        className="h-10 w-auto object-contain border border-slate-200 rounded px-2 py-1"
                      />
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs font-semibold text-slate-500">Vehicle Registration</p>
                    <p className="font-mono font-bold text-[#0B1E3B] mt-1">
                      {verifyResult.vehicle?.registrationNumber}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">{verifyResult.vehicle?.vehicleModel}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1">
                      Chassis: {verifyResult.vehicle?.chassisNumber}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs font-semibold text-slate-500">AIS-140 GPS Hardware</p>
                    <p className="font-mono font-bold text-[#0B1E3B] mt-1">{verifyResult.device?.imei}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      {verifyResult.device?.manufacturer} · {verifyResult.device?.model}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
                    <p className="text-xs font-semibold text-slate-500">Fleet Owner &amp; RTO</p>
                    <p className="font-semibold text-slate-900 mt-1">{verifyResult.customer?.companyName}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      {verifyResult.customer?.city}, {verifyResult.customer?.state}
                    </p>
                    <p className="text-xs font-mono text-emerald-700 mt-1">
                      RTO: {verifyResult.certificate.rtoCode}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'contact' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-6">
                <div>
                  <p className="text-xs font-semibold text-emerald-700">Contact DriveTrack Solutions</p>
                  <h1 className="text-3xl font-bold font-display text-[#0B1E3B] mt-1">
                    Talk to Our Fleet Compliance Desk
                  </h1>
                  <p className="text-sm text-slate-600 mt-2">
                    Need bulk AIS-140 installations, dealer onboarding, or RTO fitment certificate support? Reach us directly.
                  </p>
                </div>

                <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Company Owner &amp; Director</p>
                    <p className="font-bold text-[#0B1E3B]">Akshay</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">24×7 Support &amp; Sales Hotline</p>
                    <p className="font-mono font-bold text-[#0B1E3B]">+91 9560914436 / +91 9319408566</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Address 1 — Head Office (Gurgaon, Haryana)</p>
                    <p className="text-slate-700">{offices[0].address}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Address 2 — Greater Noida Office (Uttar Pradesh)</p>
                    <p className="text-slate-700">{offices[1].address}</p>
                  </div>
                  <div className="pt-2 flex flex-wrap gap-2.5">
                    <a
                      href="tel:+919560914436"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] text-white px-3.5 py-2 text-xs font-semibold"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call 9560914436</span>
                    </a>
                    <a
                      href="tel:+919319408566"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white text-[#0B1E3B] px-3.5 py-2 text-xs font-semibold hover:bg-slate-50"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call 9319408566</span>
                    </a>
                    <a
                      href="https://wa.me/919560914436"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold"
                    >
                      <span>WhatsApp Support</span>
                    </a>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex gap-1.5">
                    {offices.map((o, idx) => (
                      <button
                        key={o.shortLabel}
                        type="button"
                        onClick={() => setSelectedOfficeIdx(idx as 0 | 1)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          selectedOfficeIdx === idx
                            ? 'bg-[#0B1E3B] text-white'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {o.shortLabel}
                      </button>
                    ))}
                  </div>
                  <FleetGoogleMap pins={[]} officePin={officePin} zoom={14} heightClass="h-[260px]" />
                </div>
              </div>

              <div className="lg:col-span-7">
                <form
                  onSubmit={handleContactSubmit}
                  className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-4"
                >
                  <h2 className="text-xl font-bold font-display text-[#0B1E3B]">Request a Callback or Quote</h2>

                  {contactStatus && (
                    <div
                      className={`rounded-lg p-3.5 text-xs font-semibold border ${
                        contactStatus.type === 'ok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {contactStatus.text}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={contactForm.name}
                        onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Company / Fleet Name</label>
                      <input
                        type="text"
                        value={contactForm.companyName}
                        onChange={(e) => setContactForm({ ...contactForm, companyName: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        value={contactForm.mobile}
                        onChange={(e) => setContactForm({ ...contactForm, mobile: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                      <input
                        type="email"
                        value={contactForm.email}
                        onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Service Needed *</label>
                      <select
                        value={contactForm.serviceInterest}
                        onChange={(e) => setContactForm({ ...contactForm, serviceInterest: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option>AIS-140 GPS &amp; VLTD Device</option>
                        <option>Emergency Panic Button &amp; Fitment Certificate</option>
                        <option>All State Mining GPS Tracking</option>
                        <option>FCI GPS Tracking</option>
                        <option>Anaj Kharid GPS Tracking</option>
                        <option>Dealer Partnership</option>
                        <option>Tracking Renewal Services</option>
                        <option>Permit &amp; Fitness Assistance</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">City / State</label>
                      <input
                        type="text"
                        value={contactForm.city}
                        onChange={(e) => setContactForm({ ...contactForm, city: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Requirement Details *</label>
                      <textarea
                        rows={4}
                        required
                        value={contactForm.message}
                        onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                        placeholder="Number of vehicles, RTO location, or dealership inquiry..."
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingContact}
                    className="px-6 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {submittingContact ? 'Submitting...' : 'Submit Inquiry'}
                  </button>
                </form>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="bg-[#0B1E3B] text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-display font-bold text-white">DriveTrack Solutions</span>
            <span className="mx-2 text-slate-500">·</span>
            <span className="text-emerald-400">आपकी गाड़ी, हमारी जिम्मेदारी!</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            {navItems.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onTabChange(n.id)}
                className="hover:text-white cursor-pointer"
              >
                {n.label}
              </button>
            ))}
            {(!user || user.roleName !== 'customer') && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    user && user.roleName === 'dealer'
                      ? onEnterPortal()
                      : onOpenAuth('dealer_login')
                  }
                  className="text-slate-400 hover:text-emerald-300 cursor-pointer"
                >
                  Dealer Portal
                </button>
                <button
                  type="button"
                  onClick={() =>
                    user && (user.roleName === 'admin' || user.roleName === 'super_admin')
                      ? onEnterPortal()
                      : onOpenAuth('admin_login')
                  }
                  className="text-slate-400 hover:text-emerald-300 cursor-pointer"
                >
                  Admin / Super Admin
                </button>
              </>
            )}
          </div>
          <p className="text-slate-400">© {new Date().getFullYear()} DriveTrack Solutions India</p>
        </div>
      </footer>
    </div>
  );
};
