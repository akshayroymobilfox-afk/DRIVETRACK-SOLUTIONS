import React, { useEffect, useState } from 'react';
import { Download, Printer, ShieldCheck, X } from 'lucide-react';
import type { CertificateRecord, LogoConfig } from '../types';
import { downloadFitmentCertificatePdf, generateCertificateQrDataUrl } from '../utils/certificatePdf';

export const CertificatePreviewModal: React.FC<{
  certificate: CertificateRecord | null;
  allLogos?: LogoConfig[];
  onClose: () => void;
}> = ({ certificate, allLogos, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!certificate) return;
    generateCertificateQrDataUrl(certificate.qrVerifyToken).then(setQrDataUrl).catch(() => {});
  }, [certificate]);

  if (!certificate) return null;

  const logosToDisplay =
    certificate.activeLogos && certificate.activeLogos.length > 0
      ? certificate.activeLogos
      : (allLogos || []).filter(
          (l) => l.isEnabled && l.showOnCertificate && certificate.selectedLogoSlots.includes(l.slotNumber)
        );

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadFitmentCertificatePdf(certificate, allLogos);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-slate-100 border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span className="font-mono">{certificate.certificateNumber}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Certificate</span>
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200 cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Certificate Body */}
        <div className="p-6 sm:p-8 bg-white">
          <div className="border-2 border-[#0B1E3B] p-1">
            <div className="border border-emerald-700 p-6">
              {/* Header */}
              <div className="bg-[#0B1E3B] text-white p-5 rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold font-display tracking-tight">
                    DRIVETRACK SOLUTIONS
                  </h2>
                  <p className="text-xs text-emerald-300 font-semibold mt-0.5">
                    आपकी गाड़ी, हमारी जिम्मेदारी! · AIS-140 VLTD &amp; SOS Panic Fitment Certificate
                  </p>
                  <p className="text-[11px] text-slate-300 mt-1">
                    MoRTH / ARAI / ICAT Compliant Commercial Vehicle Tracking Certification
                  </p>
                </div>
                <div className="bg-white text-slate-900 rounded-md px-4 py-2.5 text-left sm:text-right shrink-0">
                  <p className="text-[10px] font-semibold text-slate-500">CERTIFICATE NUMBER</p>
                  <p className="font-mono font-bold text-sm text-[#0B1E3B]">{certificate.certificateNumber}</p>
                  <p
                    className={`text-xs font-bold mt-1 ${
                      certificate.status === 'ACTIVE'
                        ? 'text-emerald-700'
                        : certificate.status === 'EXPIRING SOON'
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    STATUS: {certificate.status}
                  </p>
                </div>
              </div>

              {/* Active Certificate Logos */}
              {logosToDisplay.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-slate-200 pb-4">
                  {logosToDisplay.map((logo) => (
                    <img
                      key={logo.slotNumber}
                      src={logo.imageDataUrl}
                      alt={logo.label}
                      className="h-12 w-auto object-contain border border-slate-200 rounded px-2 py-1 bg-white"
                    />
                  ))}
                </div>
              )}

              {/* Details Grid */}
              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-2">
                  <h3 className="font-bold text-[#0B1E3B] border-b border-slate-200 pb-1">
                    Customer &amp; Fleet Owner
                  </h3>
                  <div className="grid grid-cols-3 gap-1">
                    <span className="text-slate-500">Customer Name:</span>
                    <span className="col-span-2 font-semibold">{certificate.customer?.customerName}</span>
                    <span className="text-slate-500">Company / Fleet:</span>
                    <span className="col-span-2 font-semibold">{certificate.customer?.companyName}</span>
                    <span className="text-slate-500">Mobile:</span>
                    <span className="col-span-2 font-mono">{certificate.customer?.mobile}</span>
                    <span className="text-slate-500">Address:</span>
                    <span className="col-span-2">
                      {certificate.customer?.address}, {certificate.customer?.city}, {certificate.customer?.state}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="font-bold text-[#0B1E3B] border-b border-slate-200 pb-1">
                    Vehicle Particulars
                  </h3>
                  <div className="grid grid-cols-3 gap-1">
                    <span className="text-slate-500">Registration No:</span>
                    <span className="col-span-2 font-mono font-bold text-[#0B1E3B]">
                      {certificate.vehicle?.registrationNumber}
                    </span>
                    <span className="text-slate-500">Vehicle Type:</span>
                    <span className="col-span-2">{certificate.vehicle?.vehicleType}</span>
                    <span className="text-slate-500">Chassis No:</span>
                    <span className="col-span-2 font-mono">{certificate.vehicle?.chassisNumber}</span>
                    <span className="text-slate-500">Engine No:</span>
                    <span className="col-span-2 font-mono">{certificate.vehicle?.engineNumber}</span>
                  </div>
                </div>

                <div className="md:col-span-2 space-y-2">
                  <h3 className="font-bold text-[#0B1E3B] border-b border-slate-200 pb-1">
                    GPS Device &amp; Validity Period
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div>
                      <p className="text-[11px] text-slate-500">Device IMEI</p>
                      <p className="font-mono font-semibold text-slate-900">{certificate.device?.imei}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Manufacturer / Model</p>
                      <p className="font-semibold text-slate-900">
                        {certificate.device?.manufacturer} · {certificate.device?.model}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Installation / Valid From</p>
                      <p className="font-mono font-semibold text-slate-900">
                        {certificate.installationDate} / {certificate.validFromDate}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Valid Till Date</p>
                      <p className="font-mono font-bold text-emerald-700">{certificate.validTillDate}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* QR, Stamp, Signature */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-6 items-center border-t border-slate-200 pt-5">
                <div className="flex items-center gap-3">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="QR Verification Code"
                      className="w-24 h-24 border border-slate-200 rounded p-1 bg-white"
                    />
                  )}
                  <div className="text-xs">
                    <p className="font-bold text-[#0B1E3B]">QR Verify</p>
                    <p className="text-slate-500 mt-0.5">Scan to verify authenticity</p>
                    <p className="font-mono text-[11px] text-slate-600 mt-1">{certificate.qrVerifyToken}</p>
                  </div>
                </div>

                <div className="flex justify-center">
                  <div className="w-28 h-28 rounded-full border-2 border-[#0B1E3B] flex flex-col items-center justify-center text-center p-2">
                    <span className="text-[10px] font-bold text-[#0B1E3B]">DRIVETRACK</span>
                    <span className="text-xs font-extrabold text-emerald-700 my-0.5">VERIFIED</span>
                    <span className="text-[9px] font-semibold text-slate-600">OFFICIAL SEAL</span>
                  </div>
                </div>

                <div className="text-center sm:text-right">
                  <p className="font-serif italic text-xl text-[#0B1E3B]">Akshay</p>
                  <div className="border-t border-slate-300 mt-1 pt-1">
                    <p className="text-xs font-bold text-slate-900">Authorized Signatory</p>
                    <p className="text-[11px] text-slate-600">{certificate.authorizedSignatory}</p>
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
