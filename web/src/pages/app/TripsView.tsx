// ==============================================================================
// LogiSphere AI — Trip Dispatcher View
// Real-time dispatch creation, status lifecycle, delay insights, and weather
// ==============================================================================

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  X,
  CloudSun,
  Sparkles,
  ChevronRight,
  MapPin,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import { tripService } from '../../services/tripService';
import { fleetService } from '../../services/fleetService';
import type { Trip, Vehicle, Driver } from '../../types';
import { hasPermission, Permission, CanonicalRole, normalizeRole } from '../../utils/rbac';
import { Loader, FullScreenLoader } from '../../components/Loader';
import { SegmentedControl, StatusBadge } from '../../components/common';
import {
  searchLocations,
  getPlaceDetails,
  resolveCoords,
  estimateRoadDistanceKm,
  geocodeAddressFallback,
  type LocationSuggestion,
} from '../../services/locationData';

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

const MOBILE_STATUS_LABELS: Record<string, string> = {
  PICKED_UP: 'Cargo Picked Up',
  COMPLETED: 'Delivered',
};

function formatDisplayTripId(id: string): string {
  if (!id) return '#TRP-1000';
  const str = String(id).trim();

  if (/^#?trp-?\d{3,6}$/i.test(str)) {
    return str.toUpperCase().replace(/^#?TRP/, '#TRP').replace('--', '-');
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

export const TripsView: React.FC = () => {
  const { user } = useAuth();
  const canonicalRole = normalizeRole(user?.role);
  const isDriver = canonicalRole === CanonicalRole.DRIVER;
  const canCreate = hasPermission(user?.role, Permission.TRIPS_CREATE);
  const canCancel = hasPermission(user?.role, Permission.TRIPS_CANCEL);

  const [trips, setTrips] = useState<Trip[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Dispatch Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [source, setSource] = useState('');
  const [destination, setDestination] = useState('');
  const [sourceLocation, setSourceLocation] = useState<LocationSuggestion | null>(null);
  const [destLocation, setDestLocation] = useState<LocationSuggestion | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState('');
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
      setSelectedDriverId(drivers[0].driverID || drivers[0].userID || drivers[0].id);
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
  const [loadingInsight, setLoadingInsight] = useState(false);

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

  const fetchTrips = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await tripService.getTrips();
      setTrips(data);
    } catch (err: any) {
      console.error('Failed to load trips', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load dispatches');
    } finally {
      setLoading(false);
    }
  };

  const loadResources = async () => {
    try {
      const [vList, dList] = await Promise.all([
        fleetService.getVehicles(),
        fleetService.getDrivers(),
      ]);
      setVehicles(vList);
      setDrivers(dList);
      if (vList.length > 0 && !selectedVehicleId) {
        setSelectedVehicleId(vList[0].vehicleID || vList[0].id);
      }
      if (dList.length > 0 && !selectedDriverId) {
        setSelectedDriverId(dList[0].driverID || dList[0].userID || dList[0].id);
      }
    } catch {
      // Ignored if user has limited permission
    }
  };

  const getVehicleInfo = (trip: any) => {
    const rawId = String(trip.vehicleID || trip.vehicleid || '').trim();
    const explicitName = trip.vehicleName && trip.vehicleName !== rawId ? trip.vehicleName : null;
    const explicitPlate = trip.registrationNumber || trip.vehiclePlate || trip.reg || null;

    if (explicitName && explicitPlate) {
      return { name: explicitName, plate: explicitPlate };
    }

    const normId = rawId.toLowerCase();
    const match = vehicles.find((v) => {
      const vid = String(v.id || v.vehicleID || '').toLowerCase();
      const vreg = String(v.registrationNumber || v.reg || '').toLowerCase();
      return (vid && vid === normId) || (vreg && vreg === normId);
    });

    if (match) {
      return {
        name: match.name || explicitName || match.registrationNumber || rawId || 'Assigned Vehicle',
        plate: match.registrationNumber || match.reg || explicitPlate || rawId,
      };
    }

    return {
      name: explicitName || rawId || 'Assigned Vehicle',
      plate: explicitPlate || (rawId ? rawId : undefined),
    };
  };

  const getDriverInfo = (trip: any) => {
    const rawId = String(trip.driverID || trip.driverid || '').trim();
    const explicitName = trip.driverName && trip.driverName !== rawId ? trip.driverName : null;

    if (explicitName) {
      return { name: explicitName };
    }

    const normId = rawId.toLowerCase();
    const match = drivers.find((d) => {
      const did = String(d.id || d.driverID || d.userID || '').toLowerCase();
      return did && did === normId;
    });

    if (match) {
      return {
        name: match.name || match.email?.split('@')[0] || rawId || 'Assigned Driver',
        contact: match.phoneNo || match.email,
      };
    }

    if (isDriver && user?.name) {
      return { name: user.name, contact: user.email };
    }

    return {
      name: explicitName || rawId || 'Assigned Driver',
    };
  };

  useEffect(() => {
    fetchTrips();
    loadResources();
  }, []);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!source.trim() || !destination.trim()) {
      setFormError('Both origin and destination locations are required');
      return;
    }
    if (!selectedVehicleId) {
      setFormError('Please select a commercial vehicle for dispatch');
      return;
    }
    if (!selectedDriverId) {
      setFormError('Please assign an enrolled driver');
      return;
    }

    const selectedVehicle = vehicles.find(
      (v) => (v.vehicleID || v.id) === selectedVehicleId
    );
    const maxCapacity = Number(
      selectedVehicle?.payloadCapacity ??
      (selectedVehicle as any)?.maxLoadCapacity ??
      (selectedVehicle as any)?.capacity ??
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

    setSubmitting(true);
    try {
      await tripService.createTrip({
        vehicleID: selectedVehicleId,
        driverID: selectedDriverId,
        source: source.trim(),
        destination: destination.trim(),
        cargoWeight: enteredWeight,
        dispatchDate: dispatchDate.trim() || new Date().toISOString().split('T')[0],
        plannedDistance: Number(plannedDistance) || 0,
      });
      setShowCreateModal(false);
      handleCloseCreateModal();
      await fetchTrips();
    } catch (err: any) {
      console.error('Failed to dispatch trip', err);
      setFormError(err?.response?.data?.message || err?.message || 'Failed to dispatch trip');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (tripId: string, newStatus: string) => {
    try {
      await tripService.updateTripStatus(tripId, newStatus);
      await fetchTrips();
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to update trip status');
    }
  };

  const openAiInsights = async (trip: Trip) => {
    const tId = trip.tripID || trip.tripid || trip.id;
    setInsightTrip(trip);
    setLoadingInsight(true);
    setDelayInsight(null);
    setWeatherInsight(null);

    try {
      const [delayData, weatherData] = await Promise.allSettled([
        tripService.getDelayInsights(tId),
        tripService.getDestinationWeather(tId),
      ]);

      if (delayData.status === 'fulfilled') {
        setDelayInsight(delayData.value);
      }
      if (weatherData.status === 'fulfilled') {
        setWeatherInsight(weatherData.value);
      }
    } catch (err) {
      console.error('Failed to load insights', err);
    } finally {
      setLoadingInsight(false);
    }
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
      {/* Full-Screen Loader matching App/ while data is loading */}
      <FullScreenLoader
        show={loading}
        text="Loading Trip Dispatches & Telematics..."
        subtext="Syncing active dispatches, commercial vehicles, and drivers..."
      />

      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            {isDriver ? 'My Trips' : 'Trips'}
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            Active route dispatches, cargo manifests, and predictive delay intelligence.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={fetchTrips}
            className="btn-secondary"
            disabled={loading}
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {canCreate && (
            <button type="button" onClick={handleOpenCreateModal} className="btn-primary">
              <Plus size={16} />
              <span>New Dispatch</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', padding: '0.75rem 1rem', borderRadius: 8, color: '#991B1B', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="app-card" style={{ padding: '0.85rem 1rem', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 240 }}>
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

      {/* Trips Table */}
      <div className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="data-table-container" style={{ border: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Trip ID</th>
                <th>Corridor Route</th>
                <th>Assigned Vehicle</th>
                <th>Assigned Driver</th>
                <th>Cargo Weight</th>
                <th>Dispatch Date</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTrips.length > 0 ? (
                filteredTrips.map((trip) => {
                  const tId = trip.tripID || trip.tripid || trip.id;
                  const isDelivered = trip.status === 'DELIVERED' || trip.status === 'COMPLETED';
                  const isCancelled = trip.status === 'CANCELLED';
                  const isAccepted = trip.status === 'ACCEPTED';
                  const isInTransit = trip.status === 'IN_TRANSIT' || trip.status === 'GOING_TO_PICKUP' || trip.status === 'PICKED_UP';

                  return (
                    <tr key={tId}>
                      <td className="ops-mono" style={{ fontWeight: 700, color: '#B45309' }}>
                        {formatDisplayTripId(tId)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                          <span>{trip.source?.split(',')[0]}</span>
                          <ChevronRight size={13} color="#9CA3AF" />
                          <span>{trip.destination?.split(',')[0]}</span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#6B7280' }}>
                          Full: {trip.source} ➔ {trip.destination}
                        </div>
                      </td>
                      <td>
                        {(() => {
                          const vInfo = getVehicleInfo(trip);
                          return (
                            <div>
                              <div style={{ fontWeight: 600, color: '#111827' }}>
                                {vInfo.name}
                              </div>
                              {vInfo.plate && vInfo.plate !== vInfo.name && (
                                <div style={{ fontSize: '0.72rem', color: '#6B7280' }} className="ops-mono">
                                  {vInfo.plate}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td>
                        {(() => {
                          const dInfo = getDriverInfo(trip);
                          return (
                            <div>
                              <div style={{ fontWeight: 600, color: '#111827' }}>
                                {dInfo.name}
                              </div>
                              {dInfo.contact && (
                                <div style={{ fontSize: '0.72rem', color: '#6B7280' }}>
                                  {dInfo.contact}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td>{trip.cargoWeight ? `${trip.cargoWeight} kg` : 'N/A'}</td>
                      <td style={{ fontSize: '0.85rem', color: trip.dispatchDate || trip.date ? '#374151' : '#9CA3AF', fontWeight: trip.dispatchDate || trip.date ? 500 : 400 }}>
                        {trip.dispatchDate || trip.date || '-'}
                      </td>
                      <td>{getStatusBadge(trip.status)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                          {/* AI Delay & Weather button */}
                          <button
                            type="button"
                            onClick={() => openAiInsights(trip)}
                            className="btn-secondary"
                            style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem', color: '#B45309' }}
                            title="AI Delay & Weather Insights"
                          >
                            <Sparkles size={13} />
                            <span>AI Insights</span>
                          </button>

                          {/* Driver Progression Controls */}
                          {isDriver && isAccepted && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(tId, 'IN_TRANSIT')}
                              className="btn-primary"
                              style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                            >
                              Start Transit
                            </button>
                          )}

                          {isDriver && isInTransit && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(tId, 'DELIVERED')}
                              className="btn-primary"
                              style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', background: '#10B981' }}
                            >
                              Complete Delivery
                            </button>
                          )}

                          {/* Manager Cancellation */}
                          {canCancel && !isDelivered && !isCancelled && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Cancel dispatch #${tId}?`)) {
                                  handleStatusChange(tId, 'CANCELLED');
                                }
                              }}
                              className="btn-secondary"
                              style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', color: '#EF4444' }}
                              title="Cancel Dispatch"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: '3.5rem 1rem', textAlign: 'center' }}>
                    <Loader inline text="Loading trip dispatcher board..." size="medium" />
                  </td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#6B7280' }}>
                    No trips found matching criteria.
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
                Create New Route Dispatch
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
              {/* Origin / Departure Location */}
              <div ref={sourceContainerRef} style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Origin / Departure Location *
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

              {/* Destination / Delivery Point */}
              <div ref={destContainerRef} style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Destination / Delivery Point *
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

              {/* Commercial Vehicle & Enrolled Driver */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Assign Commercial Vehicle *
                  </label>
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', background: '#FFFFFF' }}
                  >
                    {vehicles.map((v) => {
                      const cap = Number(v.payloadCapacity ?? (v as any).maxLoadCapacity ?? (v as any).capacity ?? 0);
                      return (
                        <option key={v.vehicleID || v.id} value={v.vehicleID || v.id}>
                          {v.name} ({v.registrationNumber || v.reg || 'Reg'}) {cap ? `• Max: ${cap.toLocaleString()} kg` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Assign Enrolled Driver *
                  </label>
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem', background: '#FFFFFF' }}
                  >
                    {drivers.map((d) => (
                      <option key={d.driverID || d.userID || d.id} value={d.driverID || d.userID || d.id}>
                        {d.name} ({d.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Cargo Weight and Dispatch Date */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', alignItems: 'end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    Manifest Cargo Weight (kg) *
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
                <button type="button" onClick={handleCloseCreateModal} className="btn-secondary" disabled={submitting}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? 'Dispatching...' : 'Dispatch Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Delay & Weather Insights Modal */}
      {insightTrip && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setInsightTrip(null);
            }
          }}
        >
          <div className="modal-container" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ background: '#FEF3C7', padding: '0.4rem', borderRadius: 8 }}>
                  <Sparkles size={18} color="#B45309" />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                    AI Delay Risk & Weather Forecast
                  </h3>
                  <div className="ops-mono" style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                    Trip {formatDisplayTripId(insightTrip.tripID || insightTrip.tripid || insightTrip.id)}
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

            {loadingInsight ? (
              <div style={{ padding: '2.5rem 1rem' }}>
                <Loader
                  inline
                  size="medium"
                  text="Analyzing Delay Patterns..."
                  subtext="Querying historical telematics & live destination weather"
                />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Delay Risk Card */}
                <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 8, padding: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase' }}>
                      Predictive Delay Model
                    </div>
                    <span
                      className={`badge ${
                        delayInsight?.riskLevel === 'HIGH'
                          ? 'badge-danger'
                          : delayInsight?.riskLevel === 'MEDIUM'
                          ? 'badge-warning'
                          : 'badge-success'
                      }`}
                    >
                      {delayInsight?.riskLevel || 'LOW'} RISK
                    </span>
                  </div>
                  <div style={{ fontSize: '0.9rem', color: '#111827', fontWeight: 600 }}>
                    {delayInsight?.explanation || 'Optimal corridor trajectory. No major congestion bottlenecks detected.'}
                  </div>
                  {delayInsight?.estimatedDelayMinutes !== undefined && (
                    <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: '0.35rem' }}>
                      Estimated Corridor Delay: <strong>{delayInsight.estimatedDelayMinutes} mins</strong>
                    </div>
                  )}
                </div>

                {/* Weather Card */}
                <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8, padding: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', color: '#1E40AF', fontWeight: 700, fontSize: '0.85rem' }}>
                    <CloudSun size={18} />
                    <span>Destination Weather Conditions</span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#1E3A8A' }}>
                    {weatherInsight?.condition || weatherInsight?.summary || 'Clear visibility and standard dry road conditions at destination.'}
                  </div>
                  {weatherInsight?.temperature && (
                    <div style={{ fontSize: '0.75rem', color: '#2563EB', marginTop: '0.35rem' }}>
                      Temperature: <strong>{weatherInsight.temperature}°C</strong> • Wind: <strong>{weatherInsight.windSpeed || 'Calm'}</strong>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setInsightTrip(null)}
                  className="btn-primary"
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  Close Insights
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
