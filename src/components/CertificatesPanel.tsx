import React, { useCallback, useEffect, useState } from 'react';
import { Download, Edit3, Eye, FilePlus2, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  CertificateRecord,
  CustomerRecord,
  GpsDeviceRecord,
  LogoConfig,
  VehicleRecord,
} from '../types';
import { downloadFitmentCertificatePdf } from '../utils/certificatePdf';
import { CertificatePreviewModal } from './CertificatePreviewModal';

export const CertificatesPanel: React.FC<{ canIssue: boolean }> = ({ canIssue }) => {
  const { apiFetch } = useAuth();
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [devices, setDevices] = useState<GpsDeviceRecord[]>([]);
  const [logos, setLogos] = useState<LogoConfig[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'EXPIRING SOON' | 'EXPIRED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [previewCert, setPreviewCert] = useState<CertificateRecord | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingCert, setEditingCert] = useState<CertificateRecord | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form state
  const [form, setForm] = useState({
    customerId: '',
    vehicleId: '',
    deviceId: '',
    installationDate: new Date().toISOString().slice(0, 10),
    validFromDate: new Date().toISOString().slice(0, 10),
    validTillDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    rtoCode: 'HR-26 Gurgaon',
    authorizedSignatory: 'Akshay (Founder & Director)',
    selectedLogoSlots: [1, 2] as number[],
    remarks: 'AIS-140 VLTD & SOS Panic Switch tested and verified.',
  });

  const loadAll = useCallback(async () => {
    try {
      const [certRows, custRows, vehRows, devRows, logoRows] = await Promise.all([
        apiFetch<CertificateRecord[]>(`/api/certificates${query ? `?q=${encodeURIComponent(query)}` : ''}`),
        apiFetch<CustomerRecord[]>('/api/customers'),
        apiFetch<VehicleRecord[]>('/api/vehicles'),
        apiFetch<GpsDeviceRecord[]>('/api/devices'),
        apiFetch<LogoConfig[]>('/api/logos'),
      ]);
      setCerts(certRows);
      setCustomers(custRows);
      setVehicles(vehRows);
      setDevices(devRows);
      setLogos(logoRows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, query]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      if (editingCert) {
        await apiFetch(`/api/certificates/${editingCert.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            validFromDate: form.validFromDate,
            validTillDate: form.validTillDate,
            rtoCode: form.rtoCode,
            authorizedSignatory: form.authorizedSignatory,
            selectedLogoSlots: form.selectedLogoSlots,
            remarks: form.remarks,
          }),
        });
        setFeedback(`Updated certificate ${editingCert.certificateNumber}.`);
      } else {
        await apiFetch('/api/certificates', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        setFeedback('Generated new AIS-140 Fitment Certificate with QR code.');
      }
      setShowCreate(false);
      setEditingCert(null);
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Operation failed.');
    }
  };

  const handleRenew = async (cert: CertificateRecord) => {
    try {
      await apiFetch(`/api/certificates/${cert.id}/renew`, {
        method: 'POST',
        body: JSON.stringify({ months: 12 }),
      });
      setFeedback(`Renewed ${cert.certificateNumber} for 12 months.`);
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Renewal failed.');
    }
  };

  const toggleLogoSlot = (slot: number) => {
    setForm((prev) => ({
      ...prev,
      selectedLogoSlots: prev.selectedLogoSlots.includes(slot)
        ? prev.selectedLogoSlots.filter((s) => s !== slot)
        : [...prev.selectedLogoSlots, slot],
    }));
  };

  const filtered = certs.filter((c) => statusFilter === 'ALL' || c.status === statusFilter);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cert no, vehicle reg, customer, IMEI"
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'ACTIVE', 'EXPIRING SOON', 'EXPIRED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  statusFilter === st ? 'bg-white text-[#0B1E3B] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {canIssue && (
          <button
            type="button"
            onClick={() => {
              setEditingCert(null);
              setForm({
                customerId: customers[0]?.id ? String(customers[0].id) : '',
                vehicleId: vehicles[0]?.id ? String(vehicles[0].id) : '',
                deviceId: devices[0]?.id ? String(devices[0].id) : '',
                installationDate: new Date().toISOString().slice(0, 10),
                validFromDate: new Date().toISOString().slice(0, 10),
                validTillDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                rtoCode: 'HR-26 Gurgaon',
                authorizedSignatory: 'Akshay (Founder & Director)',
                selectedLogoSlots: logos.filter((l) => l.isEnabled && l.showOnCertificate).map((l) => l.slotNumber),
                remarks: 'AIS-140 VLTD & SOS Panic Switch tested and verified.',
              });
              setShowCreate((v) => !v);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>{showCreate ? 'Close Form' : 'Generate Fitment Certificate'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Create / Edit Form */}
      {showCreate && (
        <form
          onSubmit={handleSaveCertificate}
          className="rounded-xl bg-white border border-slate-200 p-6 space-y-4"
        >
          <h3 className="font-display font-bold text-base text-[#0B1E3B]">
            {editingCert ? `Edit Certificate ${editingCert.certificateNumber}` : 'Issue New AIS-140 Fitment Certificate'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            {!editingCert && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Customer *</label>
                  <select
                    required
                    value={form.customerId}
                    onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName} ({c.customerName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle *</label>
                  <select
                    required
                    value={form.vehicleId}
                    onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select vehicle</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} — {v.vehicleModel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GPS Device (IMEI) *</label>
                  <select
                    required
                    value={form.deviceId}
                    onChange={(e) => setForm({ ...form, deviceId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  >
                    <option value="">Select device</option>
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.imei} ({d.manufacturer})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Installation Date *</label>
              <input
                type="date"
                required
                value={form.installationDate}
                onChange={(e) => setForm({ ...form, installationDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Valid From *</label>
              <input
                type="date"
                required
                value={form.validFromDate}
                onChange={(e) => setForm({ ...form, validFromDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Valid Till *</label>
              <input
                type="date"
                required
                value={form.validTillDate}
                onChange={(e) => setForm({ ...form, validTillDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">RTO Jurisdiction</label>
              <input
                type="text"
                value={form.rtoCode}
                onChange={(e) => setForm({ ...form, rtoCode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Authorized Signatory</label>
              <input
                type="text"
                value={form.authorizedSignatory}
                onChange={(e) => setForm({ ...form, authorizedSignatory: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Multi-Logo Selection */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Include Logos on Certificate:</p>
            <div className="flex flex-wrap gap-3">
              {logos.map((l) => (
                <label
                  key={l.slotNumber}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs cursor-pointer bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={form.selectedLogoSlots.includes(l.slotNumber)}
                    onChange={() => toggleLogoSlot(l.slotNumber)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>LOGO {l.slotNumber}</span>
                  {!l.isEnabled && <span className="text-slate-400">(Disabled)</span>}
                </label>
              ))}
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              {editingCert ? 'Save Certificate Changes' : 'Issue & Generate Certificate'}
            </button>
            <button
              type="button"
              onClick={() => { setShowCreate(false); setEditingCert(null); }}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Certificates Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Certificate No.</th>
                <th className="py-3 px-4 font-semibold">Vehicle &amp; IMEI</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Validity</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-slate-500">
                    Loading certificates...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-slate-500">
                    No certificates found.
                  </td>
                </tr>
              ) : (
                filtered.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-[#0B1E3B]">
                      {cert.certificateNumber}
                      <div className="text-[11px] font-normal text-slate-500">{cert.rtoCode}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900">
                        {cert.vehicle?.registrationNumber}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">IMEI: {cert.device?.imei}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{cert.customer?.companyName}</div>
                      <div className="text-[11px] text-slate-500">{cert.customer?.mobile}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">
                      <div>Till {cert.validTillDate}</div>
                      <div className="text-[11px] text-slate-500">
                        {cert.daysLeft < 0 ? `${Math.abs(cert.daysLeft)}d overdue` : `${cert.daysLeft}d remaining`}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold ${
                          cert.status === 'ACTIVE'
                            ? 'text-emerald-700'
                            : cert.status === 'EXPIRING SOON'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {cert.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewCert(cert)}
                          title="Preview & Print"
                          className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadFitmentCertificatePdf(cert, logos)}
                          title="Download PDF"
                          className="p-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {canIssue && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCert(cert);
                                setForm({
                                  customerId: String(cert.customerId),
                                  vehicleId: String(cert.vehicleId),
                                  deviceId: String(cert.deviceId),
                                  installationDate: cert.installationDate,
                                  validFromDate: cert.validFromDate,
                                  validTillDate: cert.validTillDate,
                                  rtoCode: cert.rtoCode,
                                  authorizedSignatory: cert.authorizedSignatory,
                                  selectedLogoSlots: cert.selectedLogoSlots,
                                  remarks: cert.remarks || '',
                                });
                                setShowCreate(true);
                              }}
                              title="Edit Certificate"
                              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRenew(cert)}
                              title="Renew 12 Months"
                              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-[#0B1E3B] cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CertificatePreviewModal
        certificate={previewCert}
        allLogos={logos}
        onClose={() => setPreviewCert(null)}
      />
    </div>
  );
};
