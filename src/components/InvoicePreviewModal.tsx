import React from 'react';
import { Download, Printer, X } from 'lucide-react';
import type { LogoConfig, PaymentRecord } from '../types';
import { downloadInvoicePdf } from '../utils/invoicePdf';

export const InvoicePreviewModal: React.FC<{
  invoice: PaymentRecord | null;
  logos: LogoConfig[];
  onClose: () => void;
}> = ({ invoice, logos, onClose }) => {
  if (!invoice) return null;

  const activeInvoiceLogos = logos.filter((l) => l.isEnabled && l.showOnInvoice);
  const baseAmt = Number(invoice.amount || 0);
  const gstAmt = Number(invoice.gstAmount || 0);
  const totalAmt = Number(invoice.totalAmount || 0);
  const halfGst = gstAmt / 2;
  const isPaid = invoice.paymentStatus.toLowerCase() === 'paid';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/75 p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden my-6 print:shadow-none print:my-0 print:rounded-none">
        {/* Toolbar (hidden in print) */}
        <div className="bg-[#0B1E3B] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="text-white">
            <h3 className="font-display font-bold text-base">
              Tax Invoice · {invoice.invoiceNumber}
            </h3>
            <p className="text-xs text-emerald-300">
              {invoice.customer?.companyName || `Customer #${invoice.customerId}`} · INR{' '}
              {totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() => downloadInvoicePdf(invoice, logos)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Close invoice preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-900">
          {/* Header Banner */}
          <div className="border-2 border-[#0B1E3B] rounded-xl overflow-hidden">
            <div className="bg-[#0B1E3B] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display font-extrabold text-xl tracking-wide">
                  DRIVETRACK SOLUTIONS
                </h1>
                <p className="text-xs text-emerald-300 font-semibold mt-0.5">
                  आपकी गाड़ी, हमारी जिम्मेदारी! · AIS-140 GPS Tracking &amp; Fitment Services
                </p>
                <p className="text-[11px] text-slate-200 mt-2">
                  Gurgaon: H.N 2, 1st Floor, Office No. 2, Nitin Vihar Colony, Sector 33 | Noida: Sector 4, Gaur City Chowk
                </p>
                <p className="text-[11px] text-slate-200">
                  Phone: +91 9560914436 / +91 9319408566
                </p>
              </div>
              <div className="bg-white text-[#0B1E3B] rounded-lg px-4 py-3 text-right shrink-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Tax Invoice
                </p>
                <p className="font-mono font-bold text-sm">{invoice.invoiceNumber}</p>
                <p
                  className={`text-xs font-bold uppercase mt-1 ${
                    isPaid ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {invoice.paymentStatus}
                </p>
              </div>
            </div>

            {activeInvoiceLogos.length > 0 && (
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-4">
                {activeInvoiceLogos.map((logo) => (
                  <img
                    key={logo.id}
                    src={logo.imageDataUrl}
                    alt={logo.label}
                    className="h-10 w-auto max-w-[140px] object-contain bg-white border border-slate-200 rounded px-2 py-1"
                  />
                ))}
              </div>
            )}

            <div className="p-5 space-y-5">
              {/* Bill To & Invoice Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Bill To (Customer / Transporter)
                  </p>
                  <p className="text-sm font-bold text-[#0B1E3B]">
                    {invoice.customer?.companyName || `Customer #${invoice.customerId}`}
                  </p>
                  <p className="text-slate-700">
                    Attn: {invoice.customer?.customerName || 'Authorized Representative'}
                  </p>
                  <p className="font-mono text-slate-600">
                    {invoice.customer?.mobile || 'N/A'} · {invoice.customer?.email || ''}
                  </p>
                  <p className="text-slate-600">
                    {invoice.customer?.address || ''}, {invoice.customer?.city || ''},{' '}
                    {invoice.customer?.state || ''}
                  </p>
                  <p className="font-mono font-semibold text-[#0B1E3B] pt-1">
                    GSTIN: {invoice.customer?.gstNumber || 'Unregistered'}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Invoice &amp; Vehicle Particulars
                  </p>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Invoice Date:</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {new Date(invoice.paidAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment Mode:</span>
                    <span className="font-semibold">{invoice.paymentMode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Transaction / UTR Ref:</span>
                    <span className="font-mono font-semibold">{invoice.transactionRef}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vehicle Reg. No.:</span>
                    <span className="font-mono font-bold text-[#0B1E3B]">
                      {invoice.vehicle?.registrationNumber || 'Fleet Billing'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vehicle Model:</span>
                    <span>{invoice.vehicle?.vehicleModel || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* Line Item Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0B1E3B] text-white">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">#</th>
                      <th className="py-2.5 px-3 font-semibold">Service / Particulars</th>
                      <th className="py-2.5 px-3 font-semibold">HSN / SAC</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Taxable Value</th>
                      <th className="py-2.5 px-3 font-semibold text-right">CGST (9%)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">SGST (9%)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Total (INR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-slate-200">
                      <td className="py-3 px-3 font-mono">1</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0B1E3B] capitalize">
                          {invoice.purpose}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {invoice.vehicle
                            ? `AIS-140 Fitment / Tracking Service for ${invoice.vehicle.registrationNumber}`
                            : 'AIS-140 GPS Tracking & Compliance Subscription'}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono">85269190</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {baseAmt.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {halfGst.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {halfGst.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {totalAmt.toFixed(2)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Totals & Signatory */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end pt-2">
                <div className="md:col-span-7 text-[11px] text-slate-600 space-y-1">
                  <p className="font-bold text-[#0B1E3B] uppercase">Terms &amp; Declaration</p>
                  <p>1. Goods/services billed under AIS-140 GPS Tracking &amp; Telematics norms.</p>
                  <p>2. Subject to Gurgaon / Greater Noida jurisdiction.</p>
                </div>
                <div className="md:col-span-5 flex items-center justify-between gap-4 border border-slate-200 rounded-lg p-3 bg-slate-50">
                  <div>
                    <p className="text-[11px] text-slate-500">Grand Total (Incl. 18% GST)</p>
                    <p className="text-xl font-bold font-display text-emerald-700 tabular-nums">
                      INR {totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-serif italic text-base font-bold text-[#0B1E3B]">Akshay</p>
                    <p className="text-[11px] font-semibold text-slate-700">
                      Authorized Signatory
                    </p>
                    <p className="text-[10px] text-slate-500">DriveTrack Solutions</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
