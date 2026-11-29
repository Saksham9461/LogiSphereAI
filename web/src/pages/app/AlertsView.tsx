// ==============================================================================
// LogiSphere AI — Emergency SOS & Fleet Alerts View
// Real-time emergency incident monitoring, acknowledgement, and resolution
// Backed by /api/alerts, /api/sos, and /ws/alerts WebSocket stream
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  X,
  Radio,
  MapPin,
  Clock,
  Check,
  Truck,
  User,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import { alertService } from '../../services/alertService';
import { fleetService } from '../../services/fleetService';
import type { EmergencyAlert, Vehicle } from '../../types';
import { hasPermission, Permission } from '../../utils/rbac';
import { Loader, FullScreenLoader } from '../../components/Loader';
import { notificationStore } from '../../stores/notificationStore';

type AlertFilter = 'ALL' | 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';

const STATUS_FILTERS: { key: AlertFilter; label: string }[] = [
  { key: 'ALL', label: 'All Alerts' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { key: 'RESOLVED', label: 'Resolved' },
];

export const AlertsView: React.FC = () => {
  const { user } = useAuth();
  const canAcknowledge = hasPermission(user?.role, Permission.ALERTS_ACKNOWLEDGE);
  const canResolve = hasPermission(user?.role, Permission.ALERTS_RESOLVE);
  const canTriggerSos = hasPermission(user?.role, Permission.SOS_TRIGGER);

  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [statusFilter, setStatusFilter] = useState<AlertFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  // Map Inspection Modal
  const [mapAlert, setMapAlert] = useState<EmergencyAlert | null>(null);

  // Trigger SOS Modal
  const [showSosModal, setShowSosModal] = useState(false);
  const [sosMessage, setSosMessage] = useState('Vehicle breakdown or urgent distress signal.');
  const [sosSubmitting, setSosSubmitting] = useState(false);

  // Resolve Modal
  const [resolveAlertId, setResolveAlertId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolving, setResolving] = useState(false);

  const fetchAlerts = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const [data, vData] = await Promise.all([
        alertService.getAlerts({ forceRefresh }),
        fleetService.getVehicles({ forceRefresh }).catch(() => [] as Vehicle[]),
      ]);
      setAlerts(data);
      if (Array.isArray(vData)) setVehicles(vData);
    } catch (err: any) {
      console.error('Failed to load emergency alerts', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load fleet alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();

    // Subscribe to Live Alerts WebSocket
    const cleanupWs = alertService.connectAlertsWs({
      onConnected: () => setWsConnected(true),
      onDisconnected: () => setWsConnected(false),
      onAlertCreated: (newAlert) => {
        setAlerts((prev) => [newAlert, ...prev]);
      },
      onAlertAcknowledged: (ackAlert) => {
        setAlerts((prev) =>
          prev.map((a) => (a.id === ackAlert.id ? { ...a, status: 'ACKNOWLEDGED', acknowledgedByName: ackAlert.acknowledgedByName } : a))
        );
      },
      onAlertResolved: (resAlert) => {
        setAlerts((prev) =>
          prev.map((a) => (a.id === resAlert.id ? { ...a, status: 'RESOLVED', resolvedByName: resAlert.resolvedByName, resolutionNote: resAlert.resolutionNote } : a))
        );
      },
    });

    return () => {
      if (cleanupWs) cleanupWs();
    };
  }, []);

  const handleAcknowledge = async (id: string) => {
    try {
      await alertService.acknowledgeAlert(id);
      await fetchAlerts();
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to acknowledge alert');
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveAlertId) return;
    const trimmedNote = resolutionNote.trim();
    if (!trimmedNote) return;

    setResolving(true);
    try {
      await alertService.resolveAlert(resolveAlertId, trimmedNote);
      setResolveAlertId(null);
      setResolutionNote('');
      await fetchAlerts();
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to resolve alert');
    } finally {
      setResolving(false);
    }
  };

  const handleTriggerSos = async (e: React.FormEvent) => {
    e.preventDefault();
    setSosSubmitting(true);

    let lat = 37.7749;
    let lng = -122.4194;

    if (navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } catch {
        // Fallback default
      }
    }

    try {
      const res = await alertService.triggerSos({
        message: sosMessage.trim(),
        latitude: lat,
        longitude: lng,
      });
      setShowSosModal(false);
      setSosMessage('Vehicle breakdown or urgent distress signal.');
      await fetchAlerts();

      const createdAlert = res?.alert || res?.data || res;
      notificationStore.pushNotification({
        type: 'ALERT',
        title: 'Emergency Distress Signal Broadcast',
        message: createdAlert?.message || sosMessage.trim() || 'Vehicle breakdown or urgent distress signal.',
        driverName: createdAlert?.driverName || createdAlert?.driver_name || user?.name || 'Driver Distress Signal',
        vehiclePlate: createdAlert?.vehicleId || createdAlert?.vehicle_id || undefined,
        routeTarget: 'alerts',
        alertId: createdAlert?.id,
      });
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to broadcast emergency SOS');
    } finally {
      setSosSubmitting(false);
    }
  };

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE');
  const filteredAlerts = useMemo(
    () => (statusFilter === 'ALL' ? alerts : alerts.filter((a) => a.status === statusFilter)),
    [alerts, statusFilter]
  );

  const getVehicleRegistration = (al: EmergencyAlert) => {
    const explicit = (al as any).vehicleRegistration || (al as any).registrationNumber;
    if (explicit) return String(explicit);
    if (al.vehicleId) {
      const v = vehicles.find(
        (item) => String(item.vehicleID || item.id).toLowerCase() === String(al.vehicleId).toLowerCase()
      );
      if (v?.registrationNumber) return v.registrationNumber;
      if (v?.reg) return v.reg;
      if (v?.name) return v.name;
      return al.vehicleId;
    }
    return 'Unassigned';
  };

  return (
    <div>
      {/* Full-Screen Loader matching App/ while data is loading */}
      <FullScreenLoader
        show={loading || sosSubmitting}
        text={sosSubmitting ? 'Broadcasting Emergency SOS Signal...' : 'Loading Emergency SOS Incidents...'}
        subtext="Connecting to emergency response telematics stream..."
      />

      {/* Top Action Header */}
      <div className="alerts-header-bar">
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            Alerts
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            Live distress telemetry, dispatch acknowledgment, and incident resolution audit trail.
          </p>
        </div>

        <div className="alerts-header-actions">
          {/* WebSocket stream status */}
          <div className="alerts-stream-badge">
            <Radio size={14} className={wsConnected ? 'animate-pulse' : ''} />
            <span>{wsConnected ? 'SOS Stream Active' : 'Connecting...'}</span>
          </div>

          <div className="alerts-action-buttons">
            <button
              type="button"
              onClick={() => fetchAlerts(true)}
              className="btn-secondary alerts-btn"
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>

            {canTriggerSos && (
              <button
                type="button"
                onClick={() => setShowSosModal(true)}
                className="btn-danger alerts-btn alerts-trigger-btn"
              >
                <AlertTriangle size={16} />
                <span>Trigger SOS</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', padding: '0.75rem 1rem', borderRadius: 8, color: '#991B1B', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      {/* Active Incidents Banner */}
      {activeAlerts.length > 0 && (
        <div
          style={{
            background: '#FEF2F2',
            border: '1.5px solid #FCA5A5',
            borderRadius: 10,
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ background: '#FEE2E2', padding: '0.5rem', borderRadius: '50%' }}>
              <AlertTriangle size={24} color="#DC2626" className="animate-bounce" />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1rem', color: '#991B1B' }}>
                {activeAlerts.length} Active Emergency Distress Signal{activeAlerts.length === 1 ? '' : 's'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#B91C1C' }}>
                Driver distress signals require immediate dispatcher acknowledgment and coordinator outreach.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Segmented Status Filters */}
      <div
        style={{
          display: 'inline-flex',
          gap: '0.35rem',
          padding: '0.3rem',
          background: '#F3F4F6',
          borderRadius: 10,
          border: '1px solid #E5E7EB',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
        }}
      >
        {STATUS_FILTERS.map((tab) => {
          const isSelected = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: isSelected ? 700 : 600,
                background: isSelected ? '#F59E0B' : 'transparent',
                color: isSelected ? '#1A1200' : '#4B5563',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
              {tab.key === 'ACTIVE' && activeAlerts.length > 0 ? ` (${activeAlerts.length})` : ''}
            </button>
          );
        })}
      </div>

      {/* Emergency Cards List */}
      {loading && alerts.length === 0 ? (
        <div className="app-card" style={{ padding: '3.5rem 1rem', textAlign: 'center' }}>
          <Loader inline text="Loading emergency alerts..." color="#EF4444" size="medium" />
        </div>
      ) : filteredAlerts.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {filteredAlerts.map((al) => {
            const isActive = al.status === 'ACTIVE';
            const isAck = al.status === 'ACKNOWLEDGED';
            const isResolved = al.status === 'RESOLVED';
            const hasCoords = al.latitude !== null && al.longitude !== null;
            const vehicleReg = getVehicleRegistration(al);

            return (
              <div
                key={al.id}
                className="app-card"
                style={{
                  marginBottom: 0,
                  border: isActive ? '1px solid #FCA5A5' : '1px solid #E5E7EB',
                  borderLeft: isActive ? '4px solid #EF4444' : isAck ? '4px solid #F59E0B' : '4px solid #10B981',
                  background: isActive ? '#FFFBFB' : '#FFFFFF',
                }}
              >
                {/* Card Header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        background: isActive ? '#FEE2E2' : '#F3F4F6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <User size={18} color={isActive ? '#EF4444' : '#374151'} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: '1rem', color: '#111827' }}>
                          {al.driverName || 'Driver'}
                        </span>
                        <span className="ops-mono" style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                          #{al.id.slice(0, 8)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#4B5563', marginTop: 2 }}>
                        <Truck size={13} color="#6B7280" />
                        <span className="ops-mono" style={{ fontWeight: 600 }}>{vehicleReg}</span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`badge ${isActive ? 'badge-danger' : isAck ? 'badge-warning' : 'badge-success'}`}
                    style={
                      isActive
                        ? { display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#FEE2E2', color: '#DC2626', border: '1px solid #FCA5A5' }
                        : { display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }
                    }
                  >
                    {isActive && (
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: '#EF4444',
                          display: 'inline-block',
                        }}
                      />
                    )}
                    {al.status}
                  </span>
                </div>

                {/* Metadata Row: Timestamp & Coordinates */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#4B5563', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Clock size={14} color="#6B7280" />
                    <span className="ops-mono">{new Date(al.createdAt).toLocaleString()}</span>
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <MapPin size={14} color={hasCoords ? '#EF4444' : '#9CA3AF'} />
                    <span className="ops-mono">
                      {hasCoords ? `${al.latitude!.toFixed(5)}, ${al.longitude!.toFixed(5)}` : 'Coordinates Unavailable'}
                    </span>
                  </div>
                </div>

                {/* Distress Message */}
                <div
                  style={{
                    background: '#FFF7ED',
                    borderLeft: '3px solid #F97316',
                    padding: '0.6rem 0.85rem',
                    borderRadius: 6,
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    color: '#9A3412',
                    marginBottom: '0.75rem',
                  }}
                >
                  {al.message}
                </div>

                {/* Resolution Note */}
                {al.resolutionNote && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      background: '#ECFDF5',
                      color: '#047857',
                      padding: '0.5rem 0.75rem',
                      borderRadius: 6,
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      marginBottom: '0.75rem',
                    }}
                  >
                    <ShieldCheck size={15} />
                    <span>Resolution: {al.resolutionNote}</span>
                  </div>
                )}

                {/* Card Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', paddingTop: '0.5rem', borderTop: '1px solid #F3F4F6' }}>
                  {hasCoords ? (
                    <button
                      type="button"
                      onClick={() => setMapAlert(al)}
                      className="btn-secondary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', background: '#1F2937', color: '#FFFFFF', borderColor: '#1F2937' }}
                    >
                      <MapPin size={14} />
                      <span>View on Map</span>
                    </button>
                  ) : (
                    <span className="btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', opacity: 0.55, cursor: 'not-allowed' }}>
                      <MapPin size={14} />
                      <span>No GPS</span>
                    </span>
                  )}

                  {isActive && canAcknowledge && (
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(al.id)}
                      className="btn-secondary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', color: '#B45309', borderColor: '#FCD34D', background: '#FEF3C7' }}
                    >
                      <Clock size={14} />
                      <span>Acknowledge</span>
                    </button>
                  )}

                  {!isResolved && canResolve && (
                    <button
                      type="button"
                      onClick={() => {
                        setResolveAlertId(al.id);
                        setResolutionNote('');
                      }}
                      className="btn-primary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', background: '#10B981', borderColor: '#10B981' }}
                    >
                      <Check size={14} />
                      <span>Resolve</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="app-card" style={{ textAlign: 'center', padding: '3rem 1rem', color: '#6B7280' }}>
          {statusFilter === 'ALL'
            ? 'Zero emergency incidents active. All clear.'
            : `No alerts found with status "${statusFilter}".`}
        </div>
      )}

      {/* Trigger SOS Modal */}
      {showSosModal && (
        <div className="modal-overlay">
          <div className="modal-container">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertTriangle size={20} color="#DC2626" />
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#991B1B', margin: 0 }}>
                  Broadcast Emergency SOS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#4B5563', margin: '0 0 1rem 0' }}>
              Broadcasting an emergency SOS immediately alerts all active dispatchers, operations managers, and safety officers with your current device GPS coordinates.
            </p>

            <form onSubmit={handleTriggerSos} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Emergency Distress Explanation *
                </label>
                <textarea
                  required
                  rows={3}
                  value={sosMessage}
                  onChange={(e) => setSosMessage(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowSosModal(false)} className="btn-secondary" disabled={sosSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="btn-danger" disabled={sosSubmitting}>
                  {sosSubmitting ? 'Broadcasting...' : 'Broadcast SOS Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Map Inspection Modal */}
      {mapAlert && mapAlert.latitude !== null && mapAlert.longitude !== null && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                  Emergency Location Inspection
                </h2>
                <p style={{ fontSize: '0.8rem', color: '#6B7280', margin: '0.2rem 0 0 0' }}>
                  {mapAlert.driverName} • {getVehicleRegistration(mapAlert)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMapAlert(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid #E5E7EB', marginBottom: '1rem', height: 280 }}>
              <iframe
                title="Emergency Location Map"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${mapAlert.longitude - 0.015}%2C${mapAlert.latitude - 0.015}%2C${mapAlert.longitude + 0.015}%2C${mapAlert.latitude + 0.015}&layer=mapnik&marker=${mapAlert.latitude}%2C${mapAlert.longitude}`}
              />
            </div>

            <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 8, padding: '0.75rem 1rem', fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6B7280', fontWeight: 600 }}>Exact Coordinates:</span>
                <span className="ops-mono" style={{ fontWeight: 700, color: '#111827' }}>
                  {mapAlert.latitude.toFixed(6)}, {mapAlert.longitude.toFixed(6)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#6B7280', fontWeight: 600 }}>Capture Timestamp:</span>
                <span className="ops-mono" style={{ color: '#111827' }}>
                  {new Date(mapAlert.createdAt).toLocaleString()}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <a
                href={`https://www.google.com/maps?q=${mapAlert.latitude},${mapAlert.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={14} />
                <span>Open in Google Maps</span>
              </a>
              <button type="button" onClick={() => setMapAlert(null)} className="btn-primary">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Incident Modal */}
      {resolveAlertId && (
        <div className="modal-overlay">
          <div className="modal-container">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                Resolve Emergency Incident
              </h2>
              <button
                type="button"
                onClick={() => setResolveAlertId(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Resolution Notes & Remediation Summary *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Assistance dispatched; roadside mechanic resolved flat tire. Vehicle back on transit corridor."
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setResolveAlertId(null)} className="btn-secondary" disabled={resolving}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={resolving}>
                  {resolving ? 'Resolving...' : 'Confirm Incident Resolution'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
