import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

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
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Evaluating Model...</h2>
        <p style={{ color: 'var(--text-secondary)' }}>Calculating classification metrics and ROC curve.</p>
      </div>
    );
  }

  // CONFIGURATION VIEW
  if (!modelResults && options) {
    return (
      <div style={{ maxWidth: '800px', margin: '0 auto', marginTop: 'var(--spacing-xl)' }}>
        <h1 style={{ marginBottom: '4px' }}>Model Performance Configuration</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-xl)' }}>
          Evaluate how accurately the model's predictions match the actual outcomes.
        </p>

        {error && (
          <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
            {error}
          </div>
        )}

        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)', marginBottom: 'var(--spacing-xl)' }}>
          
          <div>
            <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Target / Ground Truth Column</label>
            <select 
              className="form-control" 
              style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
              value={config.target_column} 
              onChange={(e) => setConfig({...config, target_column: e.target.value})}
            >
              <option value="">-- Select Target --</option>
              {options.columns.map(col => (
                <option key={col.name} value={col.name}>{col.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Model Prediction Column</label>
            <select 
              className="form-control" 
              style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
              value={config.prediction_column} 
              onChange={(e) => setConfig({...config, prediction_column: e.target.value})}
            >
              <option value="">-- Select Prediction --</option>
              {options.columns.map(col => (
                <option key={col.name} value={col.name}>{col.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Prediction Type</label>
            <select 
              className="form-control" 
              style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
              value={config.prediction_type} 
              onChange={(e) => setConfig({...config, prediction_type: e.target.value})}
            >
              <option value="">-- Select Prediction Type --</option>
              <option value="class_label">Class Labels (e.g. 0/1, Yes/No)</option>
              <option value="probability">Probabilities / Scores (e.g. 0.85)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 'bold', marginBottom: 'var(--spacing-xs)' }}>Positive Label Value</label>
            <input 
              type="text" 
              className="form-control"
              style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
              placeholder="e.g., 1, Yes, True"
              value={config.positive_label}
              onChange={(e) => setConfig({...config, positive_label: e.target.value})}
            />
          </div>

        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 'var(--spacing-xl)' }}>
          <button onClick={handleEvaluate} className="btn btn-primary">Evaluate Performance</button>
        </div>
      </div>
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
      <div style={{ paddingBottom: 'var(--spacing-xl)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
          <div>
            <h1 style={{ marginBottom: '4px' }}>Model Performance</h1>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Evaluate how accurately the model's predictions match the actual outcomes.</p>
          </div>
          <div style={{ display: 'flex', gap: 'var(--spacing-md)' }}>
            <button onClick={resetConfig} className="btn btn-secondary">Reconfigure</button>
          </div>
        </div>

        <div className="glass-card" style={{ marginBottom: 'var(--spacing-lg)', borderLeft: '4px solid var(--warning-color)' }}>
          <p style={{ margin: 0 }}>
            <strong>Important:</strong> Good overall performance does not guarantee fairness. Review the Fairness Audit separately.
          </p>
        </div>

        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Audit Summary</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-md)' }}>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Target Column</p>
              <p style={{ fontWeight: 'bold' }}>{configuration.target_column}</p>
            </div>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Prediction Column</p>
              <p style={{ fontWeight: 'bold' }}>{configuration.prediction_column}</p>
            </div>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Prediction Type</p>
              <p style={{ fontWeight: 'bold', textTransform: 'capitalize' }}>{configuration.prediction_type.replace('_', ' ')}</p>
            </div>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Positive / Negative Label</p>
              <p style={{ fontWeight: 'bold' }}>{configuration.positive_label} / {configuration.negative_label}</p>
            </div>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Data Evaluated</p>
              <p style={{ fontWeight: 'bold' }}>{data.evaluated_rows} / {data.original_rows} rows</p>
              {data.excluded_rows > 0 && <p style={{ fontSize: '12px', color: 'var(--warning-color)' }}>{data.excluded_rows} rows excluded (missing data)</p>}
            </div>
          </div>
        </div>

        <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Key Metrics</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-xl)' }}>
          
          <div className="glass-card" style={{ textAlign: 'center' }}>
            <h4 style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)' }}>Accuracy</h4>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--primary-color)' }}>{formatMetric(metrics.accuracy)}</div>
          </div>
          <div className="glass-card" style={{ textAlign: 'center' }}>
            <h4 style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)' }}>Precision</h4>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--primary-color)' }}>{formatMetric(metrics.precision)}</div>
          </div>
          <div className="glass-card" style={{ textAlign: 'center' }}>
            <h4 style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)' }}>Recall</h4>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--primary-color)' }}>{formatMetric(metrics.recall)}</div>
          </div>
          <div className="glass-card" style={{ textAlign: 'center' }}>
            <h4 style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)' }}>F1 Score</h4>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--primary-color)' }}>{formatMetric(metrics.f1)}</div>
          </div>
          <div className="glass-card" style={{ textAlign: 'center' }}>
            <h4 style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)' }}>ROC-AUC</h4>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--primary-color)' }}>
              {metrics.roc_auc !== null ? metrics.roc_auc.toFixed(3) : 'N/A'}
            </div>
          </div>

        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-xl)', marginBottom: 'var(--spacing-xl)' }}>
          
          <div className="glass-card" style={{ flex: '1 1 400px' }}>
            <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Confusion Matrix</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
              <tbody>
                <tr>
                  <td style={{ padding: '10px', border: 'none' }}></td>
                  <td style={{ padding: '10px', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)' }}>Predicted Negative</td>
                  <td style={{ padding: '10px', fontWeight: 'bold', borderBottom: '1px solid var(--glass-border)' }}>Predicted Positive</td>
                </tr>
                <tr>
                  <td style={{ padding: '10px', fontWeight: 'bold', borderRight: '1px solid var(--glass-border)' }}>Actual Negative</td>
                  <td style={{ padding: '20px', backgroundColor: 'rgba(0, 255, 0, 0.05)' }}>
                    <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{confusion_matrix.true_negative ?? 'N/A'}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>True Negative</div>
                  </td>
                  <td style={{ padding: '20px', backgroundColor: 'rgba(255, 0, 0, 0.05)' }}>
                    <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{confusion_matrix.false_positive ?? 'N/A'}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>False Positive</div>
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '10px', fontWeight: 'bold', borderRight: '1px solid var(--glass-border)' }}>Actual Positive</td>
                  <td style={{ padding: '20px', backgroundColor: 'rgba(255, 0, 0, 0.05)' }}>
                    <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{confusion_matrix.false_negative ?? 'N/A'}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>False Negative</div>
                  </td>
                  <td style={{ padding: '20px', backgroundColor: 'rgba(0, 255, 0, 0.05)' }}>
                    <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{confusion_matrix.true_positive ?? 'N/A'}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>True Positive</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="glass-card" style={{ flex: '1 1 400px' }}>
            <h3 style={{ marginBottom: 'var(--spacing-md)' }}>ROC Curve</h3>
            {!roc_curve.available ? (
              <div style={{ padding: 'var(--spacing-lg)', textAlign: 'center', color: 'var(--text-secondary)' }}>
                {roc_curve.reason}
              </div>
            ) : (
              <div style={{ height: '300px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rocData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="fpr" type="number" domain={[0, 1]} label={{ value: 'False Positive Rate', position: 'bottom', offset: -5 }} />
                    <YAxis type="number" domain={[0, 1]} label={{ value: 'True Positive Rate', angle: -90, position: 'left' }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="tpr" stroke="var(--primary-color)" strokeWidth={3} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

        </div>

        <div className="glass-card">
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Interpretation Guide</h3>
          <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-sm)' }}>
            {interpretation.map((item, idx) => (
              <li key={idx}>
                <strong>{item.metric}:</strong> <span style={{ color: 'var(--text-secondary)' }}>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
        
      </div>
    );
  }

  return null;
};

export default ModelPerformance;
