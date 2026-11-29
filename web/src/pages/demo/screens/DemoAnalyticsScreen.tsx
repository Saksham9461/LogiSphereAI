// ==============================================================================
// LogiSphere AI Demo — Fleet Analytics & KPI Intelligence Screen
// 100% Symmetrical with AnalyticsView.tsx in UI, theme, yield curve, and cost charts
// ==============================================================================

import React, { useMemo } from 'react';
import {
  TrendingUp,
  RefreshCw,
  IndianRupee,
  Fuel,
  Gauge,
  Percent,
} from 'lucide-react';

export const DemoAnalyticsScreen: React.FC = () => {
  const kpis = [
    { label: 'Fuel Efficiency', value: '4.8 km/l', accent: '#3B82F6', icon: Fuel },
    { label: 'Fleet Utilization', value: '71%', accent: '#10B981', icon: Gauge },
    { label: 'Operational Cost', value: '₹1,48,500', accent: '#F59E0B', icon: IndianRupee },
    { label: 'Vehicle ROI', value: '18.4%', accent: '#10B981', icon: Percent },
  ];

  const monthlyRevenue = [
    { month: 'Jun', revenue: 320000 },
    { month: 'Jul', revenue: 410000 },
    { month: 'Aug', revenue: 380000 },
    { month: 'Sep', revenue: 520000 },
    { month: 'Oct', revenue: 610000 },
    { month: 'Nov', revenue: 580000 },
  ];

  const costliestVehicles = [
    { name: 'Freightliner Cascadia (TRUCK-11)', cost: 48500, color: '#F43F5E' },
    { name: 'Volvo FH16 Semi (TRUCK-40)', cost: 38760, color: '#F59E0B' },
    { name: 'Tata Prima 4038.S (TRUCK-22)', cost: 31620, color: '#3B82F6' },
    { name: 'Ashok Leyland 4140 Trailer', cost: 24480, color: '#14B8A6' },
    { name: 'Ford Transit Cargo (VAN-05)', cost: 8670, color: '#8B5CF6' },
  ];

  const maxRevenue = useMemo(() => {
    return Math.max(...monthlyRevenue.map((r) => r.revenue), 1);
  }, [monthlyRevenue]);

  const maxCost = useMemo(() => {
    return Math.max(...costliestVehicles.map((v) => v.cost), 1);
  }, [costliestVehicles]);

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <TrendingUp size={24} color="#F59E0B" />
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0, letterSpacing: '-0.02em' }}>
              Analytics
            </h1>
          </div>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            Operational efficiency, revenue yield curve, and vehicle cost analytics.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {}}
          className="btn-secondary"
          style={{ fontSize: '0.82rem', padding: '0.45rem 0.85rem' }}
        >
          <RefreshCw size={14} />
          <span>Refresh Analytics</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="kpi-grid" style={{ marginBottom: '0.75rem' }}>
        {kpis.map((kpi, idx) => {
          const IconComp = kpi.icon;
          return (
            <div
              key={idx}
              className="kpi-card"
              style={{
                borderLeft: `4px solid ${kpi.accent}`,
                borderRadius: 12,
                padding: '1.15rem 1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span className="kpi-label" style={{ marginBottom: 0 }}>
                  {kpi.label}
                </span>
                <IconComp size={16} color={kpi.accent} />
              </div>
              <div className="kpi-value" style={{ letterSpacing: '-0.02em' }}>
                {kpi.value}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ fontSize: '0.75rem', color: '#6B7280', marginBottom: '1.5rem', fontStyle: 'italic', paddingLeft: '0.25rem' }}>
        ROI = (Revenue - (Maintenance + Fuel)) / Acquisition Cost
      </div>

      {/* Section: Monthly Revenue Chart */}
      <div className="app-card">
        <div className="app-card-header">
          <div className="app-card-title">
            <TrendingUp size={18} color="#F59E0B" />
            <span>Monthly Revenue Yield (₹ in Thousands)</span>
          </div>
        </div>

        <div style={{ padding: '1rem 0', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-around',
              gap: '1rem',
              height: 220,
              padding: '1rem 0.5rem 0 0.5rem',
              borderBottom: '1px solid #E5E7EB',
              minWidth: 320,
            }}
          >
          {monthlyRevenue.map((item) => {
            const heightPct = Math.min(100, Math.max(10, (item.revenue / (maxRevenue * 1.15)) * 100));
            return (
              <div
                key={item.month}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  flex: 1,
                  height: '100%',
                  justifyContent: 'flex-end',
                  maxWidth: 72,
                }}
              >
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151', marginBottom: '0.4rem' }}>
                  ₹{(item.revenue / 1000).toFixed(0)}k
                </span>
                <div
                  style={{
                    width: '100%',
                    height: `${heightPct}%`,
                    background: 'linear-gradient(180deg, #F59E0B 0%, #D97706 100%)',
                    borderRadius: '6px 6px 0 0',
                    transition: 'height 0.3s ease',
                    minHeight: 12,
                  }}
                />
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#6B7280', marginTop: '0.6rem' }}>
                  {item.month}
                </span>
              </div>
            );
          })}
          </div>
        </div>
      </div>

      {/* Section: Highest Operational Cost Vehicles */}
      <div className="app-card">
        <div className="app-card-header">
          <div className="app-card-title">
            <Fuel size={18} color="#F59E0B" />
            <span>Top Costliest Vehicles</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', padding: '0.5rem 0' }}>
          {costliestVehicles.map((veh) => {
            const pct = Math.min(100, Math.max(6, (veh.cost / maxCost) * 100));
            return (
              <div key={veh.name} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                  <span style={{ fontWeight: 700, color: '#111827' }}>{veh.name}</span>
                  <span className="ops-mono" style={{ fontWeight: 700, color: '#111827' }}>₹{veh.cost.toLocaleString()}</span>
                </div>
                <div style={{ height: 10, background: '#F3F4F6', borderRadius: 999, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${pct}%`,
                      background: veh.color,
                      borderRadius: 999,
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
