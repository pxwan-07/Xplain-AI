import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { Target, Brain, ArrowRight, ShieldCheck, Play, AlertCircle, CheckCircle2, AlertTriangle, Layers, Sparkles, ChevronRight, HelpCircle } from 'lucide-react';
import {
  WhatIsThisCard,
  FindingCard,
  WhyItMattersCard,
  BottomLineCard,
  TechnicalDetails,
  MetricExplanation
} from '../components/explanations';
import { getModelPerformanceInterpretation } from '../utils/interpretation';

const ModelPerformance = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, modelState, modelResults } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [options, setOptions] = useState(null);
  const [targetColumn, setTargetColumn] = useState('');
  const [positiveLabel, setPositiveLabel] = useState('');

  useEffect(() => {
    if (!activeDataset) {
      navigate('/upload');
      return;
    }
    if (modelState?.status === 'none' && !options) {
      fetchOptions();
    }
  }, [activeDataset, modelState, navigate]);

  const fetchOptions = async () => {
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
  };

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
      setError('Target column and positive label are required.');
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      const payload = {
        filepath: activeDataset.saved_path,
        target_column: targetColumn,
        positive_label: positiveLabel,
        audit_id: auditState?.auditId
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
          modelResults: data.metrics
        }));
      } else {
        setError(response.data.message || 'Failed to train baseline model.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while training model.');
    } finally {
      setLoading(false);
    }
  };

  if (!activeDataset) return null;

  // STATE: NO MODEL YET (TRAINING SETUP VIEW)
  if (modelState?.status === 'none') {
    const recommendedTarget = options?.recommended_target;
    const includedFeatures = options?.feature_columns?.filter(f => f !== targetColumn) || [];
    const excludedColumns = options?.excluded_columns || [];

    return (
      <div className="space-y-8 animate-slide-up pb-16 max-w-4xl mx-auto">
        <div className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <Brain size={24} />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)]">
                  Phase 5 — Model Training
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Model Performance Setup</h1>
              <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
                Train a clean baseline Logistic Regression classifier on your data in seconds to evaluate accuracy and fairness.
              </p>
            </div>
          </div>
          <div className="flex gap-4 w-full sm:w-auto">
            <button onClick={() => navigate('/fairness-config')} className="btn btn-tonal flex-1 sm:flex-none">
              Fairness Setup
            </button>
          </div>
        </div>

        {/* Layer 1: Orientation */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <WhatIsThisCard
            title="What is this?"
            badge="Baseline Model"
            description="Xplain trains an interpretable baseline classifier directly on your prepared dataset without requiring external Python exports or ML code."
          />
          <WhyItMattersCard
            title="Why does it matter?"
            text="Having a trained model unlocks held-out test evaluations, prediction parity metrics (Equalized Odds), and feature explainability (SHAP & LIME)."
          />
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-[rgba(255,69,58,0.15)] border border-[rgba(255,69,58,0.3)] text-[var(--red)] text-sm font-semibold flex items-center gap-3">
            <AlertTriangle size={18} />
            {error}
          </div>
        )}

        {/* Step 1: Target Outcome */}
        <div className="glass p-6 sm:p-8 rounded-2xl space-y-6">
          <div className="border-b border-[var(--glass-border)] pb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">Step 1 — Target Objective</span>
            <h3 className="text-xl font-bold text-text mt-0.5">Select Target Column & Positive Outcome</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-text">
                Target Column (Outcome to Predict)
              </label>
              <select 
                className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] outline-none text-sm font-medium"
                value={targetColumn}
                onChange={e => handleTargetChange(e.target.value)}
              >
                <option value="">-- Select Target --</option>
                {options?.target_candidates?.map(c => (
                  <option key={c} value={c}>
                    {c} {c === recommendedTarget ? '★ (Recommended)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-text">
                Positive Outcome Class
              </label>
              {targetColumn && options?.target_classes && options.target_classes[targetColumn] ? (
                <select 
                  className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] outline-none text-sm font-medium font-mono"
                  value={positiveLabel}
                  onChange={e => setPositiveLabel(e.target.value)}
                >
                  <option value="">-- Select Positive Class --</option>
                  {options.target_classes[targetColumn].map(c => (
                    <option key={String(c)} value={String(c)}>{String(c)}</option>
                  ))}
                </select>
              ) : (
                <select className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] opacity-50 cursor-not-allowed text-sm" disabled>
                  <option>Select a target first</option>
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Step 2: Feature Architecture */}
        <div className="glass p-6 sm:p-8 rounded-2xl space-y-6">
          <div className="border-b border-[var(--glass-border)] pb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">Step 2 — Feature Architecture</span>
            <h3 className="text-xl font-bold text-text mt-0.5">Automated Feature Selection</h3>
            <p className="text-xs text-text-muted mt-1">
              Xplain automatically retains clean predictors and excludes identifiers, constants, and target leakage.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="glass-strong p-4 rounded-xl space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--green)] flex items-center gap-1.5">
                <CheckCircle2 size={14} /> Features Model Will Use ({includedFeatures.length})
              </span>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-2">
                {includedFeatures.map(feat => (
                  <div key={feat} className="text-xs py-1.5 px-2.5 rounded-lg bg-[rgba(52,211,153,0.08)] text-text flex items-center gap-2">
                    <span className="text-[var(--green)]">✓</span>
                    <span className="font-mono font-medium">{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-strong p-4 rounded-xl space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--orange)] flex items-center gap-1.5">
                <AlertTriangle size={14} /> Excluded Columns ({excludedColumns.length})
              </span>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-2">
                {excludedColumns.map(item => (
                  <div key={item.column} className="text-xs py-1.5 px-2.5 rounded-lg bg-[rgba(255,159,10,0.08)] space-y-0.5">
                    <div className="font-mono font-bold text-text flex items-center gap-1.5">
                      <span className="text-[var(--orange)]">⚠</span> {item.column}
                    </div>
                    <div className="text-[11px] text-text-muted pl-4">{item.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button 
            onClick={handleTrainBaseline}
            disabled={loading}
            className="btn btn-primary w-full py-4 text-base font-bold flex items-center justify-center gap-2 shadow-[0_4px_24px_rgba(88,86,214,0.3)] mt-4"
          >
            <Brain size={18} /> {loading ? 'Training Baseline Model...' : 'Train Baseline Model Now'}
          </button>
        </div>
      </div>
    );
  }

  // STATE: MODEL TRAINED AND EVALUATED
  const data = modelState.data;
  const metrics = data?.metrics?.metrics || {};
  const cm = data?.metrics?.confusion_matrix || {};
  const interp = getModelPerformanceInterpretation(metrics, data?.target_column, data?.positive_label);

  return (
    <div className="space-y-8 animate-slide-up pb-16 max-w-5xl mx-auto">
      {/* Header Block */}
      <div className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="badge badge-pass inline-flex items-center gap-1 text-xs">
              <CheckCircle2 size={12} /> Baseline Trained
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Model Performance</h1>
          <p className="text-text-muted text-sm mt-1">
            Evaluation of predictions on the held-out test set ({data.test_rows} test records).
          </p>
        </div>
        <div className="flex gap-3 items-center w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-audit')} className="btn btn-tonal flex-1 sm:flex-none">
            Check Model Fairness
          </button>
          <button onClick={() => navigate('/shap')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
            Proceed to SHAP <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Layer 1: Orientation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <WhatIsThisCard
          title="What is this?"
          badge="Evaluation"
          description={interp?.what_is_this}
        />
        <WhyItMattersCard
          title="Why does it matter?"
          text={interp?.why_it_matters}
          recommendation="Evaluate whether precision or recall should take priority for your specific domain (e.g. medical diagnosis prioritizes recall, fraud detection balances false alarms)."
        />
      </div>

      {/* Layer 2: What did we find? (Finding Card) */}
      <FindingCard
        title="What did we find?"
        headline={interp?.headline}
        summary={interp?.summary}
        status={interp?.status}
        badge={`${(metrics.accuracy != null ? (metrics.accuracy * 100).toFixed(0) : '0')}% Accuracy`}
      />

      {/* Metric Cards with Plain Language Explanations */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricExplanation
          name="Accuracy"
          userFriendlyName="Overall Correctness"
          explanation="Share of all test records that the model correctly classified."
          value={metrics.accuracy != null ? `${(metrics.accuracy * 100).toFixed(1)}%` : 'N/A'}
          status={metrics.accuracy >= 0.8 ? 'Good' : metrics.accuracy >= 0.65 ? 'Moderate' : 'Review'}
          statusType={metrics.accuracy >= 0.8 ? 'pass' : metrics.accuracy >= 0.65 ? 'info' : 'warning'}
          technicalFormula="(TP + TN) / Total"
        />

        <MetricExplanation
          name="Precision"
          userFriendlyName="Positive Call Accuracy"
          explanation="When the model predicts a positive result, how often is it actually correct?"
          value={metrics.precision != null ? `${(metrics.precision * 100).toFixed(1)}%` : 'N/A'}
          status={metrics.precision >= 0.75 ? 'Good' : metrics.precision >= 0.6 ? 'Moderate' : 'Review'}
          statusType={metrics.precision >= 0.75 ? 'pass' : metrics.precision >= 0.6 ? 'info' : 'warning'}
          technicalFormula="TP / (TP + FP)"
        />

        <MetricExplanation
          name="Recall"
          userFriendlyName="Positive Cases Found"
          explanation="Share of all actual positive cases that the model successfully identified."
          value={metrics.recall != null ? `${(metrics.recall * 100).toFixed(1)}%` : 'N/A'}
          status={metrics.recall >= 0.75 ? 'Good' : metrics.recall >= 0.6 ? 'Moderate' : 'Review'}
          statusType={metrics.recall >= 0.75 ? 'pass' : metrics.recall >= 0.6 ? 'info' : 'warning'}
          technicalFormula="TP / (TP + FN)"
        />

        <MetricExplanation
          name="F1 Score"
          userFriendlyName="Harmonic Balance"
          explanation="Balanced composite metric weighing precision against recall."
          value={metrics.f1 != null ? `${(metrics.f1 * 100).toFixed(1)}%` : 'N/A'}
          status={metrics.f1 >= 0.75 ? 'Good' : metrics.f1 >= 0.6 ? 'Moderate' : 'Review'}
          statusType={metrics.f1 >= 0.75 ? 'pass' : metrics.f1 >= 0.6 ? 'info' : 'warning'}
          technicalFormula="2 × (P × R) / (P + R)"
        />
      </div>

      {/* Layer 3: Bottom Line Card */}
      <BottomLineCard
        title="Bottom Line"
        headline="Baseline Model Evaluation Complete"
        text={interp?.bottom_line}
        status={interp?.status}
        actionButton={
          <button 
            onClick={() => navigate('/shap')}
            className="btn btn-primary px-6 h-[46px] flex items-center gap-2 whitespace-nowrap"
          >
            Inspect Feature Drivers (SHAP) <ArrowRight size={16} />
          </button>
        }
      />

      {/* Layer 4: Technical Details Progressive Disclosure */}
      <TechnicalDetails
        title="Technical Details — Confusion Matrix & Classifier Metadata"
        subtitle="Raw true positives, false positives, ROC-AUC, and feature coefficients"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Confusion Matrix */}
          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted">Confusion Matrix (Held-out Test)</h4>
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

          {/* Model Specification */}
          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-2 text-xs">
            <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2">Classifier Identity</h4>
            <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
              <span className="text-text-muted">Estimator:</span>
              <strong className="text-text font-mono">{data.model_type || 'Logistic Regression'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
              <span className="text-text-muted">ROC-AUC Score:</span>
              <strong className="text-text font-mono">{metrics.roc_auc != null ? metrics.roc_auc.toFixed(3) : 'N/A'}</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--glass-border)]">
              <span className="text-text-muted">Test Sample Rows:</span>
              <strong className="text-text font-mono">{data.test_rows}</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-text-muted">Features Used:</span>
              <strong className="text-text font-mono">{data.feature_columns?.length || 0} columns</strong>
            </div>
          </div>
        </div>
      </TechnicalDetails>
    </div>
  );
};

export default ModelPerformance;
