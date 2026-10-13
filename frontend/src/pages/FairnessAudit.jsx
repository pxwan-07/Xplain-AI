import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Scale, ArrowRight, AlertTriangle, Brain, CheckCircle2, Lock, HelpCircle } from 'lucide-react';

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
      // Auto-initialize fairnessConfig from backend profiling so the user isn't forced to manual config!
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
    
    // Automatically re-run audit if results don't exist or if model test predictions became available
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
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Analyzing historical selection rates and demographic parity across groups.</motion.p>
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

  const { group_stats, disparities, prediction_metrics, status, sensitive_column, reference_group, target_column, positive_label, intersectional, protected_columns, conditional_disparity } = fairnessResults;
  const chartData = group_stats.map(g => ({
    name: g.group,
    'Positive Rate (%)': parseFloat(g.positive_rate.toFixed(1)),
    'Total Count': g.count
  }));
  
  const predChartData = prediction_metrics.available ? group_stats.map(g => ({
    name: g.group,
    'TPR (Recall)': g.predictions?.tpr ? parseFloat((g.predictions.tpr * 100).toFixed(1)) : 0,
    'FPR': g.predictions?.fpr ? parseFloat((g.predictions.fpr * 100).toFixed(1)) : 0
  })) : [];

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-16 max-w-5xl mx-auto">
      {/* Header Block with Mode Badge and Context-Aware CTA */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Scale size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="badge badge-active text-[11px] font-bold uppercase tracking-wider">
                {hasModel ? 'Mode B — Dataset Bias + Model Fairness' : 'Mode A — Dataset Bias Audit (Pre-Model)'}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">
              {intersectional ? 'Intersectional Bias & Fairness Audit' : 'Fairness & Bias Audit Results'}
            </h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
              Analyzing outcome disparities for <strong className="text-text">{protected_columns ? protected_columns.join(' × ') : sensitive_column}</strong> with outcome <strong className="text-text">{target_column} = {positive_label}</strong>
            </p>
          </div>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-config')} className="btn btn-tonal flex-1 sm:flex-none">
            Reconfigure
          </button>
          
          {/* PRIMARY CTA: Continue to Model Performance if no model, Continue to SHAP if model exists */}
          {!hasModel ? (
            <button onClick={() => navigate('/model-performance')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
              Continue to Model Performance <ArrowRight size={16} />
            </button>
          ) : (
            <button onClick={() => navigate('/shap')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
              Continue to SHAP Analysis <ArrowRight size={16} />
            </button>
          )}
        </div>
      </motion.div>
      
      {/* Audit Summary Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className={`glass p-6 flex items-center gap-5 border-l-4 ${status === 'no_major_disparity_detected' ? 'border-l-[var(--green)]' : status === 'review_required' ? 'border-l-[var(--orange)]' : 'border-l-[var(--text-muted)]'}`}>
          <div className="flex flex-col">
            <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Overall Status</span>
            <span className={`text-xl font-bold tracking-tight capitalize ${status === 'no_major_disparity_detected' ? 'text-[var(--green)]' : status === 'review_required' ? 'text-[var(--orange)]' : 'text-text-muted'}`}>
              {status === 'review_required' ? 'Potential Disparity Detected' : 'No Major Disparity'}
            </span>
          </div>
        </div>
        <div className="glass p-6 flex flex-col justify-center">
          <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">{intersectional ? 'Protected Attributes' : 'Protected Attribute'}</span>
          <span className="text-xl font-bold text-text truncate">{protected_columns ? protected_columns.join(' × ') : sensitive_column}</span>
        </div>
        <div className="glass p-6 flex flex-col justify-center">
          <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Target Outcome</span>
          <span className="text-xl font-bold text-text truncate">{target_column} = {positive_label}</span>
        </div>
        <div className="glass p-6 flex flex-col justify-center bg-[rgba(88,86,214,0.05)] border border-[rgba(88,86,214,0.2)]">
          <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Reference Group</span>
          <span className="text-xl font-bold text-[var(--indigo)] truncate">{reference_group}</span>
        </div>
      </motion.div>
      
      {/* ========================================================================= */}
      {/* SECTION 1: DATASET BIAS AUDIT (WORKS INDEPENDENTLY WITHOUT A MODEL)      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden border-t-4 border-t-[var(--accent)]">
        <div className="px-6 py-5 border-b border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge badge-pass text-[10px] uppercase font-bold py-0.5 px-2">Section 1</span>
              <h3 className="text-xl font-extrabold text-text">Dataset Bias Audit</h3>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Evaluates historical outcome distributions directly from observational data prior to any machine learning model.
            </p>
          </div>
        </div>

        {/* Group Outcomes Table */}
        <div className="max-h-[350px] overflow-y-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10">
              <tr>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Group</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Sample Count</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Representation</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Positive Outcome Count</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Historical Positive Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--glass-border)]">
              {group_stats.map((g, idx) => (
                <tr key={idx} className={`hover:bg-[var(--hover-tonal)] transition-colors ${g.group === reference_group ? 'bg-[rgba(88,86,214,0.05)]' : ''}`}>
                  <td className="px-6 py-[14px] font-medium flex items-center gap-2">
                    {g.group} 
                    {g.group === reference_group && <span className="badge badge-active text-[10px] px-1.5 py-0.5">REF</span>}
                  </td>
                  <td className="px-6 py-[14px] text-right">{g.count.toLocaleString()}</td>
                  <td className="px-6 py-[14px] text-right text-text-muted">{g.percentage.toFixed(1)}%</td>
                  <td className="px-6 py-[14px] text-right">{g.positive_count.toLocaleString()}</td>
                  <td className="px-6 py-[14px] text-right font-bold text-[var(--indigo)]">
                    {g.insufficient_data ? <span className="text-text-muted text-sm font-normal">Insufficient Data</span> : `${g.positive_rate.toFixed(1)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {/* Outcome Rate Bar Chart */}
        <div className="h-[280px] p-6 border-t border-[var(--glass-border)]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} />
              <Tooltip cursor={{ fill: 'var(--hover-tonal)' }} contentStyle={{ backgroundColor: 'var(--surface-glass)', borderRadius: '12px', border: '1px solid var(--border-glass)', boxShadow: '0 4px 24px rgba(0,0,0,0.2)', backdropFilter: 'var(--blur-md)' }} />
              <Legend />
              <Bar dataKey="Positive Rate (%)" fill="url(#colorPositiveRate)" radius={[4, 4, 0, 0]} />
              <defs>
                <linearGradient id="colorPositiveRate" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--indigo)" stopOpacity={1}/>
                  <stop offset="100%" stopColor="var(--blue)" stopOpacity={0.6}/>
                </linearGradient>
              </defs>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Dataset Disparity Metrics (DI / DPD) */}
        <div className="border-t border-[var(--glass-border)] p-6 space-y-4">
          <h4 className="text-sm font-bold text-text uppercase tracking-wider">Historical Outcome Disparity Ratios</h4>
          <div className="max-h-[300px] overflow-y-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="bg-[var(--glass-bg-strong)]">
                <tr>
                  <th className="px-4 py-2 text-xs font-semibold text-text-muted uppercase">Group</th>
                  <th className="px-4 py-2 text-xs font-semibold text-text-muted uppercase text-right">Demographic Parity Diff</th>
                  <th className="px-4 py-2 text-xs font-semibold text-text-muted uppercase text-right">Disparate Impact (Ratio)</th>
                  <th className="px-4 py-2 text-xs font-semibold text-text-muted uppercase">Interpretation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {disparities.map((d, idx) => {
                  const dpdObj = d.demographic_parity_difference;
                  const diObj = d.disparate_impact;
                  const dpdValue = dpdObj.value != null ? dpdObj.value.toFixed(3) : 'N/A';
                  const diValue = diObj.value != null ? diObj.value.toFixed(3) : 'N/A';
                  const isInsufficient = dpdObj.status === 'INSUFFICIENT_DATA';

                  return (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)] text-xs">
                      <td className="px-4 py-3 font-semibold text-text">{d.group}</td>
                      <td className="px-4 py-3 text-right">
                        {isInsufficient ? (
                          <span className="text-text-muted italic">Insufficient sample</span>
                        ) : (
                          <span className="font-mono font-bold">{dpdValue}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isInsufficient ? (
                          <span className="text-text-muted italic">Insufficient sample</span>
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <span className={`badge ${diObj.status === 'WARNING' ? 'badge-active' : 'badge-completed'} py-0.5 px-1 text-[10px]`}>
                              {diObj.status}
                            </span>
                            <span className="font-mono font-bold">{diValue}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-text-muted leading-relaxed">
                        {isInsufficient ? diObj.interpretation : diObj.interpretation}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Why this matters callout */}
        <div className="p-5 border-t border-[var(--glass-border)] bg-[rgba(88,86,214,0.03)] space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            <HelpCircle size={14} /> Why this matters
          </div>
          <p className="text-xs text-text-muted leading-relaxed">
            The dataset contains observed outcome rate differences across {protected_columns ? protected_columns.join(' × ') : sensitive_column} groups. 
            This may indicate historical selection patterns, sampling imbalance, or proxy associations. 
            Xplain evaluates observational disparities and does <strong>not</strong> assert causality or proven discrimination.
          </p>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION 2: CONDITIONAL / COMPARATIVE DATASET DIAGNOSTIC                  */}
      {/* ========================================================================= */}
      {conditional_disparity && conditional_disparity.available && (
        <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden p-6 space-y-4 border-l-4 border-l-[var(--indigo)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="badge badge-active text-[10px] uppercase font-bold py-0.5 px-2">Level 2 Diagnostic</span>
              <h3 className="text-lg font-bold text-text">Conditional / Controlled Comparison</h3>
            </div>
            <span className="text-xs text-[var(--indigo)] font-semibold">
              Controlled for: {conditional_disparity.qualification_features?.join(', ')}
            </span>
          </div>

          <div className="glass-strong p-4 rounded-xl border border-[rgba(88,86,214,0.2)] bg-[rgba(88,86,214,0.04)]">
            <p className="text-sm font-semibold text-text leading-relaxed">
              {conditional_disparity.summary}
            </p>
          </div>

          {conditional_disparity.strata && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {conditional_disparity.strata.map((s, idx) => (
                <div key={idx} className="glass-strong p-4 rounded-xl space-y-2 border border-[var(--glass-border)]">
                  <div className="flex items-center justify-between border-b border-[var(--glass-border)] pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">{s.tier} Qualification Tier</span>
                    <span className="text-[11px] text-text-muted">{s.total_records} records</span>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    {s.group_stats.map((g, gIdx) => (
                      <div key={gIdx} className="flex justify-between items-center text-xs">
                        <span className="text-text font-medium">{g.group}</span>
                        <span className="font-mono font-bold text-[var(--indigo)]">{g.positive_rate}% ({g.positive_count}/{g.count})</span>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 text-[11px] text-text-muted border-t border-[var(--glass-border)] flex justify-between">
                    <span>Outcome Spread:</span>
                    <strong className={s.max_disparity_difference >= 15 ? 'text-[var(--orange)]' : 'text-[var(--green)]'}>
                      {s.max_disparity_difference}%
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-text-muted italic pt-2">
            {conditional_disparity.diagnostic_note}
          </p>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 3: MODEL FAIRNESS AUDIT (AVAILABLE ONLY WITH BASELINE MODEL)     */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden border-t-4 border-t-[var(--indigo)]">
        <div className="px-6 py-5 border-b border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge badge-active text-[10px] uppercase font-bold py-0.5 px-2">Section 2</span>
              <h3 className="text-xl font-extrabold text-text">Model Fairness Audit</h3>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Evaluates prediction parity (Equalized Odds, True Positive Rate / False Positive Rate) on held-out test predictions.
            </p>
          </div>
          {hasModel ? (
            <span className="badge badge-pass flex items-center gap-1.5 py-1 px-3">
              <CheckCircle2 size={13} /> Active on Baseline Model
            </span>
          ) : (
            <span className="badge badge-neutral flex items-center gap-1.5 py-1 px-3">
              <Lock size={13} /> Requires Baseline Model
            </span>
          )}
        </div>
        
        {/* If no model exists, show Locked state with clear CTA to Model Performance */}
        {!hasModel ? (
          <div className="p-8 sm:p-12 text-center flex flex-col items-center justify-center">
            <div className="glass-strong p-8 rounded-2xl border border-[var(--glass-border)] max-w-lg space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[rgba(88,86,214,0.1)] text-[var(--indigo)] flex items-center justify-center mx-auto shadow-[0_4px_16px_rgba(88,86,214,0.15)]">
                <Lock size={28} />
              </div>
              <h4 className="text-lg font-bold text-text">Model Fairness Locked</h4>
              <p className="text-text-muted text-xs leading-relaxed">
                Section 1 above audited historical dataset bias. Model fairness evaluates how an active algorithm makes errors across groups.
                Train a baseline model to generate held-out test predictions and unlock TPR/FPR parity metrics.
              </p>
              <div className="pt-2">
                <button 
                  onClick={() => navigate('/model-performance')} 
                  className="btn btn-primary w-full py-3.5 flex items-center justify-center gap-2 font-bold shadow-[0_4px_24px_rgba(88,86,214,0.25)]"
                >
                  Continue to Model Performance <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        ) : !prediction_metrics.available ? (
          /* Baseline model exists but predictions not yet calculated on fairness */
          <div className="p-8 sm:p-12 text-center flex flex-col items-center justify-center">
            <div className="glass-strong p-8 rounded-2xl border border-[var(--glass-border)] max-w-lg space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[rgba(52,211,153,0.1)] text-[var(--green)] flex items-center justify-center mx-auto">
                <Brain size={28} />
              </div>
              <h4 className="text-lg font-bold text-text">Evaluate Baseline Predictions</h4>
              <p className="text-text-muted text-xs leading-relaxed">
                Baseline model test predictions are ready. Click below to compute TPR/FPR parity across protected demographic groups.
              </p>
              <button 
                onClick={handleEvaluatePredictions} 
                disabled={evaluatingPredictions}
                className="btn btn-primary w-full py-3.5 flex items-center justify-center gap-2 font-bold"
              >
                {evaluatingPredictions ? 'Computing Metrics...' : 'Evaluate Model Prediction Fairness'}
              </button>
            </div>
          </div>
        ) : (
          /* Baseline Model predictions computed: Full Prediction Table & Equalized Odds Chart */
          <div>
            <div className="max-h-[400px] overflow-y-auto border-b border-[var(--glass-border)]">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10">
                  <tr>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Group</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Precision</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Recall (TPR)</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">False Positive Rate (FPR)</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">F1 Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border)]">
                  {group_stats.map((g, idx) => (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors">
                      <td className="px-6 py-[14px] font-medium">{g.group}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm">{g.predictions?.precision !== null ? g.predictions.precision.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm font-bold text-[var(--indigo)]">{g.predictions?.tpr !== null ? g.predictions.tpr.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm font-bold text-[var(--orange)]">{g.predictions?.fpr !== null ? g.predictions.fpr.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm">{g.predictions?.f1 !== null ? g.predictions.f1.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="h-[300px] p-6">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={predChartData} margin={{ top: 20, right: 10, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} />
                  <Tooltip cursor={{ fill: 'var(--hover-tonal)' }} contentStyle={{ backgroundColor: 'var(--surface-glass)', borderRadius: '12px', border: '1px solid var(--border-glass)', boxShadow: '0 4px 24px rgba(0,0,0,0.2)', backdropFilter: 'var(--blur-md)' }} />
                  <Legend />
                  <Bar dataKey="TPR (Recall)" fill="url(#colorTPR)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="FPR" fill="url(#colorFPR)" radius={[4, 4, 0, 0]} />
                  <defs>
                    <linearGradient id="colorTPR" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--indigo)" stopOpacity={1}/>
                      <stop offset="100%" stopColor="var(--blue)" stopOpacity={0.6}/>
                    </linearGradient>
                    <linearGradient id="colorFPR" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--orange)" stopOpacity={1}/>
                      <stop offset="100%" stopColor="var(--red)" stopOpacity={0.6}/>
                    </linearGradient>
                  </defs>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Bottom Linear CTA to SHAP */}
            <div className="p-6 border-t border-[var(--glass-border)] flex justify-between items-center bg-[rgba(88,86,214,0.03)]">
              <div>
                <span className="text-xs uppercase font-bold text-[var(--accent)] tracking-wider">Next Pipeline Stage</span>
                <p className="text-xs text-text-muted mt-0.5">Understand global feature importance and individual prediction attributions.</p>
              </div>
              <button onClick={() => navigate('/shap')} className="btn btn-primary flex items-center gap-2 font-bold px-6 py-3">
                Continue to SHAP Analysis <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

export default FairnessAudit;
