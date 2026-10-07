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
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Loading Configuration Options...</h2>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', marginTop: 'var(--spacing-xl)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
        <div>
          <h1 style={{ marginBottom: '4px' }}>Fairness Configuration</h1>
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Configure the parameters for the fairness audit.</p>
        </div>
      </div>

      {error && (
        <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
          {error}
        </div>
      )}

      <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h3>Dataset Context</h3>
        <p><strong>Active Dataset:</strong> {activeDataset.filename}</p>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '5px' }}>
          {processedDataset ? 'Using processed dataset with preprocessing applied.' : 'Using original uploaded dataset.'}
        </p>
      </div>

      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)', marginBottom: 'var(--spacing-xl)' }}>
        
        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Sensitive Attribute</label>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
            What is a sensitive attribute? It's a protected demographic characteristic (like gender, race, or age) that you want to audit for fairness. Explain AI requires you to explicitly select this so that we can group the data for parity checks.
          </p>
          <select 
            className="form-control" 
            style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
            value={config.sensitive_column} 
            onChange={(e) => setConfig({...config, sensitive_column: e.target.value})}
          >
            <option value="">-- Select Sensitive Attribute --</option>
            {options.columns.map(col => (
              <option key={col.name} value={col.name}>{col.name} ({col.dtype})</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Target / Outcome Column</label>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
            What is a positive outcome? This is the decision column (like 'hired' or 'loan_approved'). We need to know which outcome is considered "positive" to measure if it is distributed fairly across groups.
          </p>
          <select 
            className="form-control" 
            style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
            value={config.target_column} 
            onChange={(e) => setConfig({...config, target_column: e.target.value})}
          >
            <option value="">-- Select Target Column --</option>
            {options.columns.map(col => (
              <option key={col.name} value={col.name}>{col.name} ({col.dtype})</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Positive Outcome Label</label>
          <input 
            type="text" 
            className="form-control"
            style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
            placeholder="e.g., 1, Yes, Approved"
            value={config.positive_label}
            onChange={(e) => setConfig({...config, positive_label: e.target.value})}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Optional: Prediction Column</label>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
            If you already have a column containing model predictions, select it here to calculate prediction-based metrics (TPR, FPR, etc.). If you do not have predictions yet, leave this blank.
          </p>
          <select 
            className="form-control" 
            style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
            value={config.prediction_column} 
            onChange={(e) => setConfig({...config, prediction_column: e.target.value})}
          >
            <option value="">-- None (Outcome Fairness Only) --</option>
            {options.columns.map(col => (
              <option key={col.name} value={col.name}>{col.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Optional: Reference Group</label>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
            Enter the exact group value to use as the baseline for fairness comparisons (e.g., "Male", "White"). If left blank, the group with the highest positive outcome rate will be used automatically.
          </p>
          <input 
            type="text" 
            className="form-control"
            style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
            placeholder="e.g., Male"
            value={config.reference_group}
            onChange={(e) => setConfig({...config, reference_group: e.target.value})}
          />
        </div>

      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 'var(--spacing-xl)' }}>
        <button onClick={handleRunAudit} className="btn btn-primary">Run Fairness Audit</button>
      </div>

    </div>
  );
};

export default FairnessConfig;
