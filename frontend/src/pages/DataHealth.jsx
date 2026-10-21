import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Activity, ArrowRight, AlertTriangle, Sparkles, CheckCircle2 } from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import {
  interpretCategoricalColumn,
  interpretNumericalColumn,
  getDataHealthTakeaway,
  formatFeatureName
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

const DataHealth = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, quality } = auditState;
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (dataset && !quality) {
      fetchHealthData();
    }
  }, [dataset]);

  const fetchHealthData = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/quality/health', {
        params: { filepath: dataset.saved_path }
      });
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          quality: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to analyze dataset health.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while fetching dataset health.');
    } finally {
      setLoading(false);
    }
  };

  if (!dataset) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 shadow-[0_0_20px_rgba(88,86,214,0.3)] text-[var(--indigo)]">
          <Activity size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">No Dataset Found</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-6 max-w-[420px] mx-auto leading-relaxed">Please upload a dataset to view its health analysis.</motion.p>
        <motion.div variants={itemVariants}>
          <Link to="/upload" className="btn btn-primary">Go to Upload</Link>
        </motion.div>
      </motion.div>
    );
  }

  if (loading) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--accent)]">
          <svg className="animate-spin" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="2" x2="12" y2="6"></line>
            <line x1="12" y1="18" x2="12" y2="22"></line>
            <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
            <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
            <line x1="2" y1="12" x2="6" y2="12"></line>
            <line x1="18" y1="12" x2="22" y2="12"></line>
            <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
            <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
          </svg>
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">Checking Dataset Reliability...</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Xplain is checking for missing values, duplicate records, and identifier columns.</motion.p>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--red)]">
          <AlertTriangle size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-4">Analysis Error</motion.h2>
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6">
          {error}
        </motion.div>
        <motion.div variants={itemVariants}>
          <button onClick={fetchHealthData} className="btn btn-primary">Try Again</button>
        </motion.div>
      </motion.div>
    );
  }

  if (!quality) return null;

  const { summary, issues = [], column_profiles = [], missing_analysis = [], numerical_analysis = [], categorical_analysis = [] } = quality;
  const totalRows = dataset.num_rows || dataset.rows || 1;
  const isHealthy = summary?.status === 'Healthy';
  const missingCells = summary?.missing_cells || 0;
  const missingPct = summary?.missing_percentage || 0;
  const duplicateRows = summary?.duplicate_rows || 0;
  const duplicatePct = summary?.duplicate_percentage || 0;

  // Determine human-first verdict
  let verdictHeadline = 'Your dataset is mostly ready for analysis.';
  let verdictBadge = 'Reliable';
  let badgeColor = 'var(--green)';

  if (missingCells === 0 && duplicateRows === 0 && isHealthy) {
    verdictHeadline = 'Your dataset is fully ready for analysis.';
    verdictBadge = 'Clean & Ready';
    badgeColor = 'var(--green)';
  } else if (missingPct > 15 || summary?.status === 'Action Required') {
    verdictHeadline = 'Your dataset needs attention before analysis.';
    verdictBadge = 'Action Recommended';
    badgeColor = 'var(--orange)';
  } else if (missingCells > 0 || duplicateRows > 0) {
    verdictHeadline = 'Your dataset is mostly ready for analysis.';
    verdictBadge = 'Mostly Ready';
    badgeColor = 'var(--blue)';
  }

  // Filter missing analysis columns that have missing cells
  const colsWithMissing = missing_analysis.filter(m => m.missing_count > 0);

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="exit"
      variants={containerVariants}
      className="space-y-10 pb-24 max-w-5xl mx-auto"
    >
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-7 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Activity size={24} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
              Phase 2 — Reliability
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              Data Health
            </h1>
            <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
              Review dataset completeness, quality issues, and column reliability before auditing.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/preprocessing')} className="btn btn-primary text-xs flex-1 sm:flex-none flex items-center justify-center gap-2">
            Continue to Preprocessing <ArrowRight size={14} />
          </button>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION A — EXECUTIVE HERO (WHAT DID XPLAIN FIND?)                        */}
      {/* ========================================================================= */}
      <motion.div
        variants={itemVariants}
        className={`glass-section p-7 sm:p-9 space-y-5 ${
          missingPct > 15 ? 'glass-section-warning' : (missingCells === 0 ? 'glass-section-success' : 'glass-section-ready')
        }`}
      >
        <div className="glass-section-header">
          <div className="flex items-center gap-3">
            <div
              className="w-3.5 h-3.5 rounded-full status-dot-pulse"
              style={{
                backgroundColor: badgeColor,
                boxShadow: `0 0 12px ${badgeColor}80`
              }}
            />
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Reliability Check
            </span>
          </div>
          <span
            className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border backdrop-blur-md shadow-sm"
            style={{
              backgroundColor: `${badgeColor}18`,
              color: badgeColor,
              borderColor: `${badgeColor}30`
            }}
          >
            {verdictBadge}
          </span>
        </div>

        {/* Primary Finding Layer */}
        <div className="glass-section-finding space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            WHAT DID XPLAIN FIND?
          </h2>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight leading-snug">
            {verdictHeadline}
          </h3>
          <p className="text-base text-text-muted font-medium leading-relaxed max-w-[68ch] m-0">
            Xplain inspected your dataset for missing information, duplicate records, and unusual columns that could impact fairness comparisons or predictions.
          </p>
        </div>

        {/* Section Divider */}
        <div className="glass-divider my-2" />

        {/* Clean summary findings cards (4-part) — Mini-Glass Panels */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Missing info */}
          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--green)]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-1">
              Missing Information
            </span>
            <span className="text-sm font-bold text-text block mb-1">
              {missingCells === 0 ? 'No missing values' : 'Some values missing'}
            </span>
            <p className="text-xs text-text-muted leading-relaxed m-0">
              {missingCells === 0
                ? 'All fields contain complete data across all rows.'
                : `${missingPct.toFixed(1)}% of values missing (${missingCells.toLocaleString()} empty cells).`}
            </p>
          </div>

          {/* Duplicates */}
          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--accent)]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-1">
              Duplicate Records
            </span>
            <span className="text-sm font-bold text-text block mb-1">
              {duplicateRows === 0 ? 'No duplicates found' : `${duplicateRows} duplicate rows`}
            </span>
            <p className="text-xs text-text-muted leading-relaxed m-0">
              {duplicateRows === 0
                ? 'Each record represents a unique candidate entry.'
                : `${duplicatePct.toFixed(1)}% duplicate rate across records.`}
            </p>
          </div>

          {/* Numerical */}
          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--indigo)]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-1">
              Numerical Data
            </span>
            <span className="text-sm font-bold text-text block mb-1">
              {numerical_analysis.length} continuous columns
            </span>
            <p className="text-xs text-text-muted leading-relaxed m-0">
              Usable measurements for comparing candidates with similar qualifications.
            </p>
          </div>

          {/* Categorical */}
          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--cyan)]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-1">
              Categorical Data
            </span>
            <span className="text-sm font-bold text-text block mb-1">
              {categorical_analysis.length} category columns
            </span>
            <p className="text-xs text-text-muted leading-relaxed m-0">
              Group columns identified; candidate identifiers flagged for exclusion.
            </p>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION B — WHERE IS INFORMATION MISSING?                                 */}
      {/* ========================================================================= */}
      {colsWithMissing.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-5 border border-[var(--glass-border)]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={18} className="text-[var(--accent)]" />
              <h3 className="text-lg font-bold text-text">WHERE IS INFORMATION MISSING?</h3>
            </div>
            <p className="text-xs text-text-muted m-0">
              This shows which columns need attention because some values are missing. The preprocessing step can fill or exclude them.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={colsWithMissing} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
                  <XAxis dataKey="column" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} unit="%" />
                  <Tooltip
                    cursor={{ fill: 'var(--hover-tonal)' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg-strong)', backdropFilter: 'blur(16px)' }}
                    formatter={(val) => [`${val.toFixed(1)}% missing`, 'Missing %']}
                  />
                  <Bar dataKey="missing_percentage" fill="var(--indigo)" name="Missing %" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* SECTION C — WHAT VALUES APPEAR IN CATEGORICAL COLUMNS?                    */}
      {/* ========================================================================= */}
      {categorical_analysis.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={18} className="text-[var(--accent)]" />
              <h3 className="text-lg font-bold text-text">WHAT VALUES APPEAR IN CATEGORICAL COLUMNS?</h3>
            </div>
            <p className="text-xs text-text-muted m-0">
              This shows how values are distributed across categories and flags identifier-like columns that should not be used as fairness groups.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {categorical_analysis.map((cat, idx) => {
              const interpretation = interpretCategoricalColumn(cat, totalRows);
              return (
                <div
                  key={idx}
                  className={`p-5 rounded-xl border flex flex-col justify-between space-y-4 ${
                    interpretation.isIdentifier
                      ? 'border-[rgba(255,159,10,0.35)] bg-[rgba(255,159,10,0.04)]'
                      : 'border-[var(--glass-border)] bg-[var(--tile-bg)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-text text-sm font-mono truncate m-0">
                        {formatFeatureName(cat.column)}
                      </h4>
                      <span
                        className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0"
                        style={{
                          borderColor: `${interpretation.badgeColor}40`,
                          color: interpretation.badgeColor,
                          backgroundColor: `${interpretation.badgeColor}12`
                        }}
                      >
                        {interpretation.badge}
                      </span>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div>
                        <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block mb-0.5">What this column contains</span>
                        <p className="text-text font-medium m-0 leading-relaxed">{interpretation.whatContains}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="p-2.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)]">
                          <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block">Different values</span>
                          <span className="text-sm font-extrabold text-text font-mono mt-0.5 block">{cat.category_count} distinct</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)]">
                          <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block">Most common</span>
                          <span className="text-sm font-extrabold text-text font-mono mt-0.5 block truncate" title={cat.most_frequent}>
                            {cat.most_frequent}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block mb-0.5">What it may mean</span>
                        <p className="text-text-muted m-0 leading-relaxed">{interpretation.whatMeans}</p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block mb-0.5">Model impact</span>
                        <p className="text-text-muted m-0 leading-relaxed">{interpretation.modelImpact}</p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--glass-border)] space-y-2 text-xs">
                    <div className="w-full bg-[var(--glass-border)] rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-[var(--indigo)] h-1.5 rounded-full"
                        style={{ width: `${Math.min(cat.most_frequent_percentage, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[11px] text-text-muted">
                      <span>Most common share:</span>
                      <span className="font-bold text-text font-mono">{cat.most_frequent_percentage.toFixed(1)}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* SECTION D — HOW ARE NUMERICAL VALUES DISTRIBUTED?                         */}
      {/* ========================================================================= */}
      {numerical_analysis.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles size={18} className="text-[var(--accent)]" />
              <h3 className="text-lg font-bold text-text">HOW ARE NUMERICAL VALUES DISTRIBUTED?</h3>
            </div>
            <p className="text-xs text-text-muted m-0">
              This helps identify unusual values or patterns in numerical columns and shows where candidate scores typically fall.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {numerical_analysis.map((col, idx) => {
              const numInterp = interpretNumericalColumn(col);
              return (
                <div key={idx} className="p-5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-text font-mono text-sm m-0">
                      {formatFeatureName(col.column)}
                    </h4>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[rgba(10,132,255,0.12)] text-[var(--blue)] border border-[rgba(10,132,255,0.25)]">
                      Numerical
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div>
                      <span className="text-[11px] font-semibold text-text block mb-0.5">What is in this column?</span>
                      <p className="text-text-muted m-0 leading-relaxed">{numInterp.whatContains || numInterp.summary}</p>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-text block mb-0.5">Role in analysis:</span>
                      <p className="text-text-muted m-0 leading-relaxed">{numInterp.skewNote}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[var(--glass-border)] text-center text-xs">
                    <div className="p-2 rounded bg-[var(--glass-bg-strong)]">
                      <span className="text-[10px] text-text-muted uppercase block">Min</span>
                      <strong className="text-text font-mono">{col.min !== null ? col.min.toFixed(1) : 'N/A'}</strong>
                    </div>
                    <div className="p-2 rounded bg-[var(--glass-bg-strong)]">
                      <span className="text-[10px] text-text-muted uppercase block">Typical</span>
                      <strong className="text-text font-mono">{col.median !== null ? col.median.toFixed(1) : 'N/A'}</strong>
                    </div>
                    <div className="p-2 rounded bg-[var(--glass-bg-strong)]">
                      <span className="text-[10px] text-text-muted uppercase block">Average</span>
                      <strong className="text-text font-mono">{col.mean !== null ? col.mean.toFixed(1) : 'N/A'}</strong>
                    </div>
                    <div className="p-2 rounded bg-[var(--glass-bg-strong)]">
                      <span className="text-[10px] text-text-muted uppercase block">Max</span>
                      <strong className="text-text font-mono">{col.max !== null ? col.max.toFixed(1) : 'N/A'}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* SECTION E — WHAT SHOULD I TAKE AWAY? (DATA HEALTH CONCLUSION)             */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-3 border border-[var(--glass-border)]">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block">
          WHAT SHOULD I TAKE AWAY?
        </span>
        <p className="text-base text-text leading-relaxed font-medium m-0">
          {getDataHealthTakeaway(quality, dataset)}
        </p>
        <p className="text-xs text-text-muted leading-relaxed m-0 pt-2 border-t border-[var(--glass-border)]">
          Xplain uses this health assessment in the next phase (Preprocessing) to configure which columns to retain, exclude, or impute before building models.
        </p>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION F — TECHNICAL DETAILS (COLLAPSED BY DEFAULT)                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Column Profiles & Detected Issues"
          subtitle="Exact technical dtypes, missing cell ratios, uniqueness statistics, and issue log"
        >
          {/* Issue Log if any */}
          {issues.length > 0 && (
            <div className="mb-6 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Cataloged Issues & Warnings ({issues.length})
              </h4>
              <div className="flex flex-col gap-2.5">
                {issues.map((iss, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl flex items-start gap-3 border text-xs ${
                      iss.severity === 'warning'
                        ? 'border-[rgba(255,159,10,0.3)] bg-[rgba(255,159,10,0.05)]'
                        : 'border-[var(--glass-border)] bg-[var(--tile-bg)]'
                    }`}
                  >
                    <div className="mt-0.5 text-text-muted">
                      {iss.severity === 'warning' ? <AlertTriangle size={15} className="text-[var(--orange)]" /> : <CheckCircle2 size={15} className="text-[var(--indigo)]" />}
                    </div>
                    <div>
                      <div className="font-semibold text-text mb-0.5">
                        {iss.column ? <strong className="font-mono text-text mr-1.5">{iss.column}</strong> : null}
                        <span className="text-text-muted">• {iss.type}</span>
                      </div>
                      <div className="text-text-muted leading-relaxed">{iss.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full Column Profile Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[var(--glass-bg-strong)] text-text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold uppercase">Column</th>
                  <th className="px-4 py-2.5 font-semibold uppercase">Data Type</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Missing Count</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Missing %</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Unique Values</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Unique %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {column_profiles.map((col, idx) => {
                  const mData = missing_analysis.find(m => m.column === col.column);
                  return (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)] font-mono text-[11px]">
                      <td className="px-4 py-2 font-medium text-text">{col.column}</td>
                      <td className="px-4 py-2 text-text-muted">{col.data_type}</td>
                      <td className="px-4 py-2 text-right">{col.missing_count}</td>
                      <td className="px-4 py-2 text-right">{mData ? mData.missing_percentage.toFixed(2) : 0}%</td>
                      <td className="px-4 py-2 text-right">{col.unique_count}</td>
                      <td className="px-4 py-2 text-right">{col.unique_percentage.toFixed(2)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TechnicalDetails>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION G — ONE CLEAR NEXT ACTION                                         */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Next Action
          </span>
          <h3 className="text-lg font-bold text-text">
            NEXT: REVIEW PREPROCESSING
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            Review which candidate features Xplain will retain for analysis and which identifier or invalid columns will be excluded.
          </p>
        </div>

        <button
          onClick={() => navigate('/preprocessing')}
          className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md whitespace-nowrap"
        >
          NEXT: REVIEW PREPROCESSING →
        </button>
      </motion.div>
    </motion.div>
  );
};

export default DataHealth;
