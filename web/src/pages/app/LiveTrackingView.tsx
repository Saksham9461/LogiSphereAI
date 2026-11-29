// ==============================================================================
// LogiSphere AI — Live GIS Telematics & Tracking View
// Real-time WebSocket telematics stream backed by /api/tracking/live & /ws/tracking
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  Truck,
  Navigation,
  RefreshCw,
  Radio,
  Search,
  SearchX,
  X,
  Gauge,
  Compass,
  User,
  Clock,
  Activity,
} from 'lucide-react';
import { trackingService } from '../../services/trackingService';
import type { LiveVehicle } from '../../types';
import { Loader, FullScreenLoader } from '../../components/Loader';

const COMPASS_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function formatHeading(heading: number | null | undefined): string {
  if (heading === null || heading === undefined || Number.isNaN(Number(heading))) {
    return '—';
  }
  const normalized = ((Number(heading) % 360) + 360) % 360;
  const dir = COMPASS_DIRECTIONS[Math.round(normalized / 45) % 8];
  return `${Math.round(normalized)}° (${dir})`;
}

function formatLastUpdate(lastUpdated: string | null | undefined): string {
  if (!lastUpdated) return 'No timestamp';
  const date = new Date(lastUpdated);
  if (Number.isNaN(date.getTime())) return 'No timestamp';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (diffSec < 10) return `Just now (${timeStr})`;
  if (diffSec < 60) return `${diffSec}s ago (${timeStr})`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago (${timeStr})`;
  return timeStr;
}

export const LiveTrackingView: React.FC = () => {
  const [vehicles, setVehicles] = useState<LiveVehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const fetchTelemetry = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await trackingService.getLiveLocations();
      setVehicles(data);
      if (data.length > 0 && !selectedVehicleId) {
        setSelectedVehicleId(data[0].vehicleID);
      }
    } catch (err: any) {
      console.error('Failed to load live tracking telemetry', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load tracking data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTelemetry();

    // Connect to Live Telemetry WebSocket
    const cleanupWs = trackingService.connectTrackingWs({
      onConnected: () => setWsConnected(true),
      onDisconnected: () => setWsConnected(false),
      onLocationUpdate: (update) => {
        setVehicles((prev) => {
          const index = prev.findIndex((v) => v.vehicleID === update.vehicleID);
          if (index !== -1) {
            const next = [...prev];
            next[index] = {
              ...next[index],
              latitude: update.latitude ?? next[index].latitude,
              longitude: update.longitude ?? next[index].longitude,
              speed: update.speed ?? next[index].speed,
              heading: update.heading ?? next[index].heading,
              accuracy: update.accuracy ?? next[index].accuracy,
              isLive: true,
              freshness: 'LIVE',
              lastUpdated: new Date().toISOString(),
            };
            return next;
          }
          return prev;
        });
      },
    });

    return () => {
      if (cleanupWs) cleanupWs();
    };
  }, []);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) =>
      [
        v.vehicleName,
        v.vehicleID,
        v.registrationNumber,
        v.driverName,
        v.tripID,
        v.source,
        v.destination,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }, [vehicles, searchQuery]);

  const selectedVehicle =
    filteredVehicles.find((v) => v.vehicleID === selectedVehicleId) ||
    filteredVehicles[0] ||
    vehicles.find((v) => v.vehicleID === selectedVehicleId) ||
    vehicles[0];

  const getFreshnessBadge = (freshness: string) => {
    switch (freshness) {
      case 'LIVE':
        return <span className="badge badge-success">LIVE GPS</span>;
      case 'UPDATING':
        return <span className="badge badge-info">UPDATING</span>;
      case 'STALE':
        return <span className="badge badge-warning">STALE</span>;
      default:
        return <span className="badge badge-neutral">NO SIGNAL</span>;
    }
  };

  return (
    <div>
      {/* Full-Screen Loader matching App/ while data is loading */}
      <FullScreenLoader
        show={loading}
        text="Loading Live Fleet Telematics..."
        subtext="Connecting to real-time GPS coordinate telemetry stream..."
      />

      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            Tracking
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            High-frequency GPS coordinate streams, speed telemetry, and dispatch corridor status.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {/* WebSocket Live Stream Indicator */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: wsConnected ? '#D1FAE5' : '#F3F4F6',
              color: wsConnected ? '#065F46' : '#6B7280',
              padding: '0.35rem 0.75rem',
              borderRadius: 999,
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            <Radio size={14} className={wsConnected ? 'animate-pulse' : ''} />
            <span>{wsConnected ? 'Telemetry Connected' : 'Connecting Stream...'}</span>
          </div>

          <button
            type="button"
            onClick={fetchTelemetry}
            className="btn-secondary"
            disabled={loading}
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', padding: '0.75rem 1rem', borderRadius: 8, color: '#991B1B', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      {/* Main Split Telematics Canvas */}
      {loading && vehicles.length === 0 ? (
        <div className="app-card" style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
          <Loader
            inline
            size="large"
            text="Initializing Live GIS Telematics..."
            subtext="Establishing secure WebSocket feed with active vehicle transponders"
          />
        </div>
      ) : (
      <div className="tracking-two-col-grid" style={{ gap: '1.5rem', alignItems: 'start' }}>
        {/* Left Column: Active Vehicle Stream List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280', letterSpacing: '0.04em' }}>
              En Route Vehicles ({filteredVehicles.length}{searchQuery.trim() ? ` / ${vehicles.length}` : ''})
            </div>
          </div>

          {/* Vehicle Search */}
          <div style={{ position: 'relative' }}>
            <Search size={15} color="#9CA3AF" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vehicle, plate, driver, or route..."
              aria-label="Search tracked vehicles"
              style={{
                width: '100%',
                padding: '0.55rem 2.1rem 0.55rem 2.15rem',
                borderRadius: 8,
                border: '1px solid #D1D5DB',
                background: '#FFFFFF',
                fontSize: '0.85rem',
                color: '#111827',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear vehicle search"
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  padding: 4,
                  cursor: 'pointer',
                  color: '#6B7280',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {filteredVehicles.length > 0 ? (
            filteredVehicles.map((v) => {
              const isSelected = v.vehicleID === selectedVehicle?.vehicleID;
              return (
                <div
                  key={v.vehicleID || v.tripID}
                  onClick={() => setSelectedVehicleId(v.vehicleID)}
                  style={{
                    background: '#FFFFFF',
                    border: `1.5px solid ${isSelected ? '#F59E0B' : '#E5E7EB'}`,
                    borderRadius: 10,
                    padding: '1rem',
                    cursor: 'pointer',
                    boxShadow: isSelected ? '0 4px 6px -1px rgba(245, 158, 11, 0.15)' : '0 1px 2px rgba(0,0,0,0.03)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem', gap: '0.5rem' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#111827' }}>
                      {v.vehicleName || `Vehicle ${v.vehicleID}`}
                    </div>
                    {getFreshnessBadge(v.freshness)}
                  </div>

                  <div style={{ fontSize: '0.75rem', color: '#6B7280', marginBottom: '0.5rem' }}>
                    Driver: <strong>{v.driverName || 'Assigned'}</strong> • Plate: <span className="ops-mono">{v.registrationNumber || '—'}</span>
                  </div>

                  <div style={{ background: '#F9FAFB', padding: '0.5rem 0.65rem', borderRadius: 6, fontSize: '0.75rem', display: 'flex', justifyContent: 'space-between', color: '#374151' }}>
                    <span>Speed: <strong>{Math.round(v.speed || 0)} km/h</strong></span>
                    <span className="ops-mono">
                      {v.latitude ? `${v.latitude.toFixed(4)}, ${v.longitude?.toFixed(4)}` : 'Signal searching...'}
                    </span>
                  </div>
                </div>
              );
            })
          ) : vehicles.length > 0 ? (
            <div className="app-card" style={{ textAlign: 'center', padding: '2rem 1rem', color: '#6B7280', fontSize: '0.85rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
              <SearchX size={28} color="#9CA3AF" />
              <div style={{ fontWeight: 700, color: '#374151' }}>No matching vehicles</div>
              <div>No active vehicles match &ldquo;{searchQuery}&rdquo;.</div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSearchQuery('')}
                style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem', marginTop: '0.25rem' }}
              >
                Clear Search
              </button>
            </div>
          ) : (
            <div className="app-card" style={{ textAlign: 'center', padding: '2rem 1rem', color: '#6B7280', fontSize: '0.85rem' }}>
              No commercial vehicles currently broadcasting live telematics telemetry.
            </div>
          )}
        </div>

        {/* Right Column: GIS Telematics Canvas & Metrics */}
        {selectedVehicle ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* GIS Simulated Vector Corridor Map */}
            <div className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div
                style={{
                  height: 380,
                  background: 'linear-gradient(180deg, #F8FAFC 0%, #EDF2F7 100%)',
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  borderBottom: '1px solid #E5E7EB',
                }}
              >
                {/* Simulated Geographic Grid Lines */}
                <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: 0.4 }}>
                  <defs>
                    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#CBD5E1" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid)" />
                  {/* Corridor Route Polyline */}
                  <path
                    d="M 60 300 Q 250 180 450 200 T 800 120"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="4"
                    strokeDasharray="6 4"
                  />
                </svg>

                {/* Live Vehicle Marker */}
                <div
                  style={{
                    position: 'absolute',
                    top: '48%',
                    left: '46%',
                    transform: 'translate(-50%, -50%)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    zIndex: 10,
                  }}
                >
                  <div
                    style={{
                      background: '#F59E0B',
                      color: '#FFFFFF',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 999,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      boxShadow: '0 4px 6px -1px rgba(0,0,0,0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      marginBottom: 6,
                    }}
                  >
                    <Truck size={14} />
                    <span>{selectedVehicle.vehicleName} ({Math.round(selectedVehicle.speed || 0)} km/h)</span>
                  </div>
                  <div
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: '#D97706',
                      border: '3px solid #FFFFFF',
                      boxShadow: '0 0 0 4px rgba(245, 158, 11, 0.4)',
                    }}
                  />
                </div>

                {/* Corridor Endpoint Pins */}
                <div style={{ position: 'absolute', bottom: 50, left: 50, display: 'flex', alignItems: 'center', gap: 6, background: '#FFFFFF', padding: '0.35rem 0.65rem', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.75rem', fontWeight: 600 }}>
                  <MapPin size={14} color="#10B981" />
                  <span>Origin: {selectedVehicle.source?.split(',')[0] || 'Origin'}</span>
                </div>

                <div style={{ position: 'absolute', top: 50, right: 60, display: 'flex', alignItems: 'center', gap: 6, background: '#FFFFFF', padding: '0.35rem 0.65rem', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: '0.75rem', fontWeight: 600 }}>
                  <Navigation size={14} color="#3B82F6" />
                  <span>Destination: {selectedVehicle.destination?.split(',')[0] || 'Destination'}</span>
                </div>
              </div>

              {/* Vehicle Telemetry Deck */}
              <div style={{ padding: '1.25rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '1rem', background: '#FFFFFF' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Gauge size={13} color="#3B82F6" />
                    <span>Speed</span>
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#111827', marginTop: 4 }}>
                    {Math.round(selectedVehicle.speed ?? 0)} <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#6B7280' }}>km/h</span>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Compass size={13} color="#F59E0B" />
                    <span>Heading</span>
                  </div>
                  <div className="ops-mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: '#111827', marginTop: 6 }}>
                    {formatHeading(selectedVehicle.heading)}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <User size={13} color="#6366F1" />
                    <span>Driver</span>
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#111827', marginTop: 6 }}>
                    {selectedVehicle.driverName || 'Assigned Driver'}
                  </div>
                  {selectedVehicle.registrationNumber && (
                    <div className="ops-mono" style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 2 }}>
                      {selectedVehicle.registrationNumber}
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Navigation size={13} color="#10B981" />
                    <span>Destination ETA</span>
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#111827', marginTop: 6 }}>
                    {selectedVehicle.eta || (selectedVehicle.destination ? `En route · ${selectedVehicle.destination.split(',')[0]}` : 'Calculating...')}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Clock size={13} color="#6B7280" />
                    <span>Last Update</span>
                  </div>
                  <div className="ops-mono" style={{ fontSize: '0.95rem', fontWeight: 700, color: '#111827', marginTop: 6 }}>
                    {formatLastUpdate(selectedVehicle.lastUpdated)}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Activity size={13} color="#059669" />
                    <span>Signal Freshness</span>
                  </div>
                  <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {getFreshnessBadge(selectedVehicle.freshness)}
                    {selectedVehicle.accuracy ? (
                      <span style={{ fontSize: '0.78rem', color: '#065F46', fontWeight: 600 }}>
                        ±{Math.round(selectedVehicle.accuracy)}m
                      </span>
                    ) : null}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700 }}>GPS Latitude</div>
                  <div className="ops-mono" style={{ fontSize: '1rem', fontWeight: 700, color: '#111827', marginTop: 6 }}>
                    {selectedVehicle.latitude !== null ? selectedVehicle.latitude.toFixed(6) : 'Signal Pending'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 700 }}>GPS Longitude</div>
                  <div className="ops-mono" style={{ fontSize: '1rem', fontWeight: 700, color: '#111827', marginTop: 6 }}>
                    {selectedVehicle.longitude !== null ? selectedVehicle.longitude.toFixed(6) : 'Signal Pending'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      )}
    </div>
  );
};
