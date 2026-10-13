import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { Target, Brain, ArrowRight, ShieldCheck, Play, AlertCircle, CheckCircle2, AlertTriangle, Layers, Sparkles, ChevronRight } from 'lucide-react';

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

        // Auto-select recommended target if available
        const recTarget = data.recommended_target || (data.target_candidates && data.target_candidates[0]);
        if (recTarget) {
          setTargetColumn(recTarget);
          const classes = data.target_classes && data.target_classes[recTarget];
          if (classes && classes.length > 0) {
            // Find likely positive class from target_candidate_details or default to classes[0]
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
      // Send profiled feature columns if available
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

        // If fairness audit was already configured, automatically update it with the new test predictions
        if (auditState.fairnessConfig) {
          const updatedFairnessConfig = {
            ...auditState.fairnessConfig,
            test_predictions_path: data.test_predictions_path,
            prediction_column: data.prediction_column
          };
          api.post('/fairness/audit', updatedFairnessConfig).then(fRes => {
            if (fRes.data.status === 'success') {
              setAuditState(prev => ({
                ...prev,
                fairnessConfig: updatedFairnessConfig,
                fairnessResults: fRes.data.data
              }));
            }
          }).catch(err => {
            console.warn("Could not auto-update prediction fairness:", err);
          });
        }
      } else {
        setError(response.data.message || 'Failed to train baseline model.');
      }
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      setError(serverMsg || err.message || 'Server error during training.');
    } finally {
      setLoading(false);
    }
  };

  if (!activeDataset) return null;

  if (loading) {
    return (
      <div className="glass text-center p-12 max-w-lg mx-auto mt-12 animate-fade-in">
        <Brain size={48} className="mx-auto mb-4 text-[var(--accent)] animate-pulse" />
        <h2 className="text-xl font-bold mb-2">Training Baseline Model...</h2>
        <p className="text-text-muted">Evaluating cross-validation splits and feature encodings.</p>
      </div>
    );
  }

  // NO MODEL VIEW: Build baseline with automatic dataset profiling
  if (!modelState || modelState.status === 'none') {
    const recommendedTarget = options?.recommended_target;
    const targetDetails = options?.target_candidate_details || [];
    const selectedTargetInfo = targetDetails.find(t => t.column === targetColumn);
    const includedFeatures = options?.feature_columns?.filter(f => f !== targetColumn) || [];
    const excludedColumns = options?.excluded_columns || [];

    return (
      <div className="space-y-8 animate-slide-up max-w-4xl mx-auto pb-16">
        <div className="text-center pt-4">
          <div className="w-16 h-16 rounded-2xl glass-strong flex items-center justify-center mx-auto mb-4 text-[var(--accent)] shadow-[0_8px_32px_rgba(88,86,214,0.2)]">
            <Brain size={32} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mb-2">Build Baseline Model</h1>
          <p className="text-text-muted max-w-xl mx-auto text-sm leading-relaxed">
            Xplain automatically inspects your dataset schema, validates candidate target outcomes, and trains a transparent baseline classifier.
          </p>
        </div>
        
        {error && (
          <div className="bg-[rgba(255,69,58,0.1)] text-[var(--red)] p-4 rounded-xl flex items-center gap-3 text-left border border-[rgba(255,69,58,0.2)]">
            <AlertCircle size={20} className="shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
        )}

        {/* Target Outcome Card */}
        <div className="glass p-7 rounded-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--glass-border)] pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">Step 1 — Target Selection</span>
              <h3 className="text-lg font-bold text-text mt-0.5">Recommended Target Outcome</h3>
            </div>
            {targetColumn === recommendedTarget && (
              <span className="badge badge-pass flex items-center gap-1.5 py-1 px-3">
                <Sparkles size={13} /> Recommended by Xplain
              </span>
            )}
          </div>

          {/* Recommended rationale banner */}
          {selectedTargetInfo && (
            <div className="glass-strong p-4 rounded-xl border border-[rgba(88,86,214,0.2)] bg-[rgba(88,86,214,0.04)] space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">
                <CheckCircle2 size={16} /> Why this target?
              </div>
              <ul className="text-xs text-text-muted space-y-1 list-disc list-inside">
                {selectedTargetInfo.reasons?.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-text-muted mb-2">
                Target Column (Override allowed)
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

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-text-muted mb-2">
                Positive Outcome Class
              </label>
              {targetColumn && options?.target_classes && options.target_classes[targetColumn] ? (
                <select 
                  className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] outline-none text-sm font-medium"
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

        {/* Feature Profiling Card */}
        <div className="glass p-7 rounded-2xl space-y-6">
          <div className="border-b border-[var(--glass-border)] pb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">Step 2 — Feature Architecture</span>
            <h3 className="text-lg font-bold text-text mt-0.5">How Xplain Will Build The Model</h3>
            <p className="text-xs text-text-muted mt-1">
              Xplain automatically retains clean predictors and excludes identifiers, constants, and leakage columns.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Included Features */}
            <div className="glass-strong p-4 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--green)] flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> Features Model Will Use ({includedFeatures.length})
                </span>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-2">
                {includedFeatures.length > 0 ? (
                  includedFeatures.map(feat => (
                    <div key={feat} className="text-xs py-1 px-2.5 rounded-lg bg-[rgba(52,211,153,0.08)] text-text flex items-center gap-2">
                      <span className="text-[var(--green)]">✓</span>
                      <span className="font-mono font-medium">{feat}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-text-muted italic">No usable features identified.</p>
                )}
              </div>
            </div>

            {/* Excluded Features */}
            <div className="glass-strong p-4 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--orange)] flex items-center gap-1.5">
                  <AlertTriangle size={14} /> Excluded Columns ({excludedColumns.length})
                </span>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-2">
                {excludedColumns.length > 0 ? (
                  excludedColumns.map(item => (
                    <div key={item.column} className="text-xs py-1.5 px-2.5 rounded-lg bg-[rgba(255,159,10,0.08)] space-y-0.5">
                      <div className="font-mono font-bold text-text flex items-center gap-1.5">
                        <span className="text-[var(--orange)]">⚠</span> {item.column}
                      </div>
                      <div className="text-[11px] text-text-muted pl-4">{item.reason}</div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-text-muted italic">No columns required exclusion.</p>
                )}
              </div>
            </div>
          </div>

          <button 
            onClick={handleTrainBaseline}
            className="btn btn-primary w-full py-4 text-base font-bold flex items-center justify-center gap-2 shadow-[0_4px_24px_rgba(88,86,214,0.3)] mt-4"
          >
            <Brain size={18} /> Train Baseline Model Now
          </button>
        </div>
      </div>
    );
  }

  // MODEL RESULTS VIEW (Baseline trained)
  const data = modelState.data;
  const metrics = data?.metrics?.metrics || {};
  const cm = data?.metrics?.confusion_matrix || {};

  return (
    <div className="space-y-8 animate-slide-up pb-16 max-w-5xl mx-auto">
      <div className="glass p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="badge badge-pass mb-2 inline-flex items-center gap-1">
            <CheckCircle2 size={12} /> Baseline Trained
          </span>
          <h1 className="text-3xl font-bold tracking-tight">Model Performance</h1>
          <p className="text-text-muted text-sm mt-1">Evaluation of the model on the held-out test set.</p>
        </div>
        <div className="flex gap-3 items-center w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-audit')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
            Continue to Model Fairness <ArrowRight size={16} />
          </button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 glass p-6 border-l-4 border-[var(--indigo)] space-y-4">
          <h3 className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2">Model Identity</h3>
          <div>
             <div className="text-xs text-text-muted uppercase">Model</div>
             <div className="font-bold text-text">{data.model_name || 'Xplain Baseline'}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Type</div>
             <div className="font-bold text-text">{data.model_type || 'Logistic Regression'}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Target Column</div>
             <div className="font-bold text-[var(--accent)]">{data.target_column}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Positive outcome</div>
             <div className="font-bold text-[var(--green)]">{String(data.positive_label)}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Features Used</div>
             <div className="font-bold text-text">{data.feature_columns?.length || 0} features</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Evaluation data</div>
             <div className="font-bold text-text">Held-out test set ({data.test_rows} rows)</div>
          </div>
        </div>
        
        <div className="lg:col-span-2 glass p-6 space-y-6">
          <div>
            <h3 className="text-lg font-bold mb-4">Test Set Evaluation Metrics</h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="glass-strong p-3.5 rounded-xl text-center">
                <div className="text-2xl font-bold text-[var(--accent)]">{metrics.accuracy != null ? (metrics.accuracy * 100).toFixed(1) + '%' : 'N/A'}</div>
                <div className="text-xs font-semibold text-text-muted uppercase mt-1">Accuracy</div>
              </div>
              <div className="glass-strong p-3.5 rounded-xl text-center">
                <div className="text-2xl font-bold text-[var(--blue)]">{metrics.precision != null ? (metrics.precision * 100).toFixed(1) + '%' : 'N/A'}</div>
                <div className="text-xs font-semibold text-text-muted uppercase mt-1">Precision</div>
              </div>
              <div className="glass-strong p-3.5 rounded-xl text-center">
                <div className="text-2xl font-bold text-[var(--indigo)]">{metrics.recall != null ? (metrics.recall * 100).toFixed(1) + '%' : 'N/A'}</div>
                <div className="text-xs font-semibold text-text-muted uppercase mt-1">Recall</div>
              </div>
              <div className="glass-strong p-3.5 rounded-xl text-center">
                <div className="text-2xl font-bold text-[var(--green)]">{metrics.f1 != null ? (metrics.f1 * 100).toFixed(1) + '%' : 'N/A'}</div>
                <div className="text-xs font-semibold text-text-muted uppercase mt-1">F1 Score</div>
              </div>
              <div className="glass-strong p-3.5 rounded-xl text-center">
                <div className="text-2xl font-bold text-[var(--purple)]">{metrics.roc_auc != null ? (metrics.roc_auc).toFixed(3) : 'N/A'}</div>
                <div className="text-xs font-semibold text-text-muted uppercase mt-1">ROC-AUC</div>
              </div>
            </div>
          </div>
          
          <div>
            <h3 className="text-lg font-bold mb-4">Confusion Matrix</h3>
            <div className="grid grid-cols-2 gap-3 max-w-sm">
               <div className="glass-strong p-3.5 text-center rounded-xl bg-[rgba(52,211,153,0.08)] border border-[rgba(52,211,153,0.3)]">
                  <div className="text-[11px] text-text-muted uppercase mb-1">True Positives</div>
                  <div className="text-xl font-bold text-[var(--green)]">{cm.true_positive !== undefined ? cm.true_positive : 'N/A'}</div>
               </div>
               <div className="glass-strong p-3.5 text-center rounded-xl bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.3)]">
                  <div className="text-[11px] text-text-muted uppercase mb-1">False Positives</div>
                  <div className="text-xl font-bold text-[var(--red)]">{cm.false_positive !== undefined ? cm.false_positive : 'N/A'}</div>
               </div>
               <div className="glass-strong p-3.5 text-center rounded-xl bg-[rgba(255,69,58,0.08)] border border-[rgba(255,69,58,0.3)]">
                  <div className="text-[11px] text-text-muted uppercase mb-1">False Negatives</div>
                  <div className="text-xl font-bold text-[var(--red)]">{cm.false_negative !== undefined ? cm.false_negative : 'N/A'}</div>
               </div>
               <div className="glass-strong p-3.5 text-center rounded-xl bg-[rgba(52,211,153,0.08)] border border-[rgba(52,211,153,0.3)]">
                  <div className="text-[11px] text-text-muted uppercase mb-1">True Negatives</div>
                  <div className="text-xl font-bold text-[var(--green)]">{cm.true_negative !== undefined ? cm.true_negative : 'N/A'}</div>
               </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModelPerformance;
