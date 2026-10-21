import React, { useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { motion } from 'framer-motion';
import {
  FileText, Lightbulb, AlertCircle, AlertTriangle, Info, ListFilter,
  ShieldAlert, Sparkles, FolderOpen, ArrowRight, RefreshCw, CheckCircle2,
  Brain, CheckSquare, Layers, Scale
} from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import { formatFeatureName } from '../utils/interpretation';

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

const getVerdictBadgeClass = (verdict = '') => {
  const v = typeof verdict === 'object' && verdict !== null
    ? String(verdict.canonical_verdict || verdict.badge || verdict.key || '').toLowerCase()
    : String(verdict || '').toLowerCase();
  if (v.includes('potential')) {
    return 'bg-[rgba(245,158,11,0.18)] text-amber-400 border border-amber-500/40 shadow-sm';
  }
  if (v.includes('largely explained') || v.includes('explained')) {
    return 'bg-[rgba(20,184,166,0.18)] text-teal-300 border border-teal-500/40 shadow-sm';
  }
  if (v.includes('no clear')) {
    return 'bg-[rgba(52,211,153,0.18)] text-emerald-300 border border-emerald-500/40 shadow-sm';
  }
  if (v.includes('evidence')) {
    return 'bg-[rgba(148,163,184,0.18)] text-slate-300 border border-slate-500/40 shadow-sm';
  }
  return 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)]';
};

const Insights = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [insightsData, setInsightsData] = useState(auditState?.insights || null);

  // Filters for Technical Catalog
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');

  const fetchInsights = async (force = false) => {
    const hasAnyResults =
      auditState.quality ||
      auditState.fairnessResults ||
      auditState.modelResults ||
      (auditState.shapResults && auditState.shapResults.available) ||
      (auditState.limeResults && auditState.limeResults.available);

    if (!hasAnyResults) {
      setInsightsData(null);
      return;
    }

    if (!force && auditState?.insights) {
      setInsightsData(auditState.insights);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await api.post('/insights/generate', auditState);
      if (response.data.status === 'success') {
        const generated = response.data.data;
        setInsightsData(generated);
        if (setAuditState) {
          setAuditState(prev => ({
            ...prev,
            insights: generated
          }));
        }
      } else {
        setError(response.data.message || 'Failed to generate insights');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server error while generating insights.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (auditState?.insights) {
      setInsightsData(auditState.insights);
    } else {
      fetchInsights(false);
    }
  }, [
    auditState.quality,
    auditState.fairnessResults,
    auditState.modelResults,
    auditState.shapResults,
    auditState.limeResults
  ]);

  if (loading) {
    return (
      <div className="glass p-12 text-center max-w-lg mx-auto mt-16 rounded-[28px] border border-[var(--glass-border)] space-y-4">
        <Sparkles className="mx-auto text-[var(--accent)] animate-pulse" size={52} />
        <h2 className="text-2xl font-extrabold text-text">Synthesizing Audit Insights...</h2>
        <p className="text-xs text-text-muted leading-relaxed max-w-[40ch] mx-auto">
          Aggregating dataset bias audit, model performance, and explainability findings.
        </p>
      </div>
    );
  }

  if (error && !insightsData) {
    return (
      <div className="glass p-12 text-center max-w-lg mx-auto mt-16 rounded-[28px] border border-[rgba(255,69,58,0.3)] space-y-4">
        <AlertTriangle className="mx-auto text-[var(--red)]" size={52} />
        <h2 className="text-xl font-bold text-text">Unable to Generate Insights</h2>
        <p className="text-xs text-text-muted">{error}</p>
        <button onClick={() => fetchInsights(true)} className="btn btn-primary px-6 py-2.5 text-xs mx-auto">
          Retry
        </button>
      </div>
    );
  }

  if (!insightsData && !loading && !error) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--text-muted)]">
          <FolderOpen size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-2xl font-bold mb-4">No audit evidence is available yet</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-8 max-w-[420px] leading-relaxed">
          Complete dataset analysis, fairness evaluation, model evaluation, or explainability analysis to view findings.
        </motion.p>
        <motion.div variants={itemVariants} className="flex flex-wrap gap-4 justify-center">
          <button onClick={() => navigate('/fairness-audit')} className="btn btn-tonal px-6">
            Go to Fairness Audit
          </button>
          <button onClick={() => navigate('/report')} className="btn btn-primary px-6 flex items-center gap-2">
            Continue to Report <ArrowRight size={16} />
          </button>
        </motion.div>
      </motion.div>
    );
  }

  const execSummary = insightsData?.executive_summary || {};
  const datasetBiasInfo = insightsData?.dataset_bias_insights || {};
  const modelFairnessInfo = insightsData?.model_fairness_insights || {};
  const datasetVsModelInfo = insightsData?.dataset_vs_model_insights || {};
  const groupRemovalInfo = insightsData?.group_removal_insights || {};
  const explainabilityInfo = insightsData?.explainability_insights || {};
  const allInsights = insightsData?.insights || [];

  const filteredInsights = allInsights.filter(insight => {
    const catMatch = categoryFilter === 'All' || insight.category.includes(categoryFilter);
    const sevMatch = severityFilter === 'All' || insight.severity === severityFilter.toLowerCase();
    return catMatch && sevMatch;
  });

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-6 sm:space-y-10 pb-24 max-w-5xl mx-auto w-full min-w-0">
      {/* Page Header */}
      <motion.div variants={itemVariants} className="glass p-4 sm:p-7 lg:p-8 rounded-[20px] sm:rounded-[24px] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 sm:gap-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Sparkles size={22} />
          </div>
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider px-2 sm:px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
              Audit Insights & Synthesis
            </span>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-text">
              What Xplain found
            </h1>
            <p className="text-text-muted font-medium mt-0.5 sm:mt-1 text-xs sm:text-sm">
              Integrated plain-language findings across historical dataset bias, held-out model fairness, and decision drivers.
            </p>
          </div>
        </div>
        <button
          onClick={() => fetchInsights(true)}
          disabled={loading}
          className="btn btn-tonal text-xs flex items-center justify-center gap-1.5 w-full sm:w-auto py-2 px-4"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </motion.div>

      {error && (
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold flex items-center gap-3">
          <AlertCircle size={20} />
          {error}
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* A. WHAT XPLAIN FOUND (Executive Plain-English Summary) */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass-section glass-section-ready p-7 sm:p-9 space-y-6">
        <div className="glass-section-header">
          <div className="flex items-center gap-3">
            <div className="w-3.5 h-3.5 rounded-full status-dot-pulse bg-[var(--accent)] shadow-[0_0_12px_rgba(99,102,241,0.6)]" />
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Executive Synthesis
            </span>
          </div>
          <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)] backdrop-blur-md shadow-sm">
            Core Conclusion
          </span>
        </div>

        <div className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            WHAT XPLAIN FOUND
          </h2>
          <p className="text-xl sm:text-2xl font-extrabold text-text tracking-tight leading-snug">
            {execSummary.what_xplain_found || "Xplain completed the algorithmic audit."}
          </p>

          {execSummary.multiple_pools_summary && (
            <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-2">
              <span className="text-xs font-bold text-text flex items-center gap-2">
                <Layers size={14} className="text-[var(--accent)]" /> Decision Pool Breakdown
              </span>
              <p className="text-xs text-text-muted leading-relaxed m-0">
                {execSummary.multiple_pools_summary}
              </p>
              <p className="text-[11px] text-text-muted italic m-0 pt-1 border-t border-[var(--glass-border)]">
                Multiple pools were tested; isolated findings should be reviewed carefully.
              </p>
            </div>
          )}

          {execSummary.status_banner && (
            <div className="p-3.5 rounded-xl bg-[rgba(99,102,241,0.06)] border border-[rgba(99,102,241,0.2)] text-xs text-text leading-relaxed">
              {execSummary.status_banner}
            </div>
          )}

          <div className="pt-2 text-[11px] text-text-muted leading-relaxed italic border-t border-[var(--glass-border)]">
            {execSummary.limitations_disclaimer || "These findings describe statistical patterns in the available data. They do not establish intent, causation, or legal discrimination."}
          </div>
        </div>
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* B. DATASET BIAS AUDIT (Historical Selection Differences) */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Historical Outcomes
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-text">
              Dataset Bias Audit
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Evaluated on historical candidate records without predictive models. Evaluates whether selection rates differed among comparable candidates.
            </p>
          </div>
          {datasetBiasInfo.available && (
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[rgba(99,102,241,0.12)] text-[var(--accent)] border border-[rgba(99,102,241,0.2)]">
              {datasetBiasInfo.pools?.length || 1} Pool{datasetBiasInfo.pools?.length !== 1 ? 's' : ''} Analyzed
            </span>
          )}
        </div>

        {datasetBiasInfo.available && datasetBiasInfo.pools?.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {datasetBiasInfo.pools.map((p, idx) => {
              const groups = p.groups || ['Group A', 'Group B'];
              const rates = p.selection_rates || {};
              const r0 = rates[groups[0]] != null ? `${rates[groups[0]].toFixed(1)}%` : 'N/A';
              const r1 = rates[groups[1]] != null ? `${rates[groups[1]].toFixed(1)}%` : 'N/A';

              return (
                <div key={idx} className="mini-glass-panel p-5 space-y-3.5 border border-[var(--glass-border)] flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-sm font-bold text-text flex items-center gap-1.5">
                        <Scale size={15} className="text-[var(--accent)]" />
                        Pool: {p.pool_definition || 'Overall'}
                      </span>
                      <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${getVerdictBadgeClass(p.canonical_verdict)}`}>
                        {typeof p.canonical_verdict === 'object' && p.canonical_verdict !== null
                          ? (p.canonical_verdict.canonical_verdict || p.canonical_verdict.badge || p.canonical_verdict.key || 'Verdict')
                          : String(p.canonical_verdict || p.verdict_label || 'Verdict')}
                      </span>
                    </div>

                    <div className="text-xs text-text-muted space-y-1 pt-1">
                      <div><strong>Compared groups:</strong> {groups[0]} vs {groups[1]}</div>
                      <div><strong>Historical selection rates:</strong> {groups[0]}: {r0} | {groups[1]}: {r1}</div>
                      {p.coverage_pct != null && (
                        <div><strong>Comparable coverage:</strong> {p.coverage_pct.toFixed(1)}% of candidates</div>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs space-y-1">
                    <span className="font-bold text-text block text-[11px]">What does this mean?</span>
                    <p className="text-text-muted leading-relaxed m-0">
                      {typeof p.what_this_means === 'object' && p.what_this_means !== null
                        ? (p.what_this_means.explanation || p.what_this_means.meaning || JSON.stringify(p.what_this_means))
                        : String(p.what_this_means || '')}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-xl bg-[var(--tile-bg)] text-xs text-text-muted text-center border border-[var(--glass-border)]">
            Dataset bias audit has not been completed yet. Configure fairness settings and run the audit to see historical findings.
          </div>
        )}
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* C. MODEL FAIRNESS (Held-Out Test Set) */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Held-Out Test Evaluation
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-text">
              Model Fairness
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Xplain evaluated the model using candidates from the held-out test set. Fairness is evaluated independently per decision pool.
            </p>
          </div>
        </div>

        {modelFairnessInfo.available && modelFairnessInfo.pools?.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {modelFairnessInfo.pools.map((p, idx) => {
              const groups = p.groups || ['Group A', 'Group B'];
              const isInsufficient = p.status === 'insufficient_test_data';
              const rates = p.positive_rates || {};
              const r0 = rates[groups[0]] != null ? `${rates[groups[0]].toFixed(1)}%` : 'N/A';
              const r1 = rates[groups[1]] != null ? `${rates[groups[1]].toFixed(1)}%` : 'N/A';
              const gapStr = p.model_gap != null ? `${p.model_gap > 0 ? '+' : ''}${p.model_gap.toFixed(1)} pp` : 'N/A';

              return (
                <div key={idx} className="mini-glass-panel p-5 space-y-3.5 border border-[var(--glass-border)] flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-sm font-bold text-text flex items-center gap-1.5">
                        <Brain size={15} className="text-[var(--accent)]" />
                        Pool: {p.pool_definition || 'Overall'}
                      </span>
                      <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${isInsufficient ? 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border-[rgba(255,159,10,0.3)]' : 'bg-[rgba(48,209,88,0.15)] text-[var(--green)] border-[rgba(48,209,88,0.3)]'}`}>
                        {isInsufficient ? 'Not Enough Test Data' : 'Sufficient Test Data'}
                      </span>
                    </div>

                    <div className="text-xs text-text-muted space-y-1 pt-1">
                      <div><strong>Groups:</strong> {groups[0]} vs {groups[1]}</div>
                      {!isInsufficient ? (
                        <>
                          <div><strong>Model selection rates:</strong> {groups[0]}: {r0} | {groups[1]}: {r1}</div>
                          <div><strong>Observed model gap:</strong> {gapStr}</div>
                        </>
                      ) : (
                        <div className="text-[var(--orange)] font-medium">
                          {p.sample_size_message || "Not enough held-out test data in this pool to reliably evaluate model fairness."}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs space-y-1">
                    <span className="font-bold text-text block text-[11px]">What does this mean?</span>
                    <p className="text-text-muted leading-relaxed m-0">
                      {isInsufficient
                        ? "Xplain did not have enough held-out test data to reliably compare these groups."
                        : `The model produced different selection rates for the two groups in this pool (gap: ${gapStr}). This is an observed model difference on the held-out test set, not proof that the model is discriminatory.`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-xl bg-[var(--tile-bg)] text-xs text-text-muted text-center border border-[var(--glass-border)]">
            Model fairness and model explainability are not available until a model is trained.
          </div>
        )}
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* D. HISTORICAL DATA VS MODEL COMPARISON */}
      {/* ---------------------------------------------------- */}
      {datasetVsModelInfo.available && datasetVsModelInfo.comparisons?.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-5 border border-[var(--glass-border)]">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Comparative Analysis
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-text">
              Historical data vs model
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Difference = Model Gap − Historical Dataset Gap. Evaluates whether the model showed a higher or lower observed gap than the historical dataset.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--tile-bg)] text-text-muted font-bold uppercase border-b border-[var(--glass-border)]">
                <tr>
                  <th className="p-3">Decision Pool</th>
                  <th className="p-3">Historical Dataset Gap</th>
                  <th className="p-3">Model Gap (Held-Out)</th>
                  <th className="p-3">Difference (Model − Dataset)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)] text-text">
                {datasetVsModelInfo.comparisons.map((comp, idx) => {
                  const hGap = comp.historical_gap != null ? `${comp.historical_gap > 0 ? '+' : ''}${comp.historical_gap.toFixed(1)} pp` : 'N/A';
                  const mGap = comp.model_gap != null ? `${comp.model_gap > 0 ? '+' : ''}${comp.model_gap.toFixed(1)} pp` : 'N/A';
                  const diff = comp.difference != null ? `${comp.difference > 0 ? '+' : ''}${comp.difference.toFixed(1)} pp` : 'N/A';

                  return (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                      <td className="p-3 font-semibold">{comp.pool || 'Overall'}</td>
                      <td className="p-3 text-text-muted">{hGap}</td>
                      <td className="p-3 text-text-muted">{mGap}</td>
                      <td className="p-3 font-bold text-[var(--accent)]">{diff}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 pt-1">
            {datasetVsModelInfo.comparisons.map((comp, idx) => (
              <p key={idx} className="text-xs text-text leading-relaxed m-0">
                • <strong>{comp.pool || 'Overall'}:</strong> {comp.interpretation}
              </p>
            ))}
          </div>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* E. GROUP REMOVAL EXPERIMENT */}
      {/* ---------------------------------------------------- */}
      {groupRemovalInfo.available && groupRemovalInfo.applicable && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-5 border border-[var(--glass-border)]">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Ablation Experiment
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-text">
              What happened when the selected group was removed?
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Comparing Model A (full inputs) vs Model B without the selected {groupRemovalInfo.group_description || 'feature'}.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="mini-glass-panel p-4 space-y-1">
              <span className="text-[10px] uppercase font-bold text-text-muted">Ablated Attribute</span>
              <div className="text-base font-extrabold text-text">{groupRemovalInfo.selected_group}</div>
              <span className="text-[11px] text-text-muted capitalize">({groupRemovalInfo.group_description})</span>
            </div>

            <div className="mini-glass-panel p-4 space-y-1">
              <span className="text-[10px] uppercase font-bold text-text-muted">Predictive Performance</span>
              <div className="text-sm font-bold text-text">
                Base: {groupRemovalInfo.baseline_accuracy != null ? `${(groupRemovalInfo.baseline_accuracy * 100).toFixed(1)}%` : 'N/A'}
              </div>
              <div className="text-xs text-text-muted">
                Without: {groupRemovalInfo.removed_accuracy != null ? `${(groupRemovalInfo.removed_accuracy * 100).toFixed(1)}%` : 'N/A'}
              </div>
            </div>

            <div className="mini-glass-panel p-4 space-y-1">
              <span className="text-[10px] uppercase font-bold text-text-muted">Observed Model Gap</span>
              <div className="text-sm font-bold text-text">
                Base: {groupRemovalInfo.baseline_gap != null ? `${groupRemovalInfo.baseline_gap > 0 ? '+' : ''}${groupRemovalInfo.baseline_gap.toFixed(1)} pp` : 'N/A'}
              </div>
              <div className="text-xs text-text-muted">
                Without: {groupRemovalInfo.removed_gap != null ? `${groupRemovalInfo.removed_gap > 0 ? '+' : ''}${groupRemovalInfo.removed_gap.toFixed(1)} pp` : 'N/A'}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs text-text leading-relaxed">
            <strong>Interpretation: </strong>
            {groupRemovalInfo.interpretation}
          </div>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* F. EXPLAINABILITY (SHAP & LIME) */}
      {/* ---------------------------------------------------- */}
      {explainabilityInfo.available && explainabilityInfo.top_features?.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-4 border border-[var(--glass-border)]">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Model Drivers
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-text">
              What influenced the model?
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              SHAP shows which features contributed most to individual or overall model predictions. LIME explains individual predictions by approximating the model locally.
            </p>
          </div>

          <p className="text-xs text-text leading-relaxed font-medium m-0">
            {explainabilityInfo.summary}
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            {explainabilityInfo.top_features.map((feat, i) => (
              <span key={i} className="px-3 py-1 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs font-semibold text-text">
                #{i + 1} {formatFeatureName(feat)}
              </span>
            ))}
          </div>

          <p className="text-[11px] text-text-muted italic pt-2 border-t border-[var(--glass-border)] m-0">
            Note: SHAP and LIME explain model behavior but do not prove fairness or discrimination. A high feature weight does not automatically mean discrimination.
          </p>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* G. RECOMMENDED NEXT STEPS */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-5 border border-[var(--glass-border)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <CheckSquare size={18} className="text-[var(--accent)]" />
            <h3 className="text-lg font-bold text-text">RECOMMENDED NEXT STEPS</h3>
          </div>
          <p className="text-xs text-text-muted m-0">
            Targeted governance actions based on computed audit findings.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-3">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <div className="text-xs text-text leading-relaxed">
              <strong>Review historical selection decisions</strong> for candidates in under-represented groups with similar qualifications.
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-3">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <div className="text-xs text-text leading-relaxed">
              <strong>Verify top decision factors</strong> to confirm they represent legitimate, job-relevant criteria.
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-3">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <div className="text-xs text-text leading-relaxed">
              <strong>Investigate unmeasured qualifications</strong> (such as interview performance or specialized skills) that may explain gaps.
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-3">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <div className="text-xs text-text leading-relaxed">
              <strong>Maintain human oversight</strong> on borderline or high-impact automated predictions before decisions are finalized.
            </div>
          </div>
        </div>
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* H. TECHNICAL DETAILS (COLLAPSED DIAGNOSTIC CATALOG) */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Audit Evidence & Diagnostic Catalog"
          subtitle="Detailed metric findings, raw diagnostic measurements, and audit pipeline logs"
        >
          {/* Summary Counts */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="glass p-4 flex flex-col items-center justify-center text-center rounded-xl">
              <span className="text-3xl font-bold text-text leading-none">{insightsData?.counts?.total || 0}</span>
              <span className="text-text-muted text-[10px] font-bold uppercase tracking-wider mt-2">Total Diagnostics</span>
            </div>
            <div className="glass p-4 flex flex-col items-center justify-center text-center rounded-xl bg-[rgba(255,69,58,0.05)] border border-[rgba(255,69,58,0.2)]">
              <span className="text-3xl font-bold text-[var(--red)] leading-none">{insightsData?.counts?.high || 0}</span>
              <span className="text-text-muted text-[10px] font-bold uppercase tracking-wider mt-2">High Priority</span>
            </div>
            <div className="glass p-4 flex flex-col items-center justify-center text-center rounded-xl bg-[rgba(255,159,10,0.05)] border border-[rgba(255,159,10,0.2)]">
              <span className="text-3xl font-bold text-[var(--orange)] leading-none">{insightsData?.counts?.review || 0}</span>
              <span className="text-text-muted text-[10px] font-bold uppercase tracking-wider mt-2">Review Required</span>
            </div>
            <div className="glass p-4 flex flex-col items-center justify-center text-center rounded-xl bg-[rgba(10,132,255,0.05)] border border-[rgba(10,132,255,0.2)]">
              <span className="text-3xl font-bold text-[var(--blue)] leading-none">{insightsData?.counts?.info || 0}</span>
              <span className="text-text-muted text-[10px] font-bold uppercase tracking-wider mt-2">Informational</span>
            </div>
          </div>

          {/* Filters */}
          <div className="glass rounded-xl p-4 flex flex-col sm:flex-row gap-4 mb-6">
            <div className="flex-1 flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-text uppercase tracking-wider flex items-center gap-1.5">
                <ListFilter size={13} className="text-[var(--indigo)]" /> Category Filter
              </label>
              <select
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[var(--indigo)] transition-colors w-full appearance-none"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="All">All Categories</option>
                <option value="Dataset Bias">Dataset Bias</option>
                <option value="Model Fairness">Model Fairness</option>
                <option value="Dataset vs Model">Dataset vs Model</option>
                <option value="Group Removal">Group Removal</option>
                <option value="Data Quality">Data Quality</option>
                <option value="Model Performance">Model Performance</option>
                <option value="Explainability">Explainability</option>
              </select>
            </div>
            <div className="flex-1 flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-text uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert size={13} className="text-[var(--indigo)]" /> Severity Filter
              </label>
              <select
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[var(--indigo)] transition-colors w-full appearance-none"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
              >
                <option value="All">All Severities</option>
                <option value="High">High</option>
                <option value="Review">Review</option>
                <option value="Info">Info</option>
              </select>
            </div>
          </div>

          {/* Filtered Diagnostic Cards */}
          <div className="flex flex-col gap-4">
            {filteredInsights.length === 0 ? (
              <div className="glass rounded-xl p-8 text-center text-text-muted text-xs">
                No diagnostic findings match the selected filters.
              </div>
            ) : (
              filteredInsights.map((insight) => (
                <div key={insight.id} className="glass rounded-xl overflow-hidden flex flex-col border border-[var(--glass-border)]">
                  <div className={`px-4 py-2.5 flex justify-between items-center text-xs ${
                    insight.severity === 'high'
                      ? 'bg-[rgba(255,69,58,0.15)] border-b border-[rgba(255,69,58,0.2)] text-[var(--red)]'
                      : insight.severity === 'review'
                      ? 'bg-[rgba(255,159,10,0.15)] border-b border-[rgba(255,159,10,0.2)] text-[var(--orange)]'
                      : 'bg-[rgba(10,132,255,0.15)] border-b border-[rgba(10,132,255,0.2)] text-[var(--blue)]'
                  }`}>
                    <div className="flex items-center gap-2">
                      {insight.severity === 'high' ? <AlertTriangle size={15} /> : insight.severity === 'review' ? <AlertCircle size={15} /> : <Info size={15} />}
                      <span className="font-bold uppercase tracking-wider">{insight.severity}</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-[rgba(0,0,0,0.2)] rounded-full uppercase tracking-wider text-text">
                      {insight.category}
                    </span>
                  </div>

                  <div className="p-5 space-y-4">
                    <h4 className="text-base font-bold text-text">
                      {typeof insight.title === 'object' && insight.title !== null
                        ? (insight.title.title || insight.title.badge || JSON.stringify(insight.title))
                        : String(insight.title || '')}
                    </h4>
                    <p className="text-xs text-text-muted leading-relaxed">
                      {typeof insight.description === 'object' && insight.description !== null
                        ? (insight.description.description || JSON.stringify(insight.description))
                        : String(insight.description || '')}
                    </p>

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 flex items-center gap-1.5">
                        <FileText size={12} /> Measured Evidence
                      </div>
                      <ul className="list-none p-0 m-0 flex flex-col gap-1.5">
                        {(insight.evidence || []).map((ev, i) => (
                          <li key={i} className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-lg px-3 py-2 flex items-center gap-2 text-xs">
                            <div className="w-1.5 h-1.5 rounded-full bg-[var(--indigo)]" />
                            <span className="font-semibold text-text">{ev.metric}:</span>
                            <span className="font-mono text-text-muted">{typeof ev.value === 'number' ? ev.value.toFixed(4) : String(ev.value)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-3 rounded-lg border border-[rgba(10,132,255,0.3)] bg-[rgba(10,132,255,0.05)] text-xs space-y-1">
                      <div className="text-[var(--blue)] font-bold uppercase tracking-wider flex items-center gap-1 text-[10px]">
                        <Lightbulb size={12} /> Recommendation
                      </div>
                      <p className="m-0 text-text leading-relaxed">
                        {typeof insight.recommendation === 'object' && insight.recommendation !== null
                          ? (insight.recommendation.recommendation || JSON.stringify(insight.recommendation))
                          : String(insight.recommendation || '')}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </TechnicalDetails>
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* I. ONE CLEAR NEXT ACTION */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Next Action
          </span>
          <h3 className="text-lg font-bold text-text">
            CONTINUE TO AUDIT REPORT
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            Generate the executive summary and export the complete audit documentation as a PDF report.
          </p>
        </div>

        <button
          onClick={() => navigate('/report')}
          className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md whitespace-nowrap"
        >
          CONTINUE TO AUDIT REPORT →
        </button>
      </motion.div>
    </motion.div>
  );
};

export default Insights;
