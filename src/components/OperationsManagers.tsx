import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, FileText, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  CustomerRecord,
  DealerRecord,
  GpsDeviceRecord,
  VehicleRecord,
} from '../types';

export const CustomersPanel: React.FC<{
  canManage: boolean;
  canDelete: boolean;
  refreshKey?: number;
  onOpenOnboarding?: () => void;
}> = ({ canManage, canDelete, refreshKey = 0, onOpenOnboarding }) => {
  const { apiFetch } = useAuth();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [docs, setDocs] = useState<Array<{ id: number; customerId: number; docType: string; fileName: string; fileDataUrl: string }>>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [selectedDocCustomerId, setSelectedDocCustomerId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [form, setForm] = useState({
    customerName: '',
    companyName: '',
    mobile: '',
    alternateNumber: '',
    email: '',
    address: '',
    state: 'Maharashtra',
    city: 'Pune',
    gstNumber: '',
    loginPassword: '',
  });

  const load = useCallback(async () => {
    const [cRows, dRows] = await Promise.all([
      apiFetch<CustomerRecord[]>('/api/customers'),
      apiFetch<Array<{ id: number; customerId: number; docType: string; fileName: string; fileDataUrl: string }>>('/api/documents'),
    ]);
    setCustomers(cRows);
    setDocs(dRows);
  }, [apiFetch]);

  useEffect(() => {
    load().catch(console.error);
  }, [load, refreshKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      if (editing) {
        await apiFetch(`/api/customers/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        setFeedback(`Updated ${form.companyName}.`);
      } else {
        await apiFetch('/api/customers', { method: 'POST', body: JSON.stringify(form) });
        setFeedback(`Added customer ${form.companyName}.`);
      }
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/customers/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleUploadDoc = (customerId: number, docType: string, file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiFetch('/api/documents', {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            docType,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            fileDataUrl: String(reader.result || ''),
          }),
        });
        setFeedback(`Uploaded ${docType} document for customer #${customerId}.`);
        await load();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Upload failed');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1E3B]">Customer &amp; Fleet Accounts</h2>
          <p className="text-xs text-slate-500">Manage commercial fleet owners, GST profiles, and KYC/RTO documents.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              if (onOpenOnboarding) {
                onOpenOnboarding();
                return;
              }
              setEditing(null);
              setForm({
                customerName: '',
                companyName: '',
                mobile: '',
                alternateNumber: '',
                email: '',
                address: '',
                state: 'Maharashtra',
                city: 'Pune',
                gstNumber: '',
                loginPassword: '',
              });
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Close' : 'Add Transporter / Customer'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <input
              type="text"
              required
              placeholder="Customer Name *"
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Company / Fleet Name *"
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="tel"
              required
              placeholder="Mobile Number *"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="tel"
              placeholder="Alternate Number"
              value={form.alternateNumber}
              onChange={(e) => setForm({ ...form, alternateNumber: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="email"
              required
              placeholder="Email Address *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              placeholder="GST Number"
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="text"
              required
              placeholder="Address *"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="City *"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="State *"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            {!editing && (
              <input
                type="password"
                placeholder="Optional Customer Portal Password (min 8 chars)"
                value={form.loginPassword}
                onChange={(e) => setForm({ ...form, loginPassword: e.target.value })}
                className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2"
              />
            )}
          </div>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold cursor-pointer"
          >
            {editing ? 'Update Customer' : 'Save Customer'}
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Company / Owner</th>
                <th className="py-3 px-4 font-semibold">Contact</th>
                <th className="py-3 px-4 font-semibold">City / State</th>
                <th className="py-3 px-4 font-semibold">GSTIN</th>
                <th className="py-3 px-4 font-semibold">Documents</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => {
                const custDocs = docs.filter((d) => d.customerId === c.id);
                return (
                  <React.Fragment key={c.id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0B1E3B]">{c.companyName}</div>
                        <div className="text-xs text-slate-500">{c.customerName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs">{c.mobile}</div>
                        <div className="text-xs text-slate-500">{c.email}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {c.city}, {c.state}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{c.gstNumber || 'Unregistered'}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDocCustomerId((cur) => (cur === c.id ? null : c.id))
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{custDocs.length} Docs</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex gap-1.5">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(c);
                                setForm({
                                  customerName: c.customerName,
                                  companyName: c.companyName,
                                  mobile: c.mobile,
                                  alternateNumber: c.alternateNumber || '',
                                  email: c.email,
                                  address: c.address,
                                  state: c.state,
                                  city: c.city,
                                  gstNumber: c.gstNumber || '',
                                  loginPassword: '',
                                });
                                setShowForm(true);
                              }}
                              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id)}
                              className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {selectedDocCustomerId === c.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap gap-2">
                              {custDocs.length === 0 ? (
                                <span className="text-xs text-slate-500">No documents uploaded yet.</span>
                              ) : (
                                custDocs.map((d) => (
                                  <a
                                    key={d.id}
                                    href={d.fileDataUrl}
                                    download={d.fileName}
                                    className="text-xs font-semibold text-[#0B1E3B] bg-white border border-slate-200 rounded-md px-2.5 py-1.5 hover:border-emerald-600"
                                  >
                                    {d.docType}: {d.fileName}
                                  </a>
                                ))
                              )}
                            </div>
                            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload KYC / RC / Permit</span>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) =>
                                  handleUploadDoc(c.id, 'KYC_PERMIT', e.target.files?.[0] || null)
                                }
                              />
                            </label>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const VehiclesPanel: React.FC<{
  canManage: boolean;
  refreshKey?: number;
  onOpenOnboarding?: () => void;
}> = ({ canManage, refreshKey = 0, onOpenOnboarding }) => {
  const { apiFetch } = useAuth();
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerId: '',
    registrationNumber: '',
    vehicleType: 'Heavy Commercial Truck',
    vehicleCategory: 'Goods Carrier (N3)',
    ownerName: '',
    chassisNumber: '',
    engineNumber: '',
    vehicleModel: '',
    state: 'Maharashtra',
    permitNumber: '',
    permitType: 'National Permit',
    permitValidity: '',
    fitnessValidity: '',
  });

  const load = useCallback(async () => {
    const [vRows, cRows] = await Promise.all([
      apiFetch<VehicleRecord[]>('/api/vehicles'),
      apiFetch<CustomerRecord[]>('/api/customers'),
    ]);
    setVehicles(vRows);
    setCustomers(cRows);
  }, [apiFetch]);

  useEffect(() => {
    load().catch(console.error);
  }, [load, refreshKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/vehicles', { method: 'POST', body: JSON.stringify(form) });
      setFeedback(`Registered vehicle ${form.registrationNumber.toUpperCase()}.`);
      setShowForm(false);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to add vehicle.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1E3B]">Commercial Vehicle Registry</h2>
          <p className="text-xs text-slate-500">Registration numbers, chassis/engine details, National/State permits &amp; fitness dates.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              if (onOpenOnboarding) {
                onOpenOnboarding();
                return;
              }
              setForm((f) => ({ ...f, customerId: customers[0]?.id ? String(customers[0].id) : '' }));
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Close' : 'Add Vehicle'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <select
              required
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">Select Customer *</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Registration No (e.g. MH12AB1234) *"
              value={form.registrationNumber}
              onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="text"
              required
              placeholder="Vehicle Model (e.g. Tata Prima 5530) *"
              value={form.vehicleModel}
              onChange={(e) => setForm({ ...form, vehicleModel: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Vehicle Type (Truck / Bus / Tanker) *"
              value={form.vehicleType}
              onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Category (Goods / Passenger) *"
              value={form.vehicleCategory}
              onChange={(e) => setForm({ ...form, vehicleCategory: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Registered Owner Name *"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Chassis Number *"
              value={form.chassisNumber}
              onChange={(e) => setForm({ ...form, chassisNumber: e.target.value.toUpperCase() })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="text"
              required
              placeholder="Engine Number *"
              value={form.engineNumber}
              onChange={(e) => setForm({ ...form, engineNumber: e.target.value.toUpperCase() })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="text"
              required
              placeholder="RTO State *"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              placeholder="Permit Number"
              value={form.permitNumber}
              onChange={(e) => setForm({ ...form, permitNumber: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <div>
              <label className="block text-[11px] text-slate-500">Permit Validity</label>
              <input
                type="date"
                value={form.permitValidity}
                onChange={(e) => setForm({ ...form, permitValidity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500">Fitness Validity</label>
              <input
                type="date"
                value={form.fitnessValidity}
                onChange={(e) => setForm({ ...form, fitnessValidity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold cursor-pointer"
          >
            Save Vehicle
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Registration No.</th>
                <th className="py-3 px-4 font-semibold">Model &amp; Type</th>
                <th className="py-3 px-4 font-semibold">Chassis / Engine</th>
                <th className="py-3 px-4 font-semibold">Owner &amp; State</th>
                <th className="py-3 px-4 font-semibold">Permit / Fitness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-[#0B1E3B]">{v.registrationNumber}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium">{v.vehicleModel}</div>
                    <div className="text-xs text-slate-500">{v.vehicleType} · {v.vehicleCategory}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    <div>CH: {v.chassisNumber}</div>
                    <div className="text-slate-500">EN: {v.engineNumber}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-medium text-slate-900">{v.ownerName}</div>
                    <div className="text-slate-500">{v.state}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">
                    <div>Permit: {v.permitValidity || 'N/A'}</div>
                    <div className="text-slate-500">Fitness: {v.fitnessValidity || 'N/A'}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const DevicesPanel: React.FC<{
  canManage: boolean;
  refreshKey?: number;
  onOpenOnboarding?: () => void;
}> = ({ canManage, refreshKey = 0, onOpenOnboarding }) => {
  const { apiFetch } = useAuth();
  const [devices, setDevices] = useState<GpsDeviceRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [form, setForm] = useState({
    imei: '',
    serialNumber: '',
    manufacturer: 'Teltonika India',
    model: 'FMB920-AIS140',
    simNumber: '',
    simProvider: 'Airtel M2M eSIM',
    installationDate: new Date().toISOString().slice(0, 10),
    activationDate: new Date().toISOString().slice(0, 10),
    validityDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    vehicleId: '',
    customerId: '',
    isDemo: false,
  });

  const load = useCallback(async () => {
    const [dRows, vRows, cRows] = await Promise.all([
      apiFetch<GpsDeviceRecord[]>('/api/devices'),
      apiFetch<VehicleRecord[]>('/api/vehicles'),
      apiFetch<CustomerRecord[]>('/api/customers'),
    ]);
    setDevices(dRows);
    setVehicles(vRows);
    setCustomers(cRows);
  }, [apiFetch]);

  useEffect(() => {
    load().catch(console.error);
  }, [load, refreshKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/devices', { method: 'POST', body: JSON.stringify(form) });
      setFeedback(`Registered GPS device IMEI ${form.imei}.`);
      setShowForm(false);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Device registration failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1E3B]">GPS Hardware &amp; SIM Inventory</h2>
          <p className="text-xs text-slate-500">IMEI, Serial Number, M2M eSIM mapping, installation/activation dates, and device validity.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              if (onOpenOnboarding) {
                onOpenOnboarding();
                return;
              }
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Close' : 'Register GPS Device'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <input
              type="text"
              required
              placeholder="15-Digit Device IMEI *"
              value={form.imei}
              onChange={(e) => setForm({ ...form, imei: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="text"
              required
              placeholder="Serial Number *"
              value={form.serialNumber}
              onChange={(e) => setForm({ ...form, serialNumber: e.target.value.toUpperCase() })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="text"
              required
              placeholder="Manufacturer *"
              value={form.manufacturer}
              onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Device Model *"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="SIM Number *"
              value={form.simNumber}
              onChange={(e) => setForm({ ...form, simNumber: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="text"
              placeholder="SIM Provider"
              value={form.simProvider}
              onChange={(e) => setForm({ ...form, simProvider: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <div>
              <label className="block text-[11px] text-slate-500">Install Date *</label>
              <input
                type="date"
                required
                value={form.installationDate}
                onChange={(e) => setForm({ ...form, installationDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500">Activation Date *</label>
              <input
                type="date"
                required
                value={form.activationDate}
                onChange={(e) => setForm({ ...form, activationDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500">Validity Date *</label>
              <input
                type="date"
                required
                value={form.validityDate}
                onChange={(e) => setForm({ ...form, validityDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <select
              value={form.vehicleId}
              onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">Map to Vehicle (Optional)</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber}
                </option>
              ))}
            </select>
            <select
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">Map to Customer (Optional)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold cursor-pointer"
          >
            Register Hardware
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">IMEI / Serial</th>
                <th className="py-3 px-4 font-semibold">Hardware</th>
                <th className="py-3 px-4 font-semibold">M2M SIM</th>
                <th className="py-3 px-4 font-semibold">Mapped Vehicle</th>
                <th className="py-3 px-4 font-semibold">Validity</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devices.map((d) => {
                const veh = vehicles.find((v) => v.id === d.vehicleId);
                return (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs">
                      <div className="font-bold text-[#0B1E3B]">{d.imei}</div>
                      <div className="text-slate-500">{d.serialNumber}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium">{d.manufacturer}</div>
                      <div className="text-slate-500">{d.model}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">
                      <div>{d.simNumber}</div>
                      <div className="text-slate-500">{d.simProvider}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-xs">
                      {veh?.registrationNumber || 'Unmapped'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{d.validityDate}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold uppercase ${
                          d.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const DealersPanel: React.FC = () => {
  const { apiFetch } = useAuth();
  const [dealers, setDealers] = useState<DealerRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [form, setForm] = useState({
    companyName: '',
    contactPerson: '',
    mobile: '',
    email: '',
    address: '',
    city: 'Pune',
    state: 'Maharashtra',
    gstNumber: '',
    commissionRate: '12.00',
    canGenerateCertificate: true,
    loginPassword: '',
  });

  const load = useCallback(async () => {
    const rows = await apiFetch<DealerRecord[]>('/api/dealers');
    setDealers(rows);
  }, [apiFetch]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/dealers', { method: 'POST', body: JSON.stringify(form) });
      setFeedback(`Added dealer ${form.companyName}.`);
      setShowForm(false);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Dealer save failed');
    }
  };

  const toggleCertAuth = async (d: DealerRecord) => {
    await apiFetch(`/api/dealers/${d.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ canGenerateCertificate: !d.canGenerateCertificate }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1E3B]">Authorized Dealer Network</h2>
          <p className="text-xs text-slate-500">Onboard regional fitment dealers, manage certificate permissions, and enforce strict customer isolation.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close' : 'Add Dealer'}</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <input
              type="text"
              required
              placeholder="Dealer Company Name *"
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Contact Person *"
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="tel"
              required
              placeholder="Mobile *"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="email"
              required
              placeholder="Email *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="Address *"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="City *"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder="State *"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              placeholder="GSTIN"
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="password"
              placeholder="Dealer Login Password (min 8 chars)"
              value={form.loginPassword}
              onChange={(e) => setForm({ ...form, loginPassword: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold cursor-pointer"
          >
            Create Dealer
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Dealer Code &amp; Name</th>
                <th className="py-3 px-4 font-semibold">Contact</th>
                <th className="py-3 px-4 font-semibold">Location</th>
                <th className="py-3 px-4 font-semibold">Commission</th>
                <th className="py-3 px-4 font-semibold">Certificate Auth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dealers.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs font-bold text-emerald-700">{d.dealerCode}</div>
                    <div className="font-semibold text-[#0B1E3B]">{d.companyName}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div>{d.contactPerson}</div>
                    <div className="font-mono text-slate-500">{d.mobile}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {d.city}, {d.state}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">{d.commissionRate}%</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleCertAuth(d)}
                      className={`text-xs font-bold cursor-pointer ${
                        d.canGenerateCertificate ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {d.canGenerateCertificate ? 'Authorized' : 'Restricted'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
