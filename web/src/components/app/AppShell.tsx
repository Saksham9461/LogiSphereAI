// ==============================================================================
// LogiSphere AI — Executive Authenticated Application Shell
// Role-aware responsive navigation, live telemetry clock, emergency SOS ribbon,
// collapsible desktop sidebar, and mobile drawer matching App/src/ architecture.
// ==============================================================================

import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Truck,
  Users,
  Navigation,
  Map,
  MapPin,
  Clock,
  FileText,
  Wrench,
  Fuel,
  AlertTriangle,
  ShieldAlert,
  MessageSquare,
  Sparkles,
  Leaf,
  TrendingUp,
  BarChart3,
  Menu,
  X,
  Building2,
  Shield,
  ChevronRight,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../stores/authStore';
import {
  CanonicalRole,
  Permission,
  getNavItemsForRole,
  hasPermission,
  normalizeRole,
} from '../../utils/rbac';
import { alertService } from '../../services/alertService';
import { attendanceService } from '../../services/attendanceService';
import { geofenceMonitor, type GeofenceExitEvent } from '../../services/geofenceMonitor';
import { chatService } from '../../services/chatService';
import { sosSyncWorker } from '../../services/sosSyncWorker';
import { operationalCache } from '../../utils/memoryCache';
import { NotificationBellDropdown } from '../notifications/NotificationBellDropdown';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { Modal } from '../common/Modal';

// Icon map for dynamic navigation
const ICON_MAP: Record<string, React.ElementType> = {
  LayoutDashboard,
  Truck,
  Users,
  Navigation,
  Map,
  MapPin,
  Clock,
  FileText,
  Wrench,
  Fuel,
  AlertTriangle,
  ShieldAlert,
  MessageSquare,
  Sparkles,
  Leaf,
  TrendingUp,
  BarChart3,
  UserPlus,
};

interface AppShellProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onSignOut?: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  children,
}) => {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  const [liveTime, setLiveTime] = useState('');
  const [activeAlertCount, setActiveAlertCount] = useState(0);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [sosConfirmOpen, setSosConfirmOpen] = useState(false);
  const [sosTriggering, setSosTriggering] = useState(false);
  const [sosFeedback, setSosFeedback] = useState<{ title: string; message: string } | null>(null);
  const [clockInStatus, setClockInStatus] = useState<'loading' | 'clocked_in' | 'not_clocked_in'>('loading');
  const [showClockInRequiredModal, setShowClockInRequiredModal] = useState(false);
  const [geofenceExitEvent, setGeofenceExitEvent] = useState<GeofenceExitEvent | null>(null);

  // Resize listener for responsive desktop collapse vs mobile drawer (768px mobile breakpoint)
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (!mobile) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Prevent background scrolling on small devices when mobile sidebar is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.classList.add('sidebar-open');
      document.documentElement.classList.add('sidebar-open');
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.classList.remove('sidebar-open');
        document.documentElement.classList.remove('sidebar-open');
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [mobileOpen]);

  // Global observer to lock background body scroll and dismiss modal when clicking backdrop
  useEffect(() => {
    const checkModalState = () => {
      const hasModal = !!document.querySelector('.modal-overlay, .admin-modal-overlay');
      if (hasModal) {
        document.documentElement.classList.add('modal-open');
        document.body.classList.add('modal-open');
      } else {
        document.documentElement.classList.remove('modal-open');
        document.body.classList.remove('modal-open');
      }
    };

    const observer = new MutationObserver(() => {
      checkModalState();
    });

    observer.observe(document.body, { childList: true, subtree: true });
    checkModalState();

    const handleGlobalOverlayClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.classList.contains('modal-overlay') || target.classList.contains('admin-modal-overlay'))
      ) {
        // Find close or cancel button inside the modal and trigger click
        const closeBtn = target.querySelector<HTMLButtonElement>(
          'button[aria-label="Close"], button.admin-modal-close, button.btn-secondary, button:has(svg)'
        );
        if (closeBtn) {
          closeBtn.click();
        }
      }
    };

    document.addEventListener('click', handleGlobalOverlayClick);

    return () => {
      observer.disconnect();
      document.removeEventListener('click', handleGlobalOverlayClick);
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
    };
  }, []);

  // Derive allowed navigation items from RBAC
  const navItems = getNavItemsForRole(user?.role);
  const canonicalRole = normalizeRole(user?.role);
  const isDriverSosAllowed =
    canonicalRole === CanonicalRole.DRIVER && hasPermission(user?.role, Permission.SOS_TRIGGER);

  const handleConfirmTriggerSos = async () => {
    if (sosTriggering) return;
    setSosTriggering(true);
    try {
      let latitude: number | null = null;
      let longitude: number | null = null;

      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 4000,
              maximumAge: 10000,
            });
          });
          latitude = position.coords.latitude;
          longitude = position.coords.longitude;
        } catch {
          // Proceed without GPS coordinates if browser geolocation is unavailable/denied
        }
      }

      await alertService.triggerSOS({
        latitude,
        longitude,
        message: 'Emergency SOS triggered by driver from web console',
      });
      setSosConfirmOpen(false);
      setSosFeedback({
        title: 'Emergency SOS Dispatched',
        message:
          latitude !== null && longitude !== null
            ? `Your emergency distress signal has been sent with coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)}). Fleet managers and dispatchers have been notified.`
            : 'Your emergency distress signal has been sent to fleet managers and dispatchers immediately.',
      });
    } catch (err: unknown) {
      setSosConfirmOpen(false);
      const errMsg =
        err instanceof Error ? err.message : 'Unable to dispatch SOS alert. Please retry or call emergency services.';
      setSosFeedback({
        title: 'SOS Dispatch Failed',
        message: errMsg,
      });
    } finally {
      setSosTriggering(false);
    }
  };

  // Live operational clock (strictly 12-hour format: hh:mm:ss AM/PM)
  useEffect(() => {
    const update = () => {
      const now = new Date();
      let hours = now.getHours();
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      const formattedHours = String(hours ? hours : 12).padStart(2, '0');
      setLiveTime(`${formattedHours}:${minutes}:${seconds} ${ampm}`);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  // Poll and subscribe to Emergency Alerts
  useEffect(() => {
    let cleanupWs: (() => void) | undefined;

    const fetchCounts = async () => {
      try {
        const count = await alertService.getActiveCount();
        setActiveAlertCount(count);
      } catch {
        // Fallback gracefully
      }
    };

    fetchCounts();
    const pollInterval = setInterval(fetchCounts, 30000);

    // Start offline SOS background sync worker
    sosSyncWorker.init();

    // Live WebSocket connection for SOS notifications
    cleanupWs = alertService.connectAlertsWs({
      onAlertCreated: () => {
        operationalCache.invalidate(['alerts:']);
        setActiveAlertCount((prev) => prev + 1);
      },
      onAlertResolved: () => {
        operationalCache.invalidate(['alerts:']);
        setActiveAlertCount((prev) => Math.max(0, prev - 1));
      },
    });

    // Live WebSocket connection for chat notifications
    const cleanupChatWs = chatService.connectChatWs({});

    return () => {
      clearInterval(pollInterval);
      sosSyncWorker.stop();
      if (cleanupWs) cleanupWs();
      if (cleanupChatWs) cleanupChatWs();
    };
  }, []);

  // Track attendance clock-in state to enforce mobile-equivalent module gate
  useEffect(() => {
    let active = true;
    const loadAttendance = async () => {
      try {
        const res = await attendanceService.getStatus();
        if (!active) return;
        setClockInStatus(res.clockedIn ? 'clocked_in' : 'not_clocked_in');
        if (res.clockedIn && res.geofence?.latitude && res.geofence?.longitude) {
          const shiftKey = String(
            res.activeRecord?.id || res.activeRecord?.clockInTime || `${user?.id || 'user'}-active`
          );
          geofenceMonitor.start({
            shiftKey,
            geofence: {
              latitude: Number(res.geofence.latitude),
              longitude: Number(res.geofence.longitude),
              geofenceRadius: Number(res.geofence.geofenceRadius || 500),
              organizationName: res.geofence.organizationName,
            },
            onExit: (evt) => {
              setShowClockInRequiredModal(false);
              setGeofenceExitEvent(evt);
            },
          });
        } else {
          geofenceMonitor.stop();
        }
      } catch {
        // Keep current/loading state if network check fails
      }
    };
    loadAttendance();

    const onAttendanceChanged = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (typeof detail?.clockedIn === 'boolean') {
        setClockInStatus(detail.clockedIn ? 'clocked_in' : 'not_clocked_in');
        if (detail.clockedIn) {
          setShowClockInRequiredModal(false);
          void loadAttendance();
        } else {
          geofenceMonitor.stop();
        }
      } else {
        void loadAttendance();
      }
    };
    window.addEventListener('logisphere:attendance-changed', onAttendanceChanged);
    return () => {
      active = false;
      geofenceMonitor.stop();
      window.removeEventListener('logisphere:attendance-changed', onAttendanceChanged);
    };
  }, [user?.id]);

  // Screens always accessible regardless of clock-in state (matching mobile CustomTabBar)
  const CLOCK_IN_EXEMPT = new Set(['dashboard', 'profile']);

  // Guard direct URL hash navigation when user is not clocked in
  useEffect(() => {
    if (clockInStatus === 'not_clocked_in' && !CLOCK_IN_EXEMPT.has(currentRoute) && !geofenceExitEvent) {
      setShowClockInRequiredModal(true);
      onNavigate('dashboard');
    }
  }, [clockInStatus, currentRoute, onNavigate, geofenceExitEvent]);

  const handleNavClick = (key: string) => {
    if (clockInStatus === 'not_clocked_in' && !CLOCK_IN_EXEMPT.has(key)) {
      if (isMobile) {
        setMobileOpen(false);
      }
      setShowClockInRequiredModal(true);
      return;
    }
    onNavigate(key);
    if (isMobile) {
      setMobileOpen(false);
    }
  };

  const handleToggleSidebar = () => {
    if (isMobile) {
      setMobileOpen((prev) => !prev);
    } else {
      setDesktopCollapsed((prev) => !prev);
    }
  };

  const getRoleBadgeStyle = (role: CanonicalRole) => {
    switch (role) {
      case CanonicalRole.MANAGER:
        return { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A', label: 'Fleet Manager' };
      case CanonicalRole.DISPATCHER:
        return { bg: '#DBEAFE', color: '#1E40AF', border: '#BFDBFE', label: 'Dispatcher' };
      case CanonicalRole.SAFETY_OFFICER:
        return { bg: '#FEE2E2', color: '#991B1B', border: '#FECACA', label: 'Safety Officer' };
      case CanonicalRole.FINANCE:
        return { bg: '#E0E7FF', color: '#3730A3', border: '#C7D2FE', label: 'Financial Analyst' };
      case CanonicalRole.DRIVER:
        return { bg: '#D1FAE5', color: '#065F46', border: '#A7F3D0', label: 'Fleet Driver' };
      default:
        return { bg: '#F3F4F6', color: '#374151', border: '#E5E7EB', label: 'User' };
    }
  };

  const roleStyle = getRoleBadgeStyle(canonicalRole);
  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'US';

  const orgName = user?.organizationName || 'LogiSphere Fleet Operations';

  return (
    <div className="app-layout">
      {/* Mobile Backdrop (ONLY on mobile screens <= 1024px when drawer is open) */}
      {isMobile && mobileOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Responsive Left Sidebar (collapsible desktop rail / slide-in mobile drawer) */}
      <aside
        className={`app-sidebar ${isMobile && mobileOpen ? 'open' : ''} ${
          !isMobile && desktopCollapsed ? 'collapsed' : ''
        }`}
      >
        {/* Sidebar Header */}
        <div className="sidebar-header">
          <img
            src="/logo.png"
            alt="LogiSphere AI"
            style={{ width: 34, height: 34, objectFit: 'contain', flexShrink: 0 }}
            onError={(e) => {
              (e.currentTarget as HTMLElement).style.display = 'none';
            }}
          />
          <div className="sidebar-full-only" style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#111827', letterSpacing: '-0.02em' }}>
              LogiSphere<span style={{ color: '#F59E0B' }}> AI</span>
            </div>
          </div>

          {/* Close button for mobile drawer */}
          {isMobile && (
            <button
              type="button"
              className="mobile-close-btn"
              onClick={() => setMobileOpen(false)}
              style={{
                background: 'none',
                border: 'none',
                color: '#6B7280',
                cursor: 'pointer',
                padding: '0.25rem',
              }}
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          )}
        </div>

        {/* Organization Tenancy Context Badge */}
        <div
          style={{
            padding: desktopCollapsed && !isMobile ? '0.75rem 0.5rem' : '0.75rem 1rem',
            margin: desktopCollapsed && !isMobile ? '0.75rem 0.5rem 0 0.5rem' : '0.75rem 0.75rem 0 0.75rem',
            background: '#F9FAFB',
            border: '1px solid #E5E7EB',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: desktopCollapsed && !isMobile ? 'center' : 'flex-start',
            gap: '0.5rem',
          }}
          title={orgName}
        >
          <Building2 size={16} color="#6B7280" style={{ flexShrink: 0 }} />
          <div className="sidebar-full-only" style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: '0.72rem',
                color: '#6B7280',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.04em',
              }}
            >
              Active Organization
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#111827',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={orgName}
            >
              {orgName}
            </div>
          </div>
        </div>

        {/* Dynamic RBAC Nav Items */}
        <nav className="sidebar-nav">
          <div
            className="sidebar-full-only"
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: '#9CA3AF',
              letterSpacing: '0.06em',
              padding: '0.5rem 0.5rem 0.25rem 0.5rem',
            }}
          >
            Operations Modules
          </div>

          {navItems.map((item) => {
            const IconComponent = ICON_MAP[item.iconName] || LayoutDashboard;
            const isActive = currentRoute === item.key;
            const isAlertItem = item.key === 'alerts';

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`sidebar-item ${isActive ? 'active' : ''}`}
                title={desktopCollapsed && !isMobile ? item.label : undefined}
              >
                <IconComponent
                  size={18}
                  style={{ flexShrink: 0 }}
                  color={isActive ? '#B45309' : isAlertItem && activeAlertCount > 0 ? '#DC2626' : '#6B7280'}
                />
                <span className="sidebar-full-only" style={{ flex: 1, textAlign: 'left' }}>
                  {item.label}
                </span>
                {isAlertItem && activeAlertCount > 0 && (
                  <span className="sidebar-badge">
                    {activeAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer with Sign Out */}
        <div className="sidebar-footer">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: desktopCollapsed && !isMobile ? 'center' : 'flex-start',
              gap: '0.75rem',
              marginBottom: '0.75rem',
              width: '100%',
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: '#FEF3C7',
                border: '1px solid #FDE68A',
                color: '#B45309',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '0.85rem',
                flexShrink: 0,
              }}
              title={user?.name || user?.email}
            >
              {initials}
            </div>
            <div className="sidebar-full-only" style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  color: '#111827',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {user?.name || user?.email}
              </div>
              <div
                style={{
                  fontSize: '0.72rem',
                  color: roleStyle.color,
                  fontWeight: 600,
                }}
              >
                {roleStyle.label}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Operations Canvas */}
      <div className="app-main">
        {/* Top Header */}
        <header className="app-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <button
              type="button"
              onClick={handleToggleSidebar}
              style={{
                background: 'none',
                border: 'none',
                color: '#4B5563',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '0.25rem',
                borderRadius: 6,
              }}
              className="sidebar-toggle-btn"
              title={isMobile ? 'Toggle menu' : desktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label="Toggle navigation menu"
            >
              <Menu size={22} />
            </button>

            {/* Greeting + Breadcrumb */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.875rem', minWidth: 0 }}>
              <span
                style={{
                  fontWeight: 700,
                  color: '#111827',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: 180,
                }}
              >
                Hey! {user?.name || 'User'}
              </span>
              <span className="header-breadcrumb-root" style={{ color: '#D1D5DB' }}>|</span>
              <span className="header-breadcrumb-root" style={{ color: '#6B7280' }}>LogiSphere</span>
              <ChevronRight className="header-breadcrumb-root" size={14} color="#9CA3AF" />
              <span className="header-breadcrumb-root" style={{ fontWeight: 700, color: '#111827', textTransform: 'capitalize' }}>
                {currentRoute.replace(/-/g, ' ')}
              </span>
            </div>
          </div>

          {/* Right Header Status Ribbon */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {/* Live Operational Clock */}
            <div
              className="ops-mono header-clock"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#4B5563',
                background: '#F9FAFB',
                padding: '0.35rem 0.65rem',
                borderRadius: 6,
                border: '1px solid #E5E7EB',
              }}
            >
              <div
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#10B981',
                }}
              />
              <span>{liveTime || '12:00:00 AM'}</span>
            </div>

            {/* Persistent Driver Emergency SOS Trigger */}
            {isDriverSosAllowed && (
              <button
                type="button"
                onClick={() => setSosConfirmOpen(true)}
                aria-label="Trigger Emergency SOS"
                title="Trigger Emergency SOS"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: '#DC2626',
                  color: '#FFFFFF',
                  border: '1px solid #B91C1C',
                  borderRadius: 999,
                  padding: '0.38rem 0.85rem',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(220, 38, 38, 0.35)',
                  flexShrink: 0,
                }}
              >
                <ShieldAlert size={15} />
                <span>SOS</span>
              </button>
            )}

            {/* Active Emergency SOS Alert Pill */}
            {activeAlertCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="header-sos-pill"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: '#FEE2E2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  borderRadius: 999,
                  padding: '0.35rem 0.75rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <AlertTriangle size={15} />
                <span className="header-sos-text">{activeAlertCount} SOS Alert{activeAlertCount === 1 ? '' : 's'} Active</span>
                <span className="header-sos-badge">{activeAlertCount}</span>
              </button>
            )}

            {/* Role Badge */}
            <div
              className="header-role-badge"
              style={{
                background: roleStyle.bg,
                color: roleStyle.color,
                border: `1px solid ${roleStyle.border}`,
                padding: '0.25rem 0.65rem',
                borderRadius: 999,
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <Shield size={13} />
              <span>{roleStyle.label}</span>
            </div>

            {/* Notification Bell Dropdown */}
            <NotificationBellDropdown onNavigate={onNavigate} />

            {/* User Profile Pill */}
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '0.25rem',
              }}
              title="View Account Profile"
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: '#F59E0B',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                }}
              >
                {initials}
              </div>
            </button>
          </div>
        </header>

        {/* Global Emergency Alert Banner if any SOS is active */}
        {!bannerDismissed && activeAlertCount > 0 && currentRoute !== 'alerts' && (
          <div
            style={{
              background: '#FEF2F2',
              borderBottom: '1px solid #FCA5A5',
              padding: '0.75rem 1.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: '#991B1B',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.875rem' }}>
              <AlertTriangle size={18} color="#DC2626" style={{ flexShrink: 0 }} />
              <span>
                <strong>CRITICAL NOTICE:</strong> {activeAlertCount} active Emergency SOS incident(s) require
                dispatch review and coordinator acknowledgement.
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="btn-danger"
                style={{ height: 'auto', padding: '0.35rem 0.75rem', fontSize: '0.8rem', borderRadius: 8 }}
              >
                Review SOS Alerts
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#991B1B',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.3rem',
                  borderRadius: 6,
                  transition: 'all 0.15s ease',
                }}
                title="Dismiss Notice"
                aria-label="Dismiss Emergency Notice"
              >
                <X size={18} />
              </button>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="app-content">{children}</main>
      </div>

      {/* Driver Emergency SOS Confirmation & Feedback Dialogs */}
      <ConfirmationDialog
        isOpen={sosConfirmOpen}
        onClose={() => setSosConfirmOpen(false)}
        onConfirm={handleConfirmTriggerSos}
        title="Trigger Emergency SOS"
        message={
          'Are you sure you want to trigger an Emergency SOS alert?\n\nThis will immediately notify fleet managers and dispatchers with your current location.'
        }
        confirmLabel="TRIGGER SOS"
        cancelLabel="Cancel"
        tone="danger"
        loading={sosTriggering}
      />

      <ConfirmationDialog
        isOpen={Boolean(sosFeedback)}
        onClose={() => setSosFeedback(null)}
        onConfirm={() => setSosFeedback(null)}
        title={sosFeedback?.title || 'SOS Status'}
        message={sosFeedback?.message || ''}
        confirmLabel="Understood"
        cancelLabel="Close"
        tone="primary"
      />

      {/* Clock-In Gate Modal (Matching Mobile CustomTabBar.tsx) */}
      <Modal
        isOpen={showClockInRequiredModal}
        onClose={() => setShowClockInRequiredModal(false)}
        title="⏱ Clock In Required"
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p style={{ margin: 0, fontSize: '0.92rem', color: '#374151', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
            {'You must clock in before accessing this module.\n\nPlease clock in from the Dashboard to start your shift.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setShowClockInRequiredModal(false);
                onNavigate('dashboard');
              }}
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      </Modal>

      {/* Geofence Exit Warning Modal */}
      <Modal
        isOpen={Boolean(geofenceExitEvent)}
        onClose={() => setGeofenceExitEvent(null)}
        title="Geofence Exit Detected"
        size="sm"
        closeOnBackdropClick={false}
        closeOnEscape={false}
        showCloseButton={false}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.75rem',
              padding: '0.9rem 1rem',
              borderRadius: 10,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
            }}
          >
            <ShieldAlert size={20} color="#DC2626" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#991B1B', marginBottom: 4 }}>
                You have exited the assigned geofence radius.
              </div>
              <div style={{ fontSize: '0.84rem', color: '#7F1D1D', lineHeight: 1.45 }}>
                Your attendance has been automatically clocked out to keep shift logs accurate.
              </div>
            </div>
          </div>

          {geofenceExitEvent && (
            <div
              style={{
                background: '#F9FAFB',
                border: '1px solid #E5E7EB',
                borderRadius: 10,
                padding: '0.85rem 1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                fontSize: '0.84rem',
                color: '#374151',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ color: '#6B7280' }}>Detected Exit Time</span>
                <strong style={{ color: '#111827' }}>{geofenceExitEvent.exitTime}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ color: '#6B7280' }}>Facility</span>
                <strong style={{ color: '#111827' }}>{geofenceExitEvent.organizationName}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ color: '#6B7280' }}>Distance Recorded</span>
                <strong style={{ color: '#DC2626' }}>
                  {geofenceExitEvent.distanceMeters}m (Limit: {geofenceExitEvent.geofenceRadius}m)
                </strong>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setGeofenceExitEvent(null);
                onNavigate('dashboard');
              }}
            >
              Understood
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
