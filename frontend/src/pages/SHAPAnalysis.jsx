import React, { useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import {
  Brain, FileText, AlertCircle, RefreshCw, ArrowRight, Sparkles, TrendingUp, TrendingDown, Layers, Info, CheckCircle2, UserCheck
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

const SHAPAnalysis = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, shapResults, modelState } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeSampleIndex, setActiveSampleIndex] = useState(0);

  const modelData = modelState?.data || {};
  const isModelReady = modelState?.status === 'baseline' && !!modelData.model_path;

  // Run SHAP on the active trained model
  const handleRunSHAP = useCallback(async () => {
    if (!isModelReady) {
      setError("Model training required first. Please build a model in Model Performance before running SHAP.");
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        audit_id: auditState?.auditId || modelData.audit_id,
        model_id: auditState?.auditId || modelData.audit_id || 'baseline',
        model_path: modelData.model_path,
        dataset_path: modelData.test_predictions_path || activeDataset?.saved_path,
        test_predictions_path: modelData.test_predictions_path,
        feature_columns: modelData.feature_columns || []
      };

      const response = await api.post('/shap/explain', payload);

      if (response.data.status === 'success') {
        const result = response.data.data;
        if (!result.available) {
          setError(result.reason || "SHAP analysis unavailable for this model.");
          return;
        }
        setAuditState(prev => ({
          ...prev,
          shapResults: result
        }));
        setActiveSampleIndex(0);
      } else {
        setError(response.data.message || 'Failed to run SHAP analysis.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server error while running SHAP analysis.');
    } finally {
      setLoading(false);
    }
  }, [isModelReady, auditState?.auditId, modelData, activeDataset?.saved_path, setAuditState]);

  const handleReset = () => {
    setAuditState(prev => ({
      ...prev,
      shapResults: null
    }));
    setError('');
  };

  // 1. If no dataset is uploaded
  if (!activeDataset) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--text-muted)]">
          <FileText size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-2xl font-bold mb-4">Dataset Required</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-8 max-w-[400px]">
          Please upload a dataset before running SHAP explainability analysis.
        </motion.p>
        <motion.button variants={itemVariants} className="btn btn-primary h-[44px] px-6" onClick={() => navigate('/upload')}>
          Go to Upload
        </motion.button>
      </motion.div>
    );
  }

  // 2. If no model has been trained yet
  if (!isModelReady && !shapResults) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[700px] mx-auto pb-16 pt-6">
        <motion.div variants={itemVariants} className="text-center mb-6">
          <div className="w-[72px] h-[72px] rounded-[22px] glass-strong flex items-center justify-center mx-auto mb-4 text-[var(--accent)] shadow-[0_8px_32px_rgba(88,86,214,0.2)]">
            <Brain size={36} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mb-2">Model Audit Required First</h1>
          <p className="text-text-muted text-sm max-w-[480px] mx-auto leading-relaxed">
            SHAP explains the behavior of an existing trained model. Please build and evaluate a model in Model Performance before running SHAP feature attribution.
          </p>
        </motion.div>

        <motion.div variants={itemVariants} className="glass p-8 rounded-2xl text-center space-y-4 border border-[var(--glass-border)]">
          <p className="text-xs text-text-muted max-w-[450px] mx-auto m-0">
            Training is quick: a 70/30 train-test split will be created and predictions will be generated on held-out test data for SHAP to explain.
          </p>
          <button
            onClick={() => navigate('/model-performance')}
            className="btn btn-primary px-8 py-3.5 text-sm font-bold flex items-center justify-center gap-2 mx-auto cursor-pointer"
          >
            <span>Go to Model Performance</span>
            <ArrowRight size={16} />
          </button>
        </motion.div>
      </motion.div>
    );
  }

  // 3. Loading state
  if (loading) {
    return (
      <div className="glass p-12 text-center max-w-lg mx-auto mt-16 rounded-[28px] border border-[var(--glass-border)] space-y-4">
        <Brain className="mx-auto text-[var(--accent)] animate-pulse" size={52} />
        <h2 className="text-2xl font-extrabold text-text">Computing SHAP Values...</h2>
        <p className="text-xs text-text-muted leading-relaxed max-w-[40ch] mx-auto">
          Calculating exact feature attribution on unseen held-out test candidates using the trained model.
        </p>
      </div>
    );
  }

  // 4. Pre-analysis state (Model ready, click to run)
  if (!shapResults) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[800px] mx-auto pb-16 pt-6">
        <motion.div variants={itemVariants} className="text-center mb-6">
          <div className="w-[72px] h-[72px] rounded-[22px] glass-strong flex items-center justify-center mx-auto mb-4 text-[var(--accent)] shadow-[0_8px_32px_rgba(88,86,214,0.2)]">
            <Brain size={36} />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-2">
            Model Explainability
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight mb-2">SHAP Feature Attribution</h1>
          <p className="text-text-muted text-sm max-w-[500px] mx-auto leading-relaxed">
            SHAP shows how individual features influenced the model's predictions on unseen held-out test data.
          </p>
        </motion.div>

        {error && (
          <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-xs font-semibold flex items-center gap-3">
            <AlertCircle size={18} />
            <span>{error}</span>
          </motion.div>
        )}

        {/* Safety Note banner */}
        <motion.div variants={itemVariants} className="p-4 rounded-xl bg-[rgba(99,102,241,0.06)] border border-[rgba(99,102,241,0.2)] text-xs text-text-muted leading-relaxed space-y-1">
          <span className="font-bold text-[var(--accent)] block">Explainability Principle:</span>
          <p className="m-0">
            SHAP explains model behavior. It does not establish fairness, discrimination, intent, or causation.
          </p>
        </motion.div>

        <motion.div variants={itemVariants} className="glass p-8 rounded-2xl border-l-4 border-l-[var(--accent)] space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--glass-border)] pb-4">
            <div>
              <span className="text-xs uppercase font-bold text-[var(--accent)] tracking-wider">Active Trained Model</span>
              <h3 className="text-xl font-bold text-text mt-0.5">{modelData.model_name || 'Trained Model'}</h3>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)]">
              Ready to Explain
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="mini-glass-panel p-3.5 rounded-xl">
              <span className="text-[10px] text-text-muted uppercase font-semibold block">Model Type</span>
              <strong className="text-text font-bold mt-1 block truncate">{modelData.model_type || 'Logistic Regression'}</strong>
            </div>
            <div className="mini-glass-panel p-3.5 rounded-xl">
              <span className="text-[10px] text-text-muted uppercase font-semibold block">Predicting Target</span>
              <strong className="text-text font-bold mt-1 block truncate">{modelData.target_column} = {modelData.positive_label}</strong>
            </div>
            <div className="mini-glass-panel p-3.5 rounded-xl">
              <span className="text-[10px] text-text-muted uppercase font-semibold block">Features</span>
              <strong className="text-[var(--accent)] font-bold mt-1 block truncate">{modelData.feature_columns?.length || 0} features</strong>
            </div>
            <div className="mini-glass-panel p-3.5 rounded-xl">
              <span className="text-[10px] text-text-muted uppercase font-semibold block">Held-Out Test Set</span>
              <strong className="text-text font-bold mt-1 block truncate">{modelData.test_rows || 0} unseen rows</strong>
            </div>
          </div>

          <button
            onClick={handleRunSHAP}
            className="btn btn-primary w-full py-4 text-base font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            <Brain size={18} />
            <span>RUN SHAP EXPLAINABILITY ANALYSIS →</span>
          </button>
        </motion.div>
      </motion.div>
    );
  }

  // 5. Results View
  const { summary = {}, explainer_type, global_importance = [], local_samples = [] } = shapResults;
  const activeSample = local_samples[activeSampleIndex] || local_samples[0] || { explanations: [] };

  const topFeature = global_importance[0]?.display_name || formatFeatureName(global_importance[0]?.feature || 'Unknown');
  const secondFeature = global_importance[1]?.display_name || (global_importance[1]?.feature ? formatFeatureName(global_importance[1].feature) : null);

  const displayChartData = global_importance.slice(0, 10).map(item => ({
    feature: item.feature,
    displayName: item.display_name || formatFeatureName(item.feature),
    mean_abs_shap: item.mean_abs_shap,
    relative_pct: item.relative_pct,
    direction: item.direction
  })).reverse(); // reverse so top feature is at the top of horizontal chart

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-10 pb-24 max-w-5xl mx-auto">
      {/* Page Header */}
      <motion.div variants={itemVariants} className="glass px-7 py-7 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Brain size={24} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
              Model Explainability
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              SHAP Feature Attribution
            </h1>
            <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
              SHAP shows how individual features influenced the model's predictions on unseen held-out test data.
            </p>
          </div>
        </div>
        <button onClick={handleReset} className="btn btn-tonal text-xs flex items-center gap-1.5">
          <RefreshCw size={14} /> Re-run SHAP
        </button>
      </motion.div>

      {/* Mandatory Safety Note */}
      <motion.div variants={itemVariants} className="p-4 rounded-xl bg-[rgba(99,102,241,0.06)] border border-[rgba(99,102,241,0.2)] text-xs text-text-muted leading-relaxed space-y-1">
        <span className="font-bold text-[var(--accent)] block">Safety & Interpretation Note:</span>
        <p className="m-0">
          SHAP explains model behavior. It does not establish fairness, discrimination, intent, or causation.
        </p>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION A — GLOBAL FEATURE INFLUENCE                                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Layers size={18} className="text-[var(--accent)]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-text">
              A. GLOBAL FEATURE INFLUENCE
            </h2>
          </div>
          <span className="text-xs text-text-muted font-medium">
            Top features ranked by mean absolute SHAP value
          </span>
        </div>

        <div className="glass-section glass-section-ready p-7 sm:p-9 space-y-5">
          <div className="glass-section-header">
            <div className="flex items-center gap-3">
              <div className="w-3.5 h-3.5 rounded-full status-dot-pulse bg-[var(--indigo)] shadow-[0_0_12px_rgba(99,102,241,0.6)]" />
              <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Global Influence Finding
              </span>
            </div>
            <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)] backdrop-blur-md shadow-sm">
              Primary Driver: {topFeature}
            </span>
          </div>

          <div className="glass-section-finding space-y-2">
            <h3 className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight leading-snug">
              The model relied heavily on {topFeature}{secondFeature ? ` and ${secondFeature}` : ''} for predictions.
            </h3>
            <p className="text-base text-text-muted font-medium leading-relaxed max-w-[68ch] m-0">
              SHAP indicates that this feature contributed strongly to the model's prediction across unseen candidates. Features near the top of the ranking exerted the highest overall influence on model output scores.
            </p>
          </div>

          <div className="glass-divider my-2" />

          {/* Context Line */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Top Factor</span>
              <strong className="text-text font-bold text-xs mt-0.5 block truncate">{topFeature}</strong>
            </div>
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Second Factor</span>
              <strong className="text-text font-bold text-xs mt-0.5 block truncate">{secondFeature || 'None'}</strong>
            </div>
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Factors Analyzed</span>
              <strong className="text-text font-bold text-xs mt-0.5 block truncate">{global_importance.length} features</strong>
            </div>
            <div className="mini-glass-panel p-3">
              <span className="text-[10px] uppercase font-bold text-text-muted block tracking-wide">Evaluation Data</span>
              <strong className="text-text font-bold text-xs mt-0.5 block truncate">{summary.explained_rows || 0} held-out rows</strong>
            </div>
          </div>
        </div>

        {/* Global Visualization & Ranked Table */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Horizontal Bar Chart */}
          <div className="glass rounded-[24px] p-6 space-y-3 border border-[var(--glass-border)]">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-text">
                  Feature Influence (Mean |SHAP|)
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5">
                  Higher values indicate stronger overall model reliance.
                </p>
              </div>
              <span className="badge badge-neutral text-xs">Top {displayChartData.length}</span>
            </div>

            <div className="h-[340px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={displayChartData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--glass-border)" />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis dataKey="displayName" type="category" axisLine={false} tickLine={false} tick={{ fill: 'var(--text)', fontSize: 11, fontWeight: 600 }} width={140} />
                  <Tooltip
                    cursor={{ fill: 'var(--hover-tonal)' }}
                    contentStyle={{ backgroundColor: 'rgba(30, 41, 59, 0.95)', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.1)', color: '#fff' }}
                    formatter={(val, name, item) => [`${Number(val).toFixed(4)} mean |SHAP| (${item.payload.relative_pct}% relative)`, `Feature: ${item.payload.displayName}`]}
                  />
                  <Bar dataKey="mean_abs_shap" fill="#6366f1" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Ranked List Table */}
          <div className="glass rounded-[24px] p-6 space-y-3 border border-[var(--glass-border)] flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-text">
                  Ranked Feature Influence Table
                </h3>
                <span className="text-[10px] text-text-muted font-mono">{global_importance.length} features total</span>
              </div>
              <p className="text-[11px] text-text-muted leading-relaxed m-0 mb-3">
                Mean absolute SHAP value measures overall magnitude. Direction indicates whether the feature predominantly pushed predictions higher (+) or lower (-).
              </p>

              <div className="overflow-x-auto max-h-[310px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[var(--tile-bg)] text-text-muted border-b border-[var(--glass-border)]">
                    <tr>
                      <th className="py-2 px-3 font-semibold uppercase text-[10px]">Rank</th>
                      <th className="py-2 px-3 font-semibold uppercase text-[10px]">Feature</th>
                      <th className="py-2 px-3 font-semibold uppercase text-[10px] text-right">Mean |SHAP|</th>
                      <th className="py-2 px-3 font-semibold uppercase text-[10px] text-right">Share</th>
                      <th className="py-2 px-3 font-semibold uppercase text-[10px]">Prevailing Direction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {global_importance.map((item, idx) => (
                      <tr key={item.feature} className="hover:bg-[rgba(255,255,255,0.02)]">
                        <td className="py-2 px-3 font-mono font-bold text-text-muted">#{idx + 1}</td>
                        <td className="py-2 px-3 font-medium text-text">
                          {item.display_name || formatFeatureName(item.feature)}
                        </td>
                        <td className="py-2 px-3 font-mono text-right font-bold text-[var(--accent)]">
                          {item.mean_abs_shap.toFixed(4)}
                        </td>
                        <td className="py-2 px-3 font-mono text-right text-text-muted">
                          {item.relative_pct}%
                        </td>
                        <td className="py-2 px-3 text-[11px]">
                          {item.direction === 'positive' ? (
                            <span className="text-[var(--green)] flex items-center gap-1 font-semibold">
                              <TrendingUp size={12} /> Pushed positive (+)
                            </span>
                          ) : (
                            <span className="text-[var(--red)] flex items-center gap-1 font-semibold">
                              <TrendingDown size={12} /> Pushed negative (-)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[var(--glass-border)] text-[11px] text-text-muted mt-2">
              Note: SHAP values explain model attribution on this dataset; they do not establish causal relationships.
            </div>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION B — EXPLAIN AN INDIVIDUAL PREDICTION                              */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <UserCheck size={18} className="text-[var(--accent)]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-text">
              B. EXPLAIN AN INDIVIDUAL PREDICTION (HELD-OUT TEST SET)
            </h2>
          </div>
          <span className="text-xs text-text-muted font-medium">
            Candidate-level feature attribution
          </span>
        </div>

        <div className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-extrabold text-text tracking-tight m-0">
                Individual Candidate Attribution
              </h3>
              <p className="text-xs text-text-muted leading-relaxed mt-1 m-0">
                Inspect which specific characteristics pushed this test candidate's prediction higher or lower.
              </p>
            </div>

            {/* Candidate Selector Dropdown */}
            {local_samples.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="text-xs text-text-muted font-semibold whitespace-nowrap">Select Candidate:</label>
                <select
                  value={activeSampleIndex}
                  onChange={(e) => setActiveSampleIndex(Number(e.target.value))}
                  className="bg-[var(--tile-bg)] border border-[var(--glass-border)] text-text font-semibold rounded-xl px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
                >
                  {local_samples.map((s, idx) => (
                    <option key={idx} value={idx}>
                      {s.candidate_id || `Candidate #${idx + 1}`} ({s.prediction ?? 'Evaluated'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {activeSample && (
            <div className="space-y-5">
              {/* Prediction Summary Header */}
              <div className="p-5 rounded-2xl bg-[var(--tile-bg)] border border-[var(--glass-border)] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-[10px] text-text-muted uppercase font-bold block">Candidate Identity</span>
                  <strong className="text-base font-bold text-text mt-0.5 block font-mono">
                    {activeSample.candidate_id || `Candidate #${activeSampleIndex + 1}`}
                  </strong>
                  <span className="text-[10px] text-text-muted">Unseen held-out test row</span>
                </div>

                <div>
                  <span className="text-[10px] text-text-muted uppercase font-bold block">Model Prediction</span>
                  <div className="mt-1">
                    <span className="px-3 py-1 rounded-full text-xs font-extrabold uppercase bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)] inline-block">
                      {activeSample.prediction !== null ? String(activeSample.prediction) : 'Predicted'}
                    </span>
                  </div>
                  {activeSample.probability != null && (
                    <span className="text-[10px] text-text-muted block mt-1 font-mono">
                      Probability: {(activeSample.probability * 100).toFixed(1)}%
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-[10px] text-text-muted uppercase font-bold block">Key Characteristics</span>
                  <div className="mt-1 space-y-0.5 text-[11px] text-text-muted truncate">
                    {activeSample.candidate_features && Object.entries(activeSample.candidate_features).slice(0, 3).map(([k, v]) => (
                      <div key={k} className="truncate">
                        <span className="font-semibold text-text">{formatFeatureName(k)}:</span> {String(v)}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Two Column Attributions: Top Positive vs Top Negative */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Positive Contributors */}
                <div className="p-5 rounded-2xl bg-[var(--tile-bg)] border border-[rgba(52,211,153,0.3)] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[var(--green)]">
                      <TrendingUp size={16} />
                      <span className="text-xs font-bold uppercase tracking-wider">
                        Top Positive Contributors (+)
                      </span>
                    </div>
                    <span className="text-[10px] text-text-muted">Pushed toward positive outcome</span>
                  </div>

                  {activeSample.top_positive && activeSample.top_positive.length > 0 ? (
                    <div className="space-y-2">
                      {activeSample.top_positive.map((item, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-[rgba(52,211,153,0.06)] border border-[rgba(52,211,153,0.15)] flex justify-between items-center text-xs">
                          <span className="font-medium text-text truncate max-w-[200px]">
                            {item.display_name || formatFeatureName(item.feature)}
                          </span>
                          <strong className="font-mono text-[var(--green)] font-bold">
                            +{item.shap_contribution.toFixed(4)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-[rgba(255,255,255,0.02)] text-text-muted text-xs italic text-center">
                      No positive contributing factors for this prediction.
                    </div>
                  )}
                </div>

                {/* Negative Contributors */}
                <div className="p-5 rounded-2xl bg-[var(--tile-bg)] border border-[rgba(255,69,58,0.3)] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[var(--red)]">
                      <TrendingDown size={16} />
                      <span className="text-xs font-bold uppercase tracking-wider">
                        Top Negative Contributors (-)
                      </span>
                    </div>
                    <span className="text-[10px] text-text-muted">Pushed away from positive outcome</span>
                  </div>

                  {activeSample.top_negative && activeSample.top_negative.length > 0 ? (
                    <div className="space-y-2">
                      {activeSample.top_negative.map((item, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-[rgba(255,69,58,0.06)] border border-[rgba(255,69,58,0.15)] flex justify-between items-center text-xs">
                          <span className="font-medium text-text truncate max-w-[200px]">
                            {item.display_name || formatFeatureName(item.feature)}
                          </span>
                          <strong className="font-mono text-[var(--red)] font-bold">
                            {item.shap_contribution.toFixed(4)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-[rgba(255,255,255,0.02)] text-text-muted text-xs italic text-center">
                      No negative contributing factors for this prediction.
                    </div>
                  )}
                </div>
              </div>

              {/* Plain English statement per Section 9 */}
              <div className="p-4 rounded-xl bg-[rgba(255,255,255,0.02)] border border-[var(--glass-border)] text-xs text-text-muted leading-relaxed">
                <strong>Plain English Interpretation:</strong> For {activeSample.candidate_id || `Candidate #${activeSampleIndex + 1}`}, a positive SHAP value indicates that the feature pushed this candidate's score higher relative to the model's baseline reference, while a negative value pushed it lower. This describes model attribution and does not indicate whether a characteristic is objectively desirable.
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION C — TECHNICAL DETAILS (COLLAPSED BY DEFAULT)                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="C. Technical Details — SHAP Formulation, Explainer Type & Raw Artifacts"
          subtitle="Explainer algorithm, sample bounds, feature schema transformations, and model artifact reference"
        >
          <div className="space-y-4 text-xs">
            {/* Metadata Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                <span className="text-[10px] text-text-muted uppercase font-bold block mb-1">SHAP Explainer</span>
                <strong className="text-text font-mono block">{explainer_type || 'LinearExplainer'}</strong>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                <span className="text-[10px] text-text-muted uppercase font-bold block mb-1">Model Architecture</span>
                <strong className="text-text font-mono block">{summary.model_type || 'LogisticRegression'}</strong>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                <span className="text-[10px] text-text-muted uppercase font-bold block mb-1">Rows Analyzed</span>
                <strong className="text-text font-mono block">{summary.explained_rows} / {summary.original_rows} {summary.sampled ? '(Sampled)' : ''}</strong>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                <span className="text-[10px] text-text-muted uppercase font-bold block mb-1">Features (Raw / Transformed)</span>
                <strong className="text-text font-mono block">{summary.original_feature_count ?? summary.n_features} / {summary.transformed_feature_count ?? summary.n_features}</strong>
              </div>
            </div>

            {/* Explanations Table for active sample */}
            {activeSample?.explanations?.length > 0 && (
              <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-2">
                <div className="flex justify-between items-center">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted m-0">
                    Complete Feature Attribution Vector for {activeSample.candidate_id || `Candidate #${activeSampleIndex + 1}`}
                  </h4>
                  <span className="text-[10px] text-text-muted font-mono">{activeSample.explanations.length} features</span>
                </div>

                <div className="overflow-x-auto max-h-[260px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[rgba(255,255,255,0.03)] text-text-muted border-b border-[var(--glass-border)]">
                      <tr>
                        <th className="px-3 py-1.5 font-semibold uppercase text-[10px]">Feature (Transformed Key)</th>
                        <th className="px-3 py-1.5 font-semibold uppercase text-[10px]">Display Name</th>
                        <th className="px-3 py-1.5 font-semibold uppercase text-[10px]">Transformed Value</th>
                        <th className="px-3 py-1.5 font-semibold uppercase text-[10px] text-right">SHAP Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--glass-border)]">
                      {activeSample.explanations.map((exp, idx) => {
                        const isPos = exp.shap_contribution > 0;
                        const isZero = exp.shap_contribution === 0;
                        return (
                          <tr key={idx} className="hover:bg-[rgba(255,255,255,0.02)]">
                            <td className="px-3 py-1.5 font-mono text-text-muted text-[11px]">{exp.feature}</td>
                            <td className="px-3 py-1.5 font-medium text-text">{exp.display_name || formatFeatureName(exp.feature)}</td>
                            <td className="px-3 py-1.5 font-mono text-text-muted">{exp.value !== null ? String(exp.value) : '—'}</td>
                            <td className="px-3 py-1.5 text-right font-mono font-bold">
                              <span className={isPos ? 'text-[var(--green)]' : (isZero ? 'text-text-muted' : 'text-[var(--red)]')}>
                                {isPos ? '+' : ''}{exp.shap_contribution.toFixed(4)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </TechnicalDetails>
      </motion.div>

      {/* Navigation / Next Steps footer */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Next Step
          </span>
          <h3 className="text-lg font-bold text-text">
            SHAP Analysis Complete
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            SHAP explains which features influenced the model's predictions. Continue to LIME to understand individual predictions locally.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => navigate('/fairness-audit')}
            className="btn btn-tonal flex-1 sm:flex-none text-xs"
          >
            Review Historical Bias Audit
          </button>
          <button
            onClick={() => navigate('/lime')}
            className="btn btn-primary flex-1 sm:flex-none text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
          >
            <span>Continue to LIME →</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default SHAPAnalysis;
