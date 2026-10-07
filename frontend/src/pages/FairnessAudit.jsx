import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';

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
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Running Fairness Audit...</h2>
        <p style={{ color: 'var(--text-secondary)' }}>Analyzing outcome distributions across demographic groups.</p>
      </div>
    );
  }

  if (error && !fairnessResults) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Audit Error</h2>
        <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
          {error}
        </div>
        <button onClick={() => navigate('/fairness-config')} className="btn btn-secondary" style={{ marginRight: '10px' }}>Reconfigure</button>
        <button onClick={runAudit} className="btn btn-primary">Try Again</button>
      </div>
    );
  }

  if (!fairnessResults) return null;

  const { group_stats, disparities, prediction_metrics, status, sensitive_column, reference_group, target_column, positive_label } = fairnessResults;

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
    if (s === 'no_major_disparity_detected') return 'var(--success-color)';
    if (s === 'review_required') return 'var(--warning-color)';
    return 'var(--text-secondary)';
  };

  return (
    <div style={{ paddingBottom: 'var(--spacing-xl)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
        <div>
          <h1 style={{ marginBottom: '4px' }}>Fairness Audit Results</h1>
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Outcome and Disparity analysis for {sensitive_column}</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--spacing-md)' }}>
          <button onClick={() => navigate('/fairness-config')} className="btn btn-secondary">Reconfigure</button>
          <button onClick={() => navigate('/model-performance')} className="btn btn-primary">Continue</button>
        </div>
      </div>
      
      {/* Audit Summary */}
      <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Audit Summary</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-md)' }}>
          <div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Status</p>
            <p style={{ fontWeight: 'bold', color: getStatusColor(status), textTransform: 'capitalize' }}>
              {status.replace(/_/g, ' ')}
            </p>
          </div>
          <div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Sensitive Attribute</p>
            <p style={{ fontWeight: 'bold' }}>{sensitive_column}</p>
          </div>
          <div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Target / Positive Outcome</p>
            <p style={{ fontWeight: 'bold' }}>{target_column} = {positive_label}</p>
          </div>
          <div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '4px' }}>Reference Group</p>
            <p style={{ fontWeight: 'bold' }}>{reference_group}</p>
          </div>
        </div>
      </div>
      
      {/* Group Distribution */}
      <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Group Outcomes</h3>
        <div className="table-responsive">
          <table className="glass-table">
            <thead>
              <tr>
                <th>Group</th>
                <th>Count (Total)</th>
                <th>% of Dataset</th>
                <th>Positive Outcomes</th>
                <th>Positive Rate</th>
              </tr>
            </thead>
            <tbody>
              {group_stats.map((g, idx) => (
                <tr key={idx} style={{ fontWeight: g.group === reference_group ? 'bold' : 'normal' }}>
                  <td>{g.group} {g.group === reference_group && '(Ref)'}</td>
                  <td>{g.count}</td>
                  <td>{g.percentage.toFixed(1)}%</td>
                  <td>{g.positive_count}</td>
                  <td>{g.positive_rate.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        <div style={{ height: '300px', marginTop: 'var(--spacing-lg)' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
              <Legend />
              <Bar dataKey="Positive Rate (%)" fill="var(--primary-color)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Disparity Analysis */}
      <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Disparity Metrics</h3>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)' }}>
          These metrics compare each group's positive outcome rate to the reference group ({reference_group}).
        </p>
        <ul style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)', paddingLeft: '20px' }}>
          <li><strong>0</strong> = The group has the same positive outcome rate as the reference group.</li>
          <li><strong>Negative (&lt; 0)</strong> = The group's positive outcome rate is lower than the reference group.</li>
          <li><strong>Positive (&gt; 0)</strong> = The group's positive outcome rate is higher than the reference group.</li>
        </ul>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: 'var(--spacing-lg)' }}>
          Identifying a disparity warrants further investigation, but it does not by itself establish causation or prove discrimination.
        </p>
        
        <div className="table-responsive">
          <table className="glass-table">
            <thead>
              <tr>
                <th>Group</th>
                <th>Demographic Parity Difference</th>
                <th>Disparate Impact (Ratio)</th>
                <th>Interpretation</th>
              </tr>
            </thead>
            <tbody>
              {disparities.map((d, idx) => {
                const dpd = d.demographic_parity_difference.toFixed(3);
                const di = d.disparate_impact.value !== null ? d.disparate_impact.value.toFixed(3) : 'N/A';
                
                let interp = "Equal outcome rates.";
                if (d.disparate_impact.value !== null) {
                  if (d.disparate_impact.value < 0.8) interp = "Group receives positive outcomes at < 80% the rate of the reference group (Review recommended).";
                  else if (d.disparate_impact.value > 1.25) interp = "Group receives positive outcomes at > 125% the rate of the reference group.";
                } else {
                  interp = d.disparate_impact.reason;
                }

                return (
                  <tr key={idx}>
                    <td>{d.group}</td>
                    <td>{dpd}</td>
                    <td style={{ 
                      color: d.disparate_impact.value !== null && (d.disparate_impact.value < 0.8 || d.disparate_impact.value > 1.25) ? 'var(--warning-color)' : 'inherit',
                      fontWeight: d.disparate_impact.value !== null && (d.disparate_impact.value < 0.8 || d.disparate_impact.value > 1.25) ? 'bold' : 'normal'
                    }}>{di}</td>
                    <td style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>{interp}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        
        <div style={{ marginTop: 'var(--spacing-md)' }}>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
            * Note: Disparate impact below 0.8 is a common screening heuristic (the "80% rule"), not definitive legal proof of discrimination.
          </p>
        </div>
      </div>
      
      {/* Prediction Metrics */}
      <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Model Fairness (Prediction-Based)</h3>
        
        {!prediction_metrics.available ? (
          <div style={{ padding: 'var(--spacing-lg)', backgroundColor: 'rgba(0,0,0,0.02)', borderRadius: 'var(--border-radius-md)', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-secondary)' }}>
              <strong>Unavailable:</strong> {prediction_metrics.reason} Model fairness metrics (like TPR/FPR equality) will become available after model evaluation.
            </p>
          </div>
        ) : (
          <div>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: 'var(--spacing-lg)' }}>
              True Positive Rate (TPR) and False Positive Rate (FPR) parity across groups indicate whether the model makes errors equally for everyone.
            </p>
            
            <div className="table-responsive">
              <table className="glass-table">
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Precision</th>
                    <th>Recall (TPR)</th>
                    <th>FPR</th>
                    <th>F1 Score</th>
                  </tr>
                </thead>
                <tbody>
                  {group_stats.map((g, idx) => (
                    <tr key={idx}>
                      <td>{g.group}</td>
                      <td>{g.predictions?.precision !== null ? g.predictions.precision.toFixed(3) : 'N/A'}</td>
                      <td>{g.predictions?.tpr !== null ? g.predictions.tpr.toFixed(3) : 'N/A'}</td>
                      <td>{g.predictions?.fpr !== null ? g.predictions.fpr.toFixed(3) : 'N/A'}</td>
                      <td>{g.predictions?.f1 !== null ? g.predictions.f1.toFixed(3) : 'N/A'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ height: '300px', marginTop: 'var(--spacing-lg)' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={predChartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                  <Legend />
                  <Bar dataKey="TPR (Recall)" fill="var(--primary-color)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="FPR" fill="var(--danger-color)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            
          </div>
        )}
      </div>

    </div>
  );
};

export default FairnessAudit;
