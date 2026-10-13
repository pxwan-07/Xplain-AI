import React from 'react';
import { HelpCircle, Info } from 'lucide-react';

/**
 * WhatIsThisCard
 * Answers "What is this?" in simple, human-understandable terms.
 */
const WhatIsThisCard = ({ 
  title = "What is this?", 
  description, 
  badge = null,
  bullets = null,
  children = null,
  className = "" 
}) => {
  if (!description && !children) return null;

  return (
    <div className={`glass p-6 md:p-7 rounded-2xl border border-[var(--glass-border)] space-y-3 ${className}`}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[rgba(99,102,241,0.12)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <HelpCircle size={18} />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-text tracking-tight m-0">
            {title}
          </h3>
        </div>
        {badge && (
          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[rgba(99,102,241,0.15)] text-[var(--accent)] shrink-0">
            {badge}
          </span>
        )}
      </div>

      {description && (
        <p className="text-sm text-text-muted leading-relaxed font-normal m-0 pt-1">
          {description}
        </p>
      )}

      {bullets && bullets.length > 0 && (
        <ul className="list-none p-0 m-0 pt-2 space-y-1.5 text-xs sm:text-sm text-text-muted">
          {bullets.map((bullet, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      )}

      {children}
    </div>
  );
};

export default WhatIsThisCard;
