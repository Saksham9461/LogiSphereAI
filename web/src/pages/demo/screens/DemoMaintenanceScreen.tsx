// ==============================================================================
// LogiSphere AI Demo — Maintenance & Vehicle Health Screen
// 100% Symmetrical with MaintenanceView.tsx in UI, AI forecasts, and work orders
// ==============================================================================

import React, { useState, useMemo } from 'react';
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
} from 'lucide-react';
import { MOCK_MAINTENANCE } from '../data/maintenance.mock';
import { MOCK_VEHICLES } from '../data/vehicles.mock';
import type { MaintenanceRecord, Vehicle } from '../../../types';
import type { MaintenanceForecastData } from '../../../services/maintenanceService';
import {
  SegmentedControl,
  SearchInput,
  FilterChip,
  StatusBadge,
  EmptyState,
  Modal,
} from '../../../components/common';

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const RISK_STYLES: Record<'HIGH' | 'MEDIUM' | 'LOW', { color: string; bg: string; border: string }> = {
  HIGH: { color: '#991B1B', bg: '#FEE2E2', border: '#FECACA' },
  MEDIUM: { color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  LOW: { color: '#065F46', bg: '#D1FAE5', border: '#A7F3D0' },
};

const DEMO_FORECAST: MaintenanceForecastData = {
  nextMonth: '2026-12',
  nextMonthLabel: 'Dec 2026',
  forecastBudget: 64500,
  currency: 'INR',
  forecastRange: {
    min: 54800,
    max: 76200,
  },
  confidence: 'HIGH',
  historicalMonthly: [
    { month: '2026-07', monthLabel: 'Jul 2026', actualCost: 34200, serviceCount: 4 },
    { month: '2026-08', monthLabel: 'Aug 2026', actualCost: 41800, serviceCount: 5 },
    { month: '2026-09', monthLabel: 'Sep 2026', actualCost: 29500, serviceCount: 3 },
    { month: '2026-10', monthLabel: 'Oct 2026', actualCost: 52400, serviceCount: 6 },
    { month: '2026-11', monthLabel: 'Nov 2026', actualCost: 75750, serviceCount: 6 },
  ],
  vehicleProjections: [
    {
      vehicleID: 'veh-flat-14',
      vehicleName: 'Isuzu F-Series Flatbed (FLAT-14)',
      registrationNumber: 'GJ01FL9021',
      riskLevel: 'HIGH',
      totalHistoricalCost: 62400,
      recent90DaysCost: 48500,
      recent90DaysVisits: 2,
      projectedNextMonthCost: 24500,
      evidenceReasons: ['Turbocharger overhaul in shop', 'High 90-day spend', '198,340 km odometer'],
      suggestedAction: 'Complete post-overhaul boost pressure & oil line verification before dispatch.',
    },
    {
      vehicleID: 'veh-semi-40',
      vehicleName: 'Volvo FH16 Heavy Semi (TRUCK-40)',
      registrationNumber: 'GJ01TR4400',
      riskLevel: 'MEDIUM',
      totalHistoricalCost: 44100,
      recent90DaysCost: 18300,
      recent90DaysVisits: 2,
      projectedNextMonthCost: 15800,
      evidenceReasons: ['215,800 km duty cycle', 'Upcoming drivetrain fluid interval'],
      suggestedAction: 'Schedule transmission fluid & differential gear inspection at next depot stop.',
    },
    {
      vehicleID: 'veh-truck-11',
      vehicleName: 'Freightliner Cascadia (TRUCK-11)',
      registrationNumber: 'GJ01TR1111',
      riskLevel: 'MEDIUM',
      totalHistoricalCost: 28900,
      recent90DaysCost: 12700,
      recent90DaysVisits: 2,
      projectedNextMonthCost: 11200,
      evidenceReasons: ['182,450 km odometer', 'Brake wear interval approaching'],
      suggestedAction: 'Inspect brake rotors & hydraulic lines within the next 1,500 km.',
    },
    {
      vehicleID: 'veh-cargo-08',
      vehicleName: 'Mahindra Supro Cargo (CARGO-08)',
      registrationNumber: 'GJ05MH8008',
      riskLevel: 'LOW',
      totalHistoricalCost: 9200,
      recent90DaysCost: 2900,
      recent90DaysVisits: 1,
      projectedNextMonthCost: 4200,
      evidenceReasons: ['Low 90-day shop frequency', '48,200 km odometer'],
      suggestedAction: 'Routine battery & alternator diagnostic during scheduled monthly check.',
    },
  ],
  aiExplanation: {
    source: 'gemini',
    executiveSummary:
      'Projected fleet maintenance budget for Dec 2026 is ₹64,500 (range: ₹54,800 – ₹76,200) with HIGH confidence based on 5 completed operating months and active shop work orders.',
    costDrivers: [
      'Isuzu F-Series Flatbed (FLAT-14) accounts for 64% of November spend due to engine overhaul & turbocharger replacement.',
      'Heavy-duty linehaul units (TRUCK-40 and TRUCK-11) are crossing 180,000+ km major drivetrain & brake intervals.',
      'Seasonal tyre alignment and filter replacements across 4 active commercial units.',
    ],
    budgetRecommendations: [
      'Reserve ₹35,000–₹40,000 specifically for high/medium-risk heavy truck preventative servicing.',
      'Bundle routine 10,000 km inspections with brake checks to reduce shop downtime by ~22%.',
      'Audit post-overhaul warranty coverage on FLAT-14 turbocharger parts before approving follow-up charges.',
    ],
    riskSummary:
      '1 HIGH risk vehicle (FLAT-14) and 2 MEDIUM risk heavy trucks require proactive scheduling to prevent unscheduled roadside breakdowns.',
  },
};

export const DemoMaintenanceScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'RECORDS' | 'FORECAST'>('RECORDS');
  const [records, setRecords] = useState<MaintenanceRecord[]>(() => [...MOCK_MAINTENANCE]);
  const [vehicles] = useState<Vehicle[]>(() => [...MOCK_VEHICLES]);

  // Filters & Search (Service Logs)
  const [search, setSearch] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    vehicles[0]?.vehicleID || vehicles[0]?.id || ''
  );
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

  const vehicleOptions = useMemo(() => {
    const opts: Array<{ label: string; value: string }> = [{ label: 'All Vehicles', value: 'ALL' }];
    vehicles.forEach((v) => {
      const id = String(v.vehicleID || v.id || '');
      if (id) opts.push({ label: v.name || v.registrationNumber || id, value: id });
    });
    return opts;
  }, [vehicles]);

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

  const handleCreate = (e: React.FormEvent) => {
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

    const v = vehicleMap.get(selectedVehicleId);
    const id = `maint-demo-${Date.now()}`;
    const newRecord: MaintenanceRecord = {
      id,
      maintenanceID: id,
      vehicleID: selectedVehicleId,
      vehicle: v?.name || selectedVehicleId,
      serviceType: serviceType.trim(),
      service: serviceType.trim(),
      cost: costNum,
      date: date.trim(),
      status: status === 'COMPLETED' ? 'Completed' : 'Active',
      rawStatus: status,
    };
    setRecords((prev) => [newRecord, ...prev]);
    setShowModal(false);
  };

  const handleComplete = (id: string) => {
    setRecords((prev) =>
      prev.map((r) =>
        r.id === id || r.maintenanceID === id
          ? { ...r, status: 'Completed', rawStatus: 'COMPLETED' }
          : r
      )
    );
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
            onClick={() => {
              setRecords([...MOCK_MAINTENANCE]);
              resetFilters();
            }}
            className="btn-secondary"
            style={{ height: 42, padding: '0 0.9rem', fontSize: '0.84rem' }}
          >
            <RefreshCw size={14} />
            <span>Reset Demo Data</span>
          </button>

          <button
            type="button"
            onClick={openScheduleModal}
            className="btn-primary"
            style={{ height: 42, padding: '0 1.1rem', fontSize: '0.875rem' }}
          >
            <Plus size={16} />
            <span>Schedule Service</span>
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div style={{ marginBottom: '1.5rem' }}>
        <SegmentedControl
          value={activeTab}
          onChange={(val) => setActiveTab(val as 'RECORDS' | 'FORECAST')}
          options={[
            { label: 'Service Logs', value: 'RECORDS', count: records.length },
            { label: 'Predictive AI Forecast', value: 'FORECAST' },
          ]}
        />
      </div>

      {/* TAB 1: SERVICE LOGS */}
      {activeTab === 'RECORDS' && (
        <>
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

          {filteredRecords.length === 0 ? (
            <EmptyState
              icon={<Wrench size={24} />}
              title="No matching service logs"
              description="Try adjusting your search or vehicle/type filters."
              action={
                hasActiveFilters
                  ? { label: 'Clear Filters', onClick: resetFilters }
                  : { label: 'Schedule Service', onClick: openScheduleModal }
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
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((rec) => {
                      const mId = rec.maintenanceID || rec.id;
                      const isCompleted =
                        rec.status === 'Completed' || rec.rawStatus === 'COMPLETED';
                      const v = vehicleMap.get(String(rec.vehicleID || ''));

                      return (
                        <tr key={mId}>
                          <td className="ops-mono" style={{ fontWeight: 700, color: '#B45309' }}>
                            #{mId.slice(0, 8)}
                          </td>
                          <td>
                            <div style={{ fontWeight: 700, color: '#111827' }}>
                              {v ? v.name : rec.vehicle || rec.vehicleID}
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
                          <td style={{ textAlign: 'right' }}>
                            {!isCompleted && (
                              <button
                                type="button"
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
                                <span>Complete Service</span>
                              </button>
                            )}
                          </td>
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
                    {DEMO_FORECAST.nextMonthLabel}
                  </div>
                </div>
              </div>

              <StatusBadge
                status={DEMO_FORECAST.confidence}
                label={`${DEMO_FORECAST.confidence} CONFIDENCE`}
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
                  {inr(DEMO_FORECAST.forecastBudget)}
                </div>
              </div>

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
                Range: {inr(DEMO_FORECAST.forecastRange.min)} –{' '}
                {inr(DEMO_FORECAST.forecastRange.max)}
              </span>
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

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {(() => {
                const maxCost = Math.max(
                  1,
                  ...DEMO_FORECAST.historicalMonthly.map((m) => m.actualCost)
                );
                return DEMO_FORECAST.historicalMonthly.map((m) => {
                  const pct = Math.min(100, Math.max(4, Math.round((m.actualCost / maxCost) * 100)));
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
                            background: 'linear-gradient(90deg, #2563EB, #3B82F6)',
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

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                gap: '1rem',
              }}
            >
              {DEMO_FORECAST.vehicleProjections.map((v) => {
                const riskKey = v.riskLevel;
                const riskStyle = RISK_STYLES[riskKey] || RISK_STYLES.LOW;
                const vName = v.vehicleName || v.name || 'Fleet Vehicle';
                const cost90 = Number(v.recent90DaysCost ?? 0);
                const visits90 = Number(v.recent90DaysVisits ?? 0);
                const nextCost = Number(v.projectedNextMonthCost ?? 0);
                const evidence = v.evidenceReasons || [];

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
                          {v.registrationNumber}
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
                      <span>{v.suggestedAction}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. AI Explanation Cards */}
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
                GEMINI AI • ADVISORY
              </span>
            </div>

            <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: '#1F2937', lineHeight: 1.55 }}>
              {DEMO_FORECAST.aiExplanation.executiveSummary}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '1rem',
              }}
            >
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
                  {DEMO_FORECAST.aiExplanation.costDrivers?.map((driver, idx) => (
                    <li key={idx}>{driver}</li>
                  ))}
                </ul>
              </div>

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
                  {DEMO_FORECAST.aiExplanation.budgetRecommendations?.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>

            {DEMO_FORECAST.aiExplanation.riskSummary && (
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
                <strong>Risk Summary:</strong> {DEMO_FORECAST.aiExplanation.riskSummary}
              </div>
            )}
          </div>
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
            >
              Cancel
            </button>
            <button
              type="submit"
              form="demo-schedule-service-form"
              className="btn-primary"
            >
              Schedule Service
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
          id="demo-schedule-service-form"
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
