import React from 'react';
import { Inbox } from 'lucide-react';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode | EmptyStateAction;
  className?: string;
}

function isActionConfig(action: React.ReactNode | EmptyStateAction): action is EmptyStateAction {
  return (
    typeof action === 'object' &&
    action !== null &&
    !React.isValidElement(action) &&
    'label' in action &&
    'onClick' in action
  );
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '2.5rem 1.5rem',
        background: '#FFFFFF',
        border: '1px dashed #D1D5DB',
        borderRadius: 12,
        gap: '0.75rem',
      }}
    >
      <div
        style={{
          width: 52,
          height: 52,
          borderRadius: '50%',
          background: '#F9FAFB',
          border: '1px solid #E5E7EB',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#6B7280',
        }}
      >
        {icon ?? <Inbox size={24} />}
      </div>

      <div style={{ maxWidth: 380 }}>
        <h3
          style={{
            margin: 0,
            fontSize: '1rem',
            fontWeight: 700,
            color: '#111827',
          }}
        >
          {title}
        </h3>
        {description && (
          <p
            style={{
              margin: '0.35rem 0 0',
              fontSize: '0.875rem',
              color: '#6B7280',
              lineHeight: 1.5,
            }}
          >
            {description}
          </p>
        )}
      </div>

      {action && (
        <div style={{ marginTop: '0.35rem' }}>
          {isActionConfig(action) ? (
            <button
              type="button"
              className="btn-primary"
              onClick={action.onClick}
              style={{ height: 42, padding: '0 1.15rem' }}
            >
              {action.label}
            </button>
          ) : (
            action
          )}
        </div>
      )}
    </div>
  );
};

export default EmptyState;
