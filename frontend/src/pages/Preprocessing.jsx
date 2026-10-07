import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';

const Preprocessing = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, preprocessingAnalysis, processedDataset } = auditState;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Local state for building the plan
  const [selectedOperations, setSelectedOperations] = useState({});
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [applyLoading, setApplyLoading] = useState(false);
  
  useEffect(() => {
    if (dataset && !preprocessingAnalysis && !processedDataset) {
      fetchAnalysis();
    }
  }, [dataset]);

  const fetchAnalysis = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/preprocessing/analyze', {
        params: { filepath: dataset.saved_path }
      });
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          preprocessingAnalysis: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to analyze dataset for preprocessing.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while fetching preprocessing analysis.');
    } finally {
      setLoading(false);
    }
  };

  const handleOperationChange = (col, type, strategy) => {
    setSelectedOperations(prev => {
      const newOps = { ...prev };
      const key = col ? `${type}_${col}` : type;
      if (strategy === false || strategy === null) {
        delete newOps[key];
      } else {
        newOps[key] = { type, column: col, strategy: strategy !== true ? strategy : undefined };
      }
      return newOps;
    });
    setPreviewData(null); // Clear preview when plan changes
  };

  const generatePreview = async () => {
    const ops = Object.values(selectedOperations);
    if (ops.length === 0) {
      setError('Please select at least one preprocessing operation to preview.');
      return;
    }
    setPreviewLoading(true);
    setError('');
    try {
      const response = await api.post('/preprocessing/preview', {
        filepath: dataset.saved_path,
        operations: ops
      });
      if (response.data.status === 'success') {
        setPreviewData(response.data.data);
      } else {
        setError(response.data.message || 'Failed to generate preview.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while generating preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const applyPreprocessing = async () => {
    const ops = Object.values(selectedOperations);
    if (ops.length === 0) return;
    
    setApplyLoading(true);
    setError('');
    try {
      const response = await api.post('/preprocessing/apply', {
        filepath: dataset.saved_path,
        operations: ops
      });
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          processedDataset: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to apply preprocessing.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while applying preprocessing.');
    } finally {
      setApplyLoading(false);
    }
  };

  if (!dataset) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>No Dataset Found</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-lg)' }}>Please upload a dataset first.</p>
        <Link to="/upload" className="btn btn-primary">Go to Upload</Link>
      </div>
    );
  }

  if (processedDataset) {
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
          <div>
            <h1 style={{ marginBottom: '4px' }}>Data Preprocessing</h1>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Processed dataset created successfully.</p>
          </div>
          <div>
            <button onClick={() => navigate('/fairness-audit')} className="btn btn-primary">Continue to Fairness</button>
          </div>
        </div>
        
        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ color: 'var(--success-color)', marginBottom: 'var(--spacing-md)' }}>Success</h3>
          <p><strong>Filename:</strong> {processedDataset.filename}</p>
          <p><strong>Rows:</strong> {processedDataset.num_rows}</p>
          <p><strong>Columns:</strong> {processedDataset.num_columns}</p>
          <p><strong>Operations Applied:</strong> {processedDataset.operations_applied.length}</p>
          <ul style={{ marginTop: '10px' }}>
            {processedDataset.operations_applied.map((op, idx) => (
              <li key={idx}>
                {op.type} {op.column ? `on column '${op.column}'` : ''} {op.strategy ? `using strategy '${op.strategy}'` : ''}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Analyzing Preprocessing Opportunities...</h2>
        <p style={{ color: 'var(--text-secondary)' }}>Please wait while we review the dataset.</p>
      </div>
    );
  }

  if (error && !preprocessingAnalysis) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Analysis Error</h2>
        <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
          {error}
        </div>
        <button onClick={fetchAnalysis} className="btn btn-primary">Try Again</button>
      </div>
    );
  }

  if (!preprocessingAnalysis) return null;

  const { issues } = preprocessingAnalysis;

  // Group issues by type
  const missingValues = issues.filter(i => i.type === 'missing_values');
  const duplicates = issues.find(i => i.type === 'duplicate_rows');
  const whitespace = issues.filter(i => i.type === 'whitespace');
  const constantCols = issues.filter(i => i.type === 'constant_column');
  const identifierCols = issues.filter(i => i.type === 'identifier_column');
  const outliers = issues.filter(i => i.type === 'numerical_outliers');
  const catConsistency = issues.filter(i => i.type === 'categorical_consistency');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
        <div>
          <h1 style={{ marginBottom: '4px' }}>Data Preprocessing</h1>
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Review and apply transparent preprocessing operations to prepare your dataset.</p>
        </div>
        <div>
          <button onClick={() => navigate('/fairness-audit')} className="btn btn-secondary" style={{ marginRight: '10px' }}>Skip</button>
        </div>
      </div>
      
      {/* Dataset Summary */}
      <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h3>Dataset Information</h3>
        <p><strong>Filename:</strong> {dataset.filename}</p>
        <p><strong>Rows:</strong> {dataset.num_rows}</p>
        <p><strong>Columns:</strong> {dataset.num_columns}</p>
      </div>

      {error && (
        <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
          {error}
        </div>
      )}

      {/* Issues list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)', marginBottom: 'var(--spacing-xl)' }}>
        
        {missingValues.length > 0 && (
          <div className="glass-card">
            <h3>Missing Values</h3>
            {missingValues.map((iss, idx) => {
              const key = `missing_values_${iss.column}`;
              const selectedStrat = selectedOperations[key]?.strategy || null;
              return (
                <div key={idx} style={{ padding: '10px 0', borderBottom: '1px solid var(--glass-border)' }}>
                  <p><strong>Column:</strong> {iss.column} ({iss.missing_count} missing, {iss.missing_percentage.toFixed(1)}%)</p>
                  <div style={{ display: 'flex', gap: '15px', marginTop: '10px' }}>
                    {iss.recommended_strategies.map(strat => (
                      <label key={strat} style={{ cursor: 'pointer' }}>
                        <input 
                          type="radio" 
                          name={`missing_${iss.column}`} 
                          checked={selectedStrat === strat}
                          onChange={() => handleOperationChange(iss.column, 'missing_values', strat)}
                        /> {strat.charAt(0).toUpperCase() + strat.slice(1)}
                      </label>
                    ))}
                    <label style={{ cursor: 'pointer', color: 'var(--text-secondary)' }}>
                      <input 
                        type="radio" 
                        name={`missing_${iss.column}`} 
                        checked={!selectedStrat}
                        onChange={() => handleOperationChange(iss.column, 'missing_values', false)}
                      /> Do nothing
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {duplicates && (
          <div className="glass-card">
            <h3>Duplicate Rows</h3>
            <p>Found {duplicates.duplicate_count} duplicate rows ({duplicates.duplicate_percentage.toFixed(1)}%).</p>
            <label style={{ cursor: 'pointer', marginTop: '10px', display: 'block' }}>
              <input 
                type="checkbox" 
                checked={!!selectedOperations['remove_duplicates']}
                onChange={(e) => handleOperationChange(null, 'remove_duplicates', e.target.checked)}
              /> Remove duplicate rows
            </label>
          </div>
        )}

        {whitespace.length > 0 && (
          <div className="glass-card">
            <h3>Whitespace Issues</h3>
            {whitespace.map((iss, idx) => (
              <div key={idx} style={{ padding: '10px 0' }}>
                <p>Column <strong>{iss.column}</strong> has {iss.affected_count} rows with leading/trailing whitespace.</p>
                <label style={{ cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={!!selectedOperations[`trim_whitespace_${iss.column}`]}
                    onChange={(e) => handleOperationChange(iss.column, 'trim_whitespace', e.target.checked)}
                  /> Trim whitespace
                </label>
              </div>
            ))}
          </div>
        )}

        {constantCols.length > 0 && (
          <div className="glass-card">
            <h3>Constant Columns</h3>
            {constantCols.map((iss, idx) => (
              <div key={idx} style={{ padding: '10px 0' }}>
                <p>Column <strong>{iss.column}</strong> has only one unique value: '{iss.unique_value}'.</p>
                <label style={{ cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={!!selectedOperations[`remove_constant_column_${iss.column}`]}
                    onChange={(e) => handleOperationChange(iss.column, 'remove_constant_column', e.target.checked)}
                  /> Remove constant column
                </label>
              </div>
            ))}
          </div>
        )}

        {identifierCols.length > 0 && (
          <div className="glass-card">
            <h3>Identifier Columns</h3>
            {identifierCols.map((iss, idx) => (
              <div key={idx} style={{ padding: '10px 0' }}>
                <p>Column <strong>{iss.column}</strong> appears to be an identifier ({iss.uniqueness_percentage.toFixed(1)}% unique).</p>
                <label style={{ cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={!!selectedOperations[`exclude_from_model_features_${iss.column}`]}
                    onChange={(e) => handleOperationChange(iss.column, 'exclude_from_model_features', e.target.checked)}
                  /> Exclude from model features
                </label>
              </div>
            ))}
          </div>
        )}

        {outliers.length > 0 && (
          <div className="glass-card">
            <h3>Numerical Outliers</h3>
            {outliers.map((iss, idx) => (
              <div key={idx} style={{ padding: '10px 0' }}>
                <p>Column <strong>{iss.column}</strong> has {iss.potential_outlier_count} potential outliers.</p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Review recommended — outliers are not automatically removed.</p>
              </div>
            ))}
          </div>
        )}
        
        {catConsistency.length > 0 && (
          <div className="glass-card">
            <h3>Categorical Consistency</h3>
            {catConsistency.map((iss, idx) => (
              <div key={idx} style={{ padding: '10px 0' }}>
                <p>Column <strong>{iss.column}</strong> has inconsistent capitalization. Detected values: {iss.detected_values.join(', ')}.</p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Review recommended — categories are not automatically merged.</p>
              </div>
            ))}
          </div>
        )}

      </div>

      <div style={{ display: 'flex', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-xl)' }}>
        <button onClick={generatePreview} className="btn btn-secondary" disabled={previewLoading}>
          {previewLoading ? 'Generating Preview...' : 'Preview Changes'}
        </button>
        <button onClick={applyPreprocessing} className="btn btn-primary" disabled={applyLoading || Object.keys(selectedOperations).length === 0}>
          {applyLoading ? 'Applying...' : 'Apply Preprocessing'}
        </button>
      </div>
      
      {/* Preview Section */}
      {previewData && (
        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)', border: '2px solid var(--primary-color)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Preview Changes</h3>
          <p style={{ color: 'var(--warning-color)', marginBottom: 'var(--spacing-md)', fontWeight: 'bold' }}>Preview only — no changes have been saved.</p>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-lg)' }}>
            <div>
              <h4>Before</h4>
              <p><strong>Rows:</strong> {previewData.rows_before}</p>
              <p><strong>Duplicates:</strong> {previewData.duplicates_before}</p>
              <p><strong>Columns:</strong> {previewData.columns_before.length}</p>
            </div>
            <div>
              <h4>After</h4>
              <p><strong>Rows:</strong> {previewData.rows_after}</p>
              <p><strong>Duplicates:</strong> {previewData.duplicates_after}</p>
              <p><strong>Columns:</strong> {previewData.columns_after.length}</p>
            </div>
          </div>
          
          <h4 style={{ marginTop: 'var(--spacing-lg)' }}>Missing Values</h4>
          <table className="glass-table">
            <thead>
              <tr>
                <th>Column</th>
                <th>Before</th>
                <th>After</th>
              </tr>
            </thead>
            <tbody>
              {previewData.columns_before.map(col => {
                const b = previewData.missing_before[col];
                const a = previewData.missing_after[col];
                if (b === 0 && (a === 0 || a === undefined)) return null;
                return (
                  <tr key={col}>
                    <td>{col}</td>
                    <td>{b}</td>
                    <td>{a !== undefined ? a : 'N/A (removed)'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

    </div>
  );
};

export default Preprocessing;
