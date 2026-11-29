import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface FilterChipOption {
  label: string;
  value: string;
}

export interface FilterChipProps {
  label: string;
  value: string;
  options: Array<FilterChipOption | string>;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}

function normalizeOptions(options: Array<FilterChipOption | string>): FilterChipOption[] {
  return options.map((opt) =>
    typeof opt === 'string' ? { label: opt, value: opt } : opt
  );
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  value,
  options,
  onChange,
  className = '',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const normalized = normalizeOptions(options);
  const selected = normalized.find((o) => o.value === value) || normalized[0];
  const isFiltered = normalized.length > 0 && value !== normalized[0].value;

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`filter-chip ${isFiltered || open ? 'active' : ''} ${className}`.trim()}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span style={{ color: '#6B7280', fontWeight: 600 }}>{label}:</span>
        <span style={{ fontWeight: 700, color: isFiltered || open ? '#92400E' : '#111827' }}>
          {selected?.label ?? value}
        </span>
        <ChevronDown
          size={15}
          style={{
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s ease',
            flexShrink: 0,
          }}
        />
      </button>

      {open && (
        <div
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            minWidth: 190,
            maxHeight: 260,
            overflowY: 'auto',
            background: '#FFFFFF',
            border: '1px solid #E5E7EB',
            borderRadius: 12,
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 4px 10px -4px rgba(0, 0, 0, 0.06)',
            padding: '0.35rem',
            zIndex: 55,
          }}
        >
          {normalized.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  padding: '0.5rem 0.7rem',
                  borderRadius: 8,
                  fontSize: '0.84rem',
                  fontWeight: isSelected ? 700 : 500,
                  color: isSelected ? '#92400E' : '#111827',
                  background: isSelected ? '#FEF3C7' : 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={14} color="#B45309" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default FilterChip;
