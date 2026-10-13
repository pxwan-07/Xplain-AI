import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Code2, Sliders } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * TechnicalDetails
 * Progressive disclosure component that keeps technical, raw ML metrics,
 * calculations, and formulas easily accessible without overwhelming normal users.
 */
const TechnicalDetails = ({
  title = "Technical Details",
  subtitle = "Raw metrics, formal calculations, and engineering parameters for advanced audit",
  badge = "Advanced",
  defaultOpen = false,
  children,
  className = ""
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className={`glass rounded-2xl border border-[var(--glass-border)] overflow-hidden transition-all ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 hover:bg-[var(--hover-tonal)] transition-colors focus:outline-none"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[rgba(128,128,128,0.12)] text-text-muted flex items-center justify-center shrink-0">
            <Code2 size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-bold text-text">
                {title}
              </span>
              {badge && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[rgba(128,128,128,0.15)] text-text-muted">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-text-muted truncate mt-0.5 m-0">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-text-muted shrink-0">
          <span className="hidden sm:inline">{isOpen ? "Hide" : "Show"}</span>
          <div className={`w-7 h-7 rounded-lg flex items-center justify-center bg-[var(--tile-bg)] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
            <ChevronDown size={16} />
          </div>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
          >
            <div className="p-5 sm:p-6 pt-2 border-t border-[var(--glass-border)] bg-[rgba(0,0,0,0.02)] space-y-4">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TechnicalDetails;
