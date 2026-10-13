import React from 'react';
import { Sparkles, CheckCircle2, AlertTriangle, AlertCircle, Info } from 'lucide-react';

/**
 * FindingCard
 * Answers "What did we find?" with human-readable headline and factual summary.
 */
const FindingCard = ({
  title = "What did we find?",
  headline,
  summary,
  status = "neutral", // 'pass' | 'warning' | 'info' | 'neutral'
  badge = null,
  pills = null,
  children = null,
  className = ""
}) => {
  const getStatusStyles = () => {
    switch (status) {
      case 'pass':
      case 'success':
        return {
          icon: <CheckCircle2 size={18} />,
          iconBg: 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]',
          border: 'border-l-4 border-l-[var(--green)]',
          badgeBg: 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]'
        };
      case 'warning':
      case 'review':
        return {
          icon: <AlertTriangle size={18} />,
          iconBg: 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]',
          border: 'border-l-4 border-l-[var(--orange)]',
          badgeBg: 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]'
        };
      case 'info':
        return {
          icon: <Info size={18} />,
          iconBg: 'bg-[rgba(10,132,255,0.15)] text-[var(--blue)]',
          border: 'border-l-4 border-l-[var(--blue)]',
          badgeBg: 'bg-[rgba(10,132,255,0.15)] text-[var(--blue)]'
        };
      default:
        return {
          icon: <Sparkles size={18} />,
          iconBg: 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)]',
          border: 'border-l-4 border-l-[var(--accent)]',
          badgeBg: 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)]'
        };
    }
  };

  const style = getStatusStyles();

  return (
    <div className={`glass p-6 md:p-7 rounded-2xl border border-[var(--glass-border)] ${style.border} space-y-3 ${className}`}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-xl ${style.iconBg} flex items-center justify-center shrink-0`}>
            {style.icon}
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
            {title}
          </span>
        </div>
        {badge && (
          <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${style.badgeBg} shrink-0`}>
            {badge}
          </span>
        )}
      </div>

      {headline && (
        <h4 className="text-lg sm:text-xl font-extrabold text-text tracking-tight m-0 pt-0.5">
          {headline}
        </h4>
      )}

      {summary && (
        <p className="text-sm text-text leading-relaxed font-medium m-0">
          {summary}
        </p>
      )}

      {pills && pills.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-2">
          {pills.map((pill, idx) => (
            <span key={idx} className="text-xs px-3 py-1 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)] text-text-muted font-medium">
              {pill}
            </span>
          ))}
        </div>
      )}

      {children}
    </div>
  );
};

export default FindingCard;
