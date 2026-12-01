import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  AuditLogRecord,
  CustomerRecord,
  GpsProviderRecord,
  LogoConfig,
  PaymentRecord,
  VehicleRecord,
} from '../types';
import { exportReportToExcel, exportReportToPdf } from '../utils/exportReports';
import { downloadInvoicePdf } from '../utils/invoicePdf';
import { InvoicePreviewModal } from './InvoicePreviewModal';

type ReportType =
  | 'certificates'
  | 'expiry'
  | 'customers'
  | 'vehicles'
  | 'devices'
  | 'dealers'
  | 'revenue'
  | 'coin_attachment'
  | 'coin_distribution'
  | 'detached_coins'
  | 'expiring_coin'
  | 'distance'
  | 'trip'
  | 'travel_summary'
  | 'stoppage_summary'
  | 'status'
  | 'sensor'
  | 'geofence'
  | 'google_map_api'
  | 'register_mobile'
  | 'send_command'
  | 'subscription_changed'
  | 'subscription_expired'
  | 'vehicle_log';

export const ReportsPanel: React.FC<{ roleName: string }> = ({ roleName }) => {
  const { apiFetch } = useAuth();
  const [reportType, setReportType] = useState<ReportType>('distance');
  const [searchQuery, setSearchQuery] = useState('');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : '';
      const data = await apiFetch<Array<Record<string, unknown>>>(`/api/reports/${reportType}${qs}`);
      setRows(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, reportType, searchQuery]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const businessReportTabs: Array<{ id: ReportType; label: string }> = [
    { id: 'certificates', label: 'Certificate Report' },
    { id: 'expiry', label: 'Expiry Report' },
    { id: 'customers', label: 'Customer Report' },
    { id: 'vehicles', label: 'Vehicle Report' },
    { id: 'devices', label: 'Device Report' },
    ...(roleName === 'super_admin' || roleName === 'admin'
      ? [{ id: 'dealers' as const, label: 'Dealer Report' }]
      : []),
    { id: 'revenue', label: 'Revenue Report' },
  ];

  const vehicleReportTabs: Array<{ id: ReportType; label: string }> = [
    { id: 'coin_attachment', label: 'Coin Attachment Report' },
    { id: 'coin_distribution', label: 'Coin Distribution Report' },
    { id: 'detached_coins', label: 'Detached Coins Report' },
    { id: 'expiring_coin', label: 'Expiring Coin Report' },
    { id: 'distance', label: 'Distance Report' },
    { id: 'trip', label: 'Trip Report' },
    { id: 'travel_summary', label: 'Travel Summary Report' },
    { id: 'stoppage_summary', label: 'Stoppage Summary Report' },
    { id: 'status', label: 'Status Report' },
    { id: 'sensor', label: 'Sensor Report' },
    { id: 'geofence', label: 'Geofence Report' },
    { id: 'google_map_api', label: 'Google Map API Record' },
    { id: 'register_mobile', label: 'Register Mobile Report' },
    { id: 'send_command', label: 'Send Command Logs' },
    { id: 'subscription_changed', label: 'Subscription Changed Report' },
    { id: 'subscription_expired', label: 'Subscription Expired Report' },
    { id: 'vehicle_log', label: 'Vehicle Log Report' },
  ];

  const activeLabel =
    [...businessReportTabs, ...vehicleReportTabs].find((r) => r.id === reportType)?.label || reportType;

  const columns =
    rows.length > 0 ? Object.keys(rows[0]).filter((k) => k !== 'fileDataUrl' && k !== 'imageDataUrl') : [];

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#0B1E3B]">
              Vehicle, Coin &amp; Fleet Operations Reports
            </h2>
            <p className="text-xs text-slate-500">
              Active Report: <strong className="text-emerald-700">{activeLabel}</strong> · {rows.length} records
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by vehicle, coin, customer..."
                className="pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs w-56 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={() => exportReportToExcel(activeLabel, rows)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportReportToPdf(activeLabel, rows)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* Vehicle & Coin Report Options */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Vehicle Report Options
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
            {vehicleReportTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setReportType(t.id)}
                className={`px-2.5 py-2 text-left text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  reportType === t.id
                    ? 'bg-[#0B1E3B] text-white border-[#0B1E3B]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Business & Compliance Reports */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Compliance, Customer &amp; Revenue Reports
          </p>
          <div className="flex flex-wrap gap-1.5">
            {businessReportTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setReportType(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  reportType === t.id
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                {columns.map((col) => (
                  <th key={col} className="py-3 px-4 font-semibold uppercase whitespace-nowrap">
                    {col.replace(/([A-Z])/g, ' $1').trim()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="py-6 px-4 text-center text-slate-500">
                    Loading report...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="py-6 px-4 text-center text-slate-500">
                    No records in this report.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {columns.map((col) => (
                      <td key={col} className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap max-w-[260px] truncate">
                        {r[col] === null || r[col] === undefined ? '-' : String(r[col])}
                      </td>
                    ))}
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

export const ApiIntegrationsPanel: React.FC = () => {
  const { apiFetch } = useAuth();
  const [providers, setProviders] = useState<GpsProviderRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [form, setForm] = useState({
    providerName: '',
    protocolType: 'REST_API',
    baseUrl: 'https://api.gpsprovider.in/v1/telemetry',
    apiKey: '',
    webhookSecret: '',
    pollingIntervalSec: '15',
    isActive: true,
    isDemoMode: false,
  });

  const load = useCallback(async () => {
    const [pRows, aRows] = await Promise.all([
      apiFetch<GpsProviderRecord[]>('/api/providers'),
      apiFetch<AuditLogRecord[]>('/api/audit-logs'),
    ]);
    setProviders(pRows);
    setAuditLogs(aRows);
  }, [apiFetch]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/providers', { method: 'POST', body: JSON.stringify(form) });
      setFeedback('Saved GPS API Provider credentials securely on the server.');
      setShowAdd(false);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save provider');
    }
  };

  return (
    <div className="space-y-6">
      {/* GPS Provider Configuration */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[#0B1E3B]">
              GPS Hardware &amp; API Integration Settings
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Connect real AIS-140 / Traccar / Manufacturer REST APIs. Credentials are stored server-side and never exposed to browsers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showAdd ? 'Close' : 'Add GPS Provider'}</span>
          </button>
        </div>

        {feedback && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-900">
            {feedback}
          </div>
        )}

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs space-y-1">
          <p className="font-bold text-[#0B1E3B]">Live Hardware Webhook Ingestion Endpoint</p>
          <p className="font-mono text-slate-700">
            POST {window.location.origin}/api/gps/ingest
          </p>
          <p className="text-slate-600">
            Headers: <span className="font-mono">x-gps-webhook-secret: &lt;your-provider-secret&gt;</span> · Body JSON:{' '}
            <span className="font-mono">{'{ imei, latitude, longitude, speed, ignitionOn, panicTriggered }'}</span>
          </p>
        </div>

        {showAdd && (
          <form onSubmit={handleSaveProvider} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2">
            <input
              type="text"
              required
              placeholder="Provider Name (e.g. Teltonika FMB Cloud)"
              value={form.providerName}
              onChange={(e) => setForm({ ...form, providerName: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              value={form.protocolType}
              onChange={(e) => setForm({ ...form, protocolType: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="REST_API">REST API</option>
              <option value="AIS140_TCP">AIS-140 TCP Gateway</option>
              <option value="TRACCAR_API">Traccar API</option>
              <option value="CUSTOM_WEBHOOK">Custom Webhook</option>
            </select>
            <input
              type="url"
              required
              placeholder="Base Endpoint URL (https://...)"
              value={form.baseUrl}
              onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <input
              type="password"
              placeholder="Provider API Key (stored securely on server)"
              value={form.apiKey}
              onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="password"
              placeholder="Webhook Ingestion Secret"
              value={form.webhookSecret}
              onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <div className="sm:col-span-2 flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDemoMode}
                  onChange={(e) => setForm({ ...form, isDemoMode: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Mark packets from this provider as Demo Telemetry</span>
              </label>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Save Credentials
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {providers.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-sm text-[#0B1E3B]">{p.providerName}</span>
                </div>
                <span className={`text-xs font-bold ${p.isActive ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {p.isActive ? 'ACTIVE' : 'INACTIVE'}
                </span>
              </div>
              <p className="font-mono text-xs text-slate-600 truncate">{p.baseUrl}</p>
              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>
                  {p.protocolType} · {p.isDemoMode ? 'Demo Simulator' : 'Live Production'}
                </span>
                <span>{p.hasApiKey ? 'API Key Configured' : 'No Key Set'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Security Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#0B1E3B]" />
          <h3 className="font-display font-bold text-base text-[#0B1E3B]">Security &amp; Compliance Audit Log</h3>
        </div>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                <th className="py-2.5 px-3 font-semibold">Actor</th>
                <th className="py-2.5 px-3 font-semibold">Action</th>
                <th className="py-2.5 px-3 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                    {new Date(a.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2 px-3">
                    {a.userEmail} ({a.roleName})
                  </td>
                  <td className="py-2 px-3 font-mono font-semibold text-[#0B1E3B]">{a.action}</td>
                  <td className="py-2 px-3 text-slate-600">{a.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const PaymentsPanel: React.FC<{ canCreate: boolean }> = ({ canCreate }) => {
  const { apiFetch } = useAuth();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [logos, setLogos] = useState<LogoConfig[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<PaymentRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [form, setForm] = useState({
    customerId: '',
    vehicleId: '',
    purpose: 'AIS-140 GPS Fitment & Activation',
    amount: '5000',
    paymentMode: 'UPI',
    transactionRef: '',
    paymentStatus: 'paid',
  });

  const loadAll = useCallback(async () => {
    try {
      const [payRows, logoRows] = await Promise.all([
        apiFetch<PaymentRecord[]>('/api/payments'),
        apiFetch<LogoConfig[]>('/api/logos'),
      ]);
      setPayments(payRows);
      setLogos(logoRows);

      if (canCreate) {
        const [cRows, vRows] = await Promise.all([
          apiFetch<CustomerRecord[]>('/api/customers'),
          apiFetch<VehicleRecord[]>('/api/vehicles'),
        ]);
        setCustomers(cRows);
        setVehicles(vRows);
      }
    } catch (err) {
      console.error(err);
    }
  }, [apiFetch, canCreate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const baseNum = Math.max(0, Number(form.amount) || 0);
  const gstPreview = Number((baseNum * 0.18).toFixed(2));
  const totalPreview = Number((baseNum + gstPreview).toFixed(2));

  const customerVehicles = form.customerId
    ? vehicles.filter((v) => String(v.customerId) === form.customerId)
    : vehicles;

  const handleCreateInvoice = async (downloadImmediately: boolean) => {
    setFeedback(null);
    if (!form.customerId || baseNum <= 0) {
      setFeedback('Please select a customer and enter a valid base amount.');
      return;
    }

    setBusy(true);
    try {
      const created = await apiFetch<PaymentRecord>('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(form.customerId),
          vehicleId: form.vehicleId ? Number(form.vehicleId) : null,
          amount: baseNum,
          paymentMode: form.paymentMode,
          transactionRef: form.transactionRef.trim(),
          purpose: form.purpose.trim() || 'AIS-140 GPS Service',
          paymentStatus: form.paymentStatus,
        }),
      });
      setFeedback(`Generated Tax Invoice ${created.invoiceNumber} (INR ${created.totalAmount}).`);
      setShowCreate(false);
      setForm((f) => ({ ...f, vehicleId: '', transactionRef: '' }));
      await loadAll();
      if (downloadImmediately) {
        await downloadInvoicePdf(created, logos);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to generate invoice.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = payments.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.invoiceNumber.toLowerCase().includes(q) ||
      p.purpose.toLowerCase().includes(q) ||
      (p.customer?.companyName || '').toLowerCase().includes(q) ||
      (p.vehicle?.registrationNumber || '').toLowerCase().includes(q) ||
      p.transactionRef.toLowerCase().includes(q)
    );
  });

  const totalPaidSum = payments
    .filter((p) => p.paymentStatus === 'paid')
    .reduce((a, p) => a + Number(p.totalAmount), 0);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1E3B]">
            Tax Invoices &amp; Billing Ledger
          </h2>
          <p className="text-xs text-slate-500">
            Generate GST invoices with company logos, download PDFs, and track fitment or renewal payments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums px-2">
            Total Paid: INR {totalPaidSum.toLocaleString('en-IN')}
          </span>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice, customer, reg..."
              className="pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs w-52 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setForm((f) => ({
                  ...f,
                  customerId: f.customerId || (customers[0]?.id ? String(customers[0].id) : ''),
                }));
                setShowCreate((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{showCreate ? 'Close' : 'Generate Invoice'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      {showCreate && canCreate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCreateInvoice(false);
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-700" />
              <h3 className="font-display font-bold text-sm text-[#0B1E3B]">
                Create New GST Tax Invoice
              </h3>
            </div>
            <span className="text-xs font-mono font-bold text-[#0B1E3B] tabular-nums">
              18% GST Included · Grand Total: INR {totalPreview.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs sm:text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Customer / Transporter *
              </label>
              <select
                required
                value={form.customerId}
                onChange={(e) =>
                  setForm({ ...form, customerId: e.target.value, vehicleId: '' })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
              >
                <option value="">Select Customer *</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vehicle (Optional)
              </label>
              <select
                value={form.vehicleId}
                onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
              >
                <option value="">All Fleet / Account Level</option>
                {customerVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} ({v.vehicleModel})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Service / Purpose *
              </label>
              <select
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
              >
                <option value="AIS-140 GPS Fitment & Activation">AIS-140 GPS Fitment &amp; Activation</option>
                <option value="Annual Tracking Renewal">Annual Tracking Renewal</option>
                <option value="M2M SIM & Data Renewal">M2M SIM &amp; Data Renewal</option>
                <option value="Fleet Management Subscription">Fleet Management Subscription</option>
                <option value="SOS Panic Button Installation">SOS Panic Button Installation</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Taxable Base Amount (INR) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Mode *
              </label>
              <select
                value={form.paymentMode}
                onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
              >
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT / RTGS</option>
                <option value="Card">Card</option>
                <option value="Dealer Wallet">Dealer Wallet</option>
                <option value="Cash">Cash</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Transaction / UTR Reference
              </label>
              <input
                type="text"
                placeholder="Auto-generated if blank"
                value={form.transactionRef}
                onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Invoice Payment Status
              </label>
              <select
                value={form.paymentStatus}
                onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </select>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex flex-col justify-center text-xs">
              <span className="text-slate-500">
                Base: INR {baseNum.toFixed(2)} + GST (18%): INR {gstPreview.toFixed(2)}
              </span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                Payable: INR {totalPreview.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#0B1E3B] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving...' : 'Generate Invoice'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleCreateInvoice(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{busy ? 'Generating...' : 'Generate & Download PDF'}</span>
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Invoice No.</th>
                <th className="py-3 px-4 font-semibold">Customer &amp; Vehicle</th>
                <th className="py-3 px-4 font-semibold">Purpose</th>
                <th className="py-3 px-4 font-semibold">Mode &amp; Ref</th>
                <th className="py-3 px-4 font-semibold text-right">Base + GST</th>
                <th className="py-3 px-4 font-semibold text-right">Total (INR)</th>
                <th className="py-3 px-4 font-semibold text-right">Invoice PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 px-4 text-center text-xs text-slate-500">
                    No matching invoices found.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-[#0B1E3B]">{p.invoiceNumber}</div>
                      <div
                        className={`text-[11px] font-bold uppercase ${
                          p.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {p.paymentStatus} · {new Date(p.paidAt).toLocaleDateString('en-IN')}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-slate-900">
                        {p.customer?.companyName || `Customer #${p.customerId}`}
                      </div>
                      <div className="font-mono text-slate-500">
                        {p.vehicle?.registrationNumber || 'Fleet Account'}
                      </div>
                    </td>
                    <td className="py-3 px-4 capitalize text-xs">{p.purpose}</td>
                    <td className="py-3 px-4 text-xs">
                      {p.paymentMode} ·{' '}
                      <span className="font-mono text-slate-500">{p.transactionRef}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {p.amount} + {p.gstAmount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      INR {p.totalAmount}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title="Preview & Print Invoice"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoicePdf(p, logos)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0B1E3B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                          title="Download GST Invoice PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <InvoicePreviewModal
        invoice={previewInvoice}
        logos={logos}
        onClose={() => setPreviewInvoice(null)}
      />
    </div>
  );
};
