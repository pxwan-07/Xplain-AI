import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Scale,
  ArrowRight,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Layers,
  BarChart3,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import { formatStratumLabel } from '../utils/interpretation';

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

const FairnessAudit = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, fairnessConfig, fairnessResults, modelResults } = auditState;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showMLContext, setShowMLContext] = useState(false);

  const activeDataset = processedDataset || dataset;
  const hasModel = Boolean(modelResults?.model_type || modelResults?.test_metrics);

  useEffect(() => {
    if (!activeDataset) {
      navigate('/upload');
      return;
    }
    if (!fairnessConfig || !fairnessConfig.target_column) {
      navigate('/fairness-config');
      return;
    }
    if (!fairnessResults) {
      runAudit();
    }
  }, [activeDataset, fairnessConfig]);

  const runAudit = async () => {
    if (!fairnessConfig) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.post('/fairness/audit', {
        ...fairnessConfig,
        filepath: activeDataset.saved_path
      });
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          fairnessResults: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to complete fairness audit.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while running fairness audit.');
    } finally {
      setLoading(false);
    }
  };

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
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">Evaluating Historical Selection Patterns...</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">
          Comparing candidates with similar decision-relevant qualifications across groups.
        </motion.p>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--red)]">
          <ShieldAlert size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-4">Audit Failed</motion.h2>
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6">
          {error}
        </motion.div>
        <motion.div variants={itemVariants} className="flex gap-4">
          <button onClick={() => navigate('/fairness-config')} className="btn btn-tonal">Adjust Configuration</button>
          <button onClick={runAudit} className="btn btn-primary">Try Again</button>
        </motion.div>
      </motion.div>
    );
  }

  if (!fairnessResults) return null;

  const { group_stats = [], disparities = [], sensitive_column, reference_group, target_column, positive_label, intersectional, protected_columns } = fairnessResults;
  const dba = fairnessResults.dataset_bias_audit || {};

  const checkedGroupLabel = protected_columns ? protected_columns.join(' × ') : (dba.group_column || sensitive_column);
  const refGroup = dba.reference_group || reference_group || 'Group A';
  const compGroup = dba.comparison_group || 'Group B';

  const verdictKey = dba.verdict?.key || 'not_enough_evidence';
  const verdictBadge = dba.verdict?.badge || 'Audit Completed';
  const controlFactors = dba.control_factors || [];
  const strataDetails = dba.strata_details || [];
  const roleSplits = dba.role_splits || [];

  const roleName = dba.pool_name && dba.pool_name !== 'All Candidates' ? dba.pool_name : (fairnessConfig?.role_value || fairnessConfig?.pool_value || '');
  const roleContextPrefix = roleName ? `Among ${roleName} candidates, ` : '';

  // Tone for verdict
  const isWarning = verdictKey === 'potential_bias';
  const isPass = verdictKey === 'no_clear_bias' || verdictKey === 'difference_explained';
  const getVerdictBadgeClass = (badge) => {
    if (badge === 'Potential selection bias detected') {
      return 'bg-[rgba(245,158,11,0.18)] text-amber-400 border border-amber-500/40 shadow-sm';
    }
    if (badge === 'Difference largely explained') {
      return 'bg-[rgba(20,184,166,0.18)] text-teal-300 border border-teal-500/40 shadow-sm';
    }
    if (badge === 'No clear selection difference') {
      return 'bg-[rgba(52,211,153,0.18)] text-emerald-300 border border-emerald-500/40 shadow-sm';
    }
    if (badge === 'Not enough evidence') {
      return 'bg-[rgba(148,163,184,0.18)] text-slate-300 border border-slate-500/40 shadow-sm';
    }
    if (badge === 'CROSS-POOL DESCRIPTIVE COMPARISON') {
      return 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)]';
    }
    return 'bg-[var(--tile-bg)] text-text-muted border border-[var(--glass-border)]';
  };

  const badgeToneClass = getVerdictBadgeClass(verdictBadge);

  // Sort groups to find highest and lowest for conclusion storytelling
  const sortedGroups = [...group_stats].sort((a, b) => (b.positive_rate || 0) - (a.positive_rate || 0));
  const highestGroup = sortedGroups[0];
  const lowestGroup = sortedGroups[sortedGroups.length - 1];

  // Refined plain-English answers to eliminate contradictory signals
  let mainAnswer = '';
  let supportingExplanation = '';
  let overallGapSentence = '';
  let similarGapSentence = '';
  let candidatesComparedSentence = '';
  let reliabilitySentence = '';

  const overallDiff = dba.overall_selection_difference;
  const similarDiff = dba.similar_candidates_selection_difference;
  const candidatesCount = dba.candidates_included_count || 0;
  const factorsText = controlFactors.map(f => String(f)).join(' and ');

  const refRate = dba.selection_rates?.[refGroup] ?? group_stats.find(g => String(g.group) === String(refGroup))?.positive_rate?.toFixed(1) ?? 'N/A';
  const compRate = dba.selection_rates?.[compGroup] ?? group_stats.find(g => String(g.group) === String(compGroup))?.positive_rate?.toFixed(1) ?? 'N/A';
  const refCount = dba.group_counts?.[refGroup] ?? group_stats.find(g => String(g.group) === String(refGroup))?.count ?? 0;
  const compCount = dba.group_counts?.[compGroup] ?? group_stats.find(g => String(g.group) === String(compGroup))?.count ?? 0;

  if (verdictKey === 'not_enough_evidence') {
    mainAnswer = 'Not enough evidence to evaluate selection differences.';
    supportingExplanation = `${roleContextPrefix}${refGroup} candidates were selected ${overallDiff != null ? `${overallDiff.toFixed(1)} percentage points ` : ''}more often than ${compGroup} candidates overall. However, Xplain could not compare enough similar candidates to determine whether this difference remained after considering ${factorsText || 'available qualifications'}.`;
    overallGapSentence = `${refGroup} was selected ${overallDiff != null ? `${overallDiff.toFixed(1)} percentage points` : ''} more often than ${compGroup} overall.`;
    similarGapSentence = 'Not enough comparable candidates to calculate a reliable gap.';
    candidatesComparedSentence = 'No candidate groups met the minimum sample requirement of 30 candidates per group.';
    reliabilitySentence = 'Too few comparable candidates and results varied across groupings.';
  } else if (verdictKey === 'potential_bias') {
    mainAnswer = 'Potential selection bias detected.';
    supportingExplanation = `${roleContextPrefix}${refGroup} candidates were selected more often than ${compGroup} candidates, and this difference remained (${similarDiff?.toFixed(1)} percentage points) after comparing candidates with similar ${factorsText || 'selected qualifications'}. This pattern is worth investigating further.`;
    overallGapSentence = `${refGroup} was selected ${overallDiff != null ? `${overallDiff.toFixed(1)} percentage points` : ''} more often than ${compGroup} overall.`;
    similarGapSentence = `Selection difference remaining after matching candidates on ${factorsText || 'qualifications'}.`;
    candidatesComparedSentence = `${candidatesCount.toLocaleString()} candidates matched with similar peers across comparison tiers.`;
    reliabilitySentence = dba.robustness?.stable ? 'Results remained stable across multiple grouping methods.' : 'Moderate reliability across comparison bands.';
  } else if (verdictKey === 'difference_explained') {
    mainAnswer = 'Selection difference is largely explained by decision-related factors.';
    supportingExplanation = `${roleContextPrefix}overall selection rates differed between ${refGroup} and ${compGroup}, but the difference became small (${similarDiff?.toFixed(1)} percentage points) after comparing candidates with similar ${factorsText || 'qualifications'}.`;
    overallGapSentence = `${refGroup} was selected ${overallDiff != null ? `${overallDiff.toFixed(1)} percentage points` : ''} more often than ${compGroup} overall.`;
    similarGapSentence = `Selection gap reduced to ${similarDiff?.toFixed(1)}% among similar candidates.`;
    candidatesComparedSentence = `${candidatesCount.toLocaleString()} candidates matched with similar peers across comparison tiers.`;
    reliabilitySentence = 'Results remained consistent across qualification groupings.';
  } else {
    mainAnswer = 'No clear selection difference.';
    supportingExplanation = `${roleContextPrefix}candidates across groups with similar decision-relevant qualifications were selected at similar rates.`;
    overallGapSentence = `Overall selection rate gap is minimal (${overallDiff != null ? `${overallDiff.toFixed(1)}%` : '0%'}).`;
    similarGapSentence = 'No significant selection difference detected among similar candidates.';
    candidatesComparedSentence = `${candidatesCount.toLocaleString()} candidates matched with similar peers.`;
    reliabilitySentence = 'Results remained stable across comparison bands.';
  }

  const chartData = group_stats.map(g => ({
    name: String(g.group),
    'Selection Rate (%)': parseFloat(g.positive_rate.toFixed(1)),
    'Candidates': g.count
  }));

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-10 pb-24 max-w-5xl mx-auto">
      {/* Page Header */}
      <motion.div variants={itemVariants} className="glass px-7 py-7 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Scale size={24} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
              Historical Decision Patterns
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              Dataset Bias Audit
            </h1>
            <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
              Review whether historical selection patterns differ between comparable groups.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-config')} className="btn btn-tonal flex-1 sm:flex-none text-xs">
            Reconfigure
          </button>
          <button onClick={runAudit} disabled={loading} className="btn btn-tonal flex-1 sm:flex-none flex items-center justify-center gap-1.5 text-xs" title="Re-run audit">
            <RotateCcw size={14} className={loading ? "animate-spin" : ""} />
            <span>Re-run</span>
          </button>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* MULTI-POOL INDEPENDENT AUDITS VIEW OR SINGLE-POOL AUDIT VIEW              */}
      {/* ========================================================================= */}
      {dba.multiple_pools ? (
        <div className="space-y-8">
          {/* Summary Counts Header Card */}
          <motion.div variants={itemVariants} className="glass-section p-7 sm:p-9 space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
                  Decision Pool Independent Audits
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-text">
                  {dba.summary_counts?.total_pools_analyzed || dba.pool_results?.length} Decision Pools Analyzed Independently
                </h2>
                <p className="text-xs text-text-muted mt-1 max-w-xl">
                  Candidates within each decision pool ({dba.pool_column}) were evaluated under their own pool rules.
                  No aggregate fairness verdict is produced.
                </p>
              </div>
            </div>

            {/* Summary Count Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="mini-glass-panel p-4 rounded-xl border-l-2 border-l-[var(--green)]">
                <span className="text-[10px] uppercase font-bold text-text-muted block">No clear difference</span>
                <span className="text-2xl font-black text-text font-mono mt-0.5 block">
                  {dba.summary_counts?.no_clear_selection_difference ?? 0}
                </span>
              </div>
              <div className="mini-glass-panel p-4 rounded-xl border-l-2 border-l-[var(--green)]">
                <span className="text-[10px] uppercase font-bold text-text-muted block">Largely explained</span>
                <span className="text-2xl font-black text-text font-mono mt-0.5 block">
                  {dba.summary_counts?.difference_largely_explained ?? 0}
                </span>
              </div>
              <div className="mini-glass-panel p-4 rounded-xl border-l-2 border-l-[var(--orange)]">
                <span className="text-[10px] uppercase font-bold text-text-muted block">Potential bias</span>
                <span className="text-2xl font-black text-[var(--orange)] font-mono mt-0.5 block">
                  {dba.summary_counts?.potential_selection_bias_detected ?? 0}
                </span>
              </div>
              <div className="mini-glass-panel p-4 rounded-xl border-l-2 border-l-gray-400">
                <span className="text-[10px] uppercase font-bold text-text-muted block">Not enough evidence</span>
                <span className="text-2xl font-black text-text font-mono mt-0.5 block">
                  {dba.summary_counts?.not_enough_evidence ?? 0}
                </span>
              </div>
            </div>
          </motion.div>

          {/* Individual Pool Results */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-text-muted px-1">
              Individual Decision Pool Results
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {(dba.pool_results || []).map((pool, idx) => {
                const pBadge = pool.verdict?.badge || 'Audit Completed';
                const pToneClass = getVerdictBadgeClass(pBadge);
                return (
                  <motion.div key={idx} variants={itemVariants} className="glass p-6 rounded-2xl space-y-4 border border-[var(--glass-border)] flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">Pool</span>
                          <h4 className="text-xl font-extrabold text-text font-mono m-0 mt-0.5">{pool.pool_name}</h4>
                          <span className="text-xs text-text-muted">{pool.pool_size} candidates total</span>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${pToneClass}`}>
                          {pBadge}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs space-y-2">
                        <div className="flex justify-between text-text-muted">
                          <span>Groups compared:</span>
                          <span className="font-bold text-text font-mono">{pool.reference_group} vs {pool.comparison_group}</span>
                        </div>
                        <div className="flex justify-between text-text-muted">
                          <span>Selection rates:</span>
                          <span className="font-bold text-text font-mono">
                            {pool.selection_rates?.[pool.reference_group]}% vs {pool.selection_rates?.[pool.comparison_group]}%
                          </span>
                        </div>
                        <div className="flex justify-between text-text-muted">
                          <span>Raw selection gap:</span>
                          <span className="font-bold text-text font-mono">{pool.raw_difference_pp}%</span>
                        </div>
                        <div className="flex justify-between text-text-muted">
                          <span>Gap among similar candidates:</span>
                          <span className="font-bold text-text font-mono">
                            {pool.similar_candidates_selection_difference != null ? `${pool.similar_candidates_selection_difference}%` : 'N/A'}
                          </span>
                        </div>
                      </div>

                      {pool.what_this_means && (
                        <p className="text-xs text-text font-medium leading-relaxed m-0">
                          {pool.what_this_means}
                        </p>
                      )}

                      {pool.sample_size_message && (
                        <p className="text-[11px] text-text-muted m-0">
                          {pool.sample_size_message}
                        </p>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* ========================================================================= */}
          {/* SECTION A — EXECUTIVE HERO (WHAT DID XPLAIN FIND?)                        */}
          {/* ========================================================================= */}
          <motion.div
            variants={itemVariants}
            className={`glass-section p-7 sm:p-9 space-y-5 ${
              isWarning ? 'glass-section-warning' : (isPass ? 'glass-section-success' : 'glass-section-neutral')
            }`}
          >
            <div className="glass-section-header">
              <div className="flex items-center gap-3">
                <div className={`w-3.5 h-3.5 rounded-full status-dot-pulse ${isWarning ? 'bg-[var(--orange)] shadow-[0_0_12px_rgba(255,159,10,0.6)]' : (isPass ? 'bg-[var(--green)] shadow-[0_0_12px_rgba(52,211,153,0.6)]' : 'bg-[var(--accent)] shadow-[0_0_12px_rgba(99,102,241,0.5)]')}`} />
                <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                  Executive Finding
                </span>
          </div>
          <span className={`px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider backdrop-blur-md shadow-sm ${badgeToneClass}`}>
            {verdictBadge}
          </span>
        </div>

        {/* Primary Finding Layer */}
        <div className="glass-section-finding space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
              {fairnessConfig?.decision_context === 'Hiring' ? 'HIRING BIAS CHECK' : 'DATASET BIAS AUDIT'}
            </span>
            {roleName && (
              <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)] font-mono">
                {roleName}
              </span>
            )}
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight leading-snug">
            {mainAnswer}
          </h3>
          <p className="text-base text-text-muted font-medium leading-relaxed max-w-[68ch] m-0">
            {supportingExplanation}
          </p>
        </div>

        {/* Section Divider */}
        <div className="glass-divider my-2" />

        {/* Clear comparison context row — Mini-Glass Panels (Requirement 15) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="mini-glass-panel p-3">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Role / Job</span>
            <span className="text-text font-bold text-xs mt-0.5 block truncate font-mono">
              {roleName || 'All Candidates'}
            </span>
          </div>
          <div className="mini-glass-panel p-3">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Groups compared</span>
            <span className="text-text font-bold text-xs mt-0.5 block truncate font-mono">
              {refGroup} vs {compGroup}
            </span>
          </div>
          <div className="mini-glass-panel p-3">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Decision</span>
            <span className="text-text font-bold text-xs mt-0.5 block truncate font-mono">
              {target_column} = {positive_label}
            </span>
          </div>
          <div className="mini-glass-panel p-3">
            <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Factors considered</span>
            <span className="text-text font-bold text-xs mt-0.5 block truncate font-mono">
              {controlFactors.length > 0 ? controlFactors.map(f => String(f)).join(' + ') : 'None'}
            </span>
          </div>
        </div>

        {/* Direct Group Selection Rates Row (Requirement 13) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
          <div className="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center justify-between">
            <span className="text-text-muted font-medium">
              <strong className="text-text font-mono">{refGroup}</strong> Selection Rate:
            </span>
            <span className="text-base font-extrabold text-text font-mono">
              {refRate != null ? `${refRate}%` : 'N/A'} <span className="text-xs text-text-muted font-normal">({refCount} candidates)</span>
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center justify-between">
            <span className="text-text-muted font-medium">
              <strong className="text-text font-mono">{compGroup}</strong> Selection Rate:
            </span>
            <span className="text-base font-extrabold text-text font-mono">
              {compRate != null ? `${compRate}%` : 'N/A'} <span className="text-xs text-text-muted font-normal">({compCount} candidates)</span>
            </span>
          </div>
        </div>

        {/* Responsible Non-Causal Notice as Quiet Secondary Context */}
        <div className="pt-2 text-xs text-text-muted flex items-center gap-2 opacity-80">
          <span>
            This is an observational statistical finding, not a claim of discrimination. Other factors not recorded in this dataset may also have influenced original decisions.
          </span>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION B — KEY RESULTS (DIRECT HUMAN LABELS & EXPLANATORY SENTENCES)      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Overall selection gap */}
        <div className="mini-glass-panel p-5 rounded-2xl flex flex-col justify-between border-l-2 border-l-[var(--accent)] space-y-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block mb-1">
              Overall selection gap
            </span>
            <div className="text-3xl font-black text-text font-mono tracking-tight">
              {overallDiff != null ? `${overallDiff.toFixed(1)}%` : 'N/A'}
            </div>
          </div>
          <p className="text-xs text-text-muted leading-relaxed m-0">
            {overallGapSentence}
          </p>
        </div>

        {/* Metric 2: Gap among similar candidates */}
        <div className="mini-glass-panel p-5 rounded-2xl flex flex-col justify-between border-l-2 border-l-[var(--indigo)] space-y-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block mb-1">
              Gap among similar candidates
            </span>
            <div className={`text-3xl font-black font-mono tracking-tight ${isWarning ? 'text-[var(--orange)]' : 'text-text'}`}>
              {similarDiff != null ? `${similarDiff.toFixed(1)}%` : 'N/A'}
            </div>
          </div>
          <p className="text-xs text-text-muted leading-relaxed m-0">
            {similarGapSentence}
          </p>
        </div>

        {/* Metric 3: Similar candidates compared */}
        <div className="mini-glass-panel p-5 rounded-2xl flex flex-col justify-between border-l-2 border-l-[var(--cyan)] space-y-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block mb-1">
              Similar candidates compared
            </span>
            <div className="text-3xl font-black text-text font-mono tracking-tight">
              {dba.candidates_included_percentage != null ? `${dba.candidates_included_percentage.toFixed(0)}%` : '0%'}
            </div>
          </div>
          <p className="text-xs text-text-muted leading-relaxed m-0">
            {candidatesComparedSentence}
          </p>
        </div>

        {/* Metric 4: How reliable is this finding? */}
        <div className="mini-glass-panel p-5 rounded-2xl flex flex-col justify-between border-l-2 border-l-[var(--green)] space-y-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block mb-1">
              How reliable is this finding?
            </span>
            <div className={`text-3xl font-black font-mono tracking-tight ${dba.evidence_strength?.rating === 'Strong' ? 'text-[var(--green)]' : (dba.evidence_strength?.rating === 'Weak' ? 'text-[var(--orange)]' : 'text-text')}`}>
              {dba.evidence_strength?.rating || 'Weak'}
            </div>
          </div>
          <p className="text-xs text-text-muted leading-relaxed m-0">
            {reliabilitySentence}
          </p>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION C — SIMPLE EXPLANATION (WHAT DOES THIS MEAN?)                     */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-5 border border-[var(--glass-border)]">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            WHAT DOES THIS MEAN?
          </span>
          <p className="text-base sm:text-lg text-text leading-relaxed font-medium m-0">
            {verdictKey === 'not_enough_evidence'
              ? `There is an overall difference in historical selection rates (${refGroup} vs ${compGroup}), but the available data is not strong enough to determine whether this difference represents potential selection bias.`
              : verdictKey === 'potential_bias'
              ? `${refGroup} candidates were selected more often than ${compGroup} candidates even when comparing candidates with similar test scores and experience.`
              : verdictKey === 'difference_explained'
              ? `${refGroup} and ${compGroup} candidates had different overall selection rates, but candidates with similar qualifications experienced comparable selection outcomes.`
              : `Candidates across groups with similar decision-relevant qualifications were selected at similar rates.`}
          </p>
        </div>

        {/* Expandable "Why does this matter for machine learning?" item */}
        <div className="pt-3 border-t border-[var(--glass-border)]">
          <button
            onClick={() => setShowMLContext(!showMLContext)}
            className="flex items-center justify-between w-full text-left text-xs font-semibold text-text-muted hover:text-text transition-colors py-1 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Sparkles size={14} className="text-[var(--accent)]" />
              <span>Why does this matter for machine learning?</span>
            </span>
            {showMLContext ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          <AnimatePresence>
            {showMLContext && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="pt-2 text-xs text-text-muted leading-relaxed pl-6"
              >
                A model trained on historical data may learn and reproduce existing selection patterns. If the historical data contains an unresolved disparity among similarly qualified candidates, an automated classifier risks perpetuating that selection difference in future predictions.
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION D — EVIDENCE: HOW DID XPLAIN COMPARE SIMILAR CANDIDATES?          */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-5 border border-[var(--glass-border)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Layers size={18} className="text-[var(--accent)]" />
            <h3 className="text-lg font-bold text-text">HOW DID XPLAIN COMPARE SIMILAR CANDIDATES?</h3>
          </div>
          <p className="text-xs text-text-muted m-0">
            Xplain grouped candidates with similar values for the selected decision-related factors and compared their selection rates.
          </p>
        </div>

        {strataDetails.length > 0 ? (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[var(--glass-bg-strong)] text-text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold uppercase">Similar Candidate Group</th>
                    <th className="px-4 py-3 font-semibold uppercase">{refGroup} Selection</th>
                    <th className="px-4 py-3 font-semibold uppercase">{compGroup} Selection</th>
                    <th className="px-4 py-3 font-semibold uppercase text-right">Difference</th>
                    <th className="px-4 py-3 font-semibold uppercase text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border)]">
                  {strataDetails.map((s, idx) => {
                    const isIncluded = Boolean(s.included_in_weighted ?? s.usable);
                    const diffVal = s.difference ?? s.selection_difference ?? s.raw_difference;
                    const refPosStr = s.ref_pos != null ? `${s.ref_pos}/${s.ref_count}` : `${s.ref_count}`;
                    const compPosStr = s.comp_pos != null ? `${s.comp_pos}/${s.comp_count}` : `${s.comp_count}`;

                    return (
                      <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors">
                        <td className="px-4 py-3 font-medium text-text">
                          {formatStratumLabel(s.stratum)}
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          <span className="font-mono text-text font-bold">{s.ref_rate}%</span> ({refPosStr})
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          <span className="font-mono text-text font-bold">{s.comp_rate}%</span> ({compPosStr})
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-text">
                          {diffVal != null ? (diffVal > 0 ? `+${diffVal.toFixed(1)}%` : `${diffVal.toFixed(1)}%`) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isIncluded ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[rgba(52,211,153,0.15)] text-[var(--green)]">
                              Compared
                            </span>
                          ) : (
                            <span
                              className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[rgba(255,159,10,0.15)] text-[var(--orange)]"
                              title={`Fewer than ${dba.minimum_sample_size || 30} candidates in one group`}
                            >
                              Too few candidates
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-2 text-xs text-text-muted space-y-1">
              <p className="m-0">
                <strong className="text-text font-medium">What does the difference mean?</strong> A positive difference (+) means {refGroup} candidates were selected more often than {compGroup} candidates in that group.
              </p>
              {dba.excluded_strata_count > 0 && (
                <p className="text-[11px] text-text-muted italic m-0">
                  Notice: Some groups were not included in the adjusted gap because there were fewer than {dba.minimum_sample_size || 30} candidates per group.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs text-text-muted">
            To compare candidates with similar measurable factors, select 1 to 3 comparison factors in configuration.
          </div>
        )}
      </motion.div>

      {/* Role / Context Split if present */}
      {roleSplits.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 space-y-4 border border-[var(--glass-border)]">
          <div>
            <h3 className="text-base font-bold text-text">Role / Context Breakdown</h3>
            <p className="text-xs text-text-muted">
              Comparing groups within specific roles to account for differing role requirements.
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[var(--glass-bg-strong)] text-text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold uppercase">Role</th>
                  <th className="px-4 py-2.5 font-semibold uppercase">{refGroup}</th>
                  <th className="px-4 py-2.5 font-semibold uppercase">{compGroup}</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {roleSplits.map((r, idx) => (
                  <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                    <td className="px-4 py-2.5 font-medium text-text">{r.role}</td>
                    <td className="px-4 py-2.5 text-text-muted font-mono">{r.ref_rate}% ({r.ref_count})</td>
                    <td className="px-4 py-2.5 text-text-muted font-mono">{r.comp_rate}% ({r.comp_count})</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-text">{r.difference}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* SECTION E — EVIDENCE: WERE SOME GROUPS SELECTED MORE OFTEN?               */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-4 border border-[var(--glass-border)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 size={18} className="text-[var(--accent)]" />
            <h3 className="text-lg font-bold text-text">WERE SOME GROUPS SELECTED MORE OFTEN?</h3>
          </div>
          <p className="text-xs text-text-muted m-0">
            {highestGroup && lowestGroup && highestGroup.group !== lowestGroup.group
              ? `${highestGroup.group} had the highest overall selection rate (${highestGroup.positive_rate.toFixed(1)}%), while ${lowestGroup.group} had the lowest (${lowestGroup.positive_rate.toFixed(1)}%).`
              : `The chart below shows the overall historical selection rate for each group in this dataset.`}
          </p>
        </div>

        <div className="h-[240px] pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} dy={8} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
              <Tooltip cursor={{ fill: 'var(--hover-tonal)' }} contentStyle={{ backgroundColor: 'var(--surface-glass)', borderRadius: '12px', border: '1px solid var(--border-glass)', backdropFilter: 'var(--blur-md)' }} />
              <Bar dataKey="Selection Rate (%)" fill="var(--indigo)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>
      </>
      )}

      {/* ========================================================================= */}
      {/* SECTION F — DATASET LIMITATION (VISUALLY QUIET)                           */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="p-5 rounded-2xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-2 opacity-90 text-xs">
        <strong className="text-[11px] font-bold uppercase tracking-wider text-text-muted block">
          IMPORTANT LIMITATION
        </strong>
        <p className="text-text-muted leading-relaxed m-0">
          Xplain can only compare information that was recorded in this dataset. Interview performance, portfolio quality, referrals, or other missing factors may also have influenced the original decisions.
        </p>
        <p className="text-text-muted leading-relaxed m-0">
          This result shows a selection pattern in the data. It does not prove discrimination or explain why the original decision was made.
        </p>
        {dba.missing_factors?.downgraded && (
          <p className="text-[var(--orange)] font-medium pt-1 m-0">
            {dba.missing_factors.explanation}
          </p>
        )}
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION G — TECHNICAL DETAILS (COLLAPSED BY DEFAULT)                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Statistical Uncertainty & Disparate Impact"
          subtitle="Confidence intervals, robustness checks across groupings, and regulatory parity ratios"
        >
          {/* Robustness Check */}
          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] mb-4 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <strong className="text-text font-bold text-sm">Result Consistency (Robustness Check)</strong>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${dba.robustness?.stable ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]' : 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]'}`}>
                {dba.robustness?.label || 'Not evaluated'}
              </span>
            </div>
            <p className="text-text-muted m-0 leading-relaxed">
              {dba.robustness?.explanation}
            </p>
            {dba.robustness?.runs?.length > 0 && (
              <div className="pt-2">
                <table className="w-full text-left text-xs">
                  <thead className="text-text-muted border-b border-[var(--glass-border)]">
                    <tr>
                      <th className="pb-1 font-semibold">Comparison Setting</th>
                      <th className="pb-1 text-right font-semibold">Adjusted Gap</th>
                      <th className="pb-1 text-right font-semibold">Candidate Coverage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)] font-mono">
                    {dba.robustness.runs.map((r, i) => (
                      <tr key={i}>
                        <td className="py-1 text-text">{r.name}</td>
                        <td className="py-1 text-right font-bold">{r.gap}%</td>
                        <td className="py-1 text-right text-text-muted">{r.coverage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Statistical Uncertainty / Confidence */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 text-xs">
            <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted block text-[11px] mb-1">How certain is this result?</span>
              <span className="font-bold text-text text-sm">{dba.confidence?.certainty_label || 'Moderate'}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted block text-[11px] mb-1">95% Confidence Interval</span>
              <span className="font-mono font-bold text-text text-sm">
                {dba.confidence?.confidence_interval ? `[${dba.confidence.confidence_interval[0]}%, ${dba.confidence.confidence_interval[1]}%]` : 'N/A'}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted block text-[11px] mb-1">Margin of Error</span>
              <span className="font-mono font-bold text-text text-sm">
                {dba.confidence?.margin_of_error != null ? `±${dba.confidence.margin_of_error}%` : 'N/A'}
              </span>
            </div>
          </div>

          {/* Regulatory Disparities Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[var(--glass-bg-strong)] text-text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold uppercase">Group</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Demographic Parity Diff</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Disparate Impact Ratio</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {disparities.map((d, idx) => (
                  <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                    <td className="px-4 py-2.5 font-mono font-bold text-text">{d.group}</td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {d.demographic_parity_diff?.value != null ? `${(d.demographic_parity_diff.value * 100).toFixed(1)}%` : 'N/A'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {d.disparate_impact?.value != null ? d.disparate_impact.value.toFixed(3) : 'N/A'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${d.disparate_impact?.status === 'PASS' ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]' : 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]'}`}>
                        {d.disparate_impact?.status || 'N/A'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TechnicalDetails>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION H — NEXT ACTION (ONE CLEAR PRIMARY CTA)                           */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Next Action
          </span>
          <h3 className="text-lg font-bold text-text">
            {!hasModel ? 'Continue to Model Performance' : 'Continue to Model Feature Drivers (SHAP)'}
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            {!hasModel 
              ? 'Evaluate how well a predictive model learns the outcome on this dataset.' 
              : 'Inspect which information influenced the model predictions most across candidates.'}
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => navigate('/fairness-config')}
            className="btn btn-tonal flex-1 sm:flex-none text-xs"
          >
            Review Fairness Configuration
          </button>
          {!hasModel ? (
            <button
              onClick={() => navigate('/model-performance')}
              className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md"
            >
              CONTINUE TO MODEL PERFORMANCE <ArrowRight size={16} />
            </button>
          ) : (
            <button
              onClick={() => navigate('/shap')}
              className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md"
            >
              CONTINUE TO SHAP <ArrowRight size={16} />
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default FairnessAudit;
