// ==============================================================================
// LogiSphere AI Demo — Attendance & Geofenced Shifts Screen
// 100% Symmetrical with AttendanceView.tsx in UI, KPIs, filters, and accordion
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  Clock,
  FileDown,
  RefreshCw,
  MapPin,
  CheckCircle2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Layers,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { MOCK_GROUPED_ATTENDANCE, DEMO_GEOFENCE } from '../data/attendance.mock';
import type {
  GroupedAttendanceReportItem,
  AttendanceSessionReportItem,
} from '../../../types';
import {
  StatCard,
  SegmentedControl,
  StatusBadge,
  SearchInput,
  EmptyState,
} from '../../../components/common';

const STATUS_TABS = [
  { value: 'ALL', label: 'All Records' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'IN_PROGRESS', label: 'Active Shifts' },
  { value: 'AUTO_CLOSED', label: 'Auto Closed' },
];

const DATE_PRESETS = [
  { id: 'TODAY', label: 'Today' },
  { id: '7DAYS', label: 'Last 7 Days' },
  { id: '30DAYS', label: 'Last 30 Days' },
  { id: 'ALL', label: 'All Dates' },
] as const;

type DatePresetId = (typeof DATE_PRESETS)[number]['id'];

const formatLocalDate = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getPresetRange = (presetId: DatePresetId): { startDate: string; endDate: string } => {
  const now = new Date();
  if (presetId === 'TODAY') {
    const today = formatLocalDate(now);
    return { startDate: today, endDate: today };
  }
  if (presetId === '7DAYS') {
    const past = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { startDate: formatLocalDate(past), endDate: formatLocalDate(now) };
  }
  if (presetId === '30DAYS') {
    const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { startDate: formatLocalDate(past), endDate: formatLocalDate(now) };
  }
  return { startDate: '', endDate: '' };
};

const resolveSessionStatus = (session: AttendanceSessionReportItem): { statusKey: string; label: string } => {
  const isAuto = session.autoClockOut || session.clockOutType === 'AUTOMATIC' || session.status === 'AUTO_CLOSED';
  const isOngoing = !session.clockOutTime || session.clockOutType === 'IN_PROGRESS' || session.status === 'IN_PROGRESS' || session.status === 'CLOCKED_IN';
  if (isAuto) return { statusKey: 'AUTO_CLOSED', label: 'Auto Closed' };
  if (isOngoing) return { statusKey: 'IN_PROGRESS', label: 'Active Shift' };
  return { statusKey: 'COMPLETED', label: 'Completed' };
};

const formatNowTime = (): string => {
  const now = new Date();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
};

export const DemoAttendanceScreen: React.FC = () => {
  const [groupedItems, setGroupedItems] = useState<GroupedAttendanceReportItem[]>(() =>
    MOCK_GROUPED_ATTENDANCE.map((item) => ({
      ...item,
      sessions: item.sessions.map((s) => ({ ...s })),
    }))
  );
  const [isClockedIn, setIsClockedIn] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Filters & Accordion state
  const [search, setSearch] = useState('');
  const [activeStatusTab, setActiveStatusTab] = useState<'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'AUTO_CLOSED'>('ALL');
  const [selectedDatePreset, setSelectedDatePreset] = useState<DatePresetId>('TODAY');
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});

  const demoDistanceMeters = 48;
  const isWithinGeofence = demoDistanceMeters <= DEMO_GEOFENCE.geofenceRadius;

  const activeSession = useMemo(() => {
    const demoUserGroup = groupedItems.find((g) => g.userId === 'demo-user-1' && g.status === 'IN_PROGRESS');
    return demoUserGroup?.sessions.find((s) => !s.clockOutTime) || null;
  }, [groupedItems]);

  const handleClockIn = () => {
    setActionLoading(true);
    setTimeout(() => {
      const today = formatLocalDate(new Date());
      const nowTime = formatNowTime();
      const newSession: AttendanceSessionReportItem = {
        id: `sess-demo-${Date.now()}`,
        sessionNumber: 1,
        clockInTime: nowTime,
        clockOutTime: null,
        durationMinutes: 0,
        duration: 'In Progress',
        clockOutType: 'IN_PROGRESS',
        autoClockOut: false,
        locationName: DEMO_GEOFENCE.organizationName,
        distanceFromOffice: demoDistanceMeters,
        latitude: DEMO_GEOFENCE.latitude,
        longitude: DEMO_GEOFENCE.longitude,
        status: 'IN_PROGRESS',
      };

      setGroupedItems((prev) => {
        const existingIdx = prev.findIndex((g) => g.userId === 'demo-user-1' && g.dateKey === today);
        if (existingIdx >= 0) {
          return prev.map((g, idx) => {
            if (idx !== existingIdx) return g;
            const updatedSessions = [
              ...g.sessions,
              { ...newSession, sessionNumber: g.sessions.length + 1 },
            ];
            return {
              ...g,
              status: 'IN_PROGRESS',
              sessionsCount: updatedSessions.length,
              sessions: updatedSessions,
            };
          });
        }
        const newGroup: GroupedAttendanceReportItem = {
          id: `grp-demo-1-${today}`,
          userId: 'demo-user-1',
          staffName: 'Aarav Patel',
          staffEmail: 'aarav.patel@logisphere.ai',
          staffRole: 'DRIVER',
          date: today,
          dateKey: today,
          totalWorkedMinutes: 0,
          totalWorkedDuration: 'In Progress',
          sessionsCount: 1,
          status: 'IN_PROGRESS',
          hasAutoClockOut: false,
          sessions: [newSession],
        };
        return [newGroup, ...prev];
      });

      setIsClockedIn(true);
      setActionLoading(false);
    }, 600);
  };

  const handleClockOut = () => {
    setActionLoading(true);
    setTimeout(() => {
      const nowTime = formatNowTime();
      setGroupedItems((prev) =>
        prev.map((g) => {
          if (g.userId !== 'demo-user-1' || g.status !== 'IN_PROGRESS') return g;
          const updatedSessions = g.sessions.map((s) =>
            !s.clockOutTime
              ? {
                  ...s,
                  clockOutTime: nowTime,
                  duration: '5h 12m',
                  durationMinutes: 312,
                  clockOutType: 'MANUAL' as const,
                  status: 'COMPLETED',
                }
              : s
          );
          return {
            ...g,
            status: g.hasAutoClockOut ? 'AUTO_CLOSED' : 'COMPLETED',
            totalWorkedDuration: '5h 12m',
            totalWorkedMinutes: 312,
            sessions: updatedSessions,
          };
        })
      );
      setIsClockedIn(false);
      setActionLoading(false);
    }, 600);
  };

  const handleResetDemo = () => {
    setGroupedItems(
      MOCK_GROUPED_ATTENDANCE.map((item) => ({
        ...item,
        sessions: item.sessions.map((s) => ({ ...s })),
      }))
    );
    setIsClockedIn(true);
    setSearch('');
    setActiveStatusTab('ALL');
    setSelectedDatePreset('TODAY');
    setExpandedRowIds({});
  };

  // Date & search filtered items (before status tab so KPIs reflect current date window)
  const dateAndSearchItems = useMemo(() => {
    const { startDate, endDate } = getPresetRange(selectedDatePreset);
    const q = search.trim().toLowerCase();

    return groupedItems.filter((item) => {
      if (startDate && item.dateKey < startDate) return false;
      if (endDate && item.dateKey > endDate) return false;

      if (q) {
        const haystack = [
          item.staffName,
          item.staffEmail,
          item.staffRole,
          item.date,
          ...item.sessions.map((s) => s.locationName),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [groupedItems, selectedDatePreset, search]);

  // Compute 4 KPIs
  const kpiStats = useMemo(() => {
    let totalShifts = 0;
    let completed = 0;
    let activeShifts = 0;
    let autoClosed = 0;

    dateAndSearchItems.forEach((item) => {
      item.sessions.forEach((sess) => {
        totalShifts += 1;
        const { statusKey } = resolveSessionStatus(sess);
        if (statusKey === 'AUTO_CLOSED') autoClosed += 1;
        else if (statusKey === 'IN_PROGRESS') activeShifts += 1;
        else completed += 1;
      });
    });

    return { totalShifts, completed, activeShifts, autoClosed };
  }, [dateAndSearchItems]);

  // Apply status tab filter
  const filteredItems = useMemo(() => {
    if (activeStatusTab === 'ALL') return dateAndSearchItems;
    return dateAndSearchItems.filter((item) => {
      if (item.status === activeStatusTab) return true;
      return item.sessions.some((s) => resolveSessionStatus(s).statusKey === activeStatusTab);
    });
  }, [dateAndSearchItems, activeStatusTab]);

  const toggleRowExpansion = (id: string) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allExpanded = useMemo(() => {
    if (filteredItems.length === 0) return false;
    return filteredItems.every((item) => Boolean(expandedRowIds[item.id]));
  }, [filteredItems, expandedRowIds]);

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedRowIds({});
    } else {
      const next: Record<string, boolean> = {};
      filteredItems.forEach((item) => {
        next[item.id] = true;
      });
      setExpandedRowIds(next);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setActiveStatusTab('ALL');
    setSelectedDatePreset('TODAY');
  };

  return (
    <div>
      {/* Top Action Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#111827', margin: 0 }}>
            Attendance
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#6B7280', margin: '0.25rem 0 0 0' }}>
            GPS verified clock-in, {DEMO_GEOFENCE.geofenceRadius}m geofence validation, and staff shift logs.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={handleResetDemo}
            className="btn-secondary"
            style={{ fontSize: '0.8rem', padding: '0.45rem 0.85rem' }}
          >
            <RefreshCw size={14} />
            <span>Reset Demo Data</span>
          </button>

          <button
            type="button"
            onClick={() => alert('Attendance report export initiated (demo simulation).')}
            className="btn-primary"
            style={{ fontSize: '0.85rem', padding: '0.5rem 0.95rem' }}
          >
            <FileDown size={15} />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Clock-In Operational & 500m Geofence Card */}
      <div
        className="app-card"
        style={{
          background: isClockedIn ? '#F0FDF4' : '#FFFFFF',
          borderColor: isClockedIn ? '#BBF7D0' : '#E5E7EB',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: isClockedIn ? '#DCFCE7' : '#FEF3C7',
                color: isClockedIn ? '#16A34A' : '#D97706',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Clock size={24} />
            </div>

            <div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#111827' }}>
                {isClockedIn ? 'Currently Clocked In on Shift' : 'Off Shift — Ready to Clock In'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#4B5563', marginTop: 2 }}>
                {isClockedIn ? (
                  <span>
                    Clock In Time: <strong>{activeSession?.clockInTime || '08:02 AM'}</strong> at{' '}
                    <strong>{DEMO_GEOFENCE.organizationName}</strong>
                  </span>
                ) : (
                  <span>
                    Verify your device GPS location within {DEMO_GEOFENCE.geofenceRadius}m to register for today&apos;s shift.
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {isClockedIn ? (
              <button
                type="button"
                onClick={handleClockOut}
                disabled={actionLoading}
                className="btn-danger"
                style={{ padding: '0.6rem 1.25rem' }}
              >
                {actionLoading ? 'Clocking Out...' : 'Clock Out Shift'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClockIn}
                disabled={actionLoading}
                className="btn-primary"
                style={{ padding: '0.6rem 1.25rem' }}
              >
                {actionLoading ? 'Verifying GPS...' : 'Clock In Shift'}
              </button>
            )}
          </div>
        </div>

        {/* GPS Geofence Verification Metadata */}
        <div
          style={{
            marginTop: '1rem',
            paddingTop: '1rem',
            borderTop: '1px solid rgba(0,0,0,0.06)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.75rem',
            fontSize: '0.78rem',
          }}
        >
          <div>
            <span style={{ color: '#6B7280' }}>Device GPS Latitude / Longitude:</span>
            <div className="ops-mono" style={{ fontWeight: 600, color: '#111827', marginTop: 2 }}>
              {DEMO_GEOFENCE.latitude.toFixed(5)}, {DEMO_GEOFENCE.longitude.toFixed(5)} (±12m)
            </div>
          </div>

          <div>
            <span style={{ color: '#6B7280' }}>Geofence Target Office:</span>
            <div style={{ fontWeight: 600, color: '#111827', marginTop: 2 }}>
              {DEMO_GEOFENCE.organizationName}
            </div>
          </div>

          <div>
            <span style={{ color: '#6B7280' }}>
              Distance to Headquarters ({DEMO_GEOFENCE.geofenceRadius}m Radius):
            </span>
            <div
              style={{
                fontWeight: 600,
                color: isWithinGeofence ? '#10B981' : '#D97706',
                marginTop: 2,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <CheckCircle2 size={14} />
              <span>{demoDistanceMeters}m (Within Geofence)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Four KPI StatCards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Shifts"
          value={kpiStats.totalShifts}
          accentColor="#F59E0B"
          icon={<Layers size={18} />}
        />
        <StatCard
          label="Completed"
          value={kpiStats.completed}
          accentColor="#10B981"
          icon={<CheckCircle2 size={18} />}
        />
        <StatCard
          label="Active Shifts"
          value={kpiStats.activeShifts}
          accentColor="#3B82F6"
          icon={<Clock size={18} />}
        />
        <StatCard
          label="Auto Closed"
          value={kpiStats.autoClosed}
          accentColor="#EF4444"
          icon={<AlertTriangle size={18} />}
        />
      </div>

      {/* Filters & Search Toolbar */}
      <div className="app-card" style={{ padding: '1rem 1.25rem', marginBottom: '1rem' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
            marginBottom: '0.85rem',
          }}
        >
          <div style={{ flex: '1 1 260px', maxWidth: 380 }}>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search staff name, email, location, date..."
            />
          </div>

          <SegmentedControl
            options={STATUS_TABS.map((tab) => ({
              ...tab,
              count:
                tab.value === 'ALL'
                  ? kpiStats.totalShifts
                  : tab.value === 'COMPLETED'
                  ? kpiStats.completed
                  : tab.value === 'IN_PROGRESS'
                  ? kpiStats.activeShifts
                  : kpiStats.autoClosed,
            }))}
            value={activeStatusTab}
            onChange={(val) => setActiveStatusTab(val as any)}
          />
        </div>

        {/* Date Filter Chips & Accordion Controls */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
            {DATE_PRESETS.map((preset) => {
              const isActive = selectedDatePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedDatePreset(preset.id)}
                  className={`filter-chip ${isActive ? 'active' : ''}`}
                >
                  <Calendar size={13} />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', color: '#6B7280', fontWeight: 600 }}>
              Showing {filteredItems.length} {filteredItems.length === 1 ? 'record' : 'records'}
            </span>

            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={handleToggleAll}
                className="btn-secondary"
                style={{ fontSize: '0.78rem', padding: '0.35rem 0.7rem' }}
              >
                {allExpanded ? 'Collapse All' : 'Expand All'}
              </button>
            )}

            {(search || activeStatusTab !== 'ALL' || selectedDatePreset !== 'TODAY') && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn-secondary"
                style={{ fontSize: '0.78rem', padding: '0.35rem 0.7rem' }}
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Staff-Grouped Accordion Records */}
      {filteredItems.length === 0 ? (
        <div className="app-card">
          <EmptyState
            icon={<Clock size={26} />}
            title="No Attendance Records Found"
            description="No verified attendance sessions match the current date, status, or search filter."
            action={
              search || activeStatusTab !== 'ALL' || selectedDatePreset !== 'TODAY'
                ? { label: 'Clear Filters', onClick: handleResetFilters }
                : undefined
            }
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {filteredItems.map((item) => {
            const isExpanded = Boolean(expandedRowIds[item.id]);
            return (
              <div
                key={item.id}
                className="app-card"
                style={{ padding: 0, marginBottom: 0, overflow: 'hidden' }}
              >
                {/* Accordion Header */}
                <button
                  type="button"
                  onClick={() => toggleRowExpansion(item.id)}
                  aria-expanded={isExpanded}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: isExpanded ? '#FFFBEB' : '#FFFFFF',
                    border: 'none',
                    padding: '1rem 1.25rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.85rem',
                    transition: 'background 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, fontSize: '1rem', color: '#111827' }}>
                        {item.staffName}
                      </span>
                      {item.staffRole && (
                        <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                          {String(item.staffRole).replace(/ROLE_/g, '').replace(/_/g, ' ').toLowerCase()}
                        </span>
                      )}
                      {item.hasAutoClockOut && (
                        <span className="badge badge-warning">Auto Clock-Out (11:59 PM)</span>
                      )}
                    </div>
                    {item.staffEmail && (
                      <span style={{ fontSize: '0.78rem', color: '#6B7280' }}>{item.staffEmail}</span>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '1.25rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: '#374151' }}>
                      <Calendar size={14} color="#F59E0B" />
                      <span className="ops-mono" style={{ fontWeight: 600 }}>{item.date}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: '#065F46' }}>
                      <Clock size={14} color="#10B981" />
                      <span style={{ fontWeight: 700 }}>{item.totalWorkedDuration}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: '#4B5563' }}>
                      <Layers size={14} color="#6B7280" />
                      <span>
                        {item.sessionsCount} {item.sessionsCount === 1 ? 'Session' : 'Sessions'}
                      </span>
                    </div>

                    <StatusBadge
                      status={item.status}
                      label={
                        item.status === 'IN_PROGRESS'
                          ? 'Active Shift'
                          : item.status === 'AUTO_CLOSED'
                          ? 'Auto Closed'
                          : 'Completed'
                      }
                    />

                    <span style={{ color: isExpanded ? '#D97706' : '#6B7280', display: 'inline-flex' }}>
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </span>
                  </div>
                </button>

                {/* Expanded Individual Sessions */}
                {isExpanded && (
                  <div
                    style={{
                      borderTop: '1px solid #E5E7EB',
                      background: '#F9FAFB',
                      padding: '1rem 1.25rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.75rem',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.78rem',
                        color: '#6B7280',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      <span>Chronological Sessions ({item.sessions.length})</span>
                      <span>Total Worked: {item.totalWorkedDuration}</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {item.sessions.map((session) => {
                        const { statusKey, label } = resolveSessionStatus(session);
                        const isOngoing = statusKey === 'IN_PROGRESS';

                        return (
                          <div
                            key={session.id}
                            style={{
                              background: '#FFFFFF',
                              border: '1px solid #E5E7EB',
                              borderRadius: 10,
                              padding: '0.85rem 1rem',
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                              alignItems: 'center',
                              gap: '0.75rem',
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '0.72rem', color: '#6B7280', fontWeight: 600 }}>
                                Session #{session.sessionNumber}
                              </div>
                              <div style={{ marginTop: 4 }}>
                                <StatusBadge status={statusKey} label={label} />
                              </div>
                            </div>

                            <div>
                              <div style={{ fontSize: '0.72rem', color: '#6B7280', fontWeight: 600 }}>
                                Clock In
                              </div>
                              <div className="ops-mono" style={{ fontWeight: 700, color: '#111827', fontSize: '0.88rem', marginTop: 2 }}>
                                {session.clockInTime}
                              </div>
                            </div>

                            <div>
                              <div style={{ fontSize: '0.72rem', color: '#6B7280', fontWeight: 600 }}>
                                Clock Out
                              </div>
                              <div
                                className="ops-mono"
                                style={{
                                  fontWeight: 700,
                                  color: isOngoing ? '#2563EB' : '#111827',
                                  fontSize: '0.88rem',
                                  marginTop: 2,
                                }}
                              >
                                {session.clockOutTime || 'Active'}
                              </div>
                            </div>

                            <div>
                              <div style={{ fontSize: '0.72rem', color: '#6B7280', fontWeight: 600 }}>
                                Duration
                              </div>
                              <div style={{ fontWeight: 700, color: '#065F46', fontSize: '0.88rem', marginTop: 2 }}>
                                {session.duration}
                              </div>
                            </div>

                            <div style={{ gridColumn: 'span 2 / auto' }}>
                              <div style={{ fontSize: '0.72rem', color: '#6B7280', fontWeight: 600 }}>
                                GPS Location
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  fontSize: '0.82rem',
                                  color: '#111827',
                                  fontWeight: 600,
                                  marginTop: 2,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <MapPin size={13} color="#10B981" />
                                <span>{session.locationName}</span>
                                {session.distanceFromOffice !== undefined && (
                                  <span style={{ color: '#6B7280', fontWeight: 500 }}>
                                    ({session.distanceFromOffice}m from office)
                                  </span>
                                )}
                                {session.latitude !== undefined && session.longitude !== undefined && (
                                  <span className="ops-mono" style={{ fontSize: '0.74rem', color: '#6B7280' }}>
                                    [{session.latitude.toFixed(4)}, {session.longitude.toFixed(4)}]
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
