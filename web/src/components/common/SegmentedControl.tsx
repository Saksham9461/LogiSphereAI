import React from 'react';

export interface SegmentedOption {
  label: string;
  value: string;
  count?: number;
}

export interface SegmentedControlProps {
  options: Array<SegmentedOption | string>;
  value: string;
  onChange: (value: string) => void;
  fullWidth?: boolean;
  className?: string;
}

export const SegmentedControl: React.FC<SegmentedControlProps> = ({
  options,
  value,
  onChange,
  fullWidth = false,
  className = '',
}) => {
  const normalized: SegmentedOption[] = options.map((opt) =>
    typeof opt === 'string' ? { label: opt, value: opt } : opt
  );

  return (
    <div
      role="tablist"
      className={`segment-tabs ${className}`.trim()}
      style={fullWidth ? { display: 'flex', width: '100%' } : undefined}
    >
      {normalized.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={`segment-tab ${isActive ? 'active' : ''}`}
            style={fullWidth ? { flex: 1 } : undefined}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.05rem 0.4rem',
                  borderRadius: 999,
                  background: isActive ? '#FEF3C7' : '#E5E7EB',
                  color: isActive ? '#92400E' : '#4B5563',
                }}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default SegmentedControl;
