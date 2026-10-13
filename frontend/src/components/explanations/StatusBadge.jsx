import React from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, HelpCircle } from 'lucide-react';

/**
 * StatusBadge
 * Renders human-friendly status labels with semantic icons and colors.
 */
const StatusBadge = ({ status, text = null, size = "md", className = "" }) => {
  const norm = String(status || '').toLowerCase().trim();

  let label = text;
  let bg = 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border-[rgba(99,102,241,0.25)]';
  let icon = <Info size={size === 'sm' ? 12 : 14} />;

  if (norm.includes('no_major_disparity') || norm.includes('no_bias') || norm === 'pass' || norm === 'healthy') {
    label = text || 'No Significant Bias Detected';
    bg = 'bg-[rgba(52,211,153,0.15)] text-[var(--green)] border-[rgba(52,211,153,0.3)]';
    icon = <CheckCircle2 size={size === 'sm' ? 12 : 14} />;
  } else if (norm.includes('review') || norm.includes('bias') || norm.includes('disparity') || norm === 'warning' || norm === 'attention') {
    label = text || 'Potential Bias Detected';
    bg = 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border-[rgba(255,159,10,0.3)]';
    icon = <AlertTriangle size={size === 'sm' ? 12 : 14} />;
  } else if (norm.includes('insufficient')) {
    label = text || 'Not Enough Data to Conclude';
    bg = 'bg-[rgba(128,128,128,0.15)] text-text-muted border-[rgba(128,128,128,0.25)]';
    icon = <HelpCircle size={size === 'sm' ? 12 : 14} />;
  } else if (norm === 'reference' || norm === 'ref') {
    label = text || 'Comparison Baseline';
    bg = 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border-[rgba(99,102,241,0.25)]';
    icon = <Info size={size === 'sm' ? 12 : 14} />;
  }

  const sizeClasses = size === 'sm' 
    ? 'text-[10px] px-2 py-0.5 gap-1' 
    : 'text-xs px-2.5 py-1 gap-1.5';

  return (
    <span className={`inline-flex items-center font-bold uppercase tracking-wider rounded-full border ${bg} ${sizeClasses} ${className}`}>
      {icon}
      <span>{label}</span>
    </span>
  );
};

export default StatusBadge;
