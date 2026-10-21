import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import { motion } from 'framer-motion';
import { Database, ArrowRight, Sparkles } from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import {
  getFriendlyDataType,
  formatFeatureName,
  getColumnSimpleDescription
} from '../utils/interpretation';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 }
  },
  exit: { opacity: 0, transition: { duration: 0.2 } }
};

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
};

const DatasetOverview = () => {
  const { auditState } = useContext(AuditContext);
  const { dataset, quality } = auditState;
  const navigate = useNavigate();

  if (!dataset) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 shadow-[0_0_20px_rgba(88,86,214,0.3)] text-[var(--indigo)]">
          <Database size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">No Dataset Found</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-6 max-w-[420px] mx-auto leading-relaxed">Please upload a dataset to begin the analysis.</motion.p>
        <motion.div variants={itemVariants}>
          <Link to="/upload" className="btn btn-primary">Go to Upload</Link>
        </motion.div>
      </motion.div>
    );
  }

  const rows = dataset.num_rows || dataset.rows || 0;
  const cols = dataset.num_columns || dataset.columns?.length || 0;
  const dataTypes = dataset.data_types || {};

  let numCount = 0;
  let catCount = 0;
  let idCount = 0;

  Object.entries(dataTypes).forEach(([col, dt]) => {
    const f = getFriendlyDataType(dt, col);
    if (f.isId) idCount++;
    else if (f.isNumber) numCount++;
    else catCount++;
  });

  // Identify candidate outcome / target column if known
  const columnsList = dataset.columns || Object.keys(dataTypes);
  const detectedOutcomeCol = columnsList.find(c => {
    const l = c.toLowerCase();
    return l === 'hired' || l === 'target' || l === 'outcome' || l === 'selected' || l === 'decision' || l === 'label';
  }) || 'Detected during configuration';

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="exit"
      variants={containerVariants}
      className="space-y-10 pb-24 max-w-5xl mx-auto"
    >
      {/* Page Header */}
      <motion.div variants={itemVariants} className="glass px-7 py-7 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Database size={24} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
              Phase 1 — Discovery
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              Dataset Overview
            </h1>
            <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
              Source file: <strong className="text-text font-mono">{dataset.filename}</strong>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/upload')} className="btn btn-tonal text-xs flex-1 sm:flex-none">
            Change File
          </button>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION A — EXECUTIVE HERO (WHAT DID XPLAIN FIND?)                        */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass-section glass-section-success p-7 sm:p-9 space-y-5">
        <div className="glass-section-header">
          <div className="flex items-center gap-3">
            <div className="w-3.5 h-3.5 rounded-full status-dot-pulse bg-[var(--green)] shadow-[0_0_12px_rgba(52,211,153,0.6)]" />
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Inventory Check
            </span>
          </div>
          <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)] backdrop-blur-md shadow-sm">
            Dataset Verified
          </span>
        </div>

        {/* Primary Finding Layer */}
        <div className="glass-section-finding space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            WHAT DID XPLAIN FIND?
          </h2>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight leading-snug">
            Your dataset contains {rows.toLocaleString()} candidates and {cols} columns.
          </h3>
          <p className="text-base text-text-muted font-medium leading-relaxed max-w-[68ch] m-0">
            Xplain identified the main outcome, candidate information, and columns that may be useful for analysis.
          </p>
        </div>

        {/* Section Divider */}
        <div className="glass-divider my-2" />

        {/* Clean glance row — Refined Mini-Glass Panels */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="mini-glass-panel p-3.5">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Records (Rows)</span>
            <span className="text-text font-black font-mono text-base mt-0.5 block">{rows.toLocaleString()}</span>
          </div>
          <div className="mini-glass-panel p-3.5">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Columns</span>
            <span className="text-text font-black font-mono text-base mt-0.5 block">{cols}</span>
          </div>
          <div className="mini-glass-panel p-3.5">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Decision Outcome</span>
            <span className="text-text font-bold font-mono text-sm mt-0.5 block truncate">{detectedOutcomeCol}</span>
          </div>
          <div className="mini-glass-panel p-3.5">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Column Mix</span>
            <span className="text-text font-semibold text-xs mt-0.5 block truncate">{numCount} Num, {catCount} Cat{idCount > 0 ? `, ${idCount} ID` : ''}</span>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION B — WHAT DOES THIS DATASET CONTAIN?                               */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Sparkles size={18} className="text-[var(--accent)]" />
            <h3 className="text-lg font-bold text-text">WHAT DOES THIS DATASET CONTAIN?</h3>
          </div>
          <p className="text-xs text-text-muted m-0">
            A plain-English overview of the columns recorded in your dataset and their role in the analysis.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(dataTypes).map(([col, type]) => {
            const friendly = getFriendlyDataType(type, col);
            const isOutcome = col.toLowerCase() === detectedOutcomeCol.toLowerCase();
            return (
              <div
                key={col}
                className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <h4 className="text-sm font-bold text-text truncate font-mono">
                      {formatFeatureName(col)}
                    </h4>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: `${friendly.badgeColor}18`,
                        color: friendly.badgeColor,
                        border: `1px solid ${friendly.badgeColor}30`
                      }}
                    >
                      {isOutcome ? 'Outcome' : friendly.type}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed m-0">
                    {getColumnSimpleDescription(col, type)}
                  </p>
                </div>

                <div className="pt-2 border-t border-[var(--glass-border)] flex items-center justify-between text-[11px] text-text-muted">
                  <span>Column: <code className="text-text font-mono">{col}</code></span>
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION C — WHY THIS MATTERS                                              */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-3 border border-[var(--glass-border)]">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block">
          WHY THIS MATTERS
        </span>
        <p className="text-base text-text leading-relaxed font-medium m-0">
          Understanding the dataset helps Xplain identify which information can be used for analysis and which columns should be treated carefully.
        </p>
        <p className="text-xs text-text-muted leading-relaxed m-0 pt-2 border-t border-[var(--glass-border)]">
          Selecting clean qualifications while excluding candidate identifiers prevents artificial data leakage and guarantees meaningful fairness comparisons.
        </p>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION D — TECHNICAL DETAILS (COLLAPSED BY DEFAULT)                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Schema Map & Sample Records"
          subtitle="Exact technical dtypes, file storage path, and raw sample records"
        >
          {/* Data Preview Table */}
          {dataset.preview && dataset.preview.length > 0 && (
            <div className="mb-6 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted">
                First {dataset.preview.length} Sample Records
              </h4>
              <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)] max-h-[300px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[var(--glass-bg-strong)] text-text-muted sticky top-0">
                    <tr>
                      {dataset.columns.map(col => (
                        <th key={col} className="px-4 py-2.5 font-semibold uppercase whitespace-nowrap">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {dataset.preview.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[var(--hover-tonal)] font-mono text-[11px]">
                        {dataset.columns.map(col => (
                          <td key={col} className="px-4 py-2 whitespace-nowrap max-w-[180px] truncate text-text-muted">
                            {row[col] !== null ? String(row[col]) : <span className="opacity-40 italic">N/A</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Raw Metadata */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted block mb-1">SAVED PATH:</span>
              <span className="text-text break-all">{dataset.saved_path || 'N/A'}</span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted block mb-1">FILENAME:</span>
              <span className="text-text">{dataset.filename}</span>
            </div>
          </div>
        </TechnicalDetails>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION E — ONE CLEAR NEXT ACTION                                         */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Next Action
          </span>
          <h3 className="text-lg font-bold text-text">
            NEXT: CHECK DATA HEALTH
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            Inspect data cleanliness, missing cell patterns, and column distributions before proceeding.
          </p>
        </div>

        <button
          onClick={() => navigate('/data-health')}
          className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md whitespace-nowrap"
        >
          NEXT: CHECK DATA HEALTH →
        </button>
      </motion.div>
    </motion.div>
  );
};

export default DatasetOverview;
