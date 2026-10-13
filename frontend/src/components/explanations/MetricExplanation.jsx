import React from 'react';
import { HelpCircle } from 'lucide-react';

/**
 * MetricExplanation
 * Renders a metric card with a human-understandable definition
 * alongside its technical identity.
 */
const MetricExplanation = ({
  name,
  userFriendlyName,
  explanation,
  value,
  status = null, // 'Good' | 'Moderate' | 'Review' | null
  statusType = 'neutral',
  technicalFormula = null,
  className = ""
}) => {
  const getBadgeStyle = () => {
    switch (statusType) {
      case 'pass':
      case 'good':
        return 'bg-[rgba(52,211,153,0.15)] text-[var(--green)] border-[rgba(52,211,153,0.3)]';
      case 'warning':
      case 'review':
        return 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border-[rgba(255,159,10,0.3)]';
      case 'danger':
        return 'bg-[rgba(255,69,58,0.15)] text-[var(--red)] border-[rgba(255,69,58,0.3)]';
      default:
        return 'bg-[rgba(99,102,241,0.12)] text-[var(--accent)] border-[rgba(99,102,241,0.25)]';
    }
  };

  return (
    <div className={`glass-strong p-5 rounded-2xl border border-[var(--glass-border)] flex flex-col justify-between gap-3 ${className}`}>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-text">
            {name}
          </span>
          {status && (
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${getBadgeStyle()}`}>
              {status}
            </span>
          )}
        </div>

        {userFriendlyName && (
          <div className="text-xs font-semibold text-[var(--accent)]">
            {userFriendlyName}
          </div>
        )}

        {explanation && (
          <p className="text-xs text-text-muted leading-relaxed m-0 pt-0.5">
            {explanation}
          </p>
        )}
      </div>

      <div className="pt-2 border-t border-[var(--glass-border)] flex items-baseline justify-between gap-2">
        <span className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight font-mono">
          {value != null ? value : 'N/A'}
        </span>
        {technicalFormula && (
          <span className="text-[10px] font-mono text-text-muted opacity-75 truncate" title={technicalFormula}>
            {technicalFormula}
          </span>
        )}
      </div>
    </div>
  );
};

export default MetricExplanation;
