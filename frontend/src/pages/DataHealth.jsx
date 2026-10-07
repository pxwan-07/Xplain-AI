import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';

const DataHealth = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, quality } = auditState;
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (dataset && !quality) {
      fetchHealthData();
    }
  }, [dataset]);

  const fetchHealthData = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/quality/health', {
        params: { filepath: dataset.saved_path }
      });
      if (response.data.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          quality: response.data.data
        }));
      } else {
        setError(response.data.message || 'Failed to analyze dataset health.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while fetching dataset health.');
    } finally {
      setLoading(false);
    }
  };

  if (!dataset) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>No Dataset Found</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-lg)' }}>Please upload a dataset to view its health analysis.</p>
        <Link to="/upload" className="btn btn-primary">Go to Upload</Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Analyzing Dataset Health...</h2>
        <p style={{ color: 'var(--text-secondary)' }}>Please wait while we process the dataset.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Analysis Error</h2>
        <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
          {error}
        </div>
        <button onClick={fetchHealthData} className="btn btn-primary">Try Again</button>
      </div>
    );
  }

  if (!quality) return null;

  const { summary, issues, column_profiles, missing_analysis, numerical_analysis, categorical_analysis, constant_columns, low_variation_columns } = quality;
  const isHealthy = summary.status === 'Healthy';

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
        <div>
          <h1 style={{ marginBottom: '4px' }}>Data Health Analysis</h1>
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Review the quality and structure of your dataset.</p>
        </div>
        <div>
          <button onClick={() => navigate('/preprocessing')} className="btn btn-primary">Continue to Preprocessing</button>
        </div>
      </div>
      
      {/* Dataset Summary */}
      <div style={{ display: 'flex', gap: 'var(--spacing-lg)', flexWrap: 'wrap', marginBottom: 'var(--spacing-xl)' }}>
        <div className="glass-card" style={{ flex: '1', minWidth: '200px' }}>
          <h3 style={{ color: 'var(--text-secondary)', fontSize: '14px', textTransform: 'uppercase' }}>Status</h3>
          <p style={{ fontSize: '24px', fontWeight: 'bold', margin: 0, color: isHealthy ? 'var(--success-color)' : 'var(--warning-color)' }}>
            <span className={`status-badge ${isHealthy ? 'status-healthy' : 'status-warning'}`} style={{ fontSize: '16px' }}>{summary.status}</span>
          </p>
        </div>
        <div className="glass-card" style={{ flex: '1', minWidth: '200px' }}>
          <h3 style={{ color: 'var(--text-secondary)', fontSize: '14px', textTransform: 'uppercase' }}>Missing Values</h3>
          <p style={{ fontSize: '28px', fontWeight: 'bold', margin: 0, color: summary.missing_cells > 0 ? 'var(--warning-color)' : 'var(--text-primary)' }}>
            {summary.missing_cells} <span style={{ fontSize: '16px', fontWeight: 'normal', color: 'var(--text-secondary)' }}>({summary.missing_percentage.toFixed(2)}%)</span>
          </p>
        </div>
        <div className="glass-card" style={{ flex: '1', minWidth: '200px' }}>
          <h3 style={{ color: 'var(--text-secondary)', fontSize: '14px', textTransform: 'uppercase' }}>Duplicate Rows</h3>
          <p style={{ fontSize: '28px', fontWeight: 'bold', margin: 0, color: summary.duplicate_rows > 0 ? 'var(--warning-color)' : 'var(--text-primary)' }}>
            {summary.duplicate_rows} <span style={{ fontSize: '16px', fontWeight: 'normal', color: 'var(--text-secondary)' }}>({summary.duplicate_percentage.toFixed(2)}%)</span>
          </p>
        </div>
      </div>

      {/* Issues list */}
      {issues.length > 0 && (
        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Detected Issues</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-sm)' }}>
            {issues.map((iss, idx) => (
              <div key={idx} style={{ 
                padding: 'var(--spacing-md)', 
                borderRadius: 'var(--border-radius-sm)',
                borderLeft: `4px solid ${iss.severity === 'warning' ? 'var(--warning-color)' : 'var(--primary-color)'}`,
                backgroundColor: iss.severity === 'warning' ? 'rgba(255,149,0,0.05)' : 'rgba(0,122,255,0.05)',
                display: 'flex',
                gap: '10px'
              }}>
                <strong style={{ color: iss.severity === 'warning' ? 'var(--warning-color)' : 'var(--primary-color)' }}>
                  [{iss.severity.toUpperCase()}]
                </strong>
                <span>
                  {iss.column && <strong>({iss.column})</strong>} {iss.type}: {iss.message}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missing Value Analysis Chart */}
      {missing_analysis.length > 0 && missing_analysis.some(m => m.missing_count > 0) && (
        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-lg)' }}>Missing Value Percentages</h3>
          <div style={{ height: '300px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={missing_analysis.filter(m => m.missing_count > 0)} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.1)" />
                <XAxis dataKey="column" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(0,0,0,0.05)' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: 'var(--glass-shadow)' }} />
                <Bar dataKey="missing_percentage" fill="var(--primary-color)" name="Missing %" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Column Health */}
      <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
        <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Column Profiles</h3>
        <div className="table-responsive">
          <table className="glass-table">
            <thead>
              <tr>
                <th>Column</th>
                <th>Data Type</th>
                <th>Missing</th>
                <th>Missing %</th>
                <th>Unique</th>
                <th>Unique %</th>
              </tr>
            </thead>
            <tbody>
              {column_profiles.map((col, idx) => {
                const missingData = missing_analysis.find(m => m.column === col.column);
                return (
                  <tr key={idx}>
                    <td style={{ fontWeight: '500' }}>{col.column}</td>
                    <td><span style={{ backgroundColor: 'rgba(0,0,0,0.05)', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>{col.data_type}</span></td>
                    <td>{col.missing_count}</td>
                    <td>{missingData ? missingData.missing_percentage.toFixed(2) : 0}%</td>
                    <td>{col.unique_count}</td>
                    <td>{col.unique_percentage.toFixed(2)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Numerical Analysis */}
      {numerical_analysis.length > 0 && (
        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Numerical Analysis</h3>
          <div className="table-responsive">
            <table className="glass-table">
              <thead>
                <tr>
                  <th>Column</th>
                  <th>Mean</th>
                  <th>Median</th>
                  <th>Std Dev</th>
                  <th>Min</th>
                  <th>Max</th>
                  <th>Potential Outliers</th>
                </tr>
              </thead>
              <tbody>
                {numerical_analysis.map((col, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: '500' }}>{col.column}</td>
                    <td>{col.mean !== null ? col.mean.toFixed(2) : 'N/A'}</td>
                    <td>{col.median !== null ? col.median.toFixed(2) : 'N/A'}</td>
                    <td>{col.std_dev !== null ? col.std_dev.toFixed(2) : 'N/A'}</td>
                    <td>{col.min !== null ? col.min.toFixed(2) : 'N/A'}</td>
                    <td>{col.max !== null ? col.max.toFixed(2) : 'N/A'}</td>
                    <td style={{ color: col.potential_outlier_count > 0 ? 'var(--warning-color)' : 'inherit', fontWeight: col.potential_outlier_count > 0 ? '600' : 'normal' }}>
                      {col.potential_outlier_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Categorical Analysis */}
      {categorical_analysis.length > 0 && (
        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Categorical Analysis</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 'var(--spacing-lg)' }}>
            {categorical_analysis.map((cat, idx) => (
              <div key={idx} style={{ padding: 'var(--spacing-md)', backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: 'var(--border-radius-sm)' }}>
                <h4 style={{ margin: '0 0 var(--spacing-sm) 0' }}>{cat.column}</h4>
                <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: 'var(--spacing-sm)' }}>
                  Categories: {cat.category_count} | Most Frequent: <strong>{cat.most_frequent}</strong> ({cat.most_frequent_percentage.toFixed(2)}%)
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      
      {/* Constant & Low Variation */}
      {(constant_columns.length > 0 || low_variation_columns.length > 0) && (
        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Constant & Low Variation Columns</h3>
          {constant_columns.length > 0 && (
            <div style={{ marginBottom: 'var(--spacing-md)' }}>
              <strong>Constant Columns (Single Value):</strong> 
              <span style={{ marginLeft: '10px', color: 'var(--text-secondary)' }}>{constant_columns.join(', ')}</span>
            </div>
          )}
          {low_variation_columns.length > 0 && (
            <div>
              <strong>Low Variation Columns:</strong>
              <ul style={{ margin: '10px 0 0 0', paddingLeft: '20px', color: 'var(--text-secondary)' }}>
                {low_variation_columns.map(c => (
                  <li key={c.column}>{c.column}: dominated by '{c.dominant_value}' ({c.dominant_percentage.toFixed(2)}%)</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DataHealth;
