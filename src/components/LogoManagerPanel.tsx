import React, { useCallback, useEffect, useState } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { LogoConfig } from '../types';

export const LogoManagerPanel: React.FC = () => {
  const { apiFetch } = useAuth();
  const [logos, setLogos] = useState<LogoConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadLogos = useCallback(async () => {
    try {
      const rows = await apiFetch<LogoConfig[]>('/api/logos');
      setLogos(rows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadLogos();
  }, [loadLogos]);

  const updateSlot = async (slotNumber: number, patch: Partial<LogoConfig>) => {
    setSavingSlot(slotNumber);
    setMessage(null);
    try {
      const updated = await apiFetch<LogoConfig>(`/api/logos/${slotNumber}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setLogos((prev) => prev.map((l) => (l.slotNumber === slotNumber ? updated : l)));
      setMessage(`Saved settings for LOGO ${slotNumber}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to update logo.');
    } finally {
      setSavingSlot(null);
    }
  };

  const handleFileUpload = (slotNumber: number, file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMessage('Logo image must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      updateSlot(slotNumber, {
        fileName: file.name,
        mimeType: file.type || 'image/png',
        imageDataUrl: dataUrl,
        isEnabled: true,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDelete = async (slotNumber: number) => {
    setSavingSlot(slotNumber);
    try {
      const updated = await apiFetch<LogoConfig>(`/api/logos/${slotNumber}`, { method: 'DELETE' });
      setLogos((prev) => prev.map((l) => (l.slotNumber === slotNumber ? updated : l)));
      setMessage(`Cleared LOGO ${slotNumber}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to clear logo.');
    } finally {
      setSavingSlot(null);
    }
  };

  if (loading) {
    return <div className="rounded-xl bg-white border border-slate-200 p-6 text-sm text-slate-500">Loading logo slots...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1E3B]">
            Multi-Slot Brand &amp; Certificate Logo Management
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Upload, preview, enable/disable, and assign LOGO 1–4 across Website, Fitment Certificates, Dashboard, Invoices, and Reports.
          </p>
        </div>
        {message && (
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            {message}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {[1, 2, 3, 4].map((slotNum) => {
          const logo = logos.find((l) => l.slotNumber === slotNum);
          if (!logo) return null;
          const busy = savingSlot === slotNum;

          return (
            <div key={slotNum} className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-mono font-bold text-emerald-700">LOGO {slotNum}</span>
                  <input
                    type="text"
                    value={logo.label}
                    onChange={(e) =>
                      setLogos((prev) =>
                        prev.map((x) => (x.slotNumber === slotNum ? { ...x, label: e.target.value } : x))
                      )
                    }
                    onBlur={(e) => updateSlot(slotNum, { label: e.target.value })}
                    className="mt-1 block w-full font-display font-bold text-sm text-[#0B1E3B] border-b border-transparent focus:border-slate-300 focus:outline-none"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={logo.isEnabled}
                    disabled={busy}
                    onChange={(e) => updateSlot(slotNum, { isEnabled: e.target.checked })}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span className={logo.isEnabled ? 'text-emerald-700' : 'text-slate-500'}>
                    {logo.isEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </label>
              </div>

              {/* Preview Box */}
              <div className="h-28 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center p-3 overflow-hidden">
                {logo.imageDataUrl ? (
                  <img
                    src={logo.imageDataUrl}
                    alt={logo.label}
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <ImageIcon className="w-5 h-5" />
                    <span>No logo uploaded</span>
                  </div>
                )}
              </div>

              {/* Upload / Replace / Delete */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{logo.isEnabled ? 'Replace Logo' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    className="hidden"
                    onChange={(e) => handleFileUpload(slotNum, e.target.files?.[0] || null)}
                  />
                </label>

                <span className="text-[11px] font-mono text-slate-500 truncate max-w-[160px]">
                  {logo.fileName}
                </span>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(slotNum)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>

              {/* Surface Visibility Assignments */}
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[11px] font-semibold text-slate-500 mb-2">Show this logo on:</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      ['showOnWebsite', 'Website'],
                      ['showOnCertificate', 'Fitment Certificate'],
                      ['showOnDashboard', 'Dashboard'],
                      ['showOnInvoice', 'Invoice'],
                      ['showOnReports', 'Reports'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={logo[field]}
                        disabled={busy}
                        onChange={(e) => updateSlot(slotNum, { [field]: e.target.checked })}
                        className="w-3.5 h-3.5 accent-emerald-700"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
