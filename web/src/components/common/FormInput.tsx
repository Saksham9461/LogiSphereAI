import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface FormInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  error?: string;
  helperText?: string;
  isPassword?: boolean;
  rightElement?: React.ReactNode;
  containerClassName?: string;
}

export const FormInput: React.FC<FormInputProps> = ({
  label,
  error,
  helperText,
  isPassword,
  type,
  rightElement,
  containerClassName = '',
  className = '',
  id,
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [showPassword, setShowPassword] = useState(false);

  const isPasswordInput = Boolean(isPassword || type === 'password');
  const effectiveType = isPasswordInput ? (showPassword ? 'text' : 'password') : type || 'text';

  return (
    <div className={containerClassName} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <label htmlFor={inputId} className="form-label" style={{ marginBottom: 0 }}>
        {label}
      </label>

      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          id={inputId}
          type={effectiveType}
          className={`form-input ${error ? 'error' : ''} ${className}`.trim()}
          style={{
            paddingRight: isPasswordInput || rightElement ? 44 : 14,
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
          {...props}
        />

        {isPasswordInput ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            style={{
              position: 'absolute',
              right: 12,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 30,
              height: 30,
              color: showPassword ? '#F59E0B' : '#6B7280',
              cursor: 'pointer',
            }}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        ) : rightElement ? (
          <div
            style={{
              position: 'absolute',
              right: 12,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            {rightElement}
          </div>
        ) : null}
      </div>

      {error ? (
        <span id={`${inputId}-error`} style={{ fontSize: '0.78rem', color: '#EF4444', fontWeight: 500 }}>
          {error}
        </span>
      ) : helperText ? (
        <span id={`${inputId}-helper`} style={{ fontSize: '0.78rem', color: '#6B7280' }}>
          {helperText}
        </span>
      ) : null}
    </div>
  );
};

export default FormInput;
