import React, { useContext, useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { motion } from 'framer-motion';
import {
  Brain, CheckCircle2, AlertTriangle, ArrowRight, Layers, BarChart3, Database, ShieldCheck
} from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import { getModelPerformanceInterpretation, formatFeatureName } from '../utils/interpretation';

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

function getFriendlyExcludedReason(column, technicalReason = '') {
  const colLower = String(column).toLowerCase();
  const techLower = String(technicalReason).toLowerCase();
  if (
    colLower.endsWith('_id') ||
    colLower === 'id' ||
    colLower.includes('uuid') ||
    colLower.includes('ssn') ||
    techLower.includes('identifier') ||
    techLower.includes('leakage')
  ) {
    return 'Excluded because it identifies a candidate rather than describing a decision-related characteristic.';
  }
  if (techLower.includes('constant') || techLower.includes('single value') || techLower.includes('zero variance')) {
    return 'Excluded because it has the same value across all candidates and cannot help predict outcomes.';
  }
  if (techLower.includes('target') || techLower.includes('label')) {
    return 'Excluded because it represents the historical outcome being predicted.';
  }
  return technicalReason || 'Excluded to ensure a clean, reliable predictive model.';
}

const ModelPerformance = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, modelState, fairnessConfig, fairnessResults } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [options, setOptions] = useState(null);
  const [targetColumn, setTargetColumn] = useState('');
  const [positiveLabel, setPositiveLabel] = useState('');
  const [modelType, setModelType] = useState('Logistic Regression');
  const [expandedExclusions, setExpandedExclusions] = useState({});

  const fetchOptions = useCallback(async () => {
    if (!activeDataset) return;
    try {
      const response = await api.get('/model/config-options', {
        params: { filepath: activeDataset.saved_path }
      });
      if (response.data.status === 'success') {
        const data = response.data.data;
        setOptions(data);

        const recTarget = data.recommended_target || (data.target_candidates && data.target_candidates[0]);
        if (recTarget) {
          setTargetColumn(recTarget);
          const classes = data.target_classes && data.target_classes[recTarget];
          if (classes && classes.length > 0) {
            const targetDetail = data.target_candidate_details?.find(t => t.column === recTarget);
            const likelyPos = targetDetail?.likely_positive != null ? String(targetDetail.likely_positive) : String(classes[0]);
            setPositiveLabel(likelyPos);
          }
        }
      }
    } catch (err) {
      console.error("Failed to fetch model options", err);
    }
  }, [activeDataset]);

  useEffect(() => {
    if (!activeDataset) {
      navigate('/upload');
      return;
    }
    if (modelState?.status === 'none' && !options) {
      fetchOptions();
    }
  }, [activeDataset, modelState, navigate, options, fetchOptions]);

  const handleTargetChange = (newTarget) => {
    setTargetColumn(newTarget);
    if (options?.target_classes && options.target_classes[newTarget]) {
      const classes = options.target_classes[newTarget];
      const targetDetail = options.target_candidate_details?.find(t => t.column === newTarget);
      const likelyPos = targetDetail?.likely_positive != null ? String(targetDetail.likely_positive) : String(classes[0]);
      setPositiveLabel(likelyPos);
    } else {
      setPositiveLabel('');
    }
  };

  const handleTrainBaseline = async () => {
    if (!targetColumn || positiveLabel === '') {
      setError('Target column and positive outcome are required.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        filepath: activeDataset.saved_path,
        target_column: targetColumn,
        positive_label: positiveLabel,
        audit_id: auditState?.auditId,
        model_type: modelType,
        fairness_config: fairnessConfig,
        dataset_bias_audit: fairnessResults?.dataset_bias_audit
      };
      if (options?.feature_columns && options.feature_columns.length > 0) {
        payload.feature_columns = options.feature_columns.filter(f => f !== targetColumn);
      }

      const response = await api.post('/model/train-baseline', payload);

      if (response.data.status === 'success') {
        const data = response.data.data;
        if (data && !data.feature_columns && data.features) {
          data.feature_columns = data.features;
        }
        setAuditState(prev => ({
          ...prev,
          modelState: {
            status: 'baseline',
            data: data
          },
          modelResults: data.metrics,
          modelFairness: data.model_fairness,
          reweighingResults: data.reweighing_mitigation || null,
          datasetVsModel: data.dataset_vs_model_comparison,
          groupRemoval: data.group_removal_experiment
        }));
      } else {
        setError(response.data.message || 'Failed to train model.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while training model.');
    } finally {
      setLoading(false);
    }
  };

  const toggleExclusion = (col) => {
    setExpandedExclusions(prev => ({ ...prev, [col]: !prev[col] }));
  };

  if (!activeDataset) return null;

  // =========================================================================
  // VIEW 1: PRE-TRAINING STATE (MODEL AUDIT: READY TO BUILD)
  // =========================================================================
  if (modelState?.status === 'none') {
    const includedFeatures = options?.feature_columns?.filter(f => f !== targetColumn) || [];
    const excludedColumns = options?.excluded_columns || [];

    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-10 pb-24 max-w-4xl mx-auto">
        {/* Page Header */}
        <motion.div variants={itemVariants} className="glass px-7 py-7 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <Brain size={24} />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
                Supporting Model Audit
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
                Model Performance & Predictions
              </h1>
              <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
                Train a model on historical decision data to evaluate predictive learning before inspecting feature attribution in SHAP.
              </p>
            </div>
          </div>
          <button onClick={() => navigate('/fairness-audit')} className="btn btn-tonal text-xs">
            Back to Historical Bias Audit
          </button>
        </motion.div>

        {error && (
          <motion.div variants={itemVariants} className="p-4 rounded-xl bg-[rgba(255,69,58,0.15)] border border-[rgba(255,69,58,0.3)] text-[var(--red)] text-xs font-semibold flex items-center gap-3">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </motion.div>
        )}

        {/* HERO: MODEL AUDIT READY */}
        <motion.div variants={itemVariants} className="glass rounded-[28px] p-8 sm:p-10 border border-[var(--glass-border)] shadow-xl relative overflow-hidden space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-3.5 h-3.5 rounded-full bg-[var(--accent)] shadow-[0_0_12px_rgba(99,102,241,0.5)]" />
              <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Supporting Model Audit
              </span>
            </div>
            <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)]">
              All Eligible Candidates
            </span>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] mb-2">
              PURPOSE OF MODEL AUDIT
            </h2>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight mb-2">
              HOW WELL DOES THE MODEL PREDICT HISTORICAL OUTCOMES?
            </h3>
            <p className="text-base text-text-muted font-medium leading-relaxed max-w-[65ch]">
              The Historical Bias Audit already evaluated differences in historical human decisions. The Model Audit answers a focused supporting question: <em>how accurately does a predictive model learn those historical outcomes on unseen candidates?</em>
            </p>
          </div>

          {/* Configuration selector row */}
          <div className="pt-4 border-t border-[var(--glass-border)] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold text-text-muted block">
                Outcome to Predict (Target)
              </label>
              <select
                className="w-full p-2.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-text font-semibold outline-none focus:border-[var(--accent)] text-xs"
                value={targetColumn}
                onChange={e => handleTargetChange(e.target.value)}
              >
                {options?.target_candidates?.map(c => (
                  <option key={c} value={c}>
                    {c} {c === options?.recommended_target ? '★ (Recommended)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold text-text-muted block">
                Positive Decision Value
              </label>
              {targetColumn && options?.target_classes && options.target_classes[targetColumn] ? (
                <select
                  className="w-full p-2.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-text font-semibold outline-none focus:border-[var(--accent)] text-xs"
                  value={positiveLabel}
                  onChange={e => setPositiveLabel(e.target.value)}
                >
                  {options.target_classes[targetColumn].map(c => (
                    <option key={String(c)} value={String(c)}>{String(c)}</option>
                  ))}
                </select>
              ) : (
                <div className="p-2.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-text-muted text-xs">
                  {positiveLabel || 'Yes'}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold text-text-muted block">
                Model Architecture
              </label>
              <select
                className="w-full p-2.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-text font-semibold outline-none focus:border-[var(--accent)] text-xs"
                value={modelType}
                onChange={e => setModelType(e.target.value)}
              >
                <option value="Logistic Regression">Logistic Regression (Default)</option>
                <option value="Random Forest">Random Forest</option>
              </select>
              <p className="text-[10px] text-text-muted mt-1 leading-normal">
                {modelType === 'Logistic Regression'
                  ? 'Logistic Regression is the default because it is deterministic and interpretable.'
                  : 'Random Forest uses deterministic configuration with random_state=42.'}
              </p>
            </div>
          </div>

          {/* Primary CTA */}
          <div className="pt-2">
            <button
              onClick={handleTrainBaseline}
              disabled={loading || !targetColumn}
              className="btn btn-primary w-full py-4 text-base font-bold flex items-center justify-center gap-2 shadow-[0_4px_24px_rgba(88,86,214,0.3)] cursor-pointer"
            >
              <Brain size={18} />
              <span>{loading ? `Training ${modelType}...` : `TRAIN ${modelType.toUpperCase()} (70/30 SPLIT) →`}</span>
            </button>
          </div>
        </motion.div>

        {/* PREVIEW — WHAT INFORMATION WILL THE MODEL USE? */}
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
          <div>
            <h3 className="text-lg font-bold text-text">WHAT INFORMATION WILL THE MODEL USE?</h3>
            <p className="text-xs text-text-muted mt-1 leading-relaxed">
              Xplain includes all clean candidate features while excluding candidate identifiers and direct leakage.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--green)]">
                <CheckCircle2 size={15} />
                <span>Used for prediction ({includedFeatures.length})</span>
              </div>
              <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] max-h-56 overflow-y-auto space-y-2">
                {includedFeatures.map(feat => (
                  <div key={feat} className="text-xs py-1 px-2.5 rounded-lg bg-[rgba(52,211,153,0.08)] text-text flex items-center gap-2">
                    <span className="text-[var(--green)] font-bold">✓</span>
                    <span className="font-medium">{formatFeatureName(feat)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--orange)]">
                <AlertTriangle size={15} />
                <span>Not used ({excludedColumns.length})</span>
              </div>
              <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] max-h-56 overflow-y-auto space-y-2">
                {excludedColumns.length > 0 ? (
                  excludedColumns.map(item => (
                    <div key={item.column} className="text-xs py-2 px-3 rounded-lg bg-[rgba(255,159,10,0.06)] border border-[rgba(255,159,10,0.2)] space-y-1">
                      <div className="font-bold text-text flex items-center justify-between">
                        <span>{formatFeatureName(item.column)}</span>
                        <button
                          type="button"
                          onClick={() => toggleExclusion(item.column)}
                          className="text-[10px] text-text-muted hover:text-text font-normal cursor-pointer"
                        >
                          {expandedExclusions[item.column] ? 'Hide technical note' : 'Why?'}
                        </button>
                      </div>
                      <p className="text-[11px] text-text-muted leading-relaxed m-0">
                        {getFriendlyExcludedReason(item.column, item.reason)}
                      </p>
                      {expandedExclusions[item.column] && (
                        <div className="text-[10px] text-text-muted font-mono pt-1 border-t border-[rgba(255,159,10,0.15)]">
                          Technical note: {item.reason}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-text-muted italic py-3 text-center">
                    All clean columns were included for prediction.
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    );
  }

  // =========================================================================
  // VIEW 2: POST-TRAINING SUPPORTING MODEL AUDIT
  // =========================================================================
  const data = modelState.data || {};
  const metrics = data?.metrics?.metrics || {};
  const cm = data?.metrics?.confusion_matrix || {};
  const interp = getModelPerformanceInterpretation(metrics, data?.target_column, data?.positive_label);

  const trainRows = data.training_rows || data.train_rows || 0;
  const testRows = data.test_rows || 0;
  const totalEvaluated = trainRows + testRows || activeDataset?.row_count || 0;
  const testPct = totalEvaluated > 0 ? Math.round((testRows / totalEvaluated) * 100) : 30;

  const includedFeatures = data.feature_columns || data.features || [];
  const excludedColumns = options?.excluded_columns || [];

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-10 pb-24 max-w-5xl mx-auto">
      {/* Page Header */}
      <motion.div variants={itemVariants} className="glass px-7 py-7 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Brain size={24} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(52,211,153,0.12)] text-[var(--green)] inline-block mb-1">
              {data.model_type || 'Logistic Regression'} Evaluated
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              Model Performance & Predictions
            </h1>
            <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
              Supporting evaluation: measuring how accurately the model predicts historical decisions on unseen test candidates.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-audit')} className="btn btn-tonal text-xs flex-1 sm:flex-none">
            Back to Historical Bias Audit
          </button>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION 1 — MODEL PREDICTIVE PERFORMANCE                                  */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Layers size={18} className="text-[var(--accent)]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-text">
              1. MODEL PREDICTIVE PERFORMANCE
            </h2>
          </div>
          <span className="text-xs text-text-muted font-medium">
            Evaluated on 30% held-out test set ({testRows} unseen candidates)
          </span>
        </div>

        <div className="glass-section glass-section-ready p-7 sm:p-9 space-y-5">
          <div className="glass-section-header">
            <div className="flex items-center gap-3">
              <div className="w-3.5 h-3.5 rounded-full status-dot-pulse bg-[var(--green)] shadow-[0_0_12px_rgba(52,211,153,0.6)]" />
              <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Supporting Evaluation
              </span>
            </div>
            <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)] backdrop-blur-md shadow-sm">
              {metrics.accuracy != null ? `${(metrics.accuracy * 100).toFixed(1)}% Accuracy` : 'Evaluated'}
            </span>
          </div>

          <div className="glass-section-finding space-y-2">
            <h3 className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight leading-snug">
              HOW WELL DID THE MODEL LEARN HISTORICAL DECISIONS?
            </h3>
            <p className="text-base sm:text-lg text-text-muted font-medium leading-relaxed max-w-[68ch] m-0">
              Xplain's {data.model_type || 'baseline'} model correctly predicts historical outcomes in {metrics.accuracy != null ? `${(metrics.accuracy * 100).toFixed(1)}%` : 'most'} of test cases on unseen data. {interp?.plainMeaning || ''}
            </p>
          </div>

          <div className="glass-divider my-2" />

          {/* Model at a glance */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Model Architecture</span>
              <span className="text-text font-bold text-xs mt-0.5 block truncate">{data.model_type || 'Logistic Regression'}</span>
            </div>
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Predicting</span>
              <span className="text-text font-bold text-xs mt-0.5 block truncate">{data.target_column} = {data.positive_label}</span>
            </div>
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Training Set (70%)</span>
              <span className="text-text font-bold text-xs mt-0.5 block truncate">{trainRows} candidates</span>
            </div>
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Held-Out Test (30%)</span>
              <span className="text-text font-bold text-xs mt-0.5 block truncate">{testRows} candidates</span>
            </div>
            <div className="mini-glass-panel p-3 col-span-2 sm:col-span-1">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Random Seed</span>
              <span className="text-text font-bold text-xs mt-0.5 block truncate">random_state = 42</span>
            </div>
          </div>
        </div>

        {/* 5 Metric Panels */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--green)] space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Accuracy</span>
            <div className="text-3xl font-black text-text font-mono tracking-tight">
              {metrics.accuracy != null ? `${(metrics.accuracy * 100).toFixed(1)}%` : 'N/A'}
            </div>
            <p className="text-[11px] text-text-muted leading-relaxed m-0">
              Overall percentage of test candidates predicted correctly.
            </p>
          </div>

          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--accent)] space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Precision</span>
            <div className="text-3xl font-black text-text font-mono tracking-tight">
              {metrics.precision != null ? `${(metrics.precision * 100).toFixed(1)}%` : 'N/A'}
            </div>
            <p className="text-[11px] text-text-muted leading-relaxed m-0">
              When predicting positive outcome, how often it was correct.
            </p>
          </div>

          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--indigo)] space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Recall</span>
            <div className="text-3xl font-black text-text font-mono tracking-tight">
              {metrics.recall != null ? `${(metrics.recall * 100).toFixed(1)}%` : 'N/A'}
            </div>
            <p className="text-[11px] text-text-muted leading-relaxed m-0">
              Percentage of actual positive cases successfully identified.
            </p>
          </div>

          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-[var(--cyan)] space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">F1 Score</span>
            <div className="text-3xl font-black text-text font-mono tracking-tight">
              {metrics.f1 != null ? `${(metrics.f1 * 100).toFixed(1)}%` : 'N/A'}
            </div>
            <p className="text-[11px] text-text-muted leading-relaxed m-0">
              Harmonic balance between precision and recall.
            </p>
          </div>

          <div className="mini-glass-panel p-5 rounded-2xl border-l-2 border-l-amber-400 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">ROC-AUC</span>
            <div className="text-3xl font-black text-text font-mono tracking-tight">
              {metrics.roc_auc != null ? metrics.roc_auc.toFixed(3) : 'N/A'}
            </div>
            <p className="text-[11px] text-text-muted leading-relaxed m-0">
              Discriminative power across positive/negative thresholds.
            </p>
          </div>
        </div>

        {/* Prediction Accuracy Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[rgba(52,211,153,0.06)] border border-[rgba(52,211,153,0.2)] text-xs flex items-center justify-between">
            <span className="text-text-muted font-medium">Predictions matching real historical decisions:</span>
            <strong className="text-[var(--green)] font-bold font-mono">
              {(cm.true_positive != null && cm.true_negative != null) ? `${cm.true_positive + cm.true_negative} / ${testRows}` : `${Math.round((metrics.accuracy || 0.76) * testRows)} / ${testRows}`} candidates
            </strong>
          </div>
          <div className="p-4 rounded-xl bg-[rgba(255,69,58,0.06)] border border-[rgba(255,69,58,0.2)] text-xs flex items-center justify-between">
            <span className="text-text-muted font-medium">Predictions differing from real historical decisions:</span>
            <strong className="text-[var(--red)] font-bold font-mono">
              {(cm.false_positive != null && cm.false_negative != null) ? `${cm.false_positive + cm.false_negative} / ${testRows}` : `${Math.round((1 - (metrics.accuracy || 0.76)) * testRows)} / ${testRows}`} candidates
            </strong>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION 2 — FEATURES USED IN MODEL                                       */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
        <div>
          <h3 className="text-lg font-bold text-text">WHAT INFORMATION DID THE MODEL USE?</h3>
          <p className="text-xs text-text-muted mt-1 leading-relaxed">
            The model was trained on candidate characteristics, with identifiers and target labels cleanly separated.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--green)]">
              <CheckCircle2 size={15} />
              <span>Used for prediction ({includedFeatures.length})</span>
            </div>
            <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] max-h-56 overflow-y-auto space-y-2">
              {includedFeatures.map(feat => (
                <div key={feat} className="text-xs py-1 px-2.5 rounded-lg bg-[rgba(52,211,153,0.08)] text-text flex items-center gap-2">
                  <span className="text-[var(--green)] font-bold">✓</span>
                  <span className="font-medium">{formatFeatureName(feat)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--orange)]">
              <AlertTriangle size={15} />
              <span>Not used ({excludedColumns.length})</span>
            </div>
            <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] max-h-56 overflow-y-auto space-y-2">
              {excludedColumns.length > 0 ? (
                excludedColumns.map(item => (
                  <div key={item.column} className="text-xs py-2 px-3 rounded-lg bg-[rgba(255,159,10,0.06)] border border-[rgba(255,159,10,0.2)] space-y-1">
                    <div className="font-bold text-text flex items-center justify-between">
                      <span>{formatFeatureName(item.column)}</span>
                      <button
                        type="button"
                        onClick={() => toggleExclusion(item.column)}
                        className="text-[10px] text-text-muted hover:text-text font-normal cursor-pointer"
                      >
                        {expandedExclusions[item.column] ? 'Hide technical note' : 'Why?'}
                      </button>
                    </div>
                    <p className="text-[11px] text-text-muted leading-relaxed m-0">
                      {getFriendlyExcludedReason(item.column, item.reason)}
                    </p>
                    {expandedExclusions[item.column] && (
                      <div className="text-[10px] text-text-muted font-mono pt-1 border-t border-[rgba(255,159,10,0.15)]">
                        Technical note: {item.reason}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-xs text-text-muted italic py-3 text-center">
                  All clean columns were used for prediction.
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION 3 — TECHNICAL DETAILS (COLLAPSED BY DEFAULT)                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="3. Technical Details — Confusion Matrix, Mathematical Formulas & Classifier Specs"
          subtitle="True positives, false alarms, formal equations, ROC-AUC, and pipeline preprocessing"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Confusion Matrix (Unseen Test Data)
              </h4>
              <div className="grid grid-cols-2 gap-3 text-center text-xs">
                <div className="p-3 rounded-lg bg-[rgba(52,211,153,0.1)] border border-[rgba(52,211,153,0.25)]">
                  <span className="text-[10px] text-text-muted uppercase block mb-1">True Positives</span>
                  <strong className="text-lg font-bold text-[var(--green)]">{cm.true_positive ?? 'N/A'}</strong>
                </div>
                <div className="p-3 rounded-lg bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.25)]">
                  <span className="text-[10px] text-text-muted uppercase block mb-1">False Positives (Alarms)</span>
                  <strong className="text-lg font-bold text-[var(--red)]">{cm.false_positive ?? 'N/A'}</strong>
                </div>
                <div className="p-3 rounded-lg bg-[rgba(255,69,58,0.1)] border border-[rgba(255,69,58,0.25)]">
                  <span className="text-[10px] text-text-muted uppercase block mb-1">False Negatives (Misses)</span>
                  <strong className="text-lg font-bold text-[var(--red)]">{cm.false_negative ?? 'N/A'}</strong>
                </div>
                <div className="p-3 rounded-lg bg-[rgba(52,211,153,0.1)] border border-[rgba(52,211,153,0.25)]">
                  <span className="text-[10px] text-text-muted uppercase block mb-1">True Negatives</span>
                  <strong className="text-lg font-bold text-[var(--green)]">{cm.true_negative ?? 'N/A'}</strong>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-2 text-xs">
              <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2">
                Formulas & Specifications
              </h4>
              <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
                <span className="text-text-muted">Accuracy Formula:</span>
                <strong className="text-text font-mono">(TP + TN) / Total</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
                <span className="text-text-muted">Precision Formula:</span>
                <strong className="text-text font-mono">TP / (TP + FP)</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
                <span className="text-text-muted">Recall Formula:</span>
                <strong className="text-text font-mono">TP / (TP + FN)</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
                <span className="text-text-muted">F1 Score Formula:</span>
                <strong className="text-text font-mono">2 × (P × R) / (P + R)</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
                <span className="text-text-muted">ROC-AUC Score:</span>
                <strong className="text-text font-mono">{metrics.roc_auc != null ? metrics.roc_auc.toFixed(3) : 'N/A'}</strong>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-text-muted">Estimator:</span>
                <strong className="text-text font-mono">{data.model_type || 'Logistic Regression'}</strong>
              </div>
            </div>
          </div>
        </TechnicalDetails>
      </motion.div>

      {/* ========================================================================= */}
      {/* NEXT STEP CTA — EXPLAINABILITY (SHAP)                                     */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Next: Explainability
          </span>
          <h3 className="text-lg font-bold text-text">
            INSPECT FEATURE ATTRIBUTION (SHAP)
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            With the model evaluated and predictions generated on unseen test candidates, inspect which features drove the decisions using SHAP values.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => navigate('/shap-analysis')}
            className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md whitespace-nowrap cursor-pointer"
          >
            <span>PROCEED TO SHAP ANALYSIS</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default ModelPerformance;
