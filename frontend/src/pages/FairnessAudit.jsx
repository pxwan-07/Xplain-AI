import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Scale, ArrowRight, AlertTriangle, Brain, CheckCircle2, Lock, HelpCircle, Users, Target, ShieldCheck, Info } from 'lucide-react';
import {
  WhatIsThisCard,
  FindingCard,
  WhyItMattersCard,
  BottomLineCard,
  TechnicalDetails,
  StatusBadge
} from '../components/explanations';
import { getFairnessInterpretation } from '../utils/interpretation';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  },
  exit: { opacity: 0, transition: { duration: 0.2 } }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
};

const FairnessAudit = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { fairnessConfig, fairnessResults, modelState } = auditState;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [evaluatingPredictions, setEvaluatingPredictions] = useState(false);

  const hasModel = modelState?.status === 'baseline';

  useEffect(() => {
    const activeDataset = auditState.processedDataset || auditState.dataset;
    if (!activeDataset) {
      navigate('/upload');
      return;
    }

    if (!fairnessConfig) {
      // Auto-initialize fairnessConfig from backend profiling so user isn't forced into empty state
      api.get('/fairness/config-options', { params: { filepath: activeDataset.saved_path } })
        .then(res => {
          if (res.data.status === 'success') {
            const data = res.data.data;
            const protCols = data.suggested_sensitive_columns?.length > 0 ? [data.suggested_sensitive_columns[0]] : [];
            const targetCol = data.recommended_target || (data.suggested_target_columns && data.suggested_target_columns[0]) || '';
            let posLabel = '';
            const targetDetail = data.target_candidates?.find(t => t.column === targetCol);
            if (targetDetail?.likely_positive != null) {
              posLabel = String(targetDetail.likely_positive);
            } else if (targetDetail?.classes?.length > 0) {
              posLabel = String(targetDetail.classes[0]);
            }

            if (protCols.length > 0 && targetCol && posLabel !== '') {
              const autoConfig = {
                filepath: activeDataset.saved_path,
                protected_columns: protCols,
                target_column: targetCol,
                positive_label: posLabel,
                reference_group: '',
                minimum_group_size: '5',
                disparate_impact_threshold: '0.80',
                demographic_parity_difference_threshold: '0.20'
              };
              setAuditState(prev => ({ ...prev, fairnessConfig: autoConfig }));
              runAuditWithConfig(autoConfig);
            } else {
              navigate('/fairness-config');
            }
          } else {
            navigate('/fairness-config');
          }
        })
        .catch(() => navigate('/fairness-config'));
      return;
    }
    
    if (!fairnessResults) {
      runAudit();
    } else if (hasModel && !fairnessResults.prediction_metrics?.available && modelState?.data?.test_predictions_path) {
      handleEvaluatePredictions();
    }
  }, [fairnessConfig, hasModel]);

  const runAuditWithConfig = async (cfg) => {
    setLoading(true);
    setError('');
    try {
      const configToRun = { ...cfg };
      if (hasModel && modelState?.data?.test_predictions_path) {
        configToRun.test_predictions_path = modelState.data.test_predictions_path;
        configToRun.prediction_column = modelState.data.prediction_column;
      }
      const response = await api.post('/fairness/audit', configToRun);
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          fairnessResults: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to run fairness audit.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while running fairness audit.');
    } finally {
      setLoading(false);
    }
  };

  const runAudit = async () => {
    setLoading(true);
    setError('');
    try {
      const configToRun = { ...fairnessConfig };
      if (hasModel && modelState?.data?.test_predictions_path) {
        configToRun.test_predictions_path = modelState.data.test_predictions_path;
        configToRun.prediction_column = modelState.data.prediction_column;
      }
      const response = await api.post('/fairness/audit', configToRun);
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          fairnessResults: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to run fairness audit.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while running fairness audit.');
    } finally {
      setLoading(false);
    }
  };

  const handleEvaluatePredictions = async () => {
    if (!modelState?.data?.test_predictions_path) return;
    setEvaluatingPredictions(true);
    try {
      const updatedConfig = {
        ...fairnessConfig,
        test_predictions_path: modelState.data.test_predictions_path,
        prediction_column: modelState.data.prediction_column
      };
      const response = await api.post('/fairness/audit', updatedConfig);
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          fairnessConfig: updatedConfig,
          fairnessResults: response.data.data
        }));
      }
    } catch (err) {
      console.error("Failed to compute prediction fairness", err);
    } finally {
      setEvaluatingPredictions(false);
    }
  };

  if (!fairnessConfig) return null;

  if (loading) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12 animate-fade-in">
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
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">Auditing Fairness & Dataset Bias...</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Comparing positive selection rates and demographic parity across groups.</motion.p>
      </motion.div>
    );
  }

  if (error && !fairnessResults) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--red)]">
          <AlertTriangle size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-4">Audit Error</motion.h2>
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6">
          {error}
        </motion.div>
        <motion.div variants={itemVariants} className="flex gap-4">
          <button onClick={() => navigate('/fairness-config')} className="btn btn-tonal">Reconfigure</button>
          <button onClick={runAudit} className="btn btn-primary">Try Again</button>
        </motion.div>
      </motion.div>
    );
  }

  if (!fairnessResults) return null;

  const { group_stats = [], disparities = [], prediction_metrics = {}, status, sensitive_column, reference_group, target_column, positive_label, intersectional, protected_columns, conditional_disparity } = fairnessResults;
  
  const chartData = group_stats.map(g => ({
    name: g.group,
    'Favorable Rate (%)': parseFloat(g.positive_rate.toFixed(1)),
    'Total Records': g.count
  }));
  
  const predChartData = prediction_metrics.available ? group_stats.map(g => ({
    name: g.group,
    'Recall / True Positive Rate': g.predictions?.tpr ? parseFloat((g.predictions.tpr * 100).toFixed(1)) : 0,
    'False Alarm Rate (FPR)': g.predictions?.fpr ? parseFloat((g.predictions.fpr * 100).toFixed(1)) : 0
  })) : [];

  const interp = getFairnessInterpretation(fairnessResults);
  const checkedGroupLabel = protected_columns ? protected_columns.join(' × ') : sensitive_column;

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-20 max-w-5xl mx-auto">
      {/* Header Block with Mode Badge and Navigation */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Scale size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)]">
                {hasModel ? 'Mode B — Dataset Bias + Model Fairness' : 'Mode A — Dataset Bias Audit (Pre-Model)'}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">
              {intersectional ? 'Intersectional Bias Audit' : 'Dataset Bias & Fairness Audit'}
            </h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
              Comparing outcomes across groups in <strong className="text-text font-mono">{checkedGroupLabel}</strong> for decision <strong className="text-text font-mono">{target_column} = {positive_label}</strong>
            </p>
          </div>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-config')} className="btn btn-tonal flex-1 sm:flex-none">
            Reconfigure
          </button>
          {!hasModel ? (
            <button onClick={() => navigate('/model-performance')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
              Proceed to Model Performance <ArrowRight size={16} />
            </button>
          ) : (
            <button onClick={() => navigate('/shap')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
              Proceed to SHAP Analysis <ArrowRight size={16} />
            </button>
          )}
        </div>
      </motion.div>

      {/* Layer 1: What is this? & How was this check performed? */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <WhatIsThisCard
          title="How was this fairness check performed?"
          badge="Audit Basis"
          description={`We compared the outcome rates of different groups within "${checkedGroupLabel}". The system evaluates whether some groups received favorable outcomes ("${target_column} = ${positive_label}") at substantially different rates than the comparison group ("${reference_group}").`}
          bullets={[
            `Target Decision: "${target_column}"`,
            `Favorable Result: "${positive_label}"`,
            `Comparison Baseline: "${reference_group}"`
          ]}
        />
        <WhyItMattersCard
          title="Why does it matter?"
          text="Outcome differences in historical data can propagate systemic inequities or lead to biased AI models if left unaddressed. Identifying disparities early allows proactive rebalancing or mitigation."
          recommendation="Observational differences suggest disparities in past outcomes, but do not by themselves prove legal discrimination or causality. Review with domain experts."
        />
      </motion.div>

      {/* Layer 2: What did we find? (Finding Card) */}
      <motion.div variants={itemVariants}>
        <FindingCard
          title="What did we find?"
          headline={interp?.headline}
          summary={interp?.summary}
          status={interp?.status}
          badge={<StatusBadge status={status} size="sm" />}
        />
      </motion.div>

      {/* Audit Context Metric Cards (Plain Language) */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="glass p-5 flex flex-col justify-between rounded-xl border border-[var(--glass-border)]">
          <span className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Overall Fairness Verdict</span>
          <div className="mt-1">
            <StatusBadge status={status} />
          </div>
          <span className="text-[11px] text-text-muted mt-2">Evaluation against configured thresholds</span>
        </div>

        <div className="glass p-5 flex flex-col justify-between rounded-xl border border-[var(--glass-border)]">
          <span className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Group Being Checked</span>
          <strong className="text-base sm:text-lg font-bold text-text font-mono truncate">{checkedGroupLabel}</strong>
          <span className="text-[11px] text-text-muted mt-1">Evaluated demographic attribute</span>
        </div>

        <div className="glass p-5 flex flex-col justify-between rounded-xl border border-[var(--glass-border)]">
          <span className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1">Favorable Outcome</span>
          <strong className="text-base sm:text-lg font-bold text-[var(--green)] truncate">{target_column} = {positive_label}</strong>
          <span className="text-[11px] text-text-muted mt-1">The outcome considered successful</span>
        </div>

        <div className="glass p-5 flex flex-col justify-between rounded-xl border border-[var(--glass-border)] bg-[rgba(99,102,241,0.04)]">
          <span className="text-xs font-bold text-[var(--accent)] uppercase tracking-wider mb-1">Comparison Baseline Group</span>
          <strong className="text-base sm:text-lg font-bold text-[var(--accent)] truncate">{reference_group}</strong>
          <span className="text-[11px] text-text-muted mt-1">Other groups are compared against this group</span>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION 1: DATASET BIAS AUDIT (GROUP OUTCOMES TABLE)                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[20px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-text">Group Outcome Comparisons</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Breakdown of sample sizes, favorable decision counts, and positive rates across groups.
            </p>
          </div>
          <span className="badge badge-neutral text-xs">{group_stats.length} Groups Evaluated</span>
        </div>

        {/* Group Outcomes Table */}
        <div className="max-h-[380px] overflow-y-auto">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10">
              <tr>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider">Group</th>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider">Group Size & Share</th>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Favorable Outcomes</th>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Outcome Rate</th>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Subgroup Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--glass-border)]">
              {group_stats.map((g, idx) => {
                const isRef = g.group === reference_group;
                const dItem = disparities.find(d => d.group === g.group);
                const hasWarning = dItem && dItem.disparate_impact?.status === 'WARNING';

                return (
                  <tr key={idx} className={`hover:bg-[var(--hover-tonal)] transition-colors ${isRef ? 'bg-[rgba(99,102,241,0.05)]' : ''}`}>
                    <td className="px-6 py-[14px] font-semibold text-text flex items-center gap-2">
                      <span>{g.group}</span>
                      {isRef && <span className="badge badge-active text-[10px] px-1.5 py-0.5">Comparison Baseline</span>}
                    </td>
                    <td className="px-6 py-[14px] text-xs sm:text-sm text-text">
                      <strong>{g.count.toLocaleString()}</strong> records 
                      <span className="text-text-muted ml-1">({g.percentage.toFixed(1)}% of dataset)</span>
                    </td>
                    <td className="px-6 py-[14px] text-right text-xs sm:text-sm font-medium">
                      {g.positive_count.toLocaleString()} <span className="text-text-muted">/ {g.count}</span>
                    </td>
                    <td className="px-6 py-[14px] text-right font-bold font-mono text-sm">
                      {g.insufficient_data ? (
                        <span className="text-text-muted text-xs font-normal">Sample too small</span>
                      ) : (
                        <span className={hasWarning ? 'text-[var(--orange)]' : 'text-text'}>
                          {g.positive_rate.toFixed(1)}%
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-[14px] text-right">
                      {g.insufficient_data ? (
                        <span className="text-[11px] font-bold text-text-muted px-2 py-0.5 rounded-full bg-[rgba(128,128,128,0.12)]">
                          Not enough data
                        </span>
                      ) : isRef ? (
                        <span className="text-[11px] font-bold text-[var(--accent)] px-2 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)]">
                          Baseline
                        </span>
                      ) : hasWarning ? (
                        <span className="text-[11px] font-bold text-[var(--orange)] px-2 py-0.5 rounded-full bg-[rgba(255,159,10,0.15)]">
                          Potential difference
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold text-[var(--green)] px-2 py-0.5 rounded-full bg-[rgba(52,211,153,0.15)]">
                          Within tolerance
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Small Groups Explanation Callout */}
        {group_stats.some(g => g.insufficient_data) && (
          <div className="p-4 border-t border-[var(--glass-border)] bg-[rgba(255,159,10,0.04)] flex items-start gap-3">
            <Info size={16} className="text-[var(--orange)] shrink-0 mt-0.5" />
            <div className="text-xs text-text-muted leading-relaxed">
              <strong className="text-text font-semibold">Small Sample Size Notice: </strong>
              One or more groups have very few records. Because these groups are small, there is not enough statistical evidence to make a reliable conclusion on bias.
            </div>
          </div>
        )}
        
        {/* Outcome Rate Bar Chart */}
        <div className="h-[280px] p-6 border-t border-[var(--glass-border)]">
          <div className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2">Favorable Outcome Rate by Group (%)</div>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} />
              <Tooltip cursor={{ fill: 'var(--hover-tonal)' }} contentStyle={{ backgroundColor: 'var(--surface-glass)', borderRadius: '12px', border: '1px solid var(--border-glass)', boxShadow: '0 4px 24px rgba(0,0,0,0.2)', backdropFilter: 'var(--blur-md)' }} />
              <Bar dataKey="Favorable Rate (%)" fill="var(--indigo)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      {/* Layer 3: Bottom Line Card */}
      <motion.div variants={itemVariants}>
        <BottomLineCard
          title="Bottom Line"
          headline={interp?.headline}
          text={interp?.bottom_line}
          status={interp?.status}
          actionButton={
            !hasModel ? (
              <button 
                onClick={() => navigate('/model-performance')}
                className="btn btn-primary px-6 h-[46px] flex items-center gap-2 whitespace-nowrap"
              >
                Proceed to Model Training <ArrowRight size={16} />
              </button>
            ) : (
              <button 
                onClick={() => navigate('/shap')}
                className="btn btn-primary px-6 h-[46px] flex items-center gap-2 whitespace-nowrap"
              >
                Examine Feature Influence (SHAP) <ArrowRight size={16} />
              </button>
            )
          }
        />
      </motion.div>

      {/* Layer 4: Technical Details Progressive Disclosure */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Disparity Metrics & Statistical Formulas"
          subtitle="Formal Disparate Impact (DI) ratios, Demographic Parity Differences (DPD), and Equalized Odds"
        >
          {/* Formal Disparities Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[var(--glass-bg-strong)] text-text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold uppercase">Group</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Demographic Parity Diff (DPD)</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Disparate Impact Ratio (DI)</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Status</th>
                  <th className="px-4 py-2.5 font-semibold uppercase">Formal Interpretation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {disparities.map((d, idx) => (
                  <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                    <td className="px-4 py-2.5 font-mono font-bold text-text">{d.group}</td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {d.demographic_parity_diff?.value !== null && d.demographic_parity_diff?.value !== undefined ? (
                        <span className={d.demographic_parity_diff.status === 'WARNING' ? 'text-[var(--orange)] font-bold' : 'text-text'}>
                          {(d.demographic_parity_diff.value * 100).toFixed(1)}%
                        </span>
                      ) : 'N/A'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {d.disparate_impact?.value !== null && d.disparate_impact?.value !== undefined ? (
                        <span className={d.disparate_impact.status === 'WARNING' ? 'text-[var(--orange)] font-bold' : 'text-text'}>
                          {d.disparate_impact.value.toFixed(3)}
                        </span>
                      ) : 'N/A'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${d.disparate_impact?.status === 'PASS' ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]' : 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]'}`}>
                        {d.disparate_impact?.status || 'N/A'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-text-muted text-[11px]">
                      {d.disparate_impact?.interpretation || d.demographic_parity_diff?.interpretation || 'Standard comparison.'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
            <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-1">
              <strong className="text-text block font-mono">Disparate Impact (Four-Fifths Rule):</strong>
              <p className="text-text-muted m-0 text-[11px]">
                DI = Selection Rate (Group) / Selection Rate (Baseline). Under EEOC guidelines, a ratio below 0.80 suggests adverse impact.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-1">
              <strong className="text-text block font-mono">Demographic Parity Difference:</strong>
              <p className="text-text-muted m-0 text-[11px]">
                DPD = Selection Rate (Group) - Selection Rate (Baseline). Quantifies the absolute percentage gap in favorable opportunities.
              </p>
            </div>
          </div>
        </TechnicalDetails>
      </motion.div>
    </motion.div>
  );
};

export default FairnessAudit;
