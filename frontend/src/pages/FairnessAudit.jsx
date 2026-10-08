import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Scale, ArrowRight, ShieldCheck, AlertTriangle } from 'lucide-react';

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
  const { fairnessConfig, fairnessResults } = auditState;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!fairnessConfig) {
      navigate('/fairness-config');
      return;
    }
    
    if (!fairnessResults) {
      runAudit();
    }
  }, [fairnessConfig]);

  const runAudit = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.post('/fairness/audit', fairnessConfig);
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

  if (!fairnessConfig) return null;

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
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">Running Fairness Audit...</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Analyzing outcome distributions across demographic groups.</motion.p>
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

  const { group_stats, disparities, prediction_metrics, status, sensitive_column, reference_group, target_column, positive_label, intersectional, protected_columns, minimum_group_size } = fairnessResults;

  // Prepare chart data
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

  const getStatusColor = (s) => {
    if (s === 'no_major_disparity_detected') return 'var(--success)';
    if (s === 'review_required') return 'var(--warning)';
    return 'var(--text-text-muted)';
  };
  
  const getStatusBg = (s) => {
    if (s === 'no_major_disparity_detected') return 'rgba(52, 211, 153, 0.1)';
    if (s === 'review_required') return 'var(--warning-bg)';
    return 'rgba(0,0,0,0.05)';
  };

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-12">
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Scale size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">
              {intersectional ? 'Intersectional Fairness Results' : 'Fairness Audit Results'}
            </h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-2">
              Outcome and Disparity analysis for <strong className="text-text">{protected_columns ? protected_columns.join(' × ') : sensitive_column}</strong>
            </p>
          </div>
        </div>
        <div className="flex gap-4 w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-config')} className="btn btn-tonal flex-1 sm:flex-none">Reconfigure</button>
          <button onClick={() => navigate('/model-performance')} className="btn btn-primary flex-1 sm:flex-none">
            Continue <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>
      
      {/* Audit Summary Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className={`glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors border-l-4 ${status === 'no_major_disparity_detected' ? 'border-l-[var(--green)]' : status === 'review_required' ? 'border-l-[var(--orange)]' : 'border-l-[var(--text-muted)]'}`}>
          <div className="flex flex-col">
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Status</span>
            <span className={`text-xl font-bold tracking-tight capitalize ${status === 'no_major_disparity_detected' ? 'text-[var(--green)]' : status === 'review_required' ? 'text-[var(--orange)]' : 'text-text-muted'}`}>
              {status.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
        <div className="glass p-6 flex flex-col justify-center hover:bg-[var(--glass-bg-strong)] transition-colors">
          <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">{intersectional ? 'Protected Attributes' : 'Sensitive Attribute'}</span>
          <span className="text-xl font-bold text-text truncate">{protected_columns ? protected_columns.join(' × ') : sensitive_column}</span>
        </div>
        <div className="glass p-6 flex flex-col justify-center hover:bg-[var(--glass-bg-strong)] transition-colors">
          <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Positive Outcome</span>
          <span className="text-xl font-bold text-text truncate">{target_column} = {positive_label}</span>
        </div>
        <div className="glass p-6 flex flex-col justify-center hover:bg-[var(--glass-bg-strong)] transition-colors bg-[rgba(88,86,214,0.05)] border border-[rgba(88,86,214,0.2)]">
          <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Reference Group</span>
          <span className="text-xl font-bold text-[var(--indigo)] truncate">{reference_group}</span>
        </div>
      </motion.div>
      
      {/* Group Distribution */}
      <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--glass-border)]">
          <h3 className="text-lg font-bold">Group Outcomes</h3>
        </div>
        <div className="max-h-[400px] overflow-y-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10 ">
              <tr>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Group</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Count (Total)</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">% of Dataset</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Positive Outcomes</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Positive Rate</th>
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
                  <td className="px-6 py-[14px] text-right font-semibold text-[var(--indigo)]">
                    {g.insufficient_data ? <span className="text-text-muted text-sm font-normal">N/A</span> : `${g.positive_rate.toFixed(1)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        <div className="h-[320px] p-6 border-t border-[var(--glass-border)]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 10, left: -10, bottom: 5 }}>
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
      </motion.div>

      {/* Disparity Analysis */}
      <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--glass-border)]">
          <h3 className="text-lg font-bold mb-3">Disparity Metrics</h3>
          <div className="glass-strong p-4 text-sm text-text-muted rounded-xl border border-[var(--glass-border)]">
            <p className="mb-2">These metrics compare each group's positive outcome rate to the reference group (<strong className="text-text">{reference_group}</strong>).</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>0</strong> = The group has the same positive outcome rate as the reference group.</li>
              <li><strong>Negative (&lt; 0)</strong> = The group's positive outcome rate is lower than the reference group.</li>
              <li><strong>Positive (&gt; 0)</strong> = The group's positive outcome rate is higher than the reference group.</li>
            </ul>
          </div>
        </div>
        
        <div className="max-h-[400px] overflow-y-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10 ">
              <tr>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Group</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Demographic Parity Diff</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Disparate Impact (Ratio)</th>
                <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Interpretation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--glass-border)]">
              {disparities.map((d, idx) => {
                const dpdObj = d.demographic_parity_difference;
                const diObj = d.disparate_impact;
                
                const dpdValue = dpdObj.value !== null && dpdObj.value !== undefined ? dpdObj.value.toFixed(3) : 'N/A';
                const diValue = diObj.value !== null && diObj.value !== undefined ? diObj.value.toFixed(3) : 'N/A';
                
                const getStatusClass = (status) => {
                  if (status === 'WARNING') return 'badge-active';
                  if (status === 'PASS') return 'badge-completed';
                  if (status === 'INSUFFICIENT_DATA') return 'badge-neutral bg-[rgba(255,255,255,0.1)] text-text-muted';
                  return 'badge-neutral';
                };

                const isInsufficient = dpdObj.status === 'INSUFFICIENT_DATA';

                return (
                  <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors group">
                    <td className="px-6 py-[14px] font-medium align-top">{d.group}</td>
                    <td className="px-6 py-[14px] text-right align-top">
                      {isInsufficient ? (
                        <span className="text-text-muted text-sm italic">Insufficient data</span>
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-2">
                            <span className={`badge ${getStatusClass(dpdObj.status)} px-1.5 py-0.5 text-[10px]`}>{dpdObj.status}</span>
                            <span className="font-mono text-sm">{dpdValue}</span>
                          </div>
                          <div className="text-[11px] text-text-muted mt-1">Threshold: {dpdObj.threshold}</div>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-[14px] text-right align-top">
                      {isInsufficient ? (
                        <span className="text-text-muted text-sm italic">Insufficient data</span>
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-2">
                            {diObj.status !== 'UNDEFINED' && <span className={`badge ${getStatusClass(diObj.status)} px-1.5 py-0.5 text-[10px]`}>{diObj.status}</span>}
                            {diValue !== 'N/A' ? <span className="font-mono text-sm">{diValue}</span> : <span className="text-text-muted opacity-50 text-sm font-mono">N/A</span>}
                          </div>
                          {diObj.status !== 'UNDEFINED' && <div className="text-[11px] text-text-muted mt-1">Threshold: {diObj.threshold}</div>}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-[14px] text-sm text-text-muted max-w-[250px] align-top leading-relaxed">
                      {isInsufficient ? (
                         <div><strong className="text-text font-medium opacity-80">Excluded:</strong> {diObj.interpretation}</div>
                      ) : (
                         <>
                           <div className="mb-2"><strong className="text-text font-medium opacity-80">DI:</strong> {diObj.interpretation}</div>
                           <div><strong className="text-text font-medium opacity-80">DPD:</strong> {dpdObj.interpretation}</div>
                         </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        
        <div className="p-5 border-t border-[var(--glass-border)] bg-[rgba(0,0,0,0.1)]">
          <p className="text-xs text-text-muted italic m-0 flex gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            Note: Disparate impact below 0.8 is a common screening heuristic (the "80% rule"), not definitive legal proof of discrimination. Identifying a disparity warrants further investigation, but it does not by itself establish causation.
          </p>
        </div>
      </motion.div>
      
      {/* Prediction Metrics */}
      <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--glass-border)]">
          <h3 className="text-lg font-bold mb-2">Model Fairness (Prediction-Based)</h3>
          {prediction_metrics.available && (
            <p className="text-sm text-text-muted">
              True Positive Rate (TPR) and False Positive Rate (FPR) parity across groups indicate whether the model makes errors equally for everyone.
            </p>
          )}
        </div>
        
        {!prediction_metrics.available ? (
          <div className="p-12 text-center flex flex-col items-center justify-center h-[300px]">
            <div className="glass-strong p-6 rounded-xl border border-[var(--glass-border)] max-w-md">
              <p className="text-text-muted mb-2"><strong className="text-text">Unavailable:</strong> {prediction_metrics.reason}</p>
              <p className="text-text-muted text-sm">Model fairness metrics will become available after model evaluation.</p>
            </div>
          </div>
        ) : (
          <div>
            <div className="max-h-[400px] overflow-y-auto border-b border-[var(--glass-border)]">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10 ">
                  <tr>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Group</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Precision</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Recall (TPR)</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">FPR</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">F1 Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border)]">
                  {group_stats.map((g, idx) => (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors">
                      <td className="px-6 py-[14px] font-medium">{g.group}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm">{g.predictions?.precision !== null ? g.predictions.precision.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm">{g.predictions?.tpr !== null ? g.predictions.tpr.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm">{g.predictions?.fpr !== null ? g.predictions.fpr.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                      <td className="px-6 py-[14px] text-right font-mono text-sm">{g.predictions?.f1 !== null ? g.predictions.f1.toFixed(3) : <span className="text-text-muted opacity-50">N/A</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="h-[320px] p-6">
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
          </div>
        )}
      </motion.div>

    </motion.div>
  );
};

export default FairnessAudit;
