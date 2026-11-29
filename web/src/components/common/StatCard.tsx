import React from 'react';

export interface StatCardProps {
  label: string;
  value: string | number;
  accentColor?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  trend?: {
    value: string;
    positive?: boolean;
  };
  onClick?: () => void;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  accentColor = '#F59E0B',
  subtitle,
  icon,
  trend,
  onClick,
  className = '',
}) => {
  return (
    <div
      className={`stat-card ${className}`.trim()}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{
        borderLeftColor: accentColor,
        cursor: onClick ? 'pointer' : 'default',
        transition: onClick ? 'transform 0.15s ease, box-shadow 0.15s ease' : undefined,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <span className="stat-label">{label}</span>
        {icon && (
          <span style={{ color: accentColor, display: 'inline-flex', flexShrink: 0 }}>
            {icon}
          </span>
        )}
      </div>

      <div className="stat-value">{value}</div>

      {(subtitle || trend) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            marginTop: '0.2rem',
            fontSize: '0.78rem',
            color: '#4B5563',
            flexWrap: 'wrap',
          }}
        >
          {trend && (
            <span
              style={{
                fontWeight: 700,
                color: trend.positive === false ? '#EF4444' : '#10B981',
              }}
            >
              {trend.value}
            </span>
          )}
          {subtitle && <span>{subtitle}</span>}
        </div>
      )}
    </div>
  );
};

export default StatCard;
