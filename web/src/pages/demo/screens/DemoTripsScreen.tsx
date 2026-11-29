// ==============================================================================
// LogiSphere AI Demo — Trip Dispatcher Screen
// 100% Symmetrical with TripsView.tsx in UI, AI delay modal, and dispatch tables
// ==============================================================================

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  X,
  XCircle,
  CheckCircle2,
  CloudSun,
  Sparkles,
  ChevronRight,
  MapPin,
  Calendar,
} from 'lucide-react';
import { MOCK_TRIPS } from '../data/trips.mock';
import { MOCK_VEHICLES } from '../data/vehicles.mock';
import { MOCK_DRIVERS } from '../data/drivers.mock';
import type { Trip } from '../../../types';
import {
  searchLocations,
  getPlaceDetails,
  resolveCoords,
  estimateRoadDistanceKm,
  geocodeAddressFallback,
  type LocationSuggestion,
} from '../../../services/locationData';
import { SegmentedControl, StatusBadge, Modal } from '../../../components/common';

const PENDING_STATUSES = new Set(['PENDING_APPROVAL']);
const ACTIVE_STATUSES = new Set([
  'IN_TRANSIT',
  'PICKED_UP',
  'ARRIVED_AT_PICKUP',
  'STARTED',
  'ACCEPTED',
  'GOING_TO_PICKUP',
  'ARRIVED_AT_DROP',
  'ASSIGNED',
  'DISPATCHED',
]);
const COMPLETED_STATUSES = new Set(['DELIVERED', 'COMPLETED', 'CANCELLED', 'REJECTED']);
const CANCELABLE_ACTIVE_STATUSES = new Set([
  'ACCEPTED',
  'ASSIGNED',
  'GOING_TO_PICKUP',
  'ARRIVED_AT_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'ARRIVED_AT_DROP',
]);

const MOBILE_STATUS_LABELS: Record<string, string> = {
  PICKED_UP: 'Cargo Picked Up',
  COMPLETED: 'Delivered',
};

function formatDisplayTripId(id: string): string {
  if (!id) return '#TRP-1000';
  const str = String(id).trim();

  if (/^#?(trp|trip)-?\d{3,6}$/i.test(str)) {
    const digits = str.match(/\d{3,6}$/)?.[0] || '1000';
    return `#TRP-${digits}`;
  }

  const parts = str.split('-');
  const lastPart = parts[parts.length - 1] || str;
  const hexNum = parseInt(lastPart.slice(-4), 16);
  if (!isNaN(hexNum) && hexNum > 0) {
    const numCode = 1000 + (hexNum % 8999);
    return `#TRP-${numCode}`;
  }

  return `#TRP-${lastPart.slice(0, 5).toUpperCase()}`;
}

export const DemoTripsScreen: React.FC = () => {
  const [trips, setTrips] = useState<Trip[]>(() => [...MOCK_TRIPS]);
  const [vehicles] = useState(() => [...MOCK_VEHICLES]);
  const [drivers] = useState(() => [...MOCK_DRIVERS]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const availableVehicles = useMemo(() => {
    return vehicles.filter((v) => String(v.status || 'AVAILABLE').trim().toUpperCase() === 'AVAILABLE');
  }, [vehicles]);

  const availableDrivers = useMemo(() => {
    return drivers.filter((d) => String(d.status || 'AVAILABLE').trim().toUpperCase() === 'AVAILABLE');
  }, [drivers]);

  // Dispatch Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [source, setSource] = useState('');
  const [destination, setDestination] = useState('');
  const [sourceLocation, setSourceLocation] = useState<LocationSuggestion | null>(null);
  const [destLocation, setDestLocation] = useState<LocationSuggestion | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.vehicleID || vehicles[0]?.id || '');
  const [selectedDriverId, setSelectedDriverId] = useState(drivers[0]?.driverID || drivers[0]?.id || '');
  const [cargoWeight, setCargoWeight] = useState('1500');
  const [dispatchDate, setDispatchDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [plannedDistance, setPlannedDistance] = useState('0');

  const resetCreateForm = () => {
    setSource('');
    setDestination('');
    setSourceLocation(null);
    setDestLocation(null);
    setSourceSuggestions([]);
    setDestSuggestions([]);
    setShowSourceSuggestions(false);
    setShowDestSuggestions(false);
    setSourceSearching(false);
    setDestSearching(false);
    setCargoWeight('1500');
    setDispatchDate(new Date().toISOString().split('T')[0]);
    setPlannedDistance('0');
    setFormError(null);
    if (vehicles.length > 0) {
      setSelectedVehicleId(vehicles[0].vehicleID || vehicles[0].id);
    }
    if (drivers.length > 0) {
      setSelectedDriverId(drivers[0].driverID || drivers[0].id);
    }
  };

  const handleOpenCreateModal = () => {
    resetCreateForm();
    setShowCreateModal(true);
  };

  const handleCloseCreateModal = () => {
    setShowCreateModal(false);
    resetCreateForm();
  };

  // Autocomplete Suggestions with real Google Places
  const [showSourceSuggestions, setShowSourceSuggestions] = useState(false);
  const [showDestSuggestions, setShowDestSuggestions] = useState(false);
  const [sourceSuggestions, setSourceSuggestions] = useState<LocationSuggestion[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<LocationSuggestion[]>([]);
  const [sourceSearching, setSourceSearching] = useState(false);
  const [destSearching, setDestSearching] = useState(false);

  const sourceContainerRef = useRef<HTMLDivElement>(null);
  const destContainerRef = useRef<HTMLDivElement>(null);

  // Debounced search for Source
  useEffect(() => {
    const q = source.trim();
    if (!q || q.length < 2) {
      setSourceSuggestions([]);
      setSourceSearching(false);
      return;
    }
    let isCancelled = false;
    setSourceSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchLocations(q);
        if (!isCancelled) {
          setSourceSuggestions(results);
        }
      } catch {
        if (!isCancelled) {
          setSourceSuggestions([]);
        }
      } finally {
        if (!isCancelled) {
          setSourceSearching(false);
        }
      }
    }, 200);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      setSourceSearching(false);
    };
  }, [source]);

  // Debounced search for Destination
  useEffect(() => {
    const q = destination.trim();
    if (!q || q.length < 2) {
      setDestSuggestions([]);
      setDestSearching(false);
      return;
    }
    let isCancelled = false;
    setDestSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchLocations(q);
        if (!isCancelled) {
          setDestSuggestions(results);
        }
      } catch {
        if (!isCancelled) {
          setDestSuggestions([]);
        }
      } finally {
        if (!isCancelled) {
          setDestSearching(false);
        }
      }
    }, 200);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      setDestSearching(false);
    };
  }, [destination]);

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sourceContainerRef.current && !sourceContainerRef.current.contains(event.target as Node)) {
        setShowSourceSuggestions(false);
      }
      if (destContainerRef.current && !destContainerRef.current.contains(event.target as Node)) {
        setShowDestSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Auto-calculate average planned distance whenever source and destination are set
  useEffect(() => {
    const q1 = source.trim();
    const q2 = destination.trim();
    if (!q1 || !q2) {
      setPlannedDistance('0');
      return;
    }

    const start = resolveCoords(sourceLocation, q1);
    const end = resolveCoords(destLocation, q2);

    if (start && end) {
      const roadKm = estimateRoadDistanceKm(start.lat, start.lng, end.lat, end.lng);
      setPlannedDistance(String(roadKm));
    } else {
      let cancelled = false;
      const geocodeAndCalc = async () => {
        try {
          const [c1, c2] = await Promise.all([
            start ? Promise.resolve(start) : geocodeAddressFallback(q1),
            end ? Promise.resolve(end) : geocodeAddressFallback(q2),
          ]);
          if (!cancelled && c1 && c2) {
            const roadKm = estimateRoadDistanceKm(c1.lat, c1.lng, c2.lat, c2.lng);
            setPlannedDistance(String(roadKm));
          }
        } catch {
          // ignore
        }
      };
      geocodeAndCalc();
      return () => {
        cancelled = true;
      };
    }
  }, [source, destination, sourceLocation, destLocation]);

  // AI Insights Modal
  const [insightTrip, setInsightTrip] = useState<Trip | null>(null);
  const [delayInsight, setDelayInsight] = useState<any | null>(null);
  const [weatherInsight, setWeatherInsight] = useState<any | null>(null);
  const [cancelModalTrip, setCancelModalTrip] = useState<Trip | null>(null);
  const [cancelOdometer, setCancelOdometer] = useState('0');

  // Prevent background scrolling when any modal is open
  useEffect(() => {
    const isAnyModalOpen = showCreateModal || !!insightTrip;
    if (isAnyModalOpen) {
      document.documentElement.classList.add('modal-open');
      document.body.classList.add('modal-open');
    } else {
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
    }

    return () => {
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
    };
  }, [showCreateModal, insightTrip]);

  const handleCreateTrip = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!source.trim() || !destination.trim()) {
      setFormError('Both origin and destination locations are required');
      return;
    }
    const v = vehicles.find((item) => (item.vehicleID || item.id) === selectedVehicleId);
    const d = drivers.find((item) => (item.driverID || item.id) === selectedDriverId);

    const maxCapacity = Number(
      v?.payloadCapacity ??
      (v as any)?.maxLoadCapacity ??
      (v as any)?.capacity ??
      Infinity
    );

    const enteredWeight = Number(cargoWeight);
    if (isNaN(enteredWeight) || enteredWeight <= 0) {
      setFormError('Cargo weight must be a valid positive number');
      return;
    }

    if (enteredWeight > maxCapacity) {
      setFormError(
        `Cargo weight (${enteredWeight} kg) exceeds vehicle's maximum capacity of ${maxCapacity} kg`
      );
      return;
    }

    const newTrip: Trip = {
      id: `trip-demo-${Date.now()}`,
      tripID: `TRIP-${Math.floor(1000 + Math.random() * 9000)}`,
      vehicleID: selectedVehicleId,
      vehicleName: v?.name || selectedVehicleId,
      driverID: selectedDriverId,
      driverName: d?.name || selectedDriverId,
      source: source.trim(),
      destination: destination.trim(),
      cargoWeight: enteredWeight,
      dispatchDate: dispatchDate.trim() || new Date().toISOString().split('T')[0],
      date: dispatchDate.trim() || new Date().toISOString().split('T')[0],
      plannedDistance: Number(plannedDistance) || 0,
      status: 'ACCEPTED',
      distanceKm: Number(plannedDistance) || Math.floor(Math.random() * 450) + 50,
      progressPercent: 0,
      createdAt: new Date().toISOString(),
    };

    setTrips((prev) => [newTrip, ...prev]);
    handleCloseCreateModal();
  };

  const handleStatusChange = (tripId: string, newStatus: string) => {
    setTrips((prev) =>
      prev.map((t) =>
        t.id === tripId
          ? {
              ...t,
              status: newStatus,
              progressPercent:
                newStatus === 'DELIVERED'
                  ? 100
                  : newStatus === 'IN_TRANSIT'
                  ? Math.max(t.progressPercent || 0, 45)
                  : t.progressPercent,
            }
          : t
      )
    );
  };

  const openAiInsights = (trip: Trip) => {
    setInsightTrip(trip);
    setDelayInsight({
      confidenceScore: 92,
      riskLevel: 'LOW',
      factors: [
        { title: 'Highway NH-48 Corridor Flow', status: 'Optimal', impact: 'Nominal traffic speeds (65-75 km/h)' },
        { title: 'Toll Plaza Clearance', status: 'Clear', impact: 'Fastag automated lane transit without queues' },
        { title: 'Vehicle Telematics Status', status: 'Nominal', impact: 'Engine and tyre sensors reporting 98% nominal health' },
      ],
      recommendation: 'Corridor trajectory is optimal. Maintain current highway cruise speed to achieve arrival on schedule.',
    });
    setWeatherInsight({
      temperature: 31,
      condition: 'Sunny / Clear Skies',
      visibilityKm: 10,
      windSpeedKmph: 12,
      precipitationProb: 0,
      impactStatement: 'Favorable road and atmospheric conditions. Zero visibility or hydroplaning hazards detected.',
    });
  };

  const tabCounts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let completed = 0;
    for (const t of trips) {
      const st = String(t.status || '').toUpperCase().trim();
      if (PENDING_STATUSES.has(st)) pending++;
      else if (ACTIVE_STATUSES.has(st)) active++;
      else if (COMPLETED_STATUSES.has(st)) completed++;
    }
    return { all: trips.length, pending, active, completed };
  }, [trips]);

  const filteredTrips = useMemo(() => {
    const q = search.toLowerCase();
    return trips.filter((t) => {
      const rawId = t.tripID || t.tripid || t.id || '';
      const displayId = formatDisplayTripId(rawId);
      const matchSearch =
        !q ||
        rawId.toLowerCase().includes(q) ||
        displayId.toLowerCase().includes(q) ||
        (t.source || '').toLowerCase().includes(q) ||
        (t.destination || '').toLowerCase().includes(q) ||
        (t.vehicleName || t.vehicleID || '').toLowerCase().includes(q) ||
        (t.driverName || t.driverID || '').toLowerCase().includes(q);

      const st = String(t.status || '').toUpperCase().trim();
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'PENDING' && PENDING_STATUSES.has(st)) ||
        (statusFilter === 'ACTIVE' && ACTIVE_STATUSES.has(st)) ||
        (statusFilter === 'COMPLETED' && COMPLETED_STATUSES.has(st));

      return matchSearch && matchStatus;
    });
  }, [trips, search, statusFilter]);

  const getStatusBadge = (st: string) => {
    const key = String(st || '').toUpperCase().trim();
    return <StatusBadge status={st} label={MOBILE_STATUS_LABELS[key]} />;
  };

  return (
    <div>
      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            Trips
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            Active route dispatches, cargo manifests, and predictive delay intelligence.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={() => setTrips([...MOCK_TRIPS])}
            className="btn-secondary"
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
          >
            <RefreshCw size={14} />
            <span>Reset Demo Data</span>
          </button>

          <button type="button" onClick={handleOpenCreateModal} className="btn-primary">
            <Plus size={16} />
            <span>New Dispatch</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="app-card" style={{ padding: '0.85rem 1rem', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 0, width: '100%' }}>
            <Search size={16} color="#9CA3AF" style={{ position: 'absolute', left: 12, top: 11 }} />
            <input
              type="text"
              placeholder="Search by trip ID, origin, destination, vehicle, or driver..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem 0.5rem 2.25rem',
                borderRadius: 8,
                border: '1px solid #D1D5DB',
                fontSize: '0.875rem',
                outline: 'none',
              }}
            />
          </div>

          <SegmentedControl
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'ALL', label: 'All Trips', count: tabCounts.all },
              { value: 'PENDING', label: 'Pending Approval', count: tabCounts.pending },
              { value: 'ACTIVE', label: 'Active Trips', count: tabCounts.active },
              { value: 'COMPLETED', label: 'Completed', count: tabCounts.completed },
            ]}
          />
        </div>
      </div>

      {/* Dispatches Table */}
      <div className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="data-table-container" style={{ border: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Trip ID</th>
                <th>Corridor Route</th>
                <th>Assigned Vehicle</th>
                <th>Assigned Driver</th>
                <th>Payload</th>
                <th>Dispatch Date</th>
                <th>Status</th>
                <th>Progress</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTrips.length > 0 ? (
                filteredTrips.map((t) => (
                  <tr key={t.id}>
                    <td className="ops-mono" style={{ fontWeight: 700, color: '#B45309' }}>
                      {formatDisplayTripId(t.tripID || t.id)}
                    </td>
                    <td>
                      <div>
                        <div style={{ fontWeight: 700, color: '#111827', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>{t.source.split(',')[0]}</span>
                          <ChevronRight size={13} color="#9CA3AF" />
                          <span>{t.destination.split(',')[0]}</span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                          Distance: {t.distanceKm || 240} km
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#111827' }}>
                        {t.vehicleName || 'Freightliner Cascadia'}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#111827' }}>
                        {t.driverName || 'Raj Patel'}
                      </div>
                    </td>
                    <td>{t.cargoWeight ? `${Number(t.cargoWeight).toLocaleString()} kg` : 'Standard'}</td>
                    <td style={{ fontSize: '0.85rem', color: t.dispatchDate || t.date ? '#374151' : '#9CA3AF', fontWeight: t.dispatchDate || t.date ? 500 : 400 }}>
                      {t.dispatchDate || t.date || '-'}
                    </td>
                    <td>{getStatusBadge(t.status)}</td>
                    <td style={{ minWidth: 100 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ flex: 1, height: 6, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden' }}>
                          <div
                            style={{
                              height: '100%',
                              width: `${t.progressPercent || 0}%`,
                              background: t.status === 'DELIVERED' ? '#10B981' : '#F59E0B',
                              borderRadius: 999,
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#6B7280' }}>
                          {t.progressPercent || 0}%
                        </span>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', verticalAlign: 'middle' }}>
                      {(() => {
                        const statusKey = String(t.status ?? 'PENDING_APPROVAL').trim().toUpperCase();
                        return (
                          <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'stretch', minWidth: 132, maxWidth: '100%' }}>
                            {/* AI Delay Intelligence Pill Button */}
                            <button
                              type="button"
                              onClick={() => openAiInsights(t)}
                              className="btn-secondary"
                              style={{
                                width: '100%',
                                height: 'auto',
                                minHeight: 30,
                                padding: '0.3rem 0.55rem',
                                fontSize: '0.75rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4,
                                background: '#FFFBEB',
                                borderColor: '#FDE68A',
                                color: '#B45309',
                              }}
                              title="View AI Delay Predictions & Weather"
                            >
                              <Sparkles size={13} color="#F59E0B" />
                              <span>Delay AI</span>
                            </button>

                            {/* MANAGER CONTROLS FOR PENDING_APPROVAL */}
                            {statusKey === 'PENDING_APPROVAL' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(t.id, 'ACCEPTED')}
                                  className="btn-primary"
                                  style={{ padding: '0.3rem 0.6rem', height: 'auto', minHeight: 30, width: '100%', justifyContent: 'center', fontSize: '0.75rem', background: '#22C55E', color: '#FFFFFF' }}
                                >
                                  <CheckCircle2 size={13} />
                                  <span>Accept Trip</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(t.id, 'REJECTED')}
                                  className="btn-primary"
                                  style={{ padding: '0.3rem 0.6rem', height: 'auto', minHeight: 30, width: '100%', justifyContent: 'center', fontSize: '0.75rem', background: '#F43F5E', color: '#FFFFFF' }}
                                >
                                  <XCircle size={13} />
                                  <span>Reject</span>
                                </button>
                              </>
                            )}

                            {/* MANAGER CANCEL FOR ACTIVE TRIPS */}
                            {CANCELABLE_ACTIVE_STATUSES.has(statusKey) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelOdometer(String((t as any).startingOdometer ?? '0'));
                                  setCancelModalTrip(t);
                                }}
                                className="btn-secondary"
                                style={{ padding: '0.3rem 0.55rem', height: 'auto', minHeight: 30, width: '100%', justifyContent: 'center', fontSize: '0.75rem', color: '#F43F5E', borderColor: 'rgba(244, 63, 94, 0.35)' }}
                                title="Cancel Trip"
                              >
                                <X size={13} />
                                <span>Cancel Trip</span>
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#6B7280' }}>
                    No dispatches found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Dispatch Modal */}
      {showCreateModal && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseCreateModal();
            }
          }}
        >
          <div className="modal-container" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                Create Commercial Dispatch
              </h2>
              <button
                type="button"
                onClick={handleCloseCreateModal}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={20} />
              </button>
            </div>

            {formError && (
              <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', padding: '0.65rem 0.85rem', borderRadius: 8, color: '#991B1B', marginBottom: '1rem', fontSize: '0.8rem' }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateTrip} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Origin / Departure Point */}
              <div ref={sourceContainerRef} style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Origin / Departure Point *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    required
                    placeholder="Search pickup location..."
                    value={source}
                    onFocus={() => {
                      if (source.trim().length >= 2) setShowSourceSuggestions(true);
                    }}
                    onChange={(e) => {
                      setSource(e.target.value);
                      if (sourceLocation && e.target.value !== sourceLocation.address) {
                        setSourceLocation(null);
                      }
                      if (e.target.value.trim().length >= 2) setShowSourceSuggestions(true);
                    }}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', paddingLeft: '2rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                  />
                  <MapPin size={16} color="#B45309" style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  {sourceSearching && (
                    <span style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', fontSize: '0.72rem', color: '#9CA3AF' }}>
                      Searching...
                    </span>
                  )}
                </div>
                {showSourceSuggestions && sourceSuggestions.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 50,
                      background: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: 8,
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                      maxHeight: '190px',
                      overflowY: 'auto',
                      marginTop: 4,
                    }}
                  >
                    {sourceSuggestions.map((item, idx) => (
                      <div
                        key={item.placeId || `src-${idx}`}
                        onMouseDown={async () => {
                          setSource(item.address);
                          setShowSourceSuggestions(false);
                          setSourceSuggestions([]);
                          const details = await getPlaceDetails(item);
                          setSourceLocation(details);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          padding: '0.5rem 0.75rem',
                          cursor: 'pointer',
                          borderBottom: idx < sourceSuggestions.length - 1 ? '1px solid #F3F4F6' : 'none',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F9FAFB')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#FFFFFF')}
                      >
                        <MapPin size={14} color="#D97706" style={{ flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.825rem', fontWeight: 600, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.mainText || item.address.split(',')[0]}
                          </div>
                          <div style={{ fontSize: '0.725rem', color: '#6B7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.secondaryText || item.address}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Destination Delivery Hub */}
              <div ref={destContainerRef} style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Destination Delivery Hub *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    required
                    placeholder="Search drop location..."
                    value={destination}
                    onFocus={() => {
                      if (destination.trim().length >= 2) setShowDestSuggestions(true);
                    }}
                    onChange={(e) => {
                      setDestination(e.target.value);
                      if (destLocation && e.target.value !== destLocation.address) {
                        setDestLocation(null);
                      }
                      if (e.target.value.trim().length >= 2) setShowDestSuggestions(true);
                    }}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', paddingLeft: '2rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                  />
                  <MapPin size={16} color="#16A34A" style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  {destSearching && (
                    <span style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', fontSize: '0.72rem', color: '#9CA3AF' }}>
                      Searching...
                    </span>
                  )}
                </div>
                {showDestSuggestions && destSuggestions.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 50,
                      background: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: 8,
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                      maxHeight: '190px',
                      overflowY: 'auto',
                      marginTop: 4,
                    }}
                  >
                    {destSuggestions.map((item, idx) => (
                      <div
                        key={item.placeId || `dest-${idx}`}
                        onMouseDown={async () => {
                          setDestination(item.address);
                          setShowDestSuggestions(false);
                          setDestSuggestions([]);
                          const details = await getPlaceDetails(item);
                          setDestLocation(details);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          padding: '0.5rem 0.75rem',
                          cursor: 'pointer',
                          borderBottom: idx < destSuggestions.length - 1 ? '1px solid #F3F4F6' : 'none',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F9FAFB')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#FFFFFF')}
                      >
                        <MapPin size={14} color="#16A34A" style={{ flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.825rem', fontWeight: 600, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.mainText || item.address.split(',')[0]}
                          </div>
                          <div style={{ fontSize: '0.725rem', color: '#6B7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.secondaryText || item.address}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Select Commercial Vehicle & Assign Fleet Driver */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div style={{ minWidth: 0 }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Select Commercial Vehicle *
                  </label>
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', background: '#FFFFFF', textOverflow: 'ellipsis' }}
                  >
                    {availableVehicles.length === 0 ? (
                      <option value="">No available vehicles</option>
                    ) : (
                      availableVehicles.map((v) => {
                        const cap = Number(v.payloadCapacity ?? (v as any).maxLoadCapacity ?? (v as any).capacity ?? 0);
                        return (
                          <option key={v.vehicleID || v.id} value={v.vehicleID || v.id}>
                            {v.name} ({v.registrationNumber || v.reg}) {cap ? `• Max: ${cap.toLocaleString()} kg` : ''}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>

                <div style={{ minWidth: 0 }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Assign Fleet Driver *
                  </label>
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', background: '#FFFFFF', textOverflow: 'ellipsis' }}
                  >
                    {availableDrivers.length === 0 ? (
                      <option value="">No available drivers</option>
                    ) : (
                      availableDrivers.map((d) => (
                        <option key={d.driverID || d.id} value={d.driverID || d.id}>
                          {d.name} ({d.status})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* Cargo Manifest Weight & Dispatch Date */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', alignItems: 'end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Cargo Manifest Weight (kg) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={cargoWeight}
                    onChange={(e) => setCargoWeight(e.target.value)}
                    style={{ width: '100%', height: '38px', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Dispatch Date *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="date"
                      required
                      value={dispatchDate}
                      onChange={(e) => setDispatchDate(e.target.value)}
                      style={{ width: '100%', height: '38px', padding: '0.55rem 0.75rem', paddingLeft: '2rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', boxSizing: 'border-box' }}
                    />
                    <Calendar size={15} color="#6B7280" style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  </div>
                </div>
              </div>

              {/* Max Cargo Weight & Planned Distance Row (Below Cargo & Date) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', alignItems: 'end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Max Vehicle Cargo Weight (kg)
                  </label>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={(() => {
                      const v = vehicles.find((item) => (item.vehicleID || item.id) === selectedVehicleId);
                      const maxCap = Number(v?.payloadCapacity ?? (v as any)?.maxLoadCapacity ?? (v as any)?.capacity ?? 0);
                      return maxCap ? `${maxCap.toLocaleString()} kg` : 'Select vehicle';
                    })()}
                    style={{
                      width: '100%',
                      height: '38px',
                      padding: '0.55rem 0.75rem',
                      borderRadius: 8,
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      color: '#4B5563',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      boxSizing: 'border-box',
                      cursor: 'default',
                    }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151' }}>
                      Planned Distance (km)
                    </label>
                    {Number(plannedDistance) > 0 && (
                      <span style={{ fontSize: '0.72rem', color: '#16A34A', fontWeight: 500 }}>
                        ⚡ Auto-calculated
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={plannedDistance}
                    onChange={(e) => setPlannedDistance(e.target.value)}
                    placeholder="0"
                    style={{
                      width: '100%',
                      height: '38px',
                      padding: '0.55rem 0.75rem',
                      borderRadius: 8,
                      border: '1px solid #D1D5DB',
                      fontSize: '0.875rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', borderTop: '1px solid #F3F4F6', paddingTop: '1rem' }}>
                <button type="button" onClick={handleCloseCreateModal} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Dispatch Commercial Trip
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Delay & Weather Intelligence Modal */}
      {insightTrip && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setInsightTrip(null);
            }
          }}
        >
          <div className="modal-container" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ background: '#FEF3C7', padding: '0.4rem', borderRadius: 8 }}>
                  <Sparkles size={18} color="#B45309" />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                    AI Delay & Meteorological Insights
                  </h2>
                  <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>
                    Corridor {formatDisplayTripId(insightTrip.tripID || insightTrip.id)}: {insightTrip.source.split(',')[0]} ➔ {insightTrip.destination.split(',')[0]}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInsightTrip(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Delay Risk Score */}
              <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 8, padding: '0.85rem 1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#065F46', textTransform: 'uppercase' }}>
                    Predicted Corridor Transit Status
                  </span>
                  <span style={{ background: '#10B981', color: '#FFFFFF', padding: '0.15rem 0.5rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 800 }}>
                    92% Confidence
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '0.825rem', color: '#047857', lineHeight: 1.4 }}>
                  {delayInsight?.recommendation}
                </p>
              </div>

              {/* Weather Forecast */}
              {weatherInsight && (
                <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8, padding: '0.85rem 1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: '0.5rem', color: '#1E40AF', fontWeight: 700, fontSize: '0.85rem' }}>
                    <CloudSun size={16} />
                    <span>Destination Weather Conditions ({insightTrip.destination.split(',')[0]})</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', fontSize: '0.78rem', color: '#1E3A8A' }}>
                    <div>Temp: <strong>{weatherInsight.temperature}°C</strong></div>
                    <div>Condition: <strong>{weatherInsight.condition}</strong></div>
                    <div>Visibility: <strong>{weatherInsight.visibilityKm} km</strong></div>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#2563EB', marginTop: '0.4rem' }}>
                    {weatherInsight.impactStatement}
                  </div>
                </div>
              )}

              {/* Contributing Telematics Factors */}
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#374151', marginBottom: '0.5rem' }}>
                  Corridor Telematics Factors
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {delayInsight?.factors?.map((f: any) => (
                    <div
                      key={f.title}
                      style={{
                        background: '#F9FAFB',
                        border: '1px solid #E5E7EB',
                        borderRadius: 6,
                        padding: '0.5rem 0.75rem',
                        fontSize: '0.78rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{f.title}</div>
                        <div style={{ color: '#6B7280', fontSize: '0.72rem' }}>{f.impact}</div>
                      </div>
                      <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                        {f.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ textAlign: 'right', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setInsightTrip(null)}
                  className="btn-primary"
                  style={{ fontSize: '0.8rem' }}
                >
                  Close Insights
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Cancel Trip Modal (Odometer Capture) */}
      <Modal
        isOpen={Boolean(cancelModalTrip)}
        onClose={() => setCancelModalTrip(null)}
        title="Cancel Trip"
        subtitle={cancelModalTrip ? formatDisplayTripId(cancelModalTrip.tripID || cancelModalTrip.tripid || cancelModalTrip.id) : undefined}
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!cancelModalTrip) return;
            handleStatusChange(cancelModalTrip.id, 'CANCELLED');
            setCancelModalTrip(null);
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
        >
          <div>
            <label htmlFor="demo-cancel-trip-odometer" className="form-label">
              Current Odometer (km)
            </label>
            <input
              id="demo-cancel-trip-odometer"
              type="number"
              min="0"
              className="form-input"
              value={cancelOdometer}
              onChange={(e) => setCancelOdometer(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setCancelModalTrip(null)}
            >
              Back
            </button>
            <button
              type="submit"
              className="btn-primary"
              style={{ background: '#F43F5E', color: '#FFFFFF' }}
            >
              Confirm Cancel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
