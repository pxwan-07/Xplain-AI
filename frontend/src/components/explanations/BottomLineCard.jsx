import React from 'react';
import { Target, CheckCircle2, AlertTriangle, Info, ArrowRight } from 'lucide-react';

/**
 * BottomLineCard
 * Concludes every major analysis page with a clear, definitive takeaway.
 */
const BottomLineCard = ({
  title = "Bottom Line",
  headline,
  text,
  status = "neutral", // 'pass' | 'warning' | 'info' | 'neutral'
  badge = null,
  actionButton = null,
  className = ""
}) => {
  const getStatusStyles = () => {
    switch (status) {
      case 'pass':
      case 'success':
        return {
          pill: 'bg-[rgba(52,211,153,0.15)] text-[var(--green)] border-[rgba(52,211,153,0.3)]',
          border: 'border-2 border-[rgba(52,211,153,0.35)]',
          glow: 'shadow-[0_8px_32px_rgba(52,211,153,0.1)]',
          icon: <CheckCircle2 size={16} />
        };
      case 'warning':
      case 'review':
        return {
          pill: 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border-[rgba(255,159,10,0.3)]',
          border: 'border-2 border-[rgba(255,159,10,0.35)]',
          glow: 'shadow-[0_8px_32px_rgba(255,159,10,0.1)]',
          icon: <AlertTriangle size={16} />
        };
      case 'info':
        return {
          pill: 'bg-[rgba(10,132,255,0.15)] text-[var(--blue)] border-[rgba(10,132,255,0.3)]',
          border: 'border-2 border-[rgba(10,132,255,0.35)]',
          glow: 'shadow-[0_8px_32px_rgba(10,132,255,0.1)]',
          icon: <Info size={16} />
        };
      default:
        return {
          pill: 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border-[rgba(99,102,241,0.3)]',
          border: 'border-2 border-[rgba(99,102,241,0.35)]',
          glow: 'shadow-[0_8px_32px_rgba(99,102,241,0.12)]',
          icon: <Target size={16} />
        };
    }
  };

  const st = getStatusStyles();

  return (
    <div className={`glass p-6 md:p-8 rounded-2xl ${st.border} ${st.glow} flex flex-col md:flex-row md:items-center justify-between gap-6 ${className}`}>
      <div className="space-y-2.5 flex-1">
        <div className="flex items-center gap-2.5">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${st.pill}`}>
            {st.icon}
            {title}
          </div>
          {badge && (
            <span className="text-xs font-bold text-text-muted">
              • {badge}
            </span>
          )}
        </div>

        {headline && (
          <h4 className="text-lg sm:text-xl font-bold text-text tracking-tight m-0">
            {headline}
          </h4>
        )}

        {text && (
          <p className="text-sm sm:text-base text-text leading-relaxed font-medium m-0">
            {text}
          </p>
        )}
      </div>

      {actionButton && (
        <div className="shrink-0 self-start md:self-center">
          {actionButton}
        </div>
      )}
    </div>
  );
};

export default BottomLineCard;
