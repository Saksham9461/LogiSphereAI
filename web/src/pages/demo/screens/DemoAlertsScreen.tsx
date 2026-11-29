// ==============================================================================
// LogiSphere AI Demo — Emergency SOS & Incident Command Screen
// 100% Symmetrical with AlertsView.tsx in UI, SOS banner, trigger modal, and tables
// ==============================================================================

import React, { useState, useMemo } from 'react';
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
import { MOCK_ALERTS } from '../data/alerts.mock';
import { MOCK_VEHICLES } from '../data/vehicles.mock';
import type { EmergencyAlert } from '../../../types';
import { notificationStore } from '../../../stores/notificationStore';

type AlertFilter = 'ALL' | 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';

const STATUS_FILTERS: { key: AlertFilter; label: string }[] = [
  { key: 'ALL', label: 'All Alerts' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { key: 'RESOLVED', label: 'Resolved' },
];

export const DemoAlertsScreen: React.FC = () => {
  const [alerts, setAlerts] = useState<EmergencyAlert[]>(() => [...MOCK_ALERTS]);
  const [statusFilter, setStatusFilter] = useState<AlertFilter>('ALL');

  // Map Inspection Modal
  const [mapAlert, setMapAlert] = useState<EmergencyAlert | null>(null);

  // Trigger SOS Modal
  const [showSosModal, setShowSosModal] = useState(false);
  const [sosMessage, setSosMessage] = useState('Vehicle breakdown or urgent distress signal.');

  // Resolve Modal
  const [resolveAlertId, setResolveAlertId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const handleAcknowledge = (id: string) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, status: 'ACKNOWLEDGED', acknowledgedByName: 'Demo Dispatcher', acknowledgedAt: new Date().toISOString() }
          : a
      )
    );
  };

  const handleResolveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveAlertId) return;
    const trimmedNote = resolutionNote.trim();
    if (!trimmedNote) return;

    setAlerts((prev) =>
      prev.map((a) =>
        a.id === resolveAlertId
          ? {
              ...a,
              status: 'RESOLVED',
              resolvedByName: 'Demo Dispatcher',
              resolvedAt: new Date().toISOString(),
              resolutionNote: trimmedNote,
            }
          : a
      )
    );
    setResolveAlertId(null);
    setResolutionNote('');
  };

  const handleTriggerSos = (e: React.FormEvent) => {
    e.preventDefault();
    const newAlert: EmergencyAlert = {
      id: `alert-demo-${Date.now()}`,
      driverId: 'drv-raj',
      driverName: 'Raj Patel',
      tripId: 'trip-001',
      vehicleId: 'veh-truck-11',
      latitude: 22.3072,
      longitude: 73.1812,
      locationStatus: 'PRECISE',
      message: sosMessage.trim(),
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setAlerts((prev) => [newAlert, ...prev]);
    setShowSosModal(false);
    setSosMessage('Vehicle breakdown or urgent distress signal.');

    notificationStore.pushNotification({
      type: 'ALERT',
      title: 'Emergency SOS Broadcast',
      message: newAlert.message,
      driverName: 'Raj Patel (TRUCK-11)',
      routeTarget: 'alerts',
    });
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
      const v = MOCK_VEHICLES.find(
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
            <Radio size={14} className="animate-pulse" />
            <span>SOS Stream Active</span>
          </div>

          <div className="alerts-action-buttons">
            <button
              type="button"
              onClick={() => setAlerts([...MOCK_ALERTS])}
              className="btn-secondary alerts-btn"
            >
              <RefreshCw size={14} />
              <span>Reset Demo Data</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSosModal(true)}
              className="btn-danger alerts-btn alerts-trigger-btn"
            >
              <AlertTriangle size={16} />
              <span>Trigger SOS</span>
            </button>
          </div>
        </div>
      </div>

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
      {filteredAlerts.length > 0 ? (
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

                  {isActive && (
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

                  {!isResolved && (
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
                <button type="button" onClick={() => setShowSosModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-danger">
                  Broadcast SOS Now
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

      {/* Resolve Alert Modal */}
      {resolveAlertId && (
        <div className="modal-overlay">
          <div className="modal-container">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                Resolve Emergency Distress Incident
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
                  Incident Resolution Note / Action Taken *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Roadside mobile repair unit dispatched and tyre replaced. Driver verified safe."
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setResolveAlertId(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary" style={{ background: '#10B981' }}>
                  Resolve Incident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
