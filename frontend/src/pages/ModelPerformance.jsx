import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { Target, Brain, ArrowRight, ShieldCheck, Play, AlertCircle } from 'lucide-react';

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
        setOptions(response.data.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleTrainBaseline = async () => {
    if (!targetColumn || !positiveLabel) {
      setError('Target column and positive label are required.');
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      const response = await api.post('/model/train-baseline', {
        filepath: activeDataset.saved_path,
        target_column: targetColumn,
        positive_label: positiveLabel
      });
      
      if (response.data.status === 'success') {
        const data = response.data.data;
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
      setError(err.response?.data?.message || 'Server error during training.');
    } finally {
      setLoading(false);
    }
  };

  if (!activeDataset) return null;

  if (loading) {
    return (
      <div className="glass text-center p-12 max-w-lg mx-auto mt-12">
        <Brain size={48} className="mx-auto mb-4 text-[var(--accent)] animate-pulse" />
        <h2 className="text-xl font-bold mb-2">Training Baseline Model...</h2>
        <p className="text-text-muted">This may take a few moments.</p>
      </div>
    );
  }

  // NO MODEL VIEW
  if (!modelState || modelState.status === 'none') {
    return (
      <div className="space-y-8 animate-slide-up max-w-3xl mx-auto">
        <div className="glass p-8 text-center border-t-4 border-[var(--accent)]">
          <Brain size={48} className="mx-auto mb-6 text-[var(--accent)]" />
          <h1 className="text-3xl font-bold mb-4">Build a Baseline Model</h1>
          <p className="text-text-muted max-w-xl mx-auto mb-8">
            Xplain can train a simple baseline model (Logistic Regression) on your dataset so you can evaluate model performance, fairness, and explainability.
          </p>
          
          {error && (
             <div className="bg-[rgba(255,69,58,0.1)] text-[var(--red)] p-4 rounded-xl mb-6 flex items-center gap-3 text-left">
               <AlertCircle size={20} />
               <span>{error}</span>
             </div>
          )}
          
          <div className="glass-strong p-6 rounded-xl text-left space-y-6">
            <div>
              <label className="block text-sm font-semibold mb-2">Target outcome</label>
              <select 
                className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] outline-none"
                value={targetColumn}
                onChange={e => setTargetColumn(e.target.value)}
              >
                <option value="">-- Select Target --</option>
                {options?.target_candidates.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Positive outcome</label>
              <p className="text-xs text-text-muted mb-2">The positive outcome is the result you want the model to predict.</p>
              {targetColumn && options?.target_classes && options.target_classes[targetColumn] ? (
                <select 
                  className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] outline-none"
                  value={positiveLabel}
                  onChange={e => setPositiveLabel(e.target.value)}
                >
                  <option value="">-- Select Positive Class --</option>
                  {options.target_classes[targetColumn].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              ) : (
                <select className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] opacity-50 cursor-not-allowed" disabled>
                  <option>Select a target first</option>
                </select>
              )}
            </div>
            
            <button 
              onClick={handleTrainBaseline}
              className="btn btn-primary w-full py-4 mt-4"
            >
              Train Baseline Model
            </button>
          </div>
        </div>
      </div>
    );
  }

  // MODEL RESULTS VIEW
  const data = modelState.data;
  const metrics = data?.metrics?.metrics || {};
  const cm = data?.metrics?.confusion_matrix || {};

  return (
    <div className="space-y-8 animate-slide-up">
      <div className="glass p-8 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold mb-2">Model Performance</h1>
          <p className="text-text-muted">Evaluation of the model on the held-out test set.</p>
        </div>
        <button onClick={() => navigate('/fairness-config')} className="btn btn-primary">
          Continue to Fairness <ArrowRight size={16} />
        </button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 glass p-6 border-l-4 border-[var(--indigo)] space-y-4">
          <h3 className="text-sm font-bold text-text-muted uppercase tracking-wider mb-4">Model Identity</h3>
          <div>
             <div className="text-xs text-text-muted uppercase">Model</div>
             <div className="font-bold">{data.model_name || 'Xplain Baseline'}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Type</div>
             <div className="font-bold">{data.model_type || 'Logistic Regression'}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Target</div>
             <div className="font-bold">{data.target_column}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Positive outcome</div>
             <div className="font-bold">{data.positive_label}</div>
          </div>
          <div>
             <div className="text-xs text-text-muted uppercase">Evaluation data</div>
             <div className="font-bold">Test set ({data.test_rows} rows)</div>
          </div>
        </div>
        
        <div className="lg:col-span-2 glass p-6">
          <h3 className="text-lg font-bold mb-6">Test Metrics</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-8">
            <div className="glass-strong p-4 rounded-xl text-center">
              <div className="text-3xl font-bold text-[var(--accent)]">{metrics.accuracy != null ? (metrics.accuracy * 100).toFixed(1) + '%' : 'N/A'}</div>
              <div className="text-xs font-semibold text-text-muted uppercase mt-1">Accuracy</div>
            </div>
            <div className="glass-strong p-4 rounded-xl text-center">
              <div className="text-3xl font-bold text-[var(--blue)]">{metrics.precision != null ? (metrics.precision * 100).toFixed(1) + '%' : 'N/A'}</div>
              <div className="text-xs font-semibold text-text-muted uppercase mt-1">Precision</div>
            </div>
            <div className="glass-strong p-4 rounded-xl text-center">
              <div className="text-3xl font-bold text-[var(--indigo)]">{metrics.recall != null ? (metrics.recall * 100).toFixed(1) + '%' : 'N/A'}</div>
              <div className="text-xs font-semibold text-text-muted uppercase mt-1">Recall</div>
            </div>
            <div className="glass-strong p-4 rounded-xl text-center">
              <div className="text-3xl font-bold text-[var(--green)]">{metrics.f1 != null ? (metrics.f1 * 100).toFixed(1) + '%' : 'N/A'}</div>
              <div className="text-xs font-semibold text-text-muted uppercase mt-1">F1 Score</div>
            </div>
            <div className="glass-strong p-4 rounded-xl text-center">
              <div className="text-3xl font-bold text-[var(--purple)]">{metrics.roc_auc != null ? (metrics.roc_auc).toFixed(3) : 'N/A'}</div>
              <div className="text-xs font-semibold text-text-muted uppercase mt-1">ROC-AUC</div>
            </div>
          </div>
          
          <h3 className="text-lg font-bold mb-4">Confusion Matrix</h3>
          <div className="grid grid-cols-2 gap-4 max-w-sm">
             <div className="glass-strong p-4 text-center rounded-xl bg-[rgba(52,211,153,0.1)] border-[var(--green)]">
                <div className="text-xs text-text-muted uppercase mb-1">True Positives</div>
                <div className="text-2xl font-bold">{cm.true_positive !== undefined ? cm.true_positive : 'N/A'}</div>
             </div>
             <div className="glass-strong p-4 text-center rounded-xl bg-[rgba(255,69,58,0.1)] border-[var(--red)]">
                <div className="text-xs text-text-muted uppercase mb-1">False Positives</div>
                <div className="text-2xl font-bold">{cm.false_positive !== undefined ? cm.false_positive : 'N/A'}</div>
             </div>
             <div className="glass-strong p-4 text-center rounded-xl bg-[rgba(255,69,58,0.1)] border-[var(--red)]">
                <div className="text-xs text-text-muted uppercase mb-1">False Negatives</div>
                <div className="text-2xl font-bold">{cm.false_negative !== undefined ? cm.false_negative : 'N/A'}</div>
             </div>
             <div className="glass-strong p-4 text-center rounded-xl bg-[rgba(52,211,153,0.1)] border-[var(--green)]">
                <div className="text-xs text-text-muted uppercase mb-1">True Negatives</div>
                <div className="text-2xl font-bold">{cm.true_negative !== undefined ? cm.true_negative : 'N/A'}</div>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModelPerformance;
