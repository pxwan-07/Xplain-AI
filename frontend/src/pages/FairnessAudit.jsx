import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Scale, ArrowRight, AlertTriangle, Brain, CheckCircle2, Lock, HelpCircle, Users, Target, ShieldCheck, Info, ShieldAlert, Sparkles } from 'lucide-react';
import {
  WhatIsThisCard,
  FindingCard,
  WhyItMattersCard,
  BottomLineCard,
  TechnicalDetails,
  StatusBadge
} from '../components/explanations';
import { getFairnessInterpretation, getDatasetBiasAuditSummary } from '../utils/interpretation';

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
  const biasSummary = getDatasetBiasAuditSummary(fairnessResults);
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
              {intersectional ? 'Intersectional Dataset Bias Audit' : 'Dataset Bias Audit'}
            </h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
              Investigating historical selection patterns across <strong className="text-text font-mono">{checkedGroupLabel}</strong> for decision <strong className="text-text font-mono">{target_column} = {positive_label}</strong>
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

      {/* ========================================================================= */}
      {/* PART 1: DATASET BIAS AUDIT HERO                                           */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-9 border border-[var(--glass-border)] relative overflow-hidden shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-6 border-b border-[var(--glass-border)]">
          <div className="flex items-center gap-3">
            <div className={`w-3.5 h-3.5 rounded-full ${biasSummary?.badgeTone === 'warning' ? 'bg-[var(--orange)] shadow-[0_0_12px_rgba(255,159,10,0.6)] animate-pulse' : (biasSummary?.badgeTone === 'pass' ? 'bg-[var(--green)] shadow-[0_0_12px_rgba(52,211,153,0.6)]' : 'bg-text-muted')}`} />
            <h2 className="text-2xl font-extrabold text-text tracking-tight">Dataset Bias Audit Result</h2>
          </div>
          <span className={`px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider ${
            biasSummary?.badgeTone === 'warning' 
              ? 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border border-[rgba(255,159,10,0.3)]' 
              : (biasSummary?.badgeTone === 'pass' ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)]' : 'bg-[var(--tile-bg)] text-text-muted')
          }`}>
            {biasSummary?.statusBadge}
          </span>
        </div>

        {/* Primary Simple English Status */}
        <div className="space-y-4">
          <p className="text-xl sm:text-2xl font-bold text-text leading-snug">
            {biasSummary?.q2_selection.summary}
          </p>

          <p className="text-base text-text-muted leading-relaxed font-medium">
            {biasSummary?.q3_similar.status === 'persists' ? (
              <span className="text-[var(--orange)]">
                The difference was still present among candidates with similar qualifications.
              </span>
            ) : biasSummary?.q3_similar.status === 'reduced' ? (
              <span className="text-[var(--green)]">
                The difference was substantially reduced when comparing candidates with similar qualifications.
              </span>
            ) : (
              <span>
                Xplain found a difference in selection rates, but could not confirm that the difference remains among candidates with similar qualifications.
              </span>
            )}
          </p>

          {/* What Xplain Found: Single Clear Sentence Box */}
          <div className="mt-6 p-5 rounded-2xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-4">
            <Sparkles size={20} className="text-[var(--accent)] shrink-0 mt-0.5" />
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
                What Xplain Found
              </span>
              <p className="text-sm font-semibold text-text leading-relaxed m-0">
                {biasSummary?.finalFinding}
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* THE 4-QUESTION INVESTIGATION FRAMEWORK                                    */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Q1: Who is in the dataset? */}
        <motion.div variants={itemVariants} className="glass rounded-[20px] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-6 h-6 rounded-lg bg-[rgba(99,102,241,0.15)] text-[var(--accent)] text-xs font-extrabold flex items-center justify-center">1</span>
              <h3 className="text-lg font-bold text-text">Who is in the dataset?</h3>
            </div>
            <p className="text-xs text-text-muted mb-4 leading-relaxed">
              {biasSummary?.q1_representation.summary}
            </p>
            <div className="space-y-2.5">
              {biasSummary?.q1_representation.groups.slice(0, 4).map((g, idx) => (
                <div key={idx} className="flex justify-between items-center p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                  <span className="font-semibold text-sm text-text flex items-center gap-2">
                    {g.name}
                    {g.isRef && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[rgba(99,102,241,0.15)] text-[var(--accent)]">Baseline</span>}
                  </span>
                  <div className="text-right">
                    <span className="font-bold text-sm text-text font-mono">{g.percentage.toFixed(1)}%</span>
                    <span className="text-xs text-text-muted ml-1 font-mono">({g.count.toLocaleString()} records)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Q2: Were groups selected at different rates? */}
        <motion.div variants={itemVariants} className="glass rounded-[20px] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-6 h-6 rounded-lg bg-[rgba(99,102,241,0.15)] text-[var(--accent)] text-xs font-extrabold flex items-center justify-center">2</span>
              <h3 className="text-lg font-bold text-text">Were groups selected at different rates?</h3>
            </div>
            <p className="text-xs text-text-muted mb-4 leading-relaxed">
              Comparison of positive outcome rates ({target_column} = {positive_label}) across groups.
            </p>
            {biasSummary?.q2_selection.topGroup && biasSummary?.q2_selection.bottomGroup ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex justify-between items-center">
                  <div>
                    <span className="text-xs font-semibold text-text-muted block">{biasSummary.q2_selection.topGroup.name} (Higher rate)</span>
                    <span className="text-xl font-extrabold text-text font-mono">{biasSummary.q2_selection.topGroup.rate}%</span>
                  </div>
                  <span className="text-xs font-bold px-2 py-1 rounded-full bg-[rgba(52,211,153,0.15)] text-[var(--green)]">Higher Outcome</span>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex justify-between items-center">
                  <div>
                    <span className="text-xs font-semibold text-text-muted block">{biasSummary.q2_selection.bottomGroup.name} (Lower rate)</span>
                    <span className="text-xl font-extrabold text-[var(--orange)] font-mono">{biasSummary.q2_selection.bottomGroup.rate}%</span>
                  </div>
                  <span className="text-xs font-bold px-2 py-1 rounded-full bg-[rgba(255,159,10,0.15)] text-[var(--orange)]">Lower Outcome</span>
                </div>
                <div className="text-xs font-semibold text-text-muted pt-1 flex justify-between">
                  <span>Selection Difference:</span>
                  <strong className="text-text font-mono">{biasSummary.q2_selection.diffPoints} percentage points</strong>
                </div>
              </div>
            ) : (
              <p className="text-xs text-text-muted m-0">Single group or evenly distributed outcomes.</p>
            )}
          </div>
        </motion.div>

        {/* Q3: What happens when candidates are similar? (Controlled Comparison) */}
        <motion.div variants={itemVariants} className="glass rounded-[20px] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-6 h-6 rounded-lg bg-[rgba(99,102,241,0.15)] text-[var(--accent)] text-xs font-extrabold flex items-center justify-center">3</span>
              <h3 className="text-lg font-bold text-text">What happens when candidates are similar?</h3>
            </div>
            <div className="mb-4">
              <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2 ${
                biasSummary?.q3_similar.status === 'persists'
                  ? 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border border-[rgba(255,159,10,0.3)]'
                  : (biasSummary?.q3_similar.status === 'reduced' ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]' : 'bg-[var(--tile-bg)] text-text-muted')
              }`}>
                {biasSummary?.q3_similar.badge}
              </span>
              <p className="text-sm font-semibold text-text leading-relaxed">
                {biasSummary?.q3_similar.summary}
              </p>
            </div>
            {biasSummary?.q3_similar.qualFeatures.length > 0 && (
              <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs">
                <span className="text-text-muted block mb-1">Controlled qualification variables:</span>
                <span className="font-mono font-bold text-[var(--accent)]">
                  {biasSummary.q3_similar.qualFeatures.join(', ')}
                </span>
              </div>
            )}
          </div>
        </motion.div>

        {/* Q4: Why does this matter? (Model Training Risk) */}
        <motion.div variants={itemVariants} className="glass rounded-[20px] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-6 h-6 rounded-lg bg-[rgba(99,102,241,0.15)] text-[var(--accent)] text-xs font-extrabold flex items-center justify-center">4</span>
              <h3 className="text-lg font-bold text-text">Why does this matter?</h3>
            </div>
            <p className="text-sm font-bold text-text mb-2">
              {biasSummary?.q4_model_risk.headline}
            </p>
            <p className="text-xs text-text-muted leading-relaxed mb-4">
              {biasSummary?.q4_model_risk.riskNote}
            </p>
            <div className="p-3 rounded-xl bg-[rgba(255,159,10,0.06)] border border-[rgba(255,159,10,0.2)] text-[11px] text-text-muted leading-relaxed">
              <strong className="text-[var(--orange)] font-semibold">Important Distinction: </strong>
              This is a dataset-level risk warning. Observational imbalances indicate historical selection patterns that a future model could carry forward.
            </div>
          </div>
        </motion.div>

      </div>

      {/* Outcome Rate Bar Chart */}
      <motion.div variants={itemVariants} className="glass rounded-[20px] p-6">
        <div className="text-xs font-bold uppercase tracking-wider text-text-muted mb-4">Favorable Outcome Rate by Group (%)</div>
        <div className="h-[260px]">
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

      {/* Bottom Line Card */}
      <motion.div variants={itemVariants}>
        <BottomLineCard
          title="Bottom Line"
          headline={biasSummary?.statusBadge}
          text={biasSummary?.bottomLine}
          status={biasSummary?.badgeTone}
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

      {/* ========================================================================= */}
      {/* TECHNICAL DETAILS (PROGRESSIVE DISCLOSURE)                                */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Disparity Metrics & Statistical Formulas"
          subtitle="Formal Disparate Impact (DI) ratios, Demographic Parity Differences (DPD), and subgroup statistics"
        >
          {/* Reference Group Explanation */}
          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] mb-4 text-xs">
            <strong className="text-text font-bold block mb-1">
              Reference Group: <span className="font-mono text-[var(--accent)]">{reference_group}</span>
            </strong>
            <p className="text-text-muted m-0 leading-relaxed">
              Other groups are compared against <strong className="text-text">{reference_group}</strong> to measure differences in selection rates. 
              Automatically selected by the system as the group with the highest historical positive rate (or configured by user).
            </p>
          </div>

          {/* Formal Disparities Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)] mb-4">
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

          {/* Group Outcomes Breakdown Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)] mb-4">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[var(--glass-bg-strong)] text-text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold uppercase">Group</th>
                  <th className="px-4 py-2.5 font-semibold uppercase">Sample Size</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Favorable Outcomes</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Positive Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {group_stats.map((g, idx) => (
                  <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                    <td className="px-4 py-2.5 font-mono font-bold text-text">{g.group}</td>
                    <td className="px-4 py-2.5 text-text-muted">{g.count.toLocaleString()} ({g.percentage.toFixed(1)}%)</td>
                    <td className="px-4 py-2.5 text-right font-mono">{g.positive_count.toLocaleString()} / {g.count}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">{g.insufficient_data ? 'Sample too small' : `${g.positive_rate.toFixed(1)}%`}</td>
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
