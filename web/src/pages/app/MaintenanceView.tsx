// ==============================================================================
// LogiSphere AI — Maintenance & Vehicle Health View
// Synchronized with Mobile MaintenanceScreen.tsx & DemoMaintenanceScreen.tsx
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Calendar,
  TrendingUp,
  ShieldAlert,
  Info,
  Wrench,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import { maintenanceService } from '../../services/maintenanceService';
import type { MaintenanceForecastData } from '../../services/maintenanceService';
import { fleetService } from '../../services/fleetService';
import type { MaintenanceRecord, Vehicle } from '../../types';
import { hasPermission, Permission } from '../../utils/rbac';
import { FullScreenLoader } from '../../components/Loader';
import {
  SegmentedControl,
  SearchInput,
  FilterChip,
  StatusBadge,
  EmptyState,
  LoadingState,
  Modal,
} from '../../components/common';

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const RISK_STYLES: Record<'HIGH' | 'MEDIUM' | 'LOW', { color: string; bg: string; border: string }> = {
  HIGH: { color: '#991B1B', bg: '#FEE2E2', border: '#FECACA' },
  MEDIUM: { color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  LOW: { color: '#065F46', bg: '#D1FAE5', border: '#A7F3D0' },
};

export const MaintenanceView: React.FC = () => {
  const { user } = useAuth();
  const canCreate = hasPermission(user?.role, Permission.MAINTENANCE_CREATE);
  const canUpdate = hasPermission(user?.role, Permission.MAINTENANCE_UPDATE);

  const [activeTab, setActiveTab] = useState<'RECORDS' | 'FORECAST'>('RECORDS');
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search (Service Logs)
  const [search, setSearch] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Predictive AI Forecast State
  const [forecastData, setForecastData] = useState<MaintenanceForecastData | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [cost, setCost] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<'ACTIVE' | 'COMPLETED'>('ACTIVE');

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    vehicles.forEach((v) => {
      const id = String(v.vehicleID || v.id || '');
      if (id) map.set(id, v);
    });
    return map;
  }, [vehicles]);

  const fetchData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const [maintList, vList] = await Promise.all([
        maintenanceService.getMaintenance({ forceRefresh }),
        fleetService.getVehicles({ forceRefresh }),
      ]);
      setRecords(maintList);
      setVehicles(vList);
      if (vList.length > 0) {
        setSelectedVehicleId((prev) => prev || vList[0].vehicleID || vList[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load maintenance records', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load maintenance records');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchForecast = useCallback(async () => {
    setForecastLoading(true);
    setForecastError(null);
    try {
      const data = await maintenanceService.getMaintenanceForecastData();
      if (data) {
        setForecastData(data);
      } else {
        setForecastData(null);
        setForecastError('Predictive maintenance forecast data is currently unavailable.');
      }
    } catch (err: any) {
      setForecastData(null);
      setForecastError(
        err?.response?.data?.message ||
          err?.message ||
          'Unable to load predictive maintenance forecast.'
      );
    } finally {
      setForecastLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleTabChange = (val: string) => {
    const next = val as 'RECORDS' | 'FORECAST';
    setActiveTab(next);
    if (next === 'FORECAST' && !forecastData && !forecastLoading) {
      fetchForecast();
    }
  };

  const vehicleOptions = useMemo(() => {
    const opts: Array<{ label: string; value: string }> = [{ label: 'All Vehicles', value: 'ALL' }];
    const seen = new Set<string>();
    vehicles.forEach((v) => {
      const id = String(v.vehicleID || v.id || '');
      if (id && !seen.has(id)) {
        seen.add(id);
        opts.push({ label: v.name || v.registrationNumber || id, value: id });
      }
    });
    records.forEach((r) => {
      const id = String(r.vehicleID || '');
      if (id && !seen.has(id)) {
        seen.add(id);
        opts.push({ label: r.vehicle || id, value: id });
      }
    });
    return opts;
  }, [vehicles, records]);

  const typeOptions = useMemo(() => {
    const opts: Array<{ label: string; value: string }> = [{ label: 'All Types', value: 'ALL' }];
    const seen = new Set<string>();
    vehicles.forEach((v) => {
      const t = String(v.type || '').trim().toUpperCase();
      if (t && !seen.has(t)) {
        seen.add(t);
        opts.push({ label: t.charAt(0) + t.slice(1).toLowerCase(), value: t });
      }
    });
    return opts;
  }, [vehicles]);

  const statusOptions = [
    { label: 'All Statuses', value: 'ALL' },
    { label: 'In Shop', value: 'ACTIVE' },
    { label: 'Completed', value: 'COMPLETED' },
  ];

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      const v = vehicleMap.get(String(rec.vehicleID || ''));
      const vName = v?.name || rec.vehicle || '';
      const vReg = v?.registrationNumber || v?.reg || '';
      const vType = String(v?.type || '').toUpperCase();
      const isCompleted = rec.status === 'Completed' || rec.rawStatus === 'COMPLETED';
      const recStatusKey = isCompleted ? 'COMPLETED' : 'ACTIVE';

      if (vehicleFilter !== 'ALL' && String(rec.vehicleID) !== vehicleFilter) return false;
      if (typeFilter !== 'ALL' && vType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && recStatusKey !== statusFilter) return false;

      if (!q) return true;
      return [
        rec.id,
        rec.maintenanceID,
        rec.vehicleID,
        vName,
        vReg,
        rec.serviceType,
        rec.service,
        rec.date,
        isCompleted ? 'completed' : 'in shop active',
      ].some((field) => field && String(field).toLowerCase().includes(q));
    });
  }, [records, vehicleMap, search, vehicleFilter, typeFilter, statusFilter]);

  const openScheduleModal = () => {
    setFormError(null);
    setServiceType('');
    setCost('');
    setDate(new Date().toISOString().slice(0, 10));
    setStatus('ACTIVE');
    if (vehicles.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(vehicles[0].vehicleID || vehicles[0].id);
    }
    setShowModal(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedVehicleId) {
      setFormError('Please select a vehicle.');
      return;
    }
    if (!serviceType.trim()) {
      setFormError('Service type / description is required.');
      return;
    }
    const costNum = Number(cost);
    if (cost.trim() === '' || isNaN(costNum) || costNum < 0) {
      setFormError('Cost must be a valid non-negative number.');
      return;
    }
    if (!date.trim()) {
      setFormError('Scheduled date is required.');
      return;
    }

    setSubmitting(true);
    try {
      await maintenanceService.scheduleService({
        vehicleID: selectedVehicleId,
        serviceType: serviceType.trim(),
        cost: costNum,
        date: date.trim(),
        status,
      });
      setShowModal(false);
      await fetchData();
      if (activeTab === 'FORECAST') {
        await fetchForecast();
      }
    } catch (err: any) {
      console.error('Failed to schedule maintenance', err);
      setFormError(err?.response?.data?.message || err?.message || 'Failed to schedule maintenance');
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (id: string) => {
    setCompletingId(id);
    try {
      await maintenanceService.completeService(id);
      await fetchData();
      if (activeTab === 'FORECAST') {
        await fetchForecast();
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to complete service');
    } finally {
      setCompletingId(null);
    }
  };

  const handleRefresh = () => {
    if (activeTab === 'FORECAST') {
      fetchForecast();
    } else {
      fetchData(true);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setVehicleFilter('ALL');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    vehicleFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  return (
    <div>
      <FullScreenLoader
        show={loading && records.length === 0}
        text="Loading Vehicle Maintenance Records..."
        subtext="Syncing shop work orders and vehicle health telemetry..."
      />

      {/* Top Action Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            Maintenance
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            Work order lifecycle, shop repairs, and predictive AI maintenance forecasts.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleRefresh}
            className="btn-secondary"
            disabled={loading || forecastLoading}
            style={{ height: 42, padding: '0 0.9rem', fontSize: '0.84rem' }}
          >
            <RefreshCw
              size={14}
              className={loading || forecastLoading ? 'animate-spin' : ''}
            />
            <span>Refresh</span>
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={openScheduleModal}
              className="btn-primary"
              style={{ height: 42, padding: '0 1.1rem', fontSize: '0.875rem' }}
            >
              <Plus size={16} />
              <span>Schedule Service</span>
            </button>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <div style={{ marginBottom: '1.5rem' }}>
        <SegmentedControl
          value={activeTab}
          onChange={handleTabChange}
          options={[
            { label: 'Service Logs', value: 'RECORDS', count: records.length },
            { label: 'Predictive AI Forecast', value: 'FORECAST' },
          ]}
        />
      </div>

      {/* TAB 1: SERVICE LOGS */}
      {activeTab === 'RECORDS' && (
        <>
          {error && (
            <div
              style={{
                background: '#FEE2E2',
                border: '1px solid #FECACA',
                padding: '0.75rem 1rem',
                borderRadius: 10,
                color: '#991B1B',
                marginBottom: '1.25rem',
                fontSize: '0.875rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => fetchData(true)}
                className="btn-secondary"
                style={{ height: 34, padding: '0 0.75rem', fontSize: '0.78rem' }}
              >
                Retry
              </button>
            </div>
          )}

          {/* Search & Vehicle/Type/Status Filters */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
              marginBottom: '1.25rem',
            }}
          >
            <div style={{ maxWidth: 480, width: '100%' }}>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search vehicle, registration, service type, or status..."
                ariaLabel="Search maintenance records"
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <FilterChip
                label="Vehicle"
                value={vehicleFilter}
                options={vehicleOptions}
                onChange={setVehicleFilter}
              />
              {typeOptions.length > 1 && (
                <FilterChip
                  label="Type"
                  value={typeFilter}
                  options={typeOptions}
                  onChange={setTypeFilter}
                />
              )}
              <FilterChip
                label="Status"
                value={statusFilter}
                options={statusOptions}
                onChange={setStatusFilter}
              />
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: '#B45309',
                    padding: '0.35rem 0.6rem',
                    borderRadius: 8,
                    cursor: 'pointer',
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {/* Service Records Ledger */}
          {loading && records.length === 0 ? (
            <LoadingState message="Loading maintenance records..." />
          ) : filteredRecords.length === 0 ? (
            <EmptyState
              icon={<Wrench size={24} />}
              title={hasActiveFilters ? 'No matching service logs' : 'No maintenance records logged'}
              description={
                hasActiveFilters
                  ? 'Try adjusting your search or vehicle/type filters.'
                  : 'Fleet is operational. Schedule a service work order to start tracking maintenance costs.'
              }
              action={
                hasActiveFilters
                  ? { label: 'Clear Filters', onClick: resetFilters }
                  : canCreate
                  ? { label: 'Schedule Service', onClick: openScheduleModal }
                  : undefined
              }
            />
          ) : (
            <div className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="data-table-container" style={{ border: 'none' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Service Order</th>
                      <th>Vehicle</th>
                      <th>Service Type</th>
                      <th>Date</th>
                      <th>Cost</th>
                      <th>Status</th>
                      {canUpdate && <th style={{ textAlign: 'right' }}>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((rec) => {
                      const mId = rec.maintenanceID || rec.id;
                      const isCompleted =
                        rec.status === 'Completed' || rec.rawStatus === 'COMPLETED';
                      const v = vehicleMap.get(String(rec.vehicleID || ''));
                      const isCompleting = completingId === mId;

                      return (
                        <tr key={mId}>
                          <td className="ops-mono" style={{ fontWeight: 700, color: '#B45309' }}>
                            #{mId.slice(0, 8)}
                          </td>
                          <td>
                            <div style={{ fontWeight: 700, color: '#111827' }}>
                              {v ? v.name : rec.vehicle || 'Commercial Vehicle'}
                            </div>
                            {v?.registrationNumber && (
                              <div className="ops-mono" style={{ fontSize: '0.72rem', color: '#6B7280' }}>
                                {v.registrationNumber}
                              </div>
                            )}
                          </td>
                          <td style={{ fontWeight: 600, color: '#1F2937' }}>
                            {rec.serviceType || rec.service}
                          </td>
                          <td className="ops-mono" style={{ color: '#4B5563' }}>
                            {rec.date}
                          </td>
                          <td className="ops-mono" style={{ fontWeight: 700, color: '#111827' }}>
                            {inr(rec.cost)}
                          </td>
                          <td>
                            <StatusBadge
                              status={isCompleted ? 'COMPLETED' : 'IN_SHOP'}
                              label={isCompleted ? 'Completed' : 'In Shop'}
                            />
                          </td>
                          {canUpdate && (
                            <td style={{ textAlign: 'right' }}>
                              {!isCompleted && (
                                <button
                                  type="button"
                                  disabled={isCompleting}
                                  onClick={() => handleComplete(mId)}
                                  className="btn-secondary"
                                  style={{
                                    height: 32,
                                    padding: '0 0.7rem',
                                    fontSize: '0.76rem',
                                    color: '#059669',
                                    borderColor: '#A7F3D0',
                                    background: '#ECFDF5',
                                  }}
                                >
                                  <CheckCircle2 size={13} color="#059669" />
                                  <span>{isCompleting ? 'Completing...' : 'Complete Service'}</span>
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: PREDICTIVE AI FORECAST */}
      {activeTab === 'FORECAST' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {forecastLoading ? (
            <LoadingState message="Synthesizing historical records & forecasting next month..." />
          ) : forecastError || !forecastData ? (
            <EmptyState
              icon={<AlertTriangle size={24} color="#DC2626" />}
              title="Predictive AI Forecast Unavailable"
              description={
                forecastError ||
                'No predictive maintenance forecast data is available for your organization yet.'
              }
              action={{ label: 'Retry Forecast', onClick: fetchForecast }}
            />
          ) : (
            <>
              {/* 1. Forecast Month, Monthly Budget & Confidence Badge */}
              <div
                className="app-card"
                style={{
                  background: 'linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 100%)',
                  borderColor: '#FDE68A',
                  padding: '1.35rem 1.5rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: '#FEF3C7',
                        border: '1px solid #FDE68A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Calendar size={20} color="#B45309" />
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: '#92400E',
                        }}
                      >
                        Forecast Month
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#111827' }}>
                        {forecastData.nextMonthLabel ||
                          forecastData.forecastMonth ||
                          forecastData.nextMonth ||
                          'Upcoming Month'}
                      </div>
                    </div>
                  </div>

                  <StatusBadge
                    status={forecastData.confidence}
                    label={`${forecastData.confidence} CONFIDENCE`}
                    size="md"
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: '1rem',
                    marginTop: '1.15rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#6B7280' }}>
                      Monthly Budget
                    </div>
                    <div
                      className="ops-mono"
                      style={{ fontSize: '2rem', fontWeight: 800, color: '#111827', lineHeight: 1.15 }}
                    >
                      {inr(forecastData.forecastBudget)}
                    </div>
                  </div>

                  {forecastData.forecastRange && (
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        color: '#92400E',
                        background: '#FEF3C7',
                        border: '1px solid #FDE68A',
                        padding: '0.3rem 0.7rem',
                        borderRadius: 999,
                      }}
                    >
                      Range: {inr(forecastData.forecastRange.min)} –{' '}
                      {inr(forecastData.forecastRange.max)}
                    </span>
                  )}
                </div>

                <p style={{ margin: '0.85rem 0 0', fontSize: '0.82rem', color: '#6B7280' }}>
                  Baseline computed using exponential decay weighting across actual completed
                  maintenance and expense records.
                </p>
              </div>

              {/* 2. Historical Monthly Spend Chart */}
              <div className="app-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    marginBottom: '1rem',
                  }}
                >
                  <TrendingUp size={18} color="#2563EB" />
                  <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#111827' }}>
                    Historical Monthly Spend
                  </h2>
                </div>

                {forecastData.historicalMonthly && forecastData.historicalMonthly.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {(() => {
                      const maxCost = Math.max(
                        1,
                        ...forecastData.historicalMonthly.map((m) => Number(m.actualCost) || 0)
                      );
                      return forecastData.historicalMonthly.map((m) => {
                        const pct = Math.min(
                          100,
                          Math.max(4, Math.round(((Number(m.actualCost) || 0) / maxCost) * 100))
                        );
                        return (
                          <div
                            key={m.month}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '130px 1fr 110px',
                              alignItems: 'center',
                              gap: '1rem',
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#111827' }}>
                                {m.monthLabel || m.month}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: '#6B7280' }}>
                                {m.serviceCount} service{m.serviceCount === 1 ? '' : 's'}
                              </div>
                            </div>

                            <div
                              style={{
                                height: 10,
                                borderRadius: 999,
                                background: '#F3F4F6',
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  borderRadius: 999,
                                  background: m.isProjected
                                    ? 'linear-gradient(90deg, #F59E0B, #FBBF24)'
                                    : 'linear-gradient(90deg, #2563EB, #3B82F6)',
                                  transition: 'width 0.3s ease',
                                }}
                              />
                            </div>

                            <div
                              className="ops-mono"
                              style={{
                                textAlign: 'right',
                                fontSize: '0.85rem',
                                fontWeight: 700,
                                color: '#111827',
                              }}
                            >
                              {inr(m.actualCost)}
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#6B7280' }}>
                    No historical monthly maintenance records found.
                  </p>
                )}
              </div>

              {/* 3. Vehicle Projections */}
              <div className="app-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    marginBottom: '1rem',
                  }}
                >
                  <ShieldAlert size={18} color="#D97706" />
                  <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#111827' }}>
                    Vehicle Projections
                  </h2>
                </div>

                {forecastData.vehicleProjections && forecastData.vehicleProjections.length > 0 ? (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                      gap: '1rem',
                    }}
                  >
                    {forecastData.vehicleProjections.map((v) => {
                      const riskKey = (v.riskLevel || 'LOW').toUpperCase() as
                        | 'HIGH'
                        | 'MEDIUM'
                        | 'LOW';
                      const riskStyle = RISK_STYLES[riskKey] || RISK_STYLES.LOW;
                      const vName = v.vehicleName || v.name || 'Fleet Vehicle';
                      const cost90 = Number(v.recent90DaysCost ?? v.recentCost90Days ?? 0);
                      const visits90 = Number(
                        v.recent90DaysVisits ?? v.recentVisitCount90Days ?? 0
                      );
                      const nextCost = Number(
                        v.projectedNextMonthCost ?? v.estimatedNextMonthCost ?? 0
                      );
                      const evidence = Array.isArray(v.evidenceReasons)
                        ? v.evidenceReasons
                        : Array.isArray(v.primaryCostDrivers)
                        ? v.primaryCostDrivers
                        : [];
                      const action =
                        v.suggestedAction || evidence[0] || 'Scheduled inspection recommended';

                      return (
                        <div
                          key={v.vehicleID}
                          style={{
                            background: '#F9FAFB',
                            border: '1px solid #E5E7EB',
                            borderRadius: 10,
                            padding: '1rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.75rem',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: '0.5rem',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#111827' }}>
                                {vName}
                              </div>
                              <div
                                className="ops-mono"
                                style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 2 }}
                              >
                                {v.registrationNumber || v.vehicleID}
                              </div>
                            </div>

                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.22rem 0.6rem',
                                borderRadius: 999,
                                color: riskStyle.color,
                                backgroundColor: riskStyle.bg,
                                border: `1px solid ${riskStyle.border}`,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {riskKey} RISK
                            </span>
                          </div>

                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(3, 1fr)',
                              gap: '0.5rem',
                              background: '#FFFFFF',
                              border: '1px solid #E5E7EB',
                              borderRadius: 8,
                              padding: '0.6rem 0.75rem',
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '0.68rem', color: '#6B7280', fontWeight: 600 }}>
                                90-Day Cost
                              </div>
                              <div className="ops-mono" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                                {inr(cost90)}
                              </div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.68rem', color: '#6B7280', fontWeight: 600 }}>
                                Visits
                              </div>
                              <div className="ops-mono" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                                {visits90}
                              </div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.68rem', color: '#6B7280', fontWeight: 600 }}>
                                Next Month
                              </div>
                              <div
                                className="ops-mono"
                                style={{ fontSize: '0.84rem', fontWeight: 700, color: '#B45309' }}
                              >
                                {inr(nextCost)}
                              </div>
                            </div>
                          </div>

                          {evidence.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                              {evidence.map((reason, idx) => (
                                <span
                                  key={idx}
                                  style={{
                                    fontSize: '0.72rem',
                                    color: '#374151',
                                    background: '#FFFFFF',
                                    border: '1px solid #E5E7EB',
                                    borderRadius: 6,
                                    padding: '0.2rem 0.5rem',
                                  }}
                                >
                                  {reason}
                                </span>
                              ))}
                            </div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '0.45rem',
                              fontSize: '0.78rem',
                              color: '#4B5563',
                              paddingTop: '0.5rem',
                              borderTop: '1px solid #E5E7EB',
                            }}
                          >
                            <Info size={14} color="#6B7280" style={{ marginTop: 2, flexShrink: 0 }} />
                            <span>{action}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#6B7280' }}>
                    No vehicle-level projections available.
                  </p>
                )}
              </div>

              {/* 4. AI Explanation Cards */}
              {forecastData.aiExplanation && (
                <div
                  className="app-card"
                  style={{
                    background: 'linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 100%)',
                    borderColor: '#FDE68A',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '0.85rem',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Sparkles size={18} color="#B45309" />
                      <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#92400E' }}>
                        AI Maintenance Advisory
                      </h2>
                    </div>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.6rem',
                        borderRadius: 999,
                        background: '#FEF3C7',
                        color: '#92400E',
                        border: '1px solid #FDE68A',
                      }}
                    >
                      {forecastData.aiExplanation.source === 'gemini'
                        ? 'GEMINI AI • ADVISORY'
                        : 'ADVISORY ONLY'}
                    </span>
                  </div>

                  <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: '#1F2937', lineHeight: 1.55 }}>
                    {forecastData.aiExplanation.executiveSummary ||
                      forecastData.aiExplanation.summary ||
                      'Automated maintenance forecast generated from fleet historical records.'}
                  </p>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                      gap: '1rem',
                    }}
                  >
                    {Array.isArray(forecastData.aiExplanation.costDrivers) &&
                      forecastData.aiExplanation.costDrivers.length > 0 && (
                        <div
                          style={{
                            background: '#FFFFFF',
                            border: '1px solid #FDE68A',
                            borderRadius: 10,
                            padding: '0.9rem 1rem',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              color: '#92400E',
                              marginBottom: '0.5rem',
                            }}
                          >
                            Primary Cost Drivers
                          </div>
                          <ul
                            style={{
                              margin: 0,
                              paddingLeft: '1.1rem',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.35rem',
                              fontSize: '0.82rem',
                              color: '#374151',
                            }}
                          >
                            {forecastData.aiExplanation.costDrivers.map((driver, idx) => (
                              <li key={idx}>{driver}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {(() => {
                      const recs =
                        forecastData.aiExplanation.budgetRecommendations ||
                        forecastData.aiExplanation.actionableSuggestions ||
                        [];
                      if (!Array.isArray(recs) || recs.length === 0) return null;
                      return (
                        <div
                          style={{
                            background: '#FFFFFF',
                            border: '1px solid #A7F3D0',
                            borderRadius: 10,
                            padding: '0.9rem 1rem',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              color: '#065F46',
                              marginBottom: '0.5rem',
                            }}
                          >
                            Actionable Recommendations
                          </div>
                          <ul
                            style={{
                              margin: 0,
                              paddingLeft: '1.1rem',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.35rem',
                              fontSize: '0.82rem',
                              color: '#374151',
                            }}
                          >
                            {recs.map((rec, idx) => (
                              <li key={idx}>{rec}</li>
                            ))}
                          </ul>
                        </div>
                      );
                    })()}
                  </div>

                  {forecastData.aiExplanation.riskSummary && (
                    <div
                      style={{
                        marginTop: '0.85rem',
                        fontSize: '0.8rem',
                        color: '#78350F',
                        background: 'rgba(254, 243, 199, 0.5)',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 8,
                      }}
                    >
                      <strong>Risk Summary:</strong> {forecastData.aiExplanation.riskSummary}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Schedule Service Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Schedule Service"
        subtitle="Record vehicle maintenance work order"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="btn-secondary"
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="schedule-service-form"
              className="btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Scheduling...' : 'Schedule Service'}
            </button>
          </>
        }
      >
        {formError && (
          <div
            style={{
              background: '#FEE2E2',
              border: '1px solid #FECACA',
              padding: '0.65rem 0.85rem',
              borderRadius: 8,
              color: '#991B1B',
              marginBottom: '1rem',
              fontSize: '0.82rem',
            }}
          >
            {formError}
          </div>
        )}

        <form
          id="schedule-service-form"
          onSubmit={handleCreate}
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#374151',
                  marginBottom: 4,
                }}
              >
                Vehicle *
              </label>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="form-input"
              >
                {vehicles.map((v) => (
                  <option key={v.vehicleID || v.id} value={v.vehicleID || v.id}>
                    {v.name} ({v.registrationNumber || v.reg || 'Reg'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#374151',
                  marginBottom: 4,
                }}
              >
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'COMPLETED')}
                className="form-input"
              >
                <option value="ACTIVE">In Shop (Active)</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#374151',
                marginBottom: 4,
              }}
            >
              Service Type *
            </label>
            <input
              type="text"
              required
              placeholder="Oil Change, Brake Caliper Replacement, etc."
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className="form-input"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#374151',
                  marginBottom: 4,
                }}
              >
                Cost (₹) *
              </label>
              <input
                type="number"
                min="0"
                required
                placeholder="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                className="form-input"
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#374151',
                  marginBottom: 4,
                }}
              >
                Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="form-input"
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
