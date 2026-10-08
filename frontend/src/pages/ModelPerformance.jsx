import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Target, ArrowRight, Settings, Info, Gauge, Zap, TrendingUp, AlertCircle, RefreshCw, BarChart2 } from 'lucide-react';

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

const ModelPerformance = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, modelResults } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState(null);

  const [config, setConfig] = useState({
    target_column: '',
    prediction_column: '',
    prediction_type: '',
    positive_label: ''
  });

  useEffect(() => {
    if (!activeDataset) {
      navigate('/upload');
      return;
    }
    // Only fetch if we don't already have results
    if (!modelResults) {
      fetchOptions();
    }
  }, [activeDataset, navigate, modelResults]);

  const fetchOptions = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/model/config-options', {
        params: { filepath: activeDataset.saved_path }
      });
      if (response.data.status === 'success') {
        setOptions(response.data.data);
        
        const opts = response.data.data;
        if (opts.target_candidates.length > 0) {
          setConfig(prev => ({ ...prev, target_column: opts.target_candidates[0] }));
        }
        if (opts.prediction_candidates.length > 0) {
          setConfig(prev => ({ ...prev, prediction_column: opts.prediction_candidates[0] }));
        }
      } else {
        setError(response.data.message || 'Failed to fetch options.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while fetching options.');
    } finally {
      setLoading(false);
    }
  };

  const handleEvaluate = async () => {
    if (!config.target_column || !config.prediction_column || config.positive_label === '' || !config.prediction_type) {
      setError('Please fill in all configuration fields.');
      return;
    }
    if (config.target_column === config.prediction_column) {
      setError('Target and Prediction columns must be different.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await api.post('/model/evaluate', {
        filepath: activeDataset.saved_path,
        ...config
      });
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          modelResults: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to evaluate model.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while evaluating model.');
    } finally {
      setLoading(false);
    }
  };

  const resetConfig = () => {
    setAuditState(prev => ({ ...prev, modelResults: null }));
    fetchOptions();
  };

  if (!activeDataset) return null;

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
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">Evaluating Model...</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Calculating classification metrics and ROC curve.</motion.p>
      </motion.div>
    );
  }

  // CONFIGURATION VIEW
  if (!modelResults && options) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[800px] mx-auto">
        <motion.div variants={itemVariants} className="text-center mb-8 pt-8">
          <div className="w-[80px] h-[80px] rounded-[24px] glass-strong flex items-center justify-center mx-auto mb-6 shadow-[0_8px_32px_rgba(88,86,214,0.2)]">
            <Settings size={40} className="text-[var(--indigo)]" />
          </div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Model Performance Configuration</h1>
          <p className="text-text-muted text-lg max-w-[600px] mx-auto mb-4">
            Evaluate how accurately the model's predictions match the actual outcomes.
          </p>
          <div className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] rounded-xl p-4 text-sm text-text-muted text-left">
            <strong>Note:</strong> Xplain is an auditing tool, not a model trainer. Your uploaded dataset must <strong>already contain</strong> a column with the model's predictions (either class labels like 0/1 or probabilities between 0 and 1) to evaluate its performance.
          </div>
        </motion.div>

        {error && (
          <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6 flex items-center gap-3">
            <AlertCircle size={20} />
            {error}
          </motion.div>
        )}

        <motion.div variants={itemVariants} className="glass p-8 rounded-[24px] flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex flex-col gap-2">
              <label className="font-semibold text-text">Target / Ground Truth Column</label>
              <select 
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl p-3 focus:outline-none focus:border-[var(--indigo)] transition-colors" 
                value={config.target_column} 
                onChange={(e) => setConfig({...config, target_column: e.target.value})}
              >
                <option value="" className="bg-[var(--glass-bg-strong)] text-text">-- Select Target --</option>
                {options.columns.map(col => (
                  <option key={col.name} value={col.name} className="bg-[var(--glass-bg-strong)] text-text">{col.name}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-semibold text-text">Model Prediction Column</label>
              <select 
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl p-3 focus:outline-none focus:border-[var(--indigo)] transition-colors" 
                value={config.prediction_column} 
                onChange={(e) => setConfig({...config, prediction_column: e.target.value})}
              >
                <option value="" className="bg-[var(--glass-bg-strong)] text-text">-- Select Prediction --</option>
                {options.columns.map(col => (
                  <option key={col.name} value={col.name} className="bg-[var(--glass-bg-strong)] text-text">{col.name}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-semibold text-text">Prediction Type</label>
              <select 
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl p-3 focus:outline-none focus:border-[var(--indigo)] transition-colors" 
                value={config.prediction_type} 
                onChange={(e) => setConfig({...config, prediction_type: e.target.value})}
              >
                <option value="" className="bg-[var(--glass-bg-strong)] text-text">-- Select Prediction Type --</option>
                <option value="class_label" className="bg-[var(--glass-bg-strong)] text-text">Class Labels (e.g. 0/1, Yes/No)</option>
                <option value="probability" className="bg-[var(--glass-bg-strong)] text-text">Probabilities / Scores (e.g. 0.85)</option>
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-semibold text-text">Positive Label Value</label>
              <input 
                type="text" 
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl p-3 focus:outline-none focus:border-[var(--indigo)] transition-colors"
                placeholder="e.g., 1, Yes, True"
                value={config.positive_label}
                onChange={(e) => setConfig({...config, positive_label: e.target.value})}
              />
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="flex justify-end pt-4">
          <button onClick={handleEvaluate} className="btn btn-primary h-[48px] px-8 text-base">
            Evaluate Performance <ArrowRight size={18} />
          </button>
        </motion.div>
      </motion.div>
    );
  }

  // RESULTS VIEW
  if (modelResults) {
    const { configuration, data, metrics, confusion_matrix, roc_curve, interpretation } = modelResults;

    const rocData = roc_curve?.available ? roc_curve.fpr.map((f, i) => ({
      fpr: parseFloat(f.toFixed(3)),
      tpr: parseFloat(roc_curve.tpr[i].toFixed(3))
    })) : [];

    const formatMetric = (val) => val !== null && val !== undefined ? (val * 100).toFixed(1) + '%' : 'N/A';

    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-32">
        {/* Header Block */}
        <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <Target size={24} />
            </div>
            <div className="flex flex-col gap-1">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Model Performance</h1>
              <p className="text-text-muted font-medium max-w-[60ch] mt-2">Evaluate how accurately the model's predictions match the actual outcomes.</p>
            </div>
          </div>
          <div className="flex gap-4 w-full sm:w-auto">
            <button onClick={resetConfig} className="btn btn-tonal flex-1 sm:flex-none">
              <RefreshCw size={16} /> Reconfigure
            </button>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="glass-strong p-5 rounded-xl border-l-4 border-l-[var(--orange)] flex gap-4 items-center mb-4">
          <AlertCircle size={20} className="text-[var(--orange)] shrink-0" />
          <p className="m-0 text-text">
            <strong>Important:</strong> Good overall performance does not guarantee fairness. Review the Fairness Audit separately.
          </p>
        </motion.div>

        {/* Audit Summary Grid */}
        <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden p-6 mb-8">
          <h3 className="text-lg font-bold mb-6">Audit Summary</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Target Column</span>
              <span className="font-bold text-text truncate">{configuration.target_column}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Prediction Column</span>
              <span className="font-bold text-text truncate">{configuration.prediction_column}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Prediction Type</span>
              <span className="font-bold text-text capitalize truncate">{configuration.prediction_type.replace('_', ' ')}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Pos / Neg Label</span>
              <span className="font-bold text-text truncate">{configuration.positive_label} / {configuration.negative_label}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Data Evaluated</span>
              <span className="font-bold text-[var(--indigo)] truncate">{data.evaluated_rows.toLocaleString()} / {data.original_rows.toLocaleString()} rows</span>
              {data.excluded_rows > 0 && <span className="text-[11px] text-[var(--orange)] font-medium mt-1">{data.excluded_rows} rows excluded (missing data)</span>}
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants}>
          <h3 className="text-2xl font-bold mb-6">Key Metrics</h3>
        </motion.div>
        <motion.div variants={itemVariants} className="grid grid-cols-2 md:grid-cols-5 gap-6 mb-8">
          
          <div className="glass p-6 flex flex-col items-center justify-center text-center gap-3 hover:bg-[var(--glass-bg-strong)] transition-colors rounded-[24px]">
            <div className="w-10 h-10 rounded-full bg-[rgba(88,86,214,0.1)] flex items-center justify-center text-[var(--indigo)]"><Gauge size={20} /></div>
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider">Accuracy</span>
            <span className="text-3xl font-bold text-[var(--indigo)]">{formatMetric(metrics.accuracy)}</span>
          </div>
          <div className="glass p-6 flex flex-col items-center justify-center text-center gap-3 hover:bg-[var(--glass-bg-strong)] transition-colors rounded-[24px]">
            <div className="w-10 h-10 rounded-full bg-[rgba(10,132,255,0.1)] flex items-center justify-center text-[var(--blue)]"><Target size={20} /></div>
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider">Precision</span>
            <span className="text-3xl font-bold text-[var(--blue)]">{formatMetric(metrics.precision)}</span>
          </div>
          <div className="glass p-6 flex flex-col items-center justify-center text-center gap-3 hover:bg-[var(--glass-bg-strong)] transition-colors rounded-[24px]">
            <div className="w-10 h-10 rounded-full bg-[rgba(50,173,230,0.1)] flex items-center justify-center text-[var(--teal)]"><RefreshCw size={20} /></div>
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider">Recall</span>
            <span className="text-3xl font-bold text-[var(--teal)]">{formatMetric(metrics.recall)}</span>
          </div>
          <div className="glass p-6 flex flex-col items-center justify-center text-center gap-3 hover:bg-[var(--glass-bg-strong)] transition-colors rounded-[24px]">
            <div className="w-10 h-10 rounded-full bg-[rgba(175,82,222,0.1)] flex items-center justify-center text-[var(--purple)]"><Zap size={20} /></div>
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider">F1 Score</span>
            <span className="text-3xl font-bold text-[var(--purple)]">{formatMetric(metrics.f1)}</span>
          </div>
          <div className="glass p-6 flex flex-col items-center justify-center text-center gap-3 hover:bg-[var(--glass-bg-strong)] transition-colors rounded-[24px]">
            <div className="w-10 h-10 rounded-full bg-[rgba(255,45,85,0.1)] flex items-center justify-center text-[var(--pink)]"><TrendingUp size={20} /></div>
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider">ROC-AUC</span>
            <span className="text-3xl font-bold text-[var(--pink)]">
              {metrics.roc_auc !== null ? metrics.roc_auc.toFixed(3) : 'N/A'}
            </span>
          </div>

        </motion.div>

        <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          
          <div className="glass p-6 rounded-[24px]">
            <h3 className="text-lg font-bold mb-6">Confusion Matrix</h3>
            <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
              <table className="w-full text-center border-collapse">
                <tbody>
                  <tr>
                    <td className="p-3"></td>
                    <td className="p-3 font-semibold text-text-muted border-b border-[var(--glass-border)] bg-[rgba(0,0,0,0.1)]">Predicted Negative</td>
                    <td className="p-3 font-semibold text-text-muted border-b border-[var(--glass-border)] bg-[rgba(0,0,0,0.1)]">Predicted Positive</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-text-muted border-r border-[var(--glass-border)] bg-[rgba(0,0,0,0.1)] text-right">Actual Negative</td>
                    <td className="p-5 bg-[rgba(52,199,89,0.05)] border-r border-b border-[var(--glass-border)]">
                      <div className="text-3xl font-bold text-text mb-1">{confusion_matrix.true_negative ?? 'N/A'}</div>
                      <div className="text-xs font-semibold text-[var(--green)] uppercase tracking-wider">True Negative</div>
                    </td>
                    <td className="p-5 bg-[rgba(255,59,48,0.05)] border-b border-[var(--glass-border)]">
                      <div className="text-3xl font-bold text-text mb-1">{confusion_matrix.false_positive ?? 'N/A'}</div>
                      <div className="text-xs font-semibold text-[var(--red)] uppercase tracking-wider">False Positive</div>
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-text-muted border-r border-[var(--glass-border)] bg-[rgba(0,0,0,0.1)] text-right">Actual Positive</td>
                    <td className="p-5 bg-[rgba(255,59,48,0.05)] border-r border-[var(--glass-border)]">
                      <div className="text-3xl font-bold text-text mb-1">{confusion_matrix.false_negative ?? 'N/A'}</div>
                      <div className="text-xs font-semibold text-[var(--red)] uppercase tracking-wider">False Negative</div>
                    </td>
                    <td className="p-5 bg-[rgba(52,199,89,0.05)]">
                      <div className="text-3xl font-bold text-text mb-1">{confusion_matrix.true_positive ?? 'N/A'}</div>
                      <div className="text-xs font-semibold text-[var(--green)] uppercase tracking-wider">True Positive</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="glass p-6 rounded-[24px]">
            <h3 className="text-lg font-bold mb-6">ROC Curve</h3>
            {!roc_curve.available ? (
              <div className="flex flex-col items-center justify-center h-[280px] border border-[var(--glass-border)] rounded-xl bg-[rgba(0,0,0,0.05)] p-6 text-center">
                <BarChart2 size={32} className="text-text-muted mb-4 opacity-50" />
                <p className="text-text-muted">{roc_curve.reason}</p>
              </div>
            ) : (
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rocData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
                    <XAxis dataKey="fpr" type="number" domain={[0, 1]} tick={{fill: 'var(--text-muted)', fontSize: 12}} dy={10} />
                    <YAxis type="number" domain={[0, 1]} tick={{fill: 'var(--text-muted)', fontSize: 12}} />
                    <Tooltip contentStyle={{ backgroundColor: 'var(--surface-glass)', borderRadius: '12px', border: '1px solid var(--border-glass)', boxShadow: '0 4px 24px rgba(0,0,0,0.2)', backdropFilter: 'var(--blur-md)' }} />
                    <Line type="monotone" dataKey="tpr" name="TPR" stroke="var(--indigo)" strokeWidth={3} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

        </motion.div>

        <motion.div variants={itemVariants} className="glass rounded-[24px] overflow-hidden">
          <div className="px-6 py-5 border-b border-[var(--glass-border)] flex items-center gap-3">
            <Info size={20} className="text-[var(--blue)]" />
            <h3 className="text-lg font-bold">Interpretation Guide</h3>
          </div>
          <div className="p-6">
            <ul className="flex flex-col gap-4 pl-2">
              {interpretation.map((item, idx) => (
                <li key={idx} className="flex flex-col sm:flex-row sm:items-start gap-2">
                  <span className="font-bold text-text bg-[var(--hover-tonal)] px-3 py-1 rounded-md shrink-0 border border-[var(--glass-border)]">{item.metric}</span>
                  <span className="text-text-muted leading-relaxed pt-1">{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </motion.div>
        
      </motion.div>
    );
  }

  return null;
};

export default ModelPerformance;
