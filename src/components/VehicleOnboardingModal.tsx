import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Eye, EyeOff, Info, Truck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CustomerRecord, GpsDeviceRecord, VehicleRecord } from '../types';

export type OnboardingTab = 'transporter' | 'device' | 'vehicle';

interface VehicleOnboardingModalProps {
  open: boolean;
  initialTab?: OnboardingTab;
  onClose: () => void;
  onSaved?: (tab: OnboardingTab) => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const nextYearIso = () => new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

export const VehicleOnboardingModal: React.FC<VehicleOnboardingModalProps> = ({
  open,
  initialTab = 'transporter',
  onClose,
  onSaved,
}) => {
  const { apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<OnboardingTab>(initialTab);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [devices, setDevices] = useState<GpsDeviceRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const [transporterForm, setTransporterForm] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    companyName: '',
    timezone: '(GMT+5:30) Asia/Calcutta',
    inactiveTimeHours: '12',
    language: 'English',
    name: '',
    email: '',
    phone: '',
    address: '',
    city: 'Gurgaon',
    state: 'Haryana',
    subscriptionStartDate: todayIso(),
    subscriptionDueDate: nextYearIso(),
    subscriptionExtendDate: nextYearIso(),
    subscriptionExpiryCount: '10',
    maxPoiRadiusKm: '',
    minAddressDistanceKm: '',
    dataRestrictionDays: '',
  });

  const [deviceForm, setDeviceForm] = useState({
    customerId: '',
    imei: '',
    serialNumber: '',
    manufacturer: 'Teltonika India',
    model: 'FMB920-AIS140',
    simNumber: '',
    simProvider: 'Airtel M2M eSIM',
    installationDate: todayIso(),
    activationDate: todayIso(),
    validityDate: nextYearIso(),
    vehicleId: '',
  });

  const [vehicleForm, setVehicleForm] = useState({
    customerId: '',
    deviceId: '',
    registrationNumber: '',
    vehicleModel: '',
    vehicleType: 'Heavy Commercial Truck',
    vehicleCategory: 'Goods Carrier (N3)',
    ownerName: '',
    chassisNumber: '',
    engineNumber: '',
    state: 'Haryana',
    permitType: 'National Permit',
    permitNumber: '',
    permitValidity: '',
    fitnessValidity: '',
  });

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setError(null);
      setSuccessMsg(null);
    }
  }, [open, initialTab]);

  const loadLookups = useCallback(async () => {
    try {
      const [cRows, dRows, vRows] = await Promise.all([
        apiFetch<CustomerRecord[]>('/api/customers'),
        apiFetch<GpsDeviceRecord[]>('/api/devices'),
        apiFetch<VehicleRecord[]>('/api/vehicles'),
      ]);
      setCustomers(cRows);
      setDevices(dRows);
      setVehicles(vRows);
    } catch (err) {
      console.error('Failed loading onboarding lookups:', err);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (open) {
      loadLookups();
    }
  }, [open, loadLookups]);

  if (!open) return null;

  const handleSaveTransporter = async (goNext: boolean) => {
    setError(null);
    setSuccessMsg(null);
    if (!transporterForm.username.trim()) {
      setError('Username is required.');
      return;
    }
    if (!/^[A-Za-z0-9_\-*@]+$/.test(transporterForm.username.trim())) {
      setError('Username may only contain [ A-z, 0-9, _, -, *, @ ].');
      return;
    }
    if (!transporterForm.password || transporterForm.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (transporterForm.password !== transporterForm.confirmPassword) {
      setError('Password and Confirm Password must match.');
      return;
    }
    if (!transporterForm.companyName.trim()) {
      setError('Company Name is required.');
      return;
    }

    setBusy(true);
    try {
      const created = await apiFetch<CustomerRecord>('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          username: transporterForm.username.trim(),
          password: transporterForm.password,
          confirmPassword: transporterForm.confirmPassword,
          companyName: transporterForm.companyName.trim(),
          timezone: transporterForm.timezone,
          inactiveTimeHours: Number(transporterForm.inactiveTimeHours || 12),
          language: transporterForm.language,
          name: transporterForm.name.trim(),
          email: transporterForm.email.trim(),
          phone: transporterForm.phone.trim(),
          address: transporterForm.address.trim(),
          city: transporterForm.city.trim(),
          state: transporterForm.state.trim(),
          subscriptionStartDate: transporterForm.subscriptionStartDate,
          subscriptionDueDate: transporterForm.subscriptionDueDate,
          subscriptionExtendDate: transporterForm.subscriptionExtendDate || null,
          subscriptionExpiryCount: transporterForm.subscriptionExpiryCount || '10',
          maxPoiRadiusKm: transporterForm.maxPoiRadiusKm,
          minAddressDistanceKm: transporterForm.minAddressDistanceKm,
          dataRestrictionDays: transporterForm.dataRestrictionDays,
        }),
      });

      await loadLookups();
      const createdId = String(created.id);
      setDeviceForm((d) => ({ ...d, customerId: createdId }));
      setVehicleForm((v) => ({
        ...v,
        customerId: createdId,
        ownerName: created.customerName || created.companyName,
      }));
      onSaved?.('transporter');

      if (goNext) {
        setSuccessMsg(`Transporter "${created.companyName}" created. Now register their GPS device.`);
        setActiveTab('device');
      } else {
        setSuccessMsg(`Transporter "${created.companyName}" saved successfully.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transporter.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDevice = async (goNext: boolean) => {
    setError(null);
    setSuccessMsg(null);
    if (
      !deviceForm.imei.trim() ||
      !deviceForm.serialNumber.trim() ||
      !deviceForm.manufacturer.trim() ||
      !deviceForm.model.trim() ||
      !deviceForm.simNumber.trim()
    ) {
      setError('IMEI, Serial Number, Manufacturer, Model, and SIM Number are required.');
      return;
    }

    setBusy(true);
    try {
      const created = await apiFetch<GpsDeviceRecord>('/api/devices', {
        method: 'POST',
        body: JSON.stringify({
          ...deviceForm,
          isDemo: false,
        }),
      });
      await loadLookups();
      setVehicleForm((v) => ({
        ...v,
        deviceId: String(created.id),
        customerId: v.customerId || (created.customerId ? String(created.customerId) : ''),
      }));
      onSaved?.('device');

      if (goNext) {
        setSuccessMsg(`GPS Device IMEI ${created.imei} registered. Now add and link the vehicle.`);
        setActiveTab('vehicle');
      } else {
        setSuccessMsg(`GPS Device IMEI ${created.imei} registered successfully.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register GPS device.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVehicle = async (closeAfter: boolean) => {
    setError(null);
    setSuccessMsg(null);
    if (
      !vehicleForm.customerId ||
      !vehicleForm.registrationNumber.trim() ||
      !vehicleForm.vehicleModel.trim() ||
      !vehicleForm.ownerName.trim() ||
      !vehicleForm.chassisNumber.trim() ||
      !vehicleForm.engineNumber.trim()
    ) {
      setError('Transporter, Registration No., Model, Owner Name, Chassis & Engine Number are required.');
      return;
    }

    setBusy(true);
    try {
      const created = await apiFetch<VehicleRecord>('/api/vehicles', {
        method: 'POST',
        body: JSON.stringify(vehicleForm),
      });
      await loadLookups();
      onSaved?.('vehicle');
      if (closeAfter) {
        onClose();
      } else {
        setSuccessMsg(`Vehicle ${created.registrationNumber} registered & linked successfully.`);
        setVehicleForm((v) => ({
          ...v,
          registrationNumber: '',
          chassisNumber: '',
          engineNumber: '',
          permitNumber: '',
          deviceId: '',
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register vehicle.');
    } finally {
      setBusy(false);
    }
  };

  const tabClass = (tab: OnboardingTab) =>
    `flex-1 min-w-[140px] flex items-center justify-center gap-2 py-2.5 px-4 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
      activeTab === tab
        ? 'bg-emerald-50/70 text-[#0B1E3B] border-emerald-700'
        : 'bg-white text-slate-600 border-transparent hover:text-[#0B1E3B] hover:bg-slate-50'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/70 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-add-modal-title"
    >
      <div className="w-full max-w-6xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden my-4">
        {/* Top Navy Header Bar */}
        <div className="bg-[#0B1E3B] px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h2
              id="vehicle-add-modal-title"
              className="text-base sm:text-lg font-bold text-white font-display truncate"
            >
              Vehicle Add
            </h2>
            <span className="hidden sm:inline text-xs text-emerald-300">
              Transporter · GPS Device · Commercial Vehicle Onboarding
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close Vehicle Add dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Tab Switcher: Add Transporter | Add Device | Add Vehicle */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-white flex overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab('transporter');
              setError(null);
            }}
            className={tabClass('transporter')}
          >
            <UserPlus className="w-4 h-4 text-emerald-700" />
            <span>Add Transporter</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('device');
              setError(null);
            }}
            className={tabClass('device')}
          >
            <Cpu className="w-4 h-4 text-emerald-700" />
            <span>Add Device</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('vehicle');
              setError(null);
            }}
            className={tabClass('vehicle')}
          >
            <Truck className="w-4 h-4 text-emerald-700" />
            <span>Add Vehicle</span>
          </button>
        </div>

        {/* Feedback Banner */}
        {(error || successMsg) && (
          <div className="px-5 pt-4">
            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
          </div>
        )}

        {/* TAB 1: ADD TRANSPORTER */}
        {activeTab === 'transporter' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveTransporter(false);
            }}
            className="p-5 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Username"
                  value={transporterForm.username}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, username: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Only contains [ A-z, 0-9, _, -, *, @ ]
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password <span className="text-red-600">*</span>
                </label>
                <div className="flex">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={8}
                    placeholder="Password (min 8 chars)"
                    value={transporterForm.password}
                    onChange={(e) =>
                      setTransporterForm({ ...transporterForm, password: e.target.value })
                    }
                    className="w-full rounded-l-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="px-3 border border-l-0 border-slate-300 rounded-r-md bg-slate-50 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password <span className="text-red-600">*</span>
                </label>
                <div className="flex">
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    required
                    minLength={8}
                    placeholder="Confirm Password"
                    value={transporterForm.confirmPassword}
                    onChange={(e) =>
                      setTransporterForm({
                        ...transporterForm,
                        confirmPassword: e.target.value,
                      })
                    }
                    className="w-full rounded-l-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    className="px-3 border border-l-0 border-slate-300 rounded-r-md bg-slate-50 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    aria-label="Toggle confirm password visibility"
                  >
                    {showConfirmPwd ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Company Name"
                  value={transporterForm.companyName}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, companyName: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Timezone <span className="text-red-600">*</span>
                </label>
                <select
                  value={transporterForm.timezone}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, timezone: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="(GMT+5:30) Asia/Calcutta">(GMT+5:30) Asia/Calcutta</option>
                  <option value="(GMT+0:00) UTC">(GMT+0:00) UTC</option>
                  <option value="(GMT+4:00) Asia/Dubai">(GMT+4:00) Asia/Dubai</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Inactive Time (Hours) <span className="text-red-600">*</span>
                </label>
                <select
                  value={transporterForm.inactiveTimeHours}
                  onChange={(e) =>
                    setTransporterForm({
                      ...transporterForm,
                      inactiveTimeHours: e.target.value,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="6">6</option>
                  <option value="12">12</option>
                  <option value="24">24</option>
                  <option value="36">36</option>
                  <option value="48">48</option>
                  <option value="72">72</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Language <span className="text-red-600">*</span>
                </label>
                <select
                  value={transporterForm.language}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, language: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi (हिन्दी)</option>
                  <option value="Marathi">Marathi</option>
                  <option value="Gujarati">Gujarati</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Name <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Contact Person Name"
                  value={transporterForm.name}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, name: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="email"
                  placeholder="Email"
                  value={transporterForm.email}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, email: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="tel"
                  placeholder="Phone / Mobile"
                  value={transporterForm.phone}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, phone: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Address"
                  value={transporterForm.address}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, address: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subscription Start Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={transporterForm.subscriptionStartDate}
                  onChange={(e) =>
                    setTransporterForm({
                      ...transporterForm,
                      subscriptionStartDate: e.target.value,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subscription Due Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={transporterForm.subscriptionDueDate}
                  onChange={(e) =>
                    setTransporterForm({
                      ...transporterForm,
                      subscriptionDueDate: e.target.value,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subscription Extend Date{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="date"
                  value={transporterForm.subscriptionExtendDate}
                  onChange={(e) =>
                    setTransporterForm({
                      ...transporterForm,
                      subscriptionExtendDate: e.target.value,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subscription Expiry Count{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={transporterForm.subscriptionExpiryCount}
                  onChange={(e) =>
                    setTransporterForm({
                      ...transporterForm,
                      subscriptionExpiryCount: e.target.value,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Maximum Radius For Nearest POI (in Km)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    placeholder="e.g. 5"
                    value={transporterForm.maxPoiRadiusKm}
                    onChange={(e) =>
                      setTransporterForm({
                        ...transporterForm,
                        maxPoiRadiusKm: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <span
                    title="Maximum radius in kilometers to match nearest Point of Interest on live tracking"
                    className="text-slate-400 shrink-0"
                  >
                    <Info className="w-4 h-4" />
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Minimum Distance For Address (in Km)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    placeholder="e.g. 0.5"
                    value={transporterForm.minAddressDistanceKm}
                    onChange={(e) =>
                      setTransporterForm({
                        ...transporterForm,
                        minAddressDistanceKm: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <span
                    title="Minimum distance delta before refreshing reverse-geocoded street address"
                    className="text-slate-400 shrink-0"
                  >
                    <Info className="w-4 h-4" />
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Data Restriction (in Days){' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 90"
                    value={transporterForm.dataRestrictionDays}
                    onChange={(e) =>
                      setTransporterForm({
                        ...transporterForm,
                        dataRestrictionDays: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <span
                    title="Limit historical GPS playback retention window shown to this transporter"
                    className="text-slate-400 shrink-0"
                  >
                    <Info className="w-4 h-4" />
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="City"
                  value={transporterForm.city}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, city: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  State <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="State"
                  value={transporterForm.state}
                  onChange={(e) =>
                    setTransporterForm({ ...transporterForm, state: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Transporter'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveTransporter(true)}
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save & Next: Add Device'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: ADD DEVICE */}
        {activeTab === 'device' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveDevice(false);
            }}
            className="p-5 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Transporter / Customer
                </label>
                <select
                  value={deviceForm.customerId}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, customerId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Select Transporter (Optional)</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} {c.username ? `(@${c.username})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  15-Digit Device IMEI <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 358741092837465"
                  value={deviceForm.imei}
                  onChange={(e) => setDeviceForm({ ...deviceForm, imei: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Serial Number <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. DTSN-2026-0091"
                  value={deviceForm.serialNumber}
                  onChange={(e) =>
                    setDeviceForm({
                      ...deviceForm,
                      serialNumber: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Manufacturer <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Teltonika India / Rosmerta"
                  value={deviceForm.manufacturer}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, manufacturer: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Device Model <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="FMB920-AIS140"
                  value={deviceForm.model}
                  onChange={(e) => setDeviceForm({ ...deviceForm, model: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  M2M SIM Number <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="899100090421..."
                  value={deviceForm.simNumber}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, simNumber: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SIM Provider
                </label>
                <select
                  value={deviceForm.simProvider}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, simProvider: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Airtel M2M eSIM">Airtel M2M eSIM</option>
                  <option value="Jio IoT eSIM">Jio IoT eSIM</option>
                  <option value="BSNL M2M">BSNL M2M</option>
                  <option value="Vodafone Idea IoT">Vodafone Idea IoT</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Map to Existing Vehicle
                </label>
                <select
                  value={deviceForm.vehicleId}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, vehicleId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Map Later in Add Vehicle</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} ({v.vehicleModel})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Installation Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={deviceForm.installationDate}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, installationDate: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Activation Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={deviceForm.activationDate}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, activationDate: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Validity Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={deviceForm.validityDate}
                  onChange={(e) =>
                    setDeviceForm({ ...deviceForm, validityDate: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Device'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveDevice(true)}
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save & Next: Add Vehicle'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: ADD VEHICLE */}
        {activeTab === 'vehicle' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveVehicle(false);
            }}
            className="p-5 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Transporter / Customer <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={vehicleForm.customerId}
                  onChange={(e) => {
                    const selected = customers.find((c) => String(c.id) === e.target.value);
                    setVehicleForm((v) => ({
                      ...v,
                      customerId: e.target.value,
                      ownerName: selected
                        ? selected.customerName || selected.companyName
                        : v.ownerName,
                    }));
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Select Transporter *</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} {c.username ? `(@${c.username})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Map GPS Device
                </label>
                <select
                  value={vehicleForm.deviceId}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, deviceId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Select GPS IMEI (Optional)</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.imei} ({d.model})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Registration Number <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HR55AB1234"
                  value={vehicleForm.registrationNumber}
                  onChange={(e) =>
                    setVehicleForm({
                      ...vehicleForm,
                      registrationNumber: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vehicle Model <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tata Prima 5530"
                  value={vehicleForm.vehicleModel}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, vehicleModel: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vehicle Type <span className="text-red-600">*</span>
                </label>
                <select
                  value={vehicleForm.vehicleType}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, vehicleType: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Heavy Commercial Truck">Heavy Commercial Truck</option>
                  <option value="Bus">Passenger Bus</option>
                  <option value="School Bus">School Bus</option>
                  <option value="Tipper">Tipper</option>
                  <option value="Trailer">Trailer</option>
                  <option value="Tanker">Hazmat / Tanker</option>
                  <option value="LCV">LCV</option>
                  <option value="Cab">Commercial Cab</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vehicle Category <span className="text-red-600">*</span>
                </label>
                <select
                  value={vehicleForm.vehicleCategory}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, vehicleCategory: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Goods Carrier (N3)">Goods Carrier (N3)</option>
                  <option value="Passenger Carrier (M3)">Passenger Carrier (M3)</option>
                  <option value="School Bus (AIS-140)">School Bus (AIS-140)</option>
                  <option value="Hazmat Carrier">Hazmat Carrier</option>
                  <option value="Light Commercial (N1)">Light Commercial (N1)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Registered Owner Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Registered Owner"
                  value={vehicleForm.ownerName}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, ownerName: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chassis Number <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="MAT4481..."
                  value={vehicleForm.chassisNumber}
                  onChange={(e) =>
                    setVehicleForm({
                      ...vehicleForm,
                      chassisNumber: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Engine Number <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="ISBE592..."
                  value={vehicleForm.engineNumber}
                  onChange={(e) =>
                    setVehicleForm({
                      ...vehicleForm,
                      engineNumber: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  RTO State <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Haryana / Uttar Pradesh"
                  value={vehicleForm.state}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, state: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Permit Type
                </label>
                <select
                  value={vehicleForm.permitType}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, permitType: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="National Permit">National Permit</option>
                  <option value="State Permit">State Permit</option>
                  <option value="Contract Carriage">Contract Carriage</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Permit Number{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="NP/HR/2026/..."
                  value={vehicleForm.permitNumber}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, permitNumber: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Permit Validity
                </label>
                <input
                  type="date"
                  value={vehicleForm.permitValidity}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, permitValidity: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fitness Validity
                </label>
                <input
                  type="date"
                  value={vehicleForm.fitnessValidity}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, fitnessValidity: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save & Add Another'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveVehicle(true)}
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Vehicle & Finish'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
