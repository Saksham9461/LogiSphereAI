// ==============================================================================
// LogiSphere AI — Carbon View (Synchronized with App/src/screens/CarbonIntelligenceScreen.tsx)
// Backed by /api/carbon endpoints
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Leaf,
  RefreshCw,
  Sparkles,
  Truck,
  Target,
  X,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  Compass,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import { carbonService } from '../../services/carbonService';
import type {
  CarbonOverviewData,
  VehicleEmissionsRank,
  EcoRouteResult,
} from '../../services/carbonService';
import { hasPermission, Permission } from '../../utils/rbac';
import { Loader, FullScreenLoader } from '../../components/Loader';

type PeriodKey = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
type TabKey = 'OVERVIEW' | 'VEHICLES' | 'ADVISOR' | 'ECO_ROUTE';

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string; days: number }> = [
  { key: 'DAILY', label: 'Daily', days: 1 },
  { key: 'WEEKLY', label: 'Weekly', days: 7 },
  { key: 'MONTHLY', label: 'Monthly', days: 30 },
  { key: 'QUARTERLY', label: 'Quarterly', days: 90 },
];

const TAB_OPTIONS: Array<{ key: TabKey; label: string }> = [
  { key: 'OVERVIEW', label: 'Overview' },
  { key: 'VEHICLES', label: 'Vehicles' },
  { key: 'ADVISOR', label: 'Advisor' },
  { key: 'ECO_ROUTE', label: 'Eco Route' },
];

export const CarbonView: React.FC = () => {
  const { user } = useAuth();
  const canManageTargets = hasPermission(user?.role, Permission.CARBON_MANAGE_TARGETS);

  const [periodKey, setPeriodKey] = useState<PeriodKey>('MONTHLY');
  const [activeTab, setActiveTab] = useState<TabKey>('OVERVIEW');

  const [data, setData] = useState<CarbonOverviewData | null>(null);
  const [vehiclesRank, setVehiclesRank] = useState<VehicleEmissionsRank[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Target Modal State
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [targetKg, setTargetKg] = useState('1500');
  const [thresholdPercent, setThresholdPercent] = useState('80');
  const [targetNotes, setTargetNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Eco Route Simulator State
  const [simVehicleType, setSimVehicleType] = useState<'TRUCK' | 'VAN' | 'CAR'>('TRUCK');
  const [comparingRoute, setComparingRoute] = useState(false);
  const [ecoRouteComparison, setEcoRouteComparison] = useState<EcoRouteResult | null>(null);

  const fetchData = useCallback(async (period: PeriodKey = periodKey, forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const days = PERIOD_OPTIONS.find((p) => p.key === period)?.days ?? 30;
      const now = new Date();
      const startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const endDate = now.toISOString().split('T')[0];

      const [overview, ranks] = await Promise.all([
        carbonService.getCarbonOverview({ startDate, endDate, forceRefresh }),
        carbonService.getVehicleEmissions({ startDate, endDate, forceRefresh }),
      ]);
      setData(overview);
      setVehiclesRank(ranks);
    } catch (err: any) {
      console.error('Failed to load carbon intelligence', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load carbon data');
    } finally {
      setLoading(false);
    }
  }, [periodKey]);

  useEffect(() => {
    fetchData(periodKey);
  }, [periodKey, fetchData]);

  const handleOpenTargetModal = () => {
    if (data?.targetStatus) {
      setTargetKg(String(data.targetStatus.targetCo2Kg || 1500));
      setThresholdPercent(String(data.targetStatus.alertThresholdPercent || 80));
      setTargetNotes(data.targetStatus.notes || '');
    } else {
      setTargetKg('1500');
      setThresholdPercent('80');
      setTargetNotes('');
    }
    setShowTargetModal(true);
  };

  const handleSetTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(targetKg);
    if (!val || val <= 0) return;
    setSubmitting(true);
    try {
      const now = new Date();
      const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      await carbonService.setSustainabilityTarget({
        period,
        targetCo2Kg: val,
        alertThresholdPercent: Number(thresholdPercent) || 80,
        notes: targetNotes,
      });
      setShowTargetModal(false);
      await fetchData(periodKey);
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to update target');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunEcoRouteSimulation = async () => {
    setComparingRoute(true);
    setError(null);
    try {
      const result = await carbonService.compareEcoRoute({
        tripID: 'TRP-CURRENT',
        vehicleType: simVehicleType,
        candidateRoutes: [
          {
            id: 'rt_city',
            label: 'Route 1 (City Center Corridor)',
            distanceMeters: 42000,
            durationSeconds: 3400,
            trafficDelaySeconds: 780,
          },
          {
            id: 'rt_bypass',
            label: 'Route 2 (Green Ring Bypass)',
            distanceMeters: 46500,
            durationSeconds: 3100,
            trafficDelaySeconds: 120,
          },
          {
            id: 'rt_highway',
            label: 'Route 3 (Expressway)',
            distanceMeters: 49000,
            durationSeconds: 3250,
            trafficDelaySeconds: 180,
          },
        ],
      });
      setEcoRouteComparison(result);
    } catch (err: any) {
      console.error('Failed to compare eco-routes', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to compare eco-routes');
    } finally {
      setComparingRoute(false);
    }
  };

  const kpis = data?.kpis;
  const target = data?.targetStatus;
  const advisor = data?.advisorAdvisory;
  const timeSeries = data?.timeSeries || [];
  const anomalies = data?.anomaliesSummary?.recentAnomalies || [];
  const recommendations = advisor?.recommendations || [];
  const isGeminiSource = advisor?.source === 'gemini';

  const vehicles = useMemo(() => {
    if (vehiclesRank && vehiclesRank.length > 0) return vehiclesRank;
    return data?.breakdowns?.topEmittingVehicles || [];
  }, [vehiclesRank, data]);

  const maxSeriesCo2 = useMemo(() => {
    if (!timeSeries || timeSeries.length === 0) return 1;
    return Math.max(...timeSeries.map((p) => p.co2Kg), 1);
  }, [timeSeries]);

  const targetPctConsumed = target?.percentageConsumed ?? target?.percentUsed ?? 0;
  const targetEmittedKg = target?.emissionsToDateKg ?? target?.currentCo2Kg ?? 0;
  const targetRemainingKg =
    target?.remainingAllowanceKg ?? Math.max(0, Number(((target?.targetCo2Kg || 0) - targetEmittedKg).toFixed(1)));

  return (
    <div>
      <FullScreenLoader
        show={loading && !data}
        text="Calculating fleet emissions & auditing telemetry..."
        subtext="Analyzing greenhouse gas emissions and vehicle efficiency metrics..."
      />

      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Leaf size={20} color="#10B981" />
          </div>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0, letterSpacing: '-0.02em' }}>
              Carbon
            </h1>
            <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '0.15rem 0 0 0' }}>
              Fleet Sustainability & Emissions
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={() => fetchData(periodKey, true)}
            className="btn-secondary"
            disabled={loading}
            style={{ fontSize: '0.82rem', padding: '0.45rem 0.85rem' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {canManageTargets && (
            <button
              type="button"
              onClick={handleOpenTargetModal}
              className="btn-primary"
              style={{ height: 38, fontSize: '0.82rem', padding: '0 0.9rem' }}
            >
              <Target size={15} />
              <span>{target ? 'Edit Budget' : 'Set Budget'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Period Filter Selector + Segmented Tabs */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1.25rem',
        }}
      >
        {/* Period Selector */}
        <div
          style={{
            display: 'inline-flex',
            background: '#F3F4F6',
            border: '1px solid #E5E7EB',
            borderRadius: 10,
            padding: 3,
            gap: 2,
          }}
        >
          {PERIOD_OPTIONS.map((opt) => {
            const active = periodKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriodKey(opt.key)}
                style={{
                  border: 'none',
                  borderRadius: 8,
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.8rem',
                  fontWeight: active ? 700 : 600,
                  cursor: 'pointer',
                  background: active ? '#111827' : 'transparent',
                  color: active ? '#FFFFFF' : '#4B5563',
                  transition: 'all 0.15s ease',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Four Segmented Tabs */}
        <div
          style={{
            display: 'inline-flex',
            background: '#FFFFFF',
            border: '1px solid #E5E7EB',
            borderRadius: 10,
            padding: 3,
            gap: 2,
          }}
        >
          {TAB_OPTIONS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                style={{
                  border: 'none',
                  borderRadius: 8,
                  padding: '0.42rem 0.95rem',
                  fontSize: '0.82rem',
                  fontWeight: active ? 700 : 600,
                  cursor: 'pointer',
                  background: active ? '#ECFDF5' : 'transparent',
                  color: active ? '#065F46' : '#4B5563',
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          style={{
            background: '#FEE2E2',
            border: '1px solid #FECACA',
            padding: '0.75rem 1rem',
            borderRadius: 8,
            color: '#991B1B',
            marginBottom: '1.25rem',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => fetchData(periodKey)} className="btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem' }}>
            Retry
          </button>
        </div>
      )}

      {/* Engine Status & Data Confidence Pill Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1.25rem' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.35rem 0.75rem',
            borderRadius: 999,
            fontSize: '0.75rem',
            fontWeight: 700,
            background: isGeminiSource ? '#F5F3FF' : '#ECFDF5',
            color: isGeminiSource ? '#6D28D9' : '#047857',
            border: `1px solid ${isGeminiSource ? '#DDD6FE' : '#A7F3D0'}`,
          }}
        >
          {isGeminiSource ? <Sparkles size={13} /> : <ShieldCheck size={13} />}
          <span>{isGeminiSource ? 'Gemini AI Enriched' : 'Grounded Deterministic Engine'}</span>
        </div>

        {kpis?.dataConfidenceScore !== undefined && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0.35rem 0.75rem',
              borderRadius: 999,
              fontSize: '0.75rem',
              fontWeight: 600,
              background: '#F3F4F6',
              color: '#374151',
              border: '1px solid #E5E7EB',
            }}
          >
            Data Confidence: {kpis.dataConfidenceScore}% ({kpis.confidenceRating || 'HIGH'})
          </div>
        )}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'OVERVIEW' && (
        <>
          {/* Primary CO2 KPI Highlight Card */}
          <div className="app-card" style={{ borderLeft: '4px solid #10B981', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                TOTAL FLEET EMISSIONS
              </span>
              {kpis?.periodOverPeriodDeltaPercent !== undefined && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.25rem 0.6rem',
                    borderRadius: 999,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    background: kpis.periodOverPeriodDeltaPercent <= 0 ? '#ECFDF5' : '#FFF1F2',
                    color: kpis.periodOverPeriodDeltaPercent <= 0 ? '#047857' : '#BE123C',
                  }}
                >
                  {kpis.periodOverPeriodDeltaPercent <= 0 ? <TrendingDown size={14} /> : <TrendingUp size={14} />}
                  <span>{Math.abs(kpis.periodOverPeriodDeltaPercent)}% vs Prev Window</span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                {kpis?.totalCo2Kg?.toLocaleString('en-IN') || 0}
              </span>
              <span style={{ fontSize: '1rem', fontWeight: 700, color: '#374151' }}>kg CO₂</span>
              <span style={{ fontSize: '0.85rem', color: '#6B7280' }}>
                ({kpis?.totalCo2Tonnes ?? Number(((kpis?.totalCo2Kg || 0) / 1000).toFixed(2))} tonnes)
              </span>
            </div>

            {/* Actual vs Estimated Meter */}
            <div>
              <div style={{ width: '100%', height: 8, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden', marginBottom: '0.5rem' }}>
                <div
                  style={{
                    width: `${Math.min(100, Math.max(5, kpis?.actualDataPercentage || 0))}%`,
                    height: '100%',
                    background: '#10B981',
                    borderRadius: 999,
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.78rem' }}>
                <span style={{ color: '#047857', fontWeight: 600 }}>
                  ● Actual Fuel: {kpis?.actualCo2Kg ?? 0} kg ({kpis?.actualDataPercentage ?? 0}%)
                </span>
                <span style={{ color: '#6B7280', fontWeight: 600 }}>
                  ● Estimated: {kpis?.estimatedCo2Kg ?? 0} kg
                </span>
              </div>
            </div>
          </div>

          {/* Sub KPI Grid */}
          <div className="kpi-grid">
            <div className="kpi-card" style={{ borderLeft: '4px solid #10B981' }}>
              <span className="kpi-label">Emissions / KM</span>
              <div className="kpi-value" style={{ color: '#10B981' }}>
                {kpis?.emissionsPerKm ?? 0}
              </div>
              <span className="kpi-meta">kg CO₂/km</span>
            </div>

            <div className="kpi-card" style={{ borderLeft: '4px solid #3B82F6' }}>
              <span className="kpi-label">Total Distance</span>
              <div className="kpi-value" style={{ color: '#111827' }}>
                {kpis?.totalDistanceKm?.toLocaleString('en-IN') || 0}
              </div>
              <span className="kpi-meta">km logged</span>
            </div>

            <div className="kpi-card" style={{ borderLeft: '4px solid #F59E0B' }}>
              <span className="kpi-label">Fuel Cost</span>
              <div className="kpi-value" style={{ color: '#111827' }}>
                ₹{kpis?.totalFuelCostINR?.toLocaleString('en-IN') || 0}
              </div>
              <span className="kpi-meta">{kpis?.totalFuelLiters || 0} Liters</span>
            </div>

            <div className="kpi-card" style={{ borderLeft: '4px solid #8B5CF6' }}>
              <span className="kpi-label">Avg Fuel Economy</span>
              <div className="kpi-value" style={{ color: '#3B82F6' }}>
                {kpis?.avgFuelEconomyKmpl ?? 0} km/L
              </div>
              <span className="kpi-meta">{kpis?.fleetEfficiencyRating || 'Nominal'}</span>
            </div>
          </div>

          {/* Monthly Carbon Budget / Target Progress */}
          <div className="app-card" style={{ marginBottom: '1.25rem' }}>
            <div className="app-card-header">
              <div className="app-card-title">
                <Target size={18} color="#F59E0B" />
                <span>Monthly Carbon Budget</span>
              </div>
              {canManageTargets && (
                <button type="button" onClick={handleOpenTargetModal} className="btn-secondary" style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}>
                  {target ? 'Edit Budget' : '+ Set Budget'}
                </button>
              )}
            </div>

            {target ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#111827' }}>
                    {targetPctConsumed}% Consumed
                  </span>
                  <span
                    className={`badge ${
                      target.status === 'EXCEEDED'
                        ? 'badge-danger'
                        : target.status === 'AT_RISK'
                        ? 'badge-warning'
                        : 'badge-success'
                    }`}
                  >
                    {target.status.replace('_', ' ')}
                  </span>
                </div>

                <div style={{ width: '100%', height: 10, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden', marginBottom: '0.65rem' }}>
                  <div
                    style={{
                      width: `${Math.min(100, targetPctConsumed)}%`,
                      height: '100%',
                      background:
                        target.status === 'EXCEEDED'
                          ? '#F43F5E'
                          : target.status === 'AT_RISK'
                          ? '#F59E0B'
                          : '#10B981',
                      borderRadius: 999,
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.82rem', color: '#4B5563' }}>
                  <span>
                    Emitted: <strong>{targetEmittedKg}</strong> / {target.targetCo2Kg} kg
                  </span>
                  <span>
                    Remaining: <strong>{targetRemainingKg} kg</strong>
                  </span>
                </div>

                {target.projectedPeriodEndKg && target.projectedPeriodEndKg > 0 ? (
                  <p style={{ fontSize: '0.78rem', color: '#6B7280', margin: '0.5rem 0 0 0', fontStyle: 'italic' }}>
                    Projected month-end emissions: ~{target.projectedPeriodEndKg} kg
                  </p>
                ) : null}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '0 0 0.75rem 0' }}>
                  No monthly carbon budget configured for this reporting cycle.
                </p>
                {canManageTargets && (
                  <button type="button" onClick={handleOpenTargetModal} className="btn-primary" style={{ height: 36, fontSize: '0.8rem' }}>
                    Configure Target Limit
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Daily Emissions Trend Chart */}
          <div className="app-card" style={{ marginBottom: '1.25rem' }}>
            <div className="app-card-header">
              <div className="app-card-title">
                <span>Daily Emissions Trend (kg CO₂)</span>
              </div>
            </div>

            {timeSeries.length > 0 ? (
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', padding: '0.5rem 0' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    gap: '0.65rem',
                    height: 200,
                    minWidth: Math.max(320, timeSeries.length * 42),
                    paddingTop: '1rem',
                    borderBottom: '1px solid #E5E7EB',
                  }}
                >
                  {timeSeries.map((point, idx) => {
                    const heightPct = Math.min(100, Math.max(8, (point.co2Kg / maxSeriesCo2) * 100));
                    const dateLabel = point.date.slice(5);
                    return (
                      <div
                        key={point.date || idx}
                        style={{
                          flex: 1,
                          minWidth: 32,
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                        }}
                      >
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#374151', marginBottom: 4 }}>
                          {Math.round(point.co2Kg)}
                        </span>
                        <div
                          style={{
                            width: '100%',
                            maxWidth: 28,
                            height: `${heightPct}%`,
                            background: 'linear-gradient(180deg, #10B981 0%, #059669 100%)',
                            borderRadius: '6px 6px 0 0',
                            minHeight: 8,
                            transition: 'height 0.3s ease',
                          }}
                          title={`${point.date}: ${point.co2Kg} kg CO₂`}
                        />
                        <span style={{ fontSize: '0.7rem', color: '#6B7280', marginTop: 6, whiteSpace: 'nowrap' }}>
                          {dateLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p style={{ fontSize: '0.85rem', color: '#6B7280', textAlign: 'center', padding: '1.5rem 0', margin: 0 }}>
                No daily emissions recorded for this date range.
              </p>
            )}
          </div>

          {/* Anomalies Preview */}
          {anomalies.length > 0 && (
            <div className="app-card">
              <div className="app-card-header">
                <div className="app-card-title">
                  <AlertTriangle size={18} color="#F43F5E" />
                  <span>Emissions Anomalies ({anomalies.length})</span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {anomalies.slice(0, 3).map((anom) => (
                  <div
                    key={anom.id}
                    style={{
                      padding: '0.85rem 1rem',
                      borderRadius: 10,
                      border: '1px solid #FECDD3',
                      background: '#FFF1F2',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#111827' }}>{anom.vehicleName}</span>
                      <span className={`badge ${anom.severity === 'HIGH' ? 'badge-danger' : 'badge-warning'}`}>
                        {anom.severity} SEVERITY
                      </span>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: '#374151', margin: '0 0 4px 0' }}>{anom.evidenceReason}</p>
                    <p style={{ fontSize: '0.76rem', color: '#6B7280', margin: 0 }}>{anom.operationalImpact}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: VEHICLES */}
      {activeTab === 'VEHICLES' && (
        <div className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="app-card-header" style={{ padding: '1rem 1.25rem', marginBottom: 0 }}>
            <div className="app-card-title">
              <Truck size={18} color="#3B82F6" />
              <span>Fleet Vehicle Carbon Rankings</span>
            </div>
          </div>

          <div className="data-table-container" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Vehicle</th>
                  <th>Class</th>
                  <th>Total CO₂ Emitted</th>
                  <th>Odometer Distance</th>
                  <th>CO₂ per Kilometer</th>
                  <th>Efficiency Rating</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.length > 0 ? (
                  vehicles.map((v, idx) => {
                    const rate = v.avgEmissionsPerKm ?? v.co2PerKm;
                    return (
                      <tr key={v.vehicleID || v.vehicleId || idx}>
                        <td style={{ fontWeight: 800, color: '#374151' }}>#{v.rank ?? idx + 1}</td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#111827' }}>{v.name}</div>
                          <div className="ops-mono" style={{ fontSize: '0.72rem', color: '#6B7280' }}>
                            {v.registrationNumber} {v.fuelType ? `• ${v.fuelType}` : ''}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-neutral">{v.type || 'TRUCK'}</span>
                        </td>
                        <td style={{ fontWeight: 700 }}>{v.totalCo2Kg.toLocaleString('en-IN')} kg</td>
                        <td className="ops-mono">{v.totalDistanceKm.toLocaleString('en-IN')} km</td>
                        <td className="ops-mono">{rate !== null && rate !== undefined ? `${rate} kg/km` : '—'}</td>
                        <td>
                          <span
                            className={`badge ${
                              v.efficiencyRating === 'EXCELLENT'
                                ? 'badge-success'
                                : v.efficiencyRating === 'GOOD'
                                ? 'badge-info'
                                : v.efficiencyRating === 'AVERAGE' || v.efficiencyRating === 'MODERATE'
                                ? 'badge-warning'
                                : 'badge-danger'
                            }`}
                          >
                            {v.efficiencyRating || 'GOOD'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : loading ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '3.5rem 1rem', textAlign: 'center' }}>
                      <Loader inline text="Computing carbon intelligence & vehicle profiles..." color="#10B981" size="medium" />
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#6B7280' }}>
                      No vehicle emission data recorded for this window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ADVISOR */}
      {activeTab === 'ADVISOR' && (
        <div className="app-card" style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <Sparkles size={18} color="#7C3AED" />
            <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#065F46', margin: 0 }}>
              AI Carbon Advisor Recommendations
            </h3>
          </div>

          {(advisor?.executiveSummary || advisor?.summary) && (
            <div
              style={{
                background: '#FFFFFF',
                border: '1px solid #D1FAE5',
                borderRadius: 10,
                padding: '0.9rem 1rem',
                fontSize: '0.85rem',
                color: '#065F46',
                lineHeight: 1.5,
                marginBottom: '1rem',
              }}
            >
              {advisor.executiveSummary || advisor.summary}
            </div>
          )}

          {recommendations.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.85rem' }}>
              {recommendations.map((rec) => (
                <div
                  key={rec.id}
                  style={{
                    background: '#FFFFFF',
                    padding: '1rem',
                    borderRadius: 10,
                    border: '1px solid #D1FAE5',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span className={`badge ${rec.priority === 'HIGH' ? 'badge-success' : rec.priority === 'MEDIUM' ? 'badge-warning' : 'badge-neutral'}`}>
                      {rec.priority} PRIORITY
                    </span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#6B7280', textTransform: 'uppercase' }}>
                      {rec.category.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#111827' }}>{rec.title}</div>
                  <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>Target Area: {rec.area}</div>

                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase' }}>
                      OBSERVATION & EVIDENCE
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#374151', lineHeight: 1.45 }}>{rec.evidence}</div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase' }}>
                      ACTIONABLE INTERVENTION
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#374151', lineHeight: 1.45 }}>{rec.actionableStep}</div>
                  </div>

                  {(rec.estimatedCo2SavingsKg || rec.estimatedCostSavingsINR) && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        marginTop: 'auto',
                        paddingTop: '0.6rem',
                        borderTop: '1px solid #E5E7EB',
                      }}
                    >
                      {rec.estimatedCo2SavingsKg ? (
                        <div>
                          <div style={{ fontSize: '0.7rem', color: '#6B7280' }}>Potential CO₂ Reduction</div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#047857' }}>~{rec.estimatedCo2SavingsKg} kg</div>
                        </div>
                      ) : null}
                      {rec.estimatedCostSavingsINR ? (
                        <div>
                          <div style={{ fontSize: '0.7rem', color: '#6B7280' }}>Est. Fuel Savings</div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#047857' }}>₹{rec.estimatedCostSavingsINR}</div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : advisor?.actionItems && advisor.actionItems.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
              {advisor.actionItems.map((item, idx) => (
                <div key={idx} style={{ background: '#FFFFFF', padding: '0.75rem', borderRadius: 8, border: '1px solid #D1FAE5' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#111827' }}>{item.title}</div>
                    <span className={`badge ${item.impact === 'HIGH' ? 'badge-success' : 'badge-neutral'}`}>
                      {item.impact} IMPACT
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#4B5563', lineHeight: 1.4 }}>{item.description}</div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: '0.85rem', color: '#065F46', margin: 0 }}>
              No anomalous emissions or efficiency penalties detected for this period. Fleet operating at nominal baselines!
            </p>
          )}
        </div>
      )}

      {/* TAB 4: ECO ROUTE */}
      {activeTab === 'ECO_ROUTE' && (
        <div className="app-card">
          <div className="app-card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div className="app-card-title">
              <Compass size={18} color="#0D9488" />
              <span>Eco-Route Intelligence Simulator</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <select
                value={simVehicleType}
                onChange={(e) => setSimVehicleType(e.target.value as 'TRUCK' | 'VAN' | 'CAR')}
                style={{
                  padding: '0.4rem 0.65rem',
                  borderRadius: 8,
                  border: '1px solid #D1D5DB',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  background: '#FFFFFF',
                  color: '#111827',
                }}
              >
                <option value="TRUCK">TRUCK</option>
                <option value="VAN">VAN</option>
                <option value="CAR">CAR</option>
              </select>

              <button
                type="button"
                onClick={handleRunEcoRouteSimulation}
                disabled={comparingRoute}
                className="btn-primary"
                style={{ height: 36, fontSize: '0.82rem', padding: '0 0.95rem', background: '#0D9488', color: '#FFFFFF' }}
              >
                {comparingRoute ? 'Simulating...' : 'Run Corridor Simulation'}
              </button>
            </div>
          </div>

          <p style={{ fontSize: '0.85rem', color: '#4B5563', margin: '0 0 1rem 0', lineHeight: 1.5 }}>
            Simulate dispatch corridors to compare highway, city center, and bypass routing. The engine evaluates
            cruising efficiency against urban traffic idling penalties.
          </p>

          {ecoRouteComparison && (
            <div
              style={{
                background: '#F9FAFB',
                border: '1px solid #E5E7EB',
                borderRadius: 12,
                padding: '1rem',
              }}
            >
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0D9488', letterSpacing: '0.05em', marginBottom: 4 }}>
                OPTIMAL GREEN ROUTE
              </div>
              <p style={{ fontSize: '0.88rem', color: '#111827', fontWeight: 500, margin: '0 0 1rem 0', lineHeight: 1.5 }}>
                {ecoRouteComparison.tradeoffExplanation}
              </p>

              {/* Savings Highlight */}
              <div className="kpi-grid" style={{ marginBottom: '1rem' }}>
                <div className="kpi-card" style={{ borderLeft: '4px solid #10B981' }}>
                  <span className="kpi-label">CO₂ Saved</span>
                  <div className="kpi-value" style={{ color: '#047857' }}>
                    {ecoRouteComparison.summary.potentialCo2SavingsKg} kg
                  </div>
                </div>
                <div className="kpi-card" style={{ borderLeft: '4px solid #0D9488' }}>
                  <span className="kpi-label">Fuel Saved</span>
                  <div className="kpi-value" style={{ color: '#0F766E' }}>
                    {ecoRouteComparison.summary.potentialFuelSavingsLiters} L
                  </div>
                </div>
                <div className="kpi-card" style={{ borderLeft: '4px solid #F59E0B' }}>
                  <span className="kpi-label">Cost Saved</span>
                  <div className="kpi-value" style={{ color: '#B45309' }}>
                    ₹{ecoRouteComparison.summary.potentialCostSavingsINR}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#374151', marginBottom: '0.5rem' }}>
                Evaluated Routes:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {ecoRouteComparison.routes.map((rt) => (
                  <div
                    key={rt.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      padding: '0.85rem 1rem',
                      borderRadius: 10,
                      background: rt.isGreenest ? '#ECFDF5' : '#FFFFFF',
                      border: `1px solid ${rt.isGreenest ? '#6EE7B7' : '#E5E7EB'}`,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#111827' }}>{rt.label}</div>
                      <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>
                        {rt.distanceKm} km • {Math.round(rt.durationSeconds / 60)} mins • {rt.estimatedFuelLiters} L fuel
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <span className="ops-mono" style={{ fontWeight: 800, fontSize: '0.9rem', color: '#111827' }}>
                        {rt.estimatedCo2Kg} kg CO₂
                      </span>
                      {rt.isGreenest && <span className="badge badge-success">GREENEST</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Set Monthly Target Modal */}
      {showTargetModal && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                Set Carbon Budget
              </h2>
              <button
                type="button"
                onClick={() => setShowTargetModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSetTarget} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Monthly Target CO₂ Limit (kg) *
                </label>
                <input
                  type="number"
                  min="100"
                  required
                  value={targetKg}
                  onChange={(e) => setTargetKg(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Warning Alert Threshold (%)
                </label>
                <input
                  type="number"
                  min="10"
                  max="100"
                  value={thresholdPercent}
                  onChange={(e) => setThresholdPercent(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                  Notes / Purpose (Optional)
                </label>
                <textarea
                  rows={2}
                  value={targetNotes}
                  onChange={(e) => setTargetNotes(e.target.value)}
                  placeholder="e.g. Q4 Corporate Scope 1 Reduction Goal"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowTargetModal(false)} className="btn-secondary" disabled={submitting}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submitting} style={{ height: 40 }}>
                  {submitting ? 'Saving...' : 'Save Target'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
