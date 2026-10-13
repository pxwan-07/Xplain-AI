import React from 'react';
import { Lightbulb, TrendingUp } from 'lucide-react';

/**
 * WhyItMattersCard
 * Answers "Why does it matter?" connecting technical observations to real-world impact.
 */
const WhyItMattersCard = ({
  title = "Why does it matter?",
  text,
  recommendation = null,
  children = null,
  className = ""
}) => {
  if (!text && !children) return null;

  return (
    <div className={`glass-strong p-6 md:p-7 rounded-2xl border border-[rgba(245,158,11,0.25)] bg-[rgba(245,158,11,0.03)] space-y-3 relative overflow-hidden ${className}`}>
      <div className="absolute top-0 left-0 w-1.5 h-full bg-[var(--orange)]" />
      
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-[rgba(245,158,11,0.15)] text-[var(--orange)] flex items-center justify-center shrink-0">
          <Lightbulb size={16} />
        </div>
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--orange)]">
          {title}
        </span>
      </div>

      {text && (
        <p className="text-sm text-text leading-relaxed font-medium m-0 pl-1">
          {text}
        </p>
      )}

      {recommendation && (
        <div className="mt-3 pt-3 border-t border-[rgba(245,158,11,0.15)] pl-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--orange)] block mb-1">
            Action / Recommendation
          </span>
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed m-0">
            {recommendation}
          </p>
        </div>
      )}

      {children}
    </div>
  );
};

export default WhyItMattersCard;
