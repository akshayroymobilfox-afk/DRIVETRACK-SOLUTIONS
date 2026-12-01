import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  History,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { LiveFleetItem, TrackingPoint } from '../types';
import { FleetGoogleMap, type MapVehiclePin } from './FleetGoogleMap';

export const LiveTrackingPanel: React.FC<{ canManageGeofence: boolean }> = ({ canManageGeofence }) => {
  const { apiFetch } = useAuth();
  const [fleet, setFleet] = useState<LiveFleetItem[]>([]);
  const [regSearch, setRegSearch] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);
  const [history, setHistory] = useState<TrackingPoint[]>([]);
  const [playbackMode, setPlaybackMode] = useState(false);
  const [playbackPlaying, setPlaybackPlaying] = useState(false);
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // New Geofence form
  const [gfName, setGfName] = useState('');
  const [gfRadius, setGfRadius] = useState('15000');

  const loadFleet = useCallback(async () => {
    try {
      const data = await apiFetch<LiveFleetItem[]>(
        `/api/tracking/live${regSearch ? `?reg=${encodeURIComponent(regSearch)}` : ''}`
      );
      setFleet(data);
      if (data.length > 0 && !selectedVehicleId) {
        setSelectedVehicleId(data[0].vehicle.id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, regSearch, selectedVehicleId]);

  useEffect(() => {
    loadFleet();
  }, [loadFleet]);

  const loadHistory = useCallback(
    async (vehicleId: number) => {
      try {
        const pts = await apiFetch<TrackingPoint[]>(`/api/tracking/history/${vehicleId}`);
        setHistory(pts);
        setPlaybackIndex(Math.max(0, pts.length - 1));
      } catch (err) {
        console.error(err);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    if (selectedVehicleId) {
      loadHistory(selectedVehicleId);
    }
  }, [selectedVehicleId, loadHistory]);

  // Playback timer
  useEffect(() => {
    if (!playbackMode || !playbackPlaying || history.length <= 1) return;
    const timer = setInterval(() => {
      setPlaybackIndex((prev) => (prev + 1 >= history.length ? 0 : prev + 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [playbackMode, playbackPlaying, history.length]);

  const handleSimulateTick = async () => {
    setBusyAction(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ updatedCount: number }>('/api/tracking/simulate-tick', {
        method: 'POST',
      });
      await loadFleet();
      if (selectedVehicleId) await loadHistory(selectedVehicleId);
      setNotice(`Demo highway telemetry refreshed for ${res.updatedCount} vehicles.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleTriggerPanic = async () => {
    if (!selectedVehicleId) return;
    setBusyAction(true);
    try {
      await apiFetch(`/api/tracking/panic-test/${selectedVehicleId}`, { method: 'POST' });
      setNotice('Demo SOS Panic Alert recorded and pushed to Alerts Console.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Panic simulation failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddGeofence = async (e: React.FormEvent) => {
    e.preventDefault();
    const selected = fleet.find((f) => f.vehicle.id === selectedVehicleId);
    if (!selected?.latestPosition || !gfName.trim()) return;
    setBusyAction(true);
    try {
      await apiFetch('/api/geofences', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: selected.vehicle.id,
          name: gfName.trim(),
          centerLat: selected.latestPosition.latitude,
          centerLng: selected.latestPosition.longitude,
          radiusMeters: Number(gfRadius || 15000),
        }),
      });
      setGfName('');
      await loadFleet();
      setNotice('Geofence boundary activated around selected vehicle.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to create geofence');
    } finally {
      setBusyAction(false);
    }
  };

  const mapPins: MapVehiclePin[] = fleet
    .filter((item) => item.latestPosition)
    .map((item) => ({
      vehicleId: item.vehicle.id,
      registrationNumber: item.vehicle.registrationNumber,
      vehicleModel: item.vehicle.vehicleModel,
      vehicleType: item.vehicle.vehicleType,
      imei: item.device?.imei,
      latitude: item.latestPosition!.latitude,
      longitude: item.latestPosition!.longitude,
      speed: item.latestPosition!.speed,
      ignitionOn: item.latestPosition!.ignitionOn,
      locationName: item.latestPosition!.locationName,
      recordedAt: item.latestPosition!.recordedAt,
      isDemo: item.latestPosition!.isDemo,
    }));

  const selectedItem = fleet.find((f) => f.vehicle.id === selectedVehicleId) || null;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={regSearch}
            onChange={(e) => setRegSearch(e.target.value)}
            placeholder="Search by vehicle registration (e.g. MH12TR4821)"
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction}
            onClick={handleSimulateTick}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction ? 'animate-spin' : ''}`} />
            <span>Refresh Demo GPS Tick</span>
          </button>

          {selectedItem && (
            <>
              <button
                type="button"
                onClick={() => {
                  setPlaybackMode((v) => !v);
                  setPlaybackPlaying(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  playbackMode
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{playbackMode ? 'Exit Playback' : 'Route Playback'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction}
                onClick={handleTriggerPanic}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 px-3.5 py-2 text-xs font-semibold hover:bg-red-100 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Test SOS Alert</span>
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Vehicle List Sidebar */}
        <div className="lg:col-span-4 space-y-2.5 max-h-[540px] overflow-y-auto">
          {loading ? (
            <div className="rounded-xl bg-white border border-slate-200 p-6 text-sm text-slate-500">
              Loading fleet telemetry...
            </div>
          ) : fleet.length === 0 ? (
            <div className="rounded-xl bg-white border border-slate-200 p-6 text-sm text-slate-500">
              No vehicles matched your search.
            </div>
          ) : (
            fleet.map((item) => {
              const pos = item.latestPosition;
              const isSelected = selectedVehicleId === item.vehicle.id;
              return (
                <button
                  key={item.vehicle.id}
                  type="button"
                  onClick={() => setSelectedVehicleId(item.vehicle.id)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-[#0B1E3B]">
                      {item.vehicle.registrationNumber}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {pos?.isDemo ? 'DEMO DATA' : 'LIVE API'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {item.vehicle.vehicleModel} · {item.customer?.companyName || item.vehicle.ownerName}
                  </p>
                  {pos ? (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span
                        className={`font-semibold ${
                          pos.speed > 80
                            ? 'text-red-700'
                            : pos.ignitionOn
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {pos.ignitionOn ? 'Ignition ON' : 'Ignition OFF'} · {Math.round(pos.speed)} km/h
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {new Date(pos.recordedAt).toLocaleTimeString('en-IN')}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400">Awaiting first GPS packet</p>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Map & Selected Telemetry Details */}
        <div className="lg:col-span-8 space-y-4">
          <FleetGoogleMap
            pins={mapPins}
            selectedVehicleId={selectedVehicleId}
            onSelectVehicle={setSelectedVehicleId}
            routePath={playbackMode ? history : undefined}
            playbackIndex={playbackMode ? playbackIndex : undefined}
            geofences={selectedItem?.geofences}
            centerOverride={
              selectedItem?.latestPosition
                ? {
                    lat: selectedItem.latestPosition.latitude,
                    lng: selectedItem.latestPosition.longitude,
                  }
                : null
            }
            zoom={selectedItem ? 7 : 5}
            heightClass="h-[420px]"
          />

          {/* Route Playback Controls */}
          {playbackMode && history.length > 0 && (
            <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={() => setPlaybackPlaying((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] text-white px-4 py-2 text-xs font-semibold cursor-pointer shrink-0"
              >
                {playbackPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playbackPlaying ? 'Pause' : 'Play Route'}</span>
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, history.length - 1)}
                value={playbackIndex}
                onChange={(e) => setPlaybackIndex(Number(e.target.value))}
                className="flex-1 accent-emerald-700"
              />
              <div className="text-xs font-mono text-slate-700 shrink-0 tabular-nums">
                Point {playbackIndex + 1}/{history.length} ·{' '}
                {Math.round(history[playbackIndex]?.speed ?? 0)} km/h
              </div>
            </div>
          )}

          {/* Selected Vehicle Telemetry + Geofence */}
          {selectedItem && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#0B1E3B]">
                    Telemetry Diagnostics · {selectedItem.vehicle.registrationNumber}
                  </h3>
                  <span className="text-xs font-mono text-slate-500">
                    IMEI {selectedItem.device?.imei || 'N/A'}
                  </span>
                </div>
                {selectedItem.latestPosition ? (
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    <div>
                      <span className="text-slate-500">Location:</span>
                      <p className="font-medium text-slate-900">{selectedItem.latestPosition.locationName}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Coordinates:</span>
                      <p className="font-mono text-slate-800 tabular-nums">
                        {selectedItem.latestPosition.latitude.toFixed(4)},{' '}
                        {selectedItem.latestPosition.longitude.toFixed(4)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Battery / Sats:</span>
                      <p className="font-mono text-slate-800 tabular-nums">
                        {selectedItem.latestPosition.batteryVoltage}V ·{' '}
                        {selectedItem.latestPosition.satelliteCount} sats
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Source Mode:</span>
                      <p className="font-semibold text-amber-700">
                        {selectedItem.latestPosition.isDemo
                          ? 'Demo Simulator (Dev)'
                          : 'Live Hardware API'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No telemetry received yet.</p>
                )}
              </div>

              {canManageGeofence && (
                <form
                  onSubmit={handleAddGeofence}
                  className="rounded-xl bg-white border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm text-[#0B1E3B]">
                      Active Geofences ({selectedItem.geofences.length})
                    </h3>
                    <MapPin className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={gfName}
                      onChange={(e) => setGfName(e.target.value)}
                      placeholder="Geofence name (e.g. Chakan Yard)"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <select
                      value={gfRadius}
                      onChange={(e) => setGfRadius(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      <option value="5000">5 km</option>
                      <option value="15000">15 km</option>
                      <option value="45000">45 km</option>
                    </select>
                    <button
                      type="submit"
                      disabled={busyAction || !selectedItem.latestPosition}
                      className="rounded-lg bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  {selectedItem.geofences.length > 0 && (
                    <div className="text-xs text-slate-600 space-y-1">
                      {selectedItem.geofences.map((g) => (
                        <div key={g.id} className="flex items-center justify-between">
                          <span>{g.name}</span>
                          <span className="font-mono text-slate-500">{(g.radiusMeters / 1000).toFixed(0)} km</span>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
