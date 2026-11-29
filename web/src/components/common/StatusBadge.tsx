import React from 'react';

export interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

interface StatusStyle {
  label: string;
  color: string;
  bg: string;
  border: string;
}

const STATUS_MAP: Record<string, StatusStyle> = {
  // Vehicle & Driver Availability
  AVAILABLE: { label: 'Available', color: '#065F46', bg: '#D1FAE5', border: '#A7F3D0' },
  ON_TRIP: { label: 'On Trip', color: '#1E40AF', bg: '#DBEAFE', border: '#BFDBFE' },
  IN_SHOP: { label: 'In Shop', color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  RETIRED: { label: 'Retired', color: '#4B5563', bg: '#F3F4F6', border: '#E5E7EB' },
  OFF_DUTY: { label: 'Off Duty', color: '#4B5563', bg: '#F3F4F6', border: '#E5E7EB' },
  SUSPENDED: { label: 'Suspended', color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },

  // Approval & Lifecycle
  PENDING: { label: 'Pending', color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  PENDING_APPROVAL: { label: 'Pending Approval', color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  ACTIVE: { label: 'Active', color: '#065F46', bg: '#D1FAE5', border: '#A7F3D0' },
  ACCEPTED: { label: 'Accepted', color: '#1E40AF', bg: '#DBEAFE', border: '#BFDBFE' },
  ASSIGNED: { label: 'Assigned', color: '#1E40AF', bg: '#DBEAFE', border: '#BFDBFE' },
  DISPATCHED: { label: 'Dispatched', color: '#1E40AF', bg: '#DBEAFE', border: '#BFDBFE' },
  STARTED: { label: 'Started', color: '#0F766E', bg: '#CCFBF1', border: '#99F6E4' },
  GOING_TO_PICKUP: { label: 'Going to Pickup', color: '#6D28D9', bg: '#EDE9FE', border: '#DDD6FE' },
  ARRIVED_AT_PICKUP: { label: 'Arrived at Pickup', color: '#BE185D', bg: '#FCE7F3', border: '#FBCFE8' },
  PICKED_UP: { label: 'Picked Up', color: '#1D4ED8', bg: '#DBEAFE', border: '#BFDBFE' },
  IN_TRANSIT: { label: 'In Transit', color: '#1E40AF', bg: '#DBEAFE', border: '#BFDBFE' },
  INTERRUPTED: { label: 'Breakdown / Interrupted', color: '#9F1239', bg: '#FFE4E6', border: '#FECDD3' },
  BREAKDOWN: { label: 'Breakdown', color: '#9F1239', bg: '#FFE4E6', border: '#FECDD3' },
  ARRIVED_AT_DROP: { label: 'Arrived at Drop', color: '#047857', bg: '#D1FAE5', border: '#A7F3D0' },
  DELIVERED: { label: 'Delivered', color: '#15803D', bg: '#DCFCE7', border: '#BBF7D0' },
  COMPLETED: { label: 'Completed', color: '#15803D', bg: '#DCFCE7', border: '#BBF7D0' },
  CANCELLED: { label: 'Cancelled', color: '#9F1239', bg: '#FFE4E6', border: '#FECDD3' },
  REJECTED: { label: 'Rejected', color: '#991B1B', bg: '#FEE2E2', border: '#FECACA' },
  EXPIRED: { label: 'Expired', color: '#991B1B', bg: '#FEE2E2', border: '#FECACA' },

  // Attendance & Shifts
  CLOCKED_IN: { label: 'Clocked In', color: '#065F46', bg: '#D1FAE5', border: '#A7F3D0' },
  IN_PROGRESS: { label: 'In Progress', color: '#1E40AF', bg: '#DBEAFE', border: '#BFDBFE' },
  AUTO_CLOSED: { label: 'Auto Closed', color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  NOT_CLOCKED_IN: { label: 'Not Clocked In', color: '#4B5563', bg: '#F3F4F6', border: '#E5E7EB' },

  // Priority & Severity
  HIGH: { label: 'High', color: '#991B1B', bg: '#FEE2E2', border: '#FECACA' },
  CRITICAL: { label: 'Critical', color: '#991B1B', bg: '#FEE2E2', border: '#FECACA' },
  MEDIUM: { label: 'Medium', color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  LOW: { label: 'Low', color: '#065F46', bg: '#D1FAE5', border: '#A7F3D0' },
  ACKNOWLEDGED: { label: 'Acknowledged', color: '#92400E', bg: '#FEF3C7', border: '#FDE68A' },
  RESOLVED: { label: 'Resolved', color: '#065F46', bg: '#D1FAE5', border: '#A7F3D0' },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  size = 'sm',
  className = '',
}) => {
  const key = String(status || '').toUpperCase().trim().replace(/\s+/g, '_');
  const config = STATUS_MAP[key] || {
    label: status ? String(status).replace(/_/g, ' ') : 'Unknown',
    color: '#374151',
    bg: '#F3F4F6',
    border: '#E5E7EB',
  };

  return (
    <span
      className={`status-badge ${className}`.trim()}
      style={{
        color: config.color,
        backgroundColor: config.bg,
        border: `1px solid ${config.border}`,
        padding: size === 'md' ? '0.32rem 0.75rem' : '0.22rem 0.6rem',
        fontSize: size === 'md' ? '0.75rem' : '0.7rem',
      }}
    >
      {label ?? config.label}
    </span>
  );
};

export default StatusBadge;
