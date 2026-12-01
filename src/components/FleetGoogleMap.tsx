import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import type { GeofenceRecord, TrackingPoint } from '../types';

export interface MapVehiclePin {
  vehicleId: number;
  registrationNumber: string;
  vehicleModel: string;
  vehicleType: string;
  imei?: string;
  latitude: number;
  longitude: number;
  speed: number;
  ignitionOn: boolean;
  locationName: string;
  recordedAt: string;
  isDemo: boolean;
}

interface GoogleMapsOverlay {
  setMap: (map: unknown) => void;
}

interface GoogleMapsNamespace {
  Polyline: new (opts: Record<string, unknown>) => GoogleMapsOverlay;
  Circle: new (opts: Record<string, unknown>) => GoogleMapsOverlay;
}

const PolylineAndGeofenceLayer: React.FC<{
  routePath?: TrackingPoint[];
  playbackIndex?: number;
  geofences?: GeofenceRecord[];
}> = ({ routePath, playbackIndex, geofences }) => {
  const map = useMap();

  useEffect(() => {
    const gmaps = (window as unknown as { google?: { maps?: GoogleMapsNamespace } }).google?.maps;
    if (!map || !gmaps) return;
    const overlays: GoogleMapsOverlay[] = [];

    if (routePath && routePath.length > 1) {
      const sliced =
        playbackIndex !== undefined ? routePath.slice(0, Math.max(1, playbackIndex + 1)) : routePath;
      const line = new gmaps.Polyline({
        path: sliced.map((p) => ({ lat: p.latitude, lng: p.longitude })),
        geodesic: true,
        strokeColor: '#15803D',
        strokeOpacity: 0.9,
        strokeWeight: 4,
      });
      line.setMap(map);
      overlays.push(line);
    }

    if (geofences && geofences.length > 0) {
      for (const gf of geofences) {
        if (!gf.isActive) continue;
        const circle = new gmaps.Circle({
          strokeColor: '#0B1E3B',
          strokeOpacity: 0.8,
          strokeWeight: 2,
          fillColor: '#16A34A',
          fillOpacity: 0.12,
          center: { lat: gf.centerLat, lng: gf.centerLng },
          radius: gf.radiusMeters,
        });
        circle.setMap(map);
        overlays.push(circle);
      }
    }

    return () => {
      overlays.forEach((o) => o.setMap(null));
    };
  }, [map, routePath, playbackIndex, geofences]);

  return null;
};

const VehicleMarkerItem: React.FC<{
  pin: MapVehiclePin;
  isSelected: boolean;
  onSelect: (pin: MapVehiclePin) => void;
}> = ({ pin, isSelected, onSelect }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const pinBg =
    pin.speed > 80
      ? '#DC2626'
      : pin.ignitionOn && pin.speed > 0
      ? '#15803D'
      : '#D97706';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: pin.latitude, lng: pin.longitude }}
        onClick={() => onSelect(pin)}
        title={`${pin.registrationNumber} (${Math.round(pin.speed)} km/h)`}
      >
        <Pin background={pinBg} borderColor="#0B1E3B" glyphColor="#FFFFFF" scale={isSelected ? 1.25 : 1.05} />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => onSelect(pin)} maxWidth={270}>
          <div className="p-1 text-slate-900">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-1.5 mb-1.5">
              <span className="font-mono font-bold text-sm text-[#0B1E3B]">{pin.registrationNumber}</span>
              <span className="text-[11px] font-semibold text-slate-600">
                {pin.isDemo ? 'Demo Feed' : 'Live Device'}
              </span>
            </div>
            <p className="text-xs font-medium text-slate-700">{pin.vehicleModel} · {pin.vehicleType}</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
              <div>
                <span className="text-slate-500">Speed: </span>
                <span className="font-mono font-semibold tabular-nums">{Math.round(pin.speed)} km/h</span>
              </div>
              <div>
                <span className="text-slate-500">Ignition: </span>
                <span className={`font-semibold ${pin.ignitionOn ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {pin.ignitionOn ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-600">{pin.locationName}</p>
            <p className="mt-1 text-[10px] font-mono text-slate-400">
              Updated {new Date(pin.recordedAt).toLocaleTimeString('en-IN')}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const MapCameraSync: React.FC<{ target: { lat: number; lng: number } | null }> = ({ target }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !target) return;
    (map as unknown as { panTo?: (pos: { lat: number; lng: number }) => void }).panTo?.(target);
  }, [map, target?.lat, target?.lng]);
  return null;
};

export const FleetGoogleMap: React.FC<{
  pins: MapVehiclePin[];
  selectedVehicleId?: number | null;
  onSelectVehicle?: (vehicleId: number) => void;
  routePath?: TrackingPoint[];
  playbackIndex?: number;
  geofences?: GeofenceRecord[];
  centerOverride?: { lat: number; lng: number } | null;
  zoom?: number;
  heightClass?: string;
  officePin?: { lat: number; lng: number; title: string; address: string } | null;
}> = ({
  pins,
  selectedVehicleId,
  onSelectVehicle,
  routePath,
  playbackIndex,
  geofences,
  centerOverride,
  zoom = 5,
  heightClass = 'h-[440px]',
  officePin,
}) => {
  const [activeInfoId, setActiveInfoId] = useState<number | null>(selectedVehicleId ?? null);
  const [officeMarkerRef, officeMarker] = useAdvancedMarkerRef();
  const [officeOpen, setOfficeOpen] = useState(true);

  useEffect(() => {
    if (selectedVehicleId !== undefined) {
      setActiveInfoId(selectedVehicleId);
    }
  }, [selectedVehicleId]);

  const defaultCenter = officePin
    ? { lat: officePin.lat, lng: officePin.lng }
    : centerOverride
    ? centerOverride
    : pins.length > 0
    ? { lat: pins[0].latitude, lng: pins[0].longitude }
    : { lat: 21.1458, lng: 79.0882 }; // Central India

  const playbackPt =
    routePath && routePath.length > 0 && playbackIndex !== undefined
      ? routePath[Math.min(playbackIndex, routePath.length - 1)]
      : null;

  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={defaultCenter}
        defaultZoom={zoom}
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <MapCameraSync target={officePin ? { lat: officePin.lat, lng: officePin.lng } : centerOverride ?? null} />
        <PolylineAndGeofenceLayer
          routePath={routePath}
          playbackIndex={playbackIndex}
          geofences={geofences}
        />

        {officePin && (
          <>
            <AdvancedMarker
              ref={officeMarkerRef}
              position={{ lat: officePin.lat, lng: officePin.lng }}
              onClick={() => setOfficeOpen((v) => !v)}
              title={officePin.title}
            >
              <Pin background="#0B1E3B" borderColor="#16A34A" glyphColor="#FFFFFF" scale={1.2} />
            </AdvancedMarker>
            {officeOpen && officeMarker && (
              <InfoWindow anchor={officeMarker} onCloseClick={() => setOfficeOpen(false)} maxWidth={260}>
                <div className="p-1 text-slate-900">
                  <p className="font-bold text-sm text-[#0B1E3B]">{officePin.title}</p>
                  <p className="text-xs text-slate-600 mt-1">{officePin.address}</p>
                </div>
              </InfoWindow>
            )}
          </>
        )}

        {pins.map((p) => (
          <VehicleMarkerItem
            key={p.vehicleId}
            pin={p}
            isSelected={activeInfoId === p.vehicleId}
            onSelect={(clicked) => {
              setActiveInfoId(clicked.vehicleId);
              onSelectVehicle?.(clicked.vehicleId);
            }}
          />
        ))}

        {playbackPt && (
          <AdvancedMarker
            position={{ lat: playbackPt.latitude, lng: playbackPt.longitude }}
            title={`Playback ${new Date(playbackPt.recordedAt).toLocaleTimeString('en-IN')}`}
          >
            <Pin background="#0B1E3B" borderColor="#FFFFFF" glyphColor="#86EFAC" scale={1.3} />
          </AdvancedMarker>
        )}
      </GoogleMap>
    </div>
  );
};
