import React from 'react';
import { ActivityIndicator } from './Loader';

export interface LoadingStateProps {
  message?: string;
  variant?: 'spinner' | 'skeleton';
  rows?: number;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  message = 'Loading...',
  variant = 'spinner',
  rows = 4,
  className = '',
}) => {
  if (variant === 'skeleton') {
    return (
      <div
        className={className}
        role="status"
        aria-label={message}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          padding: '1rem 0',
        }}
      >
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            style={{
              height: 56,
              borderRadius: 10,
              background: 'linear-gradient(90deg, #F3F4F6 25%, #E5E7EB 50%, #F3F4F6 75%)',
              opacity: 1 - idx * 0.12,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className={className}
      role="status"
      aria-label={message}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3rem 1.5rem',
        gap: '0.85rem',
        color: '#6B7280',
      }}
    >
      <ActivityIndicator size="large" color="#F59E0B" />
      {message && (
        <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#4B5563' }}>
          {message}
        </span>
      )}
    </div>
  );
};

export default LoadingState;
