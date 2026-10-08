import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';

const FairnessConfig = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, fairnessConfig } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState(null);

  const [config, setConfig] = useState({
    sensitive_column: fairnessConfig?.sensitive_column || '',
    target_column: fairnessConfig?.target_column || '',
    positive_label: fairnessConfig?.positive_label || '',
    prediction_column: fairnessConfig?.prediction_column || '',
    reference_group: fairnessConfig?.reference_group || ''
  });

  useEffect(() => {
    if (!activeDataset) {
      navigate('/upload');
      return;
    }
    fetchOptions();
  }, [activeDataset, navigate]);

  const fetchOptions = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/fairness/config-options', {
        params: { filepath: activeDataset.saved_path }
      });
      if (response.data.status === 'success') {
        setOptions(response.data.data);
        
        // Auto-select suggestions if config is currently empty
        if (!config.sensitive_column && response.data.data.suggested_sensitive_columns.length > 0) {
          setConfig(prev => ({ ...prev, sensitive_column: response.data.data.suggested_sensitive_columns[0] }));
        }
        if (!config.target_column && response.data.data.suggested_target_columns.length > 0) {
          setConfig(prev => ({ ...prev, target_column: response.data.data.suggested_target_columns[0] }));
        }
      } else {
        setError(response.data.message || 'Failed to fetch configuration options.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while fetching options.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunAudit = async () => {
    if (!config.sensitive_column) {
      setError('Please select a sensitive attribute.');
      return;
    }
    if (!config.target_column) {
      setError('Please select a target/outcome column.');
      return;
    }
    if (config.positive_label === '') {
      setError('Please provide the positive label value.');
      return;
    }

    setAuditState(prev => ({
      ...prev,
      fairnessConfig: {
        filepath: activeDataset.saved_path,
        ...config
      }
    }));
    navigate('/fairness-audit');
  };

  if (!activeDataset) return null;

  if (loading || !options) {
    return (
      <div className="glass p-6 text-center animate-slide-up" style={{ maxWidth: '600px', margin: 'var(--spacing-2xl) auto', padding: 'var(--spacing-2xl)' }}>
        <svg className="animate-spin mb-6" style={{ margin: '0 auto', color: 'var(--accent)' }} width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="2" x2="12" y2="6"></line>
          <line x1="12" y1="18" x2="12" y2="22"></line>
          <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
          <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
          <line x1="2" y1="12" x2="6" y2="12"></line>
          <line x1="18" y1="12" x2="22" y2="12"></line>
          <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
          <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
        </svg>
        <h2 className="mb-6">Loading Configuration...</h2>
        <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div className="animate-slide-up" style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div className="page-header flex justify-between items-center text-center" style={{ display: 'block', marginBottom: '3rem' }}>
        <h1 className="text-3xl font-bold tracking-tight mb-2 text-text">Fairness Configuration</h1>
        <p className="text-text-text-muted">Configure the parameters for the fairness audit.</p>
      </div>

      {error && (
        <div style={{ color: 'var(--danger)', background: 'var(--danger-bg)', padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
          {error}
        </div>
      )}

      <div className="glass p-6 mb-12 animate-slide-up stagger-1 flex items-center justify-between">
        <div>
          <h3 className="mb-2" style={{ fontSize: '16px' }}>Dataset Context</h3>
          <div className="flex gap-4 items-center">
            <span className="text-text-text-muted">Active Dataset:</span>
            <strong style={{ color: 'var(--text-text)' }}>{activeDataset.filename}</strong>
          </div>
        </div>
        <div className="glass p-4" style={{ padding: '8px 16px', background: processedDataset ? 'rgba(52, 211, 153, 0.1)' : 'var(--primary-light)' }}>
          <span style={{ fontSize: '13px', fontWeight: '500', color: processedDataset ? 'var(--success)' : 'var(--accent)' }}>
            {processedDataset ? 'Processed Dataset' : 'Original Dataset'}
          </span>
        </div>
      </div>

      <div className="glass p-6 mb-12 animate-slide-up stagger-2 flex-col gap-12">
        
        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--accent)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            Sensitive Attribute
          </label>
          <p className="text-text-text-muted mb-6" style={{ fontSize: '13px', lineHeight: '1.5' }}>
            A protected demographic characteristic (e.g., gender, race, or age). Xplain requires you to select this to check for parity across groups.
          </p>
          <select 
            className="w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all" 
            value={config.sensitive_column} 
            onChange={(e) => setConfig({...config, sensitive_column: e.target.value})}
          >
            <option value="">-- Select Sensitive Attribute --</option>
            {options.columns.map(col => (
              <option key={col.name} value={col.name}>{col.name} ({col.dtype})</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--accent)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>
            Target / Outcome Column
          </label>
          <p className="text-text-text-muted mb-6" style={{ fontSize: '13px', lineHeight: '1.5' }}>
            The decision column (e.g., 'hired', 'loan_approved'). We need this to measure outcome distribution fairness.
          </p>
          <select 
            className="w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all" 
            value={config.target_column} 
            onChange={(e) => setConfig({...config, target_column: e.target.value})}
          >
            <option value="">-- Select Target Column --</option>
            {options.columns.map(col => (
              <option key={col.name} value={col.name}>{col.name} ({col.dtype})</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--success)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            Positive Outcome Label
          </label>
          <p className="text-text-text-muted mb-6" style={{ fontSize: '13px', lineHeight: '1.5' }}>
            The value in the target column that represents a "positive" or favorable outcome.
          </p>
          <input 
            type="text" 
            className="w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all"
            placeholder="e.g., 1, Yes, Approved"
            value={config.positive_label}
            onChange={(e) => setConfig({...config, positive_label: e.target.value})}
          />
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border-glass)', margin: '1.5rem 0' }} />

        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--accent)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12h4l3-9 5 18 3-9h5"></path></svg>
            Optional: Prediction Column
          </label>
          <p className="text-text-text-muted mb-6" style={{ fontSize: '13px', lineHeight: '1.5' }}>
            If you already have a column containing model predictions, select it to calculate prediction metrics (TPR, FPR). Leave blank otherwise.
          </p>
          <select 
            className="w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all" 
            value={config.prediction_column} 
            onChange={(e) => setConfig({...config, prediction_column: e.target.value})}
          >
            <option value="">-- None (Outcome Fairness Only) --</option>
            {options.columns.map(col => (
              <option key={col.name} value={col.name}>{col.name}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--accent)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
            Optional: Reference Group
          </label>
          <p className="text-text-text-muted mb-6" style={{ fontSize: '13px', lineHeight: '1.5' }}>
            The exact group value to use as the baseline for comparisons (e.g., "Male"). If blank, the group with the highest positive rate is used.
          </p>
          <input 
            type="text" 
            className="w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all"
            placeholder="e.g., Male"
            value={config.reference_group}
            onChange={(e) => setConfig({...config, reference_group: e.target.value})}
          />
        </div>

      </div>

      <div className="flex justify-end mb-12 animate-slide-up stagger-3" style={{ position: 'sticky', bottom: '20px', zIndex: 10 }}>
        <button onClick={handleRunAudit} className="btn btn-primary" style={{ padding: '12px 32px', fontSize: '16px' }}>
          Run Fairness Audit
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"></line>
            <polyline points="12 5 19 12 12 19"></polyline>
          </svg>
        </button>
      </div>

    </div>
  );
};

export default FairnessConfig;
