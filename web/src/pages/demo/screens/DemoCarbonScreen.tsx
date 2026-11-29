// ==============================================================================
// LogiSphere AI Demo — Carbon Screen (Synchronized with CarbonView.tsx & Mobile)
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  Leaf,
  RefreshCw,
  Sparkles,
  Truck,
  Target,
  X,
  TrendingDown,
  AlertTriangle,
  Compass,
  ShieldCheck,
} from 'lucide-react';
import type { EcoRouteResult } from '../../../services/carbonService';

type PeriodKey = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
type TabKey = 'OVERVIEW' | 'VEHICLES' | 'ADVISOR' | 'ECO_ROUTE';

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string; factor: number }> = [
  { key: 'DAILY', label: 'Daily', factor: 0.04 },
  { key: 'WEEKLY', label: 'Weekly', factor: 0.25 },
  { key: 'MONTHLY', label: 'Monthly', factor: 1 },
  { key: 'QUARTERLY', label: 'Quarterly', factor: 2.85 },
];

const TAB_OPTIONS: Array<{ key: TabKey; label: string }> = [
  { key: 'OVERVIEW', label: 'Overview' },
  { key: 'VEHICLES', label: 'Vehicles' },
  { key: 'ADVISOR', label: 'Advisor' },
  { key: 'ECO_ROUTE', label: 'Eco Route' },
];

// Deterministic Eco-Route calculation matching backend/src/modules/carbon/carbonService.ts
const BASELINE_CONSUMPTION: Record<string, number> = {
  TRUCK: 28,
  VAN: 14,
  CAR: 8.5,
};
const DIESEL_EMISSION_FACTOR = 2.68; // kg CO2 / L
const DIESEL_PRICE_INR = 92.5;

function simulateDemoEcoRoutes(vehicleType: 'TRUCK' | 'VAN' | 'CAR'): EcoRouteResult {
  const candidates = [
    { id: 'rt_city', label: 'Route 1 (City Center Corridor)', distanceMeters: 42000, durationSeconds: 3400, trafficDelaySeconds: 780 },
    { id: 'rt_bypass', label: 'Route 2 (Green Ring Bypass)', distanceMeters: 46500, durationSeconds: 3100, trafficDelaySeconds: 120 },
    { id: 'rt_highway', label: 'Route 3 (Expressway)', distanceMeters: 49000, durationSeconds: 3250, trafficDelaySeconds: 180 },
  ];
  const consumptionRate = BASELINE_CONSUMPTION[vehicleType] || 14;

  const evaluated = candidates.map((r) => {
    const distanceKm = Number((r.distanceMeters / 1000).toFixed(1));
    const baseFuelLiters = (distanceKm * consumptionRate) / 100;
    const idlingPenaltyLiters = (r.trafficDelaySeconds / 3600) * 1.5;
    const estimatedFuelLiters = Number((baseFuelLiters + idlingPenaltyLiters).toFixed(2));
    const estimatedCo2Kg = Number((estimatedFuelLiters * DIESEL_EMISSION_FACTOR).toFixed(2));
    const estimatedFuelCostINR = Math.round(estimatedFuelLiters * DIESEL_PRICE_INR);
    return {
      ...r,
      distanceKm,
      estimatedFuelLiters,
      estimatedCo2Kg,
      estimatedFuelCostINR,
      isGreenest: false,
    };
  });

  const sorted = [...evaluated].sort((a, b) => a.estimatedCo2Kg - b.estimatedCo2Kg);
  const greenest = sorted[0];
  greenest.isGreenest = true;
  const primary = evaluated[0];

  const co2Savings = Math.max(0, Number((primary.estimatedCo2Kg - greenest.estimatedCo2Kg).toFixed(2)));
  const fuelSavings = Math.max(0, Number((primary.estimatedFuelLiters - greenest.estimatedFuelLiters).toFixed(2)));
  const costSavings = Math.max(0, primary.estimatedFuelCostINR - greenest.estimatedFuelCostINR);
  const timeDiffMinutes = Math.round((greenest.durationSeconds - primary.durationSeconds) / 60);

  return {
    primaryRouteId: primary.id,
    recommendedEcoRouteId: greenest.id,
    routes: evaluated,
    summary: {
      potentialCo2SavingsKg: co2Savings,
      potentialFuelSavingsLiters: fuelSavings,
      potentialCostSavingsINR: costSavings,
      timeTradeoffMinutes: timeDiffMinutes,
    },
    tradeoffExplanation:
      primary.id === greenest.id
        ? `The primary route is already the most fuel-efficient option, generating ${primary.estimatedCo2Kg} kg CO2 with optimal traffic flow.`
        : `Choosing "${greenest.label}" avoids ${co2Savings} kg CO2 and saves ₹${costSavings} in fuel. ${
            timeDiffMinutes > 0
              ? `It requires approximately ${timeDiffMinutes} additional minutes of travel time due to a longer bypass path.`
              : `It is also faster or equal in travel time due to lower traffic delays.`
          }`,
    assumptions: `Based on DIESEL emission factor of ${DIESEL_EMISSION_FACTOR} kg CO2/L and ${vehicleType} baseline consumption of ${consumptionRate} L/100km, plus traffic delay idling adjustments.`,
  };
}

export const DemoCarbonScreen: React.FC = () => {
  const [periodKey, setPeriodKey] = useState<PeriodKey>('MONTHLY');
  const [activeTab, setActiveTab] = useState<TabKey>('OVERVIEW');
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [targetKg, setTargetKg] = useState('2500');
  const [thresholdPercent, setThresholdPercent] = useState('80');
  const [targetNotes, setTargetNotes] = useState('Q4 Scope 1 Fleet Reduction Goal');

  const [simVehicleType, setSimVehicleType] = useState<'TRUCK' | 'VAN' | 'CAR'>('TRUCK');
  const [ecoRouteComparison, setEcoRouteComparison] = useState<EcoRouteResult | null>(null);

  const periodFactor = PERIOD_OPTIONS.find((p) => p.key === periodKey)?.factor ?? 1;

  const totalCo2Kg = Math.round(1850 * periodFactor);
  const totalDistanceKm = Math.round(10120 * periodFactor);
  const totalFuelLiters = Math.round(1120 * periodFactor);
  const totalFuelCostINR = Math.round(totalFuelLiters * DIESEL_PRICE_INR);
  const actualCo2Kg = Math.round(totalCo2Kg * 0.82);
  const estimatedCo2Kg = totalCo2Kg - actualCo2Kg;

  const targetLimit = Number(targetKg) || 2500;
  const pctConsumed = Math.round((totalCo2Kg / targetLimit) * 100);
  const targetStatus: 'ON_TRACK' | 'AT_RISK' | 'EXCEEDED' =
    pctConsumed >= 100 ? 'EXCEEDED' : pctConsumed >= (Number(thresholdPercent) || 80) ? 'AT_RISK' : 'ON_TRACK';

  const ranks = useMemo(
    () => [
      {
        vehicleID: 'veh-semi-40',
        name: 'Volvo FH16 Heavy Semi (TRUCK-40)',
        registrationNumber: 'GJ01TR4400',
        type: 'TRUCK',
        fuelType: 'DIESEL',
        totalCo2Kg: Math.round(920 * periodFactor),
        totalDistanceKm: Math.round(3450 * periodFactor),
        avgEmissionsPerKm: 0.267,
        efficiencyRating: 'AVERAGE' as const,
        rank: 1,
      },
      {
        vehicleID: 'veh-truck-11',
        name: 'Freightliner Cascadia (TRUCK-11)',
        registrationNumber: 'GJ01TR1111',
        type: 'TRUCK',
        fuelType: 'DIESEL',
        totalCo2Kg: Math.round(580 * periodFactor),
        totalDistanceKm: Math.round(2680 * periodFactor),
        avgEmissionsPerKm: 0.216,
        efficiencyRating: 'GOOD' as const,
        rank: 2,
      },
      {
        vehicleID: 'veh-van-05',
        name: 'Ford Transit Cargo (VAN-05)',
        registrationNumber: 'GJ01AB1234',
        type: 'VAN',
        fuelType: 'DIESEL',
        totalCo2Kg: Math.round(210 * periodFactor),
        totalDistanceKm: Math.round(2100 * periodFactor),
        avgEmissionsPerKm: 0.1,
        efficiencyRating: 'EXCELLENT' as const,
        rank: 3,
      },
      {
        vehicleID: 'veh-cargo-08',
        name: 'Mahindra Supro Cargo (CARGO-08)',
        registrationNumber: 'GJ05MH8008',
        type: 'VAN',
        fuelType: 'CNG',
        totalCo2Kg: Math.round(140 * periodFactor),
        totalDistanceKm: Math.round(1890 * periodFactor),
        avgEmissionsPerKm: 0.074,
        efficiencyRating: 'EXCELLENT' as const,
        rank: 4,
      },
    ],
    [periodFactor]
  );

  const timeSeries = useMemo(() => {
    const base = [
      { date: '2026-11-23', co2Kg: 240 },
      { date: '2026-11-24', co2Kg: 295 },
      { date: '2026-11-25', co2Kg: 215 },
      { date: '2026-11-26', co2Kg: 340 },
      { date: '2026-11-27', co2Kg: 275 },
      { date: '2026-11-28', co2Kg: 260 },
      { date: '2026-11-29', co2Kg: 225 },
    ];
    return base.map((p) => ({ ...p, co2Kg: Math.max(8, Math.round(p.co2Kg * periodFactor)) }));
  }, [periodFactor]);

  const maxSeriesCo2 = useMemo(() => Math.max(...timeSeries.map((p) => p.co2Kg), 1), [timeSeries]);

  const recommendations = [
    {
      id: 'rec-1',
      title: 'Bypass Congestion Corridor NH-48',
      priority: 'HIGH' as const,
      category: 'ROUTE_OPTIMIZATION',
      area: 'Surat – Vadodara Freight Corridor',
      evidence: 'TRUCK-11 and TRUCK-40 logged 14% higher stop-and-go idling during 08:00–10:30 AM peak windows.',
      actionableStep: 'Shift dispatch departures by 45 minutes or assign Green Ring Bypass routing.',
      estimatedCo2SavingsKg: 240,
      estimatedCostSavingsINR: 8280,
    },
    {
      id: 'rec-2',
      title: 'Idle RPM Cutoff Calibration',
      priority: 'MEDIUM' as const,
      category: 'IDLING_REDUCTION',
      area: 'Depot Loading Bays',
      evidence: 'Weighbridge and bay queues averaged 18 minutes of continuous engine idling per trip.',
      actionableStep: 'Enforce automatic 5-minute engine cutoffs during bay loading and weighbridge queues.',
      estimatedCo2SavingsKg: 115,
      estimatedCostSavingsINR: 3960,
    },
  ];

  const handleSetTarget = (e: React.FormEvent) => {
    e.preventDefault();
    setShowTargetModal(false);
  };

  return (
    <div>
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
            onClick={() => {}}
            className="btn-secondary"
            style={{ fontSize: '0.82rem', padding: '0.45rem 0.85rem' }}
          >
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTargetModal(true)}
            className="btn-primary"
            style={{ height: 38, fontSize: '0.82rem', padding: '0 0.9rem' }}
          >
            <Target size={15} />
            <span>Edit Budget</span>
          </button>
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
            background: '#ECFDF5',
            color: '#047857',
            border: '1px solid #A7F3D0',
          }}
        >
          <ShieldCheck size={13} />
          <span>Grounded Deterministic Engine</span>
        </div>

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
          Data Confidence: 94% (HIGH)
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'OVERVIEW' && (
        <>
          <div className="app-card" style={{ borderLeft: '4px solid #10B981', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                TOTAL FLEET EMISSIONS
              </span>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.25rem 0.6rem',
                  borderRadius: 999,
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  background: '#ECFDF5',
                  color: '#047857',
                }}
              >
                <TrendingDown size={14} />
                <span>8.4% vs Prev Window</span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                {totalCo2Kg.toLocaleString('en-IN')}
              </span>
              <span style={{ fontSize: '1rem', fontWeight: 700, color: '#374151' }}>kg CO₂</span>
              <span style={{ fontSize: '0.85rem', color: '#6B7280' }}>
                ({(totalCo2Kg / 1000).toFixed(2)} tonnes)
              </span>
            </div>

            <div>
              <div style={{ width: '100%', height: 8, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden', marginBottom: '0.5rem' }}>
                <div style={{ width: '82%', height: '100%', background: '#10B981', borderRadius: 999 }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.78rem' }}>
                <span style={{ color: '#047857', fontWeight: 600 }}>● Actual Fuel: {actualCo2Kg} kg (82%)</span>
                <span style={{ color: '#6B7280', fontWeight: 600 }}>● Estimated: {estimatedCo2Kg} kg</span>
              </div>
            </div>
          </div>

          {/* Sub KPI Grid */}
          <div className="kpi-grid">
            <div className="kpi-card" style={{ borderLeft: '4px solid #10B981' }}>
              <span className="kpi-label">Emissions / KM</span>
              <div className="kpi-value" style={{ color: '#10B981' }}>0.18</div>
              <span className="kpi-meta">kg CO₂/km</span>
            </div>

            <div className="kpi-card" style={{ borderLeft: '4px solid #3B82F6' }}>
              <span className="kpi-label">Total Distance</span>
              <div className="kpi-value" style={{ color: '#111827' }}>{totalDistanceKm.toLocaleString('en-IN')}</div>
              <span className="kpi-meta">km logged</span>
            </div>

            <div className="kpi-card" style={{ borderLeft: '4px solid #F59E0B' }}>
              <span className="kpi-label">Fuel Cost</span>
              <div className="kpi-value" style={{ color: '#111827' }}>₹{totalFuelCostINR.toLocaleString('en-IN')}</div>
              <span className="kpi-meta">{totalFuelLiters} Liters</span>
            </div>

            <div className="kpi-card" style={{ borderLeft: '4px solid #8B5CF6' }}>
              <span className="kpi-label">Avg Fuel Economy</span>
              <div className="kpi-value" style={{ color: '#3B82F6' }}>4.8 km/L</div>
              <span className="kpi-meta">Optimal Tier-1</span>
            </div>
          </div>

          {/* Monthly Carbon Budget */}
          <div className="app-card" style={{ marginBottom: '1.25rem' }}>
            <div className="app-card-header">
              <div className="app-card-title">
                <Target size={18} color="#F59E0B" />
                <span>Monthly Carbon Budget</span>
              </div>
              <button type="button" onClick={() => setShowTargetModal(true)} className="btn-secondary" style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}>
                Edit Budget
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#111827' }}>{pctConsumed}% Consumed</span>
              <span
                className={`badge ${
                  targetStatus === 'EXCEEDED' ? 'badge-danger' : targetStatus === 'AT_RISK' ? 'badge-warning' : 'badge-success'
                }`}
              >
                {targetStatus.replace('_', ' ')}
              </span>
            </div>

            <div style={{ width: '100%', height: 10, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden', marginBottom: '0.65rem' }}>
              <div
                style={{
                  width: `${Math.min(100, pctConsumed)}%`,
                  height: '100%',
                  background: targetStatus === 'EXCEEDED' ? '#F43F5E' : targetStatus === 'AT_RISK' ? '#F59E0B' : '#10B981',
                  borderRadius: 999,
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.82rem', color: '#4B5563' }}>
              <span>
                Emitted: <strong>{totalCo2Kg}</strong> / {targetLimit} kg
              </span>
              <span>
                Remaining: <strong>{Math.max(0, targetLimit - totalCo2Kg)} kg</strong>
              </span>
            </div>
          </div>

          {/* Daily Emissions Trend Chart */}
          <div className="app-card" style={{ marginBottom: '1.25rem' }}>
            <div className="app-card-header">
              <div className="app-card-title">
                <span>Daily Emissions Trend (kg CO₂)</span>
              </div>
            </div>

            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', padding: '0.5rem 0' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: '0.65rem',
                  height: 200,
                  minWidth: 320,
                  paddingTop: '1rem',
                  borderBottom: '1px solid #E5E7EB',
                }}
              >
                {timeSeries.map((point) => {
                  const heightPct = Math.min(100, Math.max(8, (point.co2Kg / maxSeriesCo2) * 100));
                  return (
                    <div
                      key={point.date}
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
                        {point.co2Kg}
                      </span>
                      <div
                        style={{
                          width: '100%',
                          maxWidth: 28,
                          height: `${heightPct}%`,
                          background: 'linear-gradient(180deg, #10B981 0%, #059669 100%)',
                          borderRadius: '6px 6px 0 0',
                          minHeight: 8,
                        }}
                      />
                      <span style={{ fontSize: '0.7rem', color: '#6B7280', marginTop: 6 }}>{point.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Anomalies Preview */}
          <div className="app-card">
            <div className="app-card-header">
              <div className="app-card-title">
                <AlertTriangle size={18} color="#F43F5E" />
                <span>Emissions Anomalies (1)</span>
              </div>
            </div>
            <div style={{ padding: '0.85rem 1rem', borderRadius: 10, border: '1px solid #FECDD3', background: '#FFF1F2' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#111827' }}>Volvo FH16 Heavy Semi (TRUCK-40)</span>
                <span className="badge badge-warning">MEDIUM SEVERITY</span>
              </div>
              <p style={{ fontSize: '0.8rem', color: '#374151', margin: '0 0 4px 0' }}>
                Observed 0.267 kg CO₂/km vs 0.220 kg/km corridor baseline (+21.4% deviation).
              </p>
              <p style={{ fontSize: '0.76rem', color: '#6B7280', margin: 0 }}>
                Estimated +48 kg excess CO₂ due to peak-hour NH-48 congestion idling.
              </p>
            </div>
          </div>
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
                {ranks.map((v) => (
                  <tr key={v.vehicleID}>
                    <td style={{ fontWeight: 800, color: '#374151' }}>#{v.rank}</td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#111827' }}>{v.name}</div>
                      <div className="ops-mono" style={{ fontSize: '0.72rem', color: '#6B7280' }}>
                        {v.registrationNumber} • {v.fuelType}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">{v.type}</span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{v.totalCo2Kg.toLocaleString('en-IN')} kg</td>
                    <td className="ops-mono">{v.totalDistanceKm.toLocaleString('en-IN')} km</td>
                    <td className="ops-mono">{v.avgEmissionsPerKm} kg/km</td>
                    <td>
                      <span
                        className={`badge ${
                          v.efficiencyRating === 'EXCELLENT'
                            ? 'badge-success'
                            : v.efficiencyRating === 'GOOD'
                            ? 'badge-info'
                            : 'badge-warning'
                        }`}
                      >
                        {v.efficiencyRating}
                      </span>
                    </td>
                  </tr>
                ))}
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
            Routing heavy freight (TRUCK-11 and TRUCK-40) via peripheral bypasses around Surat and Vadodara reduces
            estimated highway idling by 14% (~240 kg CO₂ saved monthly).
          </div>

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
                  <span className={`badge ${rec.priority === 'HIGH' ? 'badge-success' : 'badge-warning'}`}>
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
                  <div>
                    <div style={{ fontSize: '0.7rem', color: '#6B7280' }}>Potential CO₂ Reduction</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#047857' }}>~{rec.estimatedCo2SavingsKg} kg</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.7rem', color: '#6B7280' }}>Est. Fuel Savings</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#047857' }}>₹{rec.estimatedCostSavingsINR}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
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
                onClick={() => setEcoRouteComparison(simulateDemoEcoRoutes(simVehicleType))}
                className="btn-primary"
                style={{ height: 36, fontSize: '0.82rem', padding: '0 0.95rem', background: '#0D9488', color: '#FFFFFF' }}
              >
                Run Corridor Simulation
              </button>
            </div>
          </div>

          <p style={{ fontSize: '0.85rem', color: '#4B5563', margin: '0 0 1rem 0', lineHeight: 1.5 }}>
            Simulate dispatch corridors to compare highway, city center, and bypass routing. The engine evaluates
            cruising efficiency against urban traffic idling penalties.
          </p>

          {ecoRouteComparison && (
            <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 12, padding: '1rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0D9488', letterSpacing: '0.05em', marginBottom: 4 }}>
                OPTIMAL GREEN ROUTE
              </div>
              <p style={{ fontSize: '0.88rem', color: '#111827', fontWeight: 500, margin: '0 0 1rem 0', lineHeight: 1.5 }}>
                {ecoRouteComparison.tradeoffExplanation}
              </p>

              <div className="kpi-grid" style={{ marginBottom: '1rem' }}>
                <div className="kpi-card" style={{ borderLeft: '4px solid #10B981' }}>
                  <span className="kpi-label">CO₂ Saved</span>
                  <div className="kpi-value" style={{ color: '#047857' }}>{ecoRouteComparison.summary.potentialCo2SavingsKg} kg</div>
                </div>
                <div className="kpi-card" style={{ borderLeft: '4px solid #0D9488' }}>
                  <span className="kpi-label">Fuel Saved</span>
                  <div className="kpi-value" style={{ color: '#0F766E' }}>{ecoRouteComparison.summary.potentialFuelSavingsLiters} L</div>
                </div>
                <div className="kpi-card" style={{ borderLeft: '4px solid #F59E0B' }}>
                  <span className="kpi-label">Cost Saved</span>
                  <div className="kpi-value" style={{ color: '#B45309' }}>₹{ecoRouteComparison.summary.potentialCostSavingsINR}</div>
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

      {/* Set Carbon Budget Modal */}
      {showTargetModal && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', margin: 0 }}>Set Carbon Budget</h2>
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
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.875rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowTargetModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary" style={{ height: 40 }}>
                  Save Target
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
