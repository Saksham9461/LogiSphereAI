import React from 'react';
import { Check, X } from 'lucide-react';

export interface PasswordChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  matchesConfirm: boolean;
}

export function evaluatePasswordChecks(
  newPassword: string,
  confirmPassword: string
): PasswordChecks {
  return {
    minLength: newPassword.length >= 8,
    hasUpper: /[A-Z]/.test(newPassword),
    hasLower: /[a-z]/.test(newPassword),
    hasNumber: /[0-9]/.test(newPassword),
    hasSpecial: /[^A-Za-z0-9]/.test(newPassword),
    matchesConfirm: newPassword.length > 0 && newPassword === confirmPassword,
  };
}

export function isPasswordValid(checks: PasswordChecks): boolean {
  return (
    checks.minLength &&
    checks.hasUpper &&
    checks.hasLower &&
    checks.hasNumber &&
    checks.hasSpecial &&
    checks.matchesConfirm
  );
}

interface PasswordRequirementsProps {
  checks: PasswordChecks;
}

const REQUIREMENT_ITEMS: Array<{ key: keyof PasswordChecks; label: string }> = [
  { key: 'minLength', label: 'At least 8 characters long' },
  { key: 'hasUpper', label: 'Contains an uppercase letter (A-Z)' },
  { key: 'hasLower', label: 'Contains a lowercase letter (a-z)' },
  { key: 'hasNumber', label: 'Contains a number (0-9)' },
  { key: 'hasSpecial', label: 'Contains a special character (!@#$%^&*)' },
  { key: 'matchesConfirm', label: 'New passwords match' },
];

export const PasswordRequirements: React.FC<PasswordRequirementsProps> = ({ checks }) => {
  return (
    <div
      style={{
        background: '#F9FAFB',
        border: '1px solid #E5E7EB',
        borderRadius: 8,
        padding: '0.75rem 0.9rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.4rem',
      }}
    >
      <div
        style={{
          fontSize: '0.75rem',
          fontWeight: 700,
          color: '#374151',
          marginBottom: '0.15rem',
        }}
      >
        Password Requirements:
      </div>
      {REQUIREMENT_ITEMS.map(({ key, label }) => {
        const valid = checks[key];
        return (
          <div
            key={key}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.78rem',
              color: valid ? '#047857' : '#6B7280',
              fontWeight: valid ? 600 : 400,
            }}
          >
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: valid ? '#D1FAE5' : '#E5E7EB',
                color: valid ? '#059669' : '#6B7280',
                flexShrink: 0,
              }}
            >
              {valid ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={2.5} />}
            </span>
            <span>{label}</span>
          </div>
        );
      })}
    </div>
  );
};
