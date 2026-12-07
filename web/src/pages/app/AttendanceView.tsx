// ==============================================================================
// LogiSphere AI — Attendance & Geofenced Shifts View
// Synchronized with mobile AttendanceReportScreen & DemoAttendanceScreen
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Clock,
  FileDown,
  RefreshCw,
  Calendar,
  MapPin,
  ChevronDown,
  ChevronUp,
  Layers,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import { attendanceService, getBrowserCoordinates } from '../../services/attendanceService';
import type {
  AttendanceRecord,
  AttendanceStatusResponse,
  GroupedAttendanceReportItem,
  AttendanceSessionReportItem,
} from '../../types';
import { hasPermission, Permission } from '../../utils/rbac';
import { ActivityIndicator, FullScreenLoader } from '../../components/Loader';
import {
  StatCard,
  SegmentedControl,
  StatusBadge,
  SearchInput,
  EmptyState,
} from '../../components/common';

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

const groupHistoryFallback = (
  records: AttendanceRecord[],
  userName?: string,
  userEmail?: string,
  userRole?: string
): GroupedAttendanceReportItem[] => {
  const grouped = new Map<string, GroupedAttendanceReportItem>();

  records.forEach((rec) => {
    const dateKey = String(rec.date || formatLocalDate()).slice(0, 10);
    const staffId = rec.userId || 'self';
    const key = `${staffId}-${dateKey}`;
    const isAuto = Boolean(rec.autoClockOut || rec.clockOutType === 'AUTOMATIC' || rec.status === 'AUTO_CLOSED');
    const isOngoing = !rec.clockOutTime || rec.status === 'CLOCKED_IN' || rec.status === 'IN_PROGRESS';

    const existing = grouped.get(key);
    const sessionIndex = (existing?.sessions.length || 0) + 1;
    const sessionItem: AttendanceSessionReportItem = {
      id: rec.id,
      sessionNumber: sessionIndex,
      clockInTime: rec.clockInTime || '08:00 AM',
      clockOutTime: rec.clockOutTime || null,
      durationMinutes: rec.durationMinutes || 0,
      duration: rec.duration || (isOngoing ? 'In Progress' : '8h 00m'),
      clockOutType: isAuto ? 'AUTOMATIC' : isOngoing ? 'IN_PROGRESS' : 'MANUAL',
      autoClockOut: isAuto,
      locationName: rec.locationName || 'LogiSphere Fleet HQ',
      distanceFromOffice: rec.distanceFromOffice ?? 0,
      latitude: rec.latitude,
      longitude: rec.longitude,
      status: isAuto ? 'AUTO_CLOSED' : isOngoing ? 'IN_PROGRESS' : 'COMPLETED',
    };

    if (!existing) {
      grouped.set(key, {
        id: key,
        userId: staffId,
        staffName: rec.staffName || userName || 'Staff Member',
        staffEmail: rec.staffEmail || userEmail || '',
        staffRole: rec.staffRole || userRole || '',
        date: dateKey,
        dateKey,
        totalWorkedMinutes: sessionItem.durationMinutes,
        totalWorkedDuration: sessionItem.duration,
        sessionsCount: 1,
        status: isOngoing ? 'IN_PROGRESS' : isAuto ? 'AUTO_CLOSED' : 'COMPLETED',
        hasAutoClockOut: isAuto,
        sessions: [sessionItem],
      });
    } else {
      existing.sessions.push(sessionItem);
      existing.sessionsCount = existing.sessions.length;
      existing.hasAutoClockOut = existing.hasAutoClockOut || isAuto;
      if (isOngoing) existing.status = 'IN_PROGRESS';
      else if (existing.hasAutoClockOut && existing.status !== 'IN_PROGRESS') existing.status = 'AUTO_CLOSED';
    }
  });

  return Array.from(grouped.values());
};

export const AttendanceView: React.FC = () => {
  const { user } = useAuth();
  const canViewOrgReport = hasPermission(user?.role, Permission.ATTENDANCE_VIEW_ORG);
  const canExport = hasPermission(user?.role, Permission.ATTENDANCE_EXPORT);

  const [statusData, setStatusData] = useState<AttendanceStatusResponse | null>(null);
  const [reportItems, setReportItems] = useState<GroupedAttendanceReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);

  // Filters & Accordion state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeStatusTab, setActiveStatusTab] = useState<'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'AUTO_CLOSED'>('ALL');
  const [selectedDatePreset, setSelectedDatePreset] = useState<DatePresetId>('TODAY');
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Haversine distance formula (meters)
  const computeDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3;
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  // Recompute distance whenever coords or geofence changes
  useEffect(() => {
    if (currentCoords && statusData?.geofence) {
      const dist = computeDistance(
        currentCoords.lat,
        currentCoords.lng,
        statusData.geofence.latitude,
        statusData.geofence.longitude
      );
      setDistanceMeters(dist);
    }
  }, [currentCoords, statusData?.geofence]);

  const fetchReport = useCallback(
    async (
      presetId: DatePresetId = selectedDatePreset,
      searchQuery: string = debouncedSearch,
      fallbackHistory?: AttendanceRecord[]
    ) => {
      setReportLoading(true);
      try {
        const { startDate, endDate } = getPresetRange(presetId);
        const res = await attendanceService.getGroupedReport({
          search: searchQuery || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          page: 1,
          limit: 100,
        });

        if (res.items.length > 0 || canViewOrgReport) {
          setReportItems(res.items);
        } else if (fallbackHistory && fallbackHistory.length > 0) {
          setReportItems(groupHistoryFallback(fallbackHistory, user?.name, user?.email, user?.role));
        } else {
          setReportItems([]);
        }
      } catch (err: any) {
        console.error('Failed to load attendance report', err);
        if (fallbackHistory && fallbackHistory.length > 0) {
          setReportItems(groupHistoryFallback(fallbackHistory, user?.name, user?.email, user?.role));
        }
      } finally {
        setReportLoading(false);
      }
    },
    [selectedDatePreset, debouncedSearch, canViewOrgReport, user?.name, user?.email, user?.role]
  );

  const fetchStatusAndReport = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await attendanceService.getStatus({ forceRefresh });
      setStatusData(data);
      await fetchReport(selectedDatePreset, debouncedSearch, data.history);
    } catch (err: any) {
      console.error('Failed to load attendance status', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, [fetchReport, selectedDatePreset, debouncedSearch]);

  // Get current browser position
  const [locationError, setLocationError] = useState<string | null>(null);
  const requestLocation = async () => {
    try {
      const coords = await getBrowserCoordinates();
      setCurrentCoords(coords);
      setLocationError(null);
      return coords;
    } catch (geoErr: any) {
      const msg = geoErr?.message || 'Unable to acquire GPS position. Please enable location permissions.';
      setLocationError(msg);
      setError(msg);
      return null;
    }
  };

  useEffect(() => {
    fetchStatusAndReport();
    requestLocation();
  }, []);

  // Refetch report when date preset or debounced search changes (after initial mount)
  useEffect(() => {
    if (!loading) {
      fetchReport(selectedDatePreset, debouncedSearch, statusData?.history);
    }
  }, [selectedDatePreset, debouncedSearch]);

  const geofenceRadius = statusData?.geofence?.geofenceRadius || 500;
  const isWithinGeofence = distanceMeters !== null && distanceMeters <= geofenceRadius;

  const handleClockIn = async () => {
    setActionLoading(true);
    setError(null);
    try {
      // Strictly require real browser GPS coordinates — never fall back to HQ coordinates
      const coords = currentCoords || (await requestLocation());
      if (!coords) {
        return;
      }

      if (distanceMeters !== null && distanceMeters > geofenceRadius) {
        setError(`You are ${distanceMeters}m away from ${statusData?.geofence?.organizationName || 'HQ'}, outside the ${geofenceRadius}m geofence radius.`);
        return;
      }

      await attendanceService.clockIn({
        latitude: coords.lat,
        longitude: coords.lng,
        distanceFromOffice: distanceMeters ?? undefined,
        locationName: statusData?.geofence?.organizationName || 'LogiSphere Fleet HQ',
      });
      await fetchStatusAndReport();
    } catch (err: any) {
      console.error('Clock in error', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to clock in');
    } finally {
      setActionLoading(false);
    }
  };

  const handleClockOut = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const lat = currentCoords?.lat || statusData?.geofence?.latitude || 37.7749;
      const lng = currentCoords?.lng || statusData?.geofence?.longitude || -122.4194;

      await attendanceService.clockOut({
        latitude: lat,
        longitude: lng,
      });
      await fetchStatusAndReport();
    } catch (err: any) {
      console.error('Clock out error', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to clock out');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const { startDate, endDate } = getPresetRange(selectedDatePreset);
      const blob = await attendanceService.exportReportPdf({
        search: debouncedSearch || undefined,
        status: activeStatusTab !== 'ALL' ? activeStatusTab : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `attendance-report-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to export attendance PDF');
    } finally {
      setExporting(false);
    }
  };

  // Compute KPI counts across all sessions in the current date/search result set
  const kpiStats = useMemo(() => {
    let totalShifts = 0;
    let completed = 0;
    let activeShifts = 0;
    let autoClosed = 0;

    reportItems.forEach((item) => {
      if (item.sessions && item.sessions.length > 0) {
        item.sessions.forEach((sess) => {
          totalShifts += 1;
          const { statusKey } = resolveSessionStatus(sess);
          if (statusKey === 'AUTO_CLOSED') autoClosed += 1;
          else if (statusKey === 'IN_PROGRESS') activeShifts += 1;
          else completed += 1;
        });
      } else {
        totalShifts += 1;
        if (item.status === 'AUTO_CLOSED') autoClosed += 1;
        else if (item.status === 'IN_PROGRESS') activeShifts += 1;
        else completed += 1;
      }
    });

    return { totalShifts, completed, activeShifts, autoClosed };
  }, [reportItems]);

  // Filter grouped items by active status tab & search (also filters client-side if fallback was used)
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reportItems.filter((item) => {
      if (activeStatusTab !== 'ALL') {
        const matchesGroupStatus = item.status === activeStatusTab;
        const matchesAnySession = item.sessions?.some(
          (s) => resolveSessionStatus(s).statusKey === activeStatusTab
        );
        if (!matchesGroupStatus && !matchesAnySession) return false;
      }

      if (q) {
        const haystack = [
          item.staffName,
          item.staffEmail,
          item.staffRole,
          item.date,
          ...(item.sessions || []).map((s) => s.locationName),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [reportItems, activeStatusTab, search]);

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
    setDebouncedSearch('');
    setActiveStatusTab('ALL');
    setSelectedDatePreset('TODAY');
  };

  const isClockedIn = statusData?.clockedIn ?? false;
  const activeRecord = statusData?.activeRecord;

  return (
    <div>
      <FullScreenLoader
        show={loading || actionLoading}
        text={actionLoading ? 'Registering Shift Attendance...' : 'Loading Attendance & Shift Ledger...'}
        subtext="Verifying geofence coordinates and shift duty ledger..."
      />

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
            GPS verified clock-in, {geofenceRadius}m geofence validation, and staff shift logs.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={() => fetchStatusAndReport(true)}
            className="btn-secondary"
            disabled={loading || reportLoading}
            style={{ fontSize: '0.8rem', padding: '0.45rem 0.85rem' }}
          >
            <RefreshCw size={14} className={loading || reportLoading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {canExport && (
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exporting}
              className="btn-primary"
              style={{ fontSize: '0.85rem', padding: '0.5rem 0.95rem' }}
            >
              <FileDown size={15} />
              <span>{exporting ? 'Exporting...' : 'Export PDF'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          style={{
            background: '#FEE2E2',
            border: '1px solid #FECACA',
            padding: '0.75rem 1rem',
            borderRadius: 8,
            color: '#991B1B',
            marginBottom: '1.5rem',
            fontSize: '0.875rem',
          }}
        >
          {error}
        </div>
      )}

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
                    Clock In Time: <strong>{activeRecord?.clockInTime || 'Today'}</strong> at{' '}
                    <strong>{activeRecord?.locationName || 'HQ'}</strong>
                  </span>
                ) : (
                  <span>Verify your device GPS location within {geofenceRadius}m to register for today&apos;s shift.</span>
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
                {actionLoading ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <span>Recording...</span>
                  </span>
                ) : (
                  <span>Clock Out Shift</span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClockIn}
                disabled={actionLoading}
                className="btn-primary"
                style={{ padding: '0.6rem 1.25rem' }}
              >
                {actionLoading ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <ActivityIndicator size="small" color="#1A1200" />
                    <span>Verifying GPS...</span>
                  </span>
                ) : (
                  <span>Clock In Shift</span>
                )}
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
            <span style={{ color: '#6B7280' }}>Browser GPS Latitude / Longitude:</span>
            <div className="ops-mono" style={{ fontWeight: 600, color: locationError && !currentCoords ? '#B91C1C' : '#111827', marginTop: 2 }}>
              {currentCoords
                ? `${currentCoords.lat.toFixed(5)}, ${currentCoords.lng.toFixed(5)} (±${Math.round(currentCoords.accuracy)}m)`
                : locationError
                ? 'Location Permission Denied'
                : 'Acquiring GPS fix...'}
            </div>
          </div>

          <div>
            <span style={{ color: '#6B7280' }}>Geofence Target Office:</span>
            <div style={{ fontWeight: 600, color: '#111827', marginTop: 2 }}>
              {statusData?.geofence?.organizationName || 'LogiSphere Fleet HQ'}
            </div>
          </div>

          <div>
            <span style={{ color: '#6B7280' }}>Distance to Headquarters ({geofenceRadius}m Radius):</span>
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
              {distanceMeters !== null ? (
                <>
                  {isWithinGeofence ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  <span>
                    {distanceMeters}m ({isWithinGeofence ? 'Within Geofence' : 'Outside Perimeter'})
                  </span>
                </>
              ) : locationError ? (
                <span style={{ color: '#B91C1C' }}>Location Required</span>
              ) : (
                'Calculating...'
              )}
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
