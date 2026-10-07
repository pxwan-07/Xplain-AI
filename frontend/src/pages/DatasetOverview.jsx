import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';

const DatasetOverview = () => {
  const { auditState } = useContext(AuditContext);
  const { dataset } = auditState;
  const navigate = useNavigate();

  if (!dataset) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>No Dataset Found</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-lg)' }}>Please upload a dataset to begin the analysis.</p>
        <Link to="/upload" className="btn btn-primary">Go to Upload</Link>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
        <div>
          <h1 style={{ marginBottom: '4px' }}>Dataset Overview</h1>
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>{dataset.filename}</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--spacing-md)' }}>
          <button onClick={() => navigate('/upload')} className="btn btn-secondary">Upload Different File</button>
          <button onClick={() => navigate('/data-health')} className="btn btn-primary">Continue to Data Health</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--spacing-lg)', marginBottom: 'var(--spacing-xl)', flexWrap: 'wrap' }}>
        <div className="glass-card" style={{ flex: '1', minWidth: '200px' }}>
          <h3 style={{ color: 'var(--text-secondary)', fontSize: '14px', textTransform: 'uppercase' }}>Rows</h3>
          <p style={{ fontSize: '32px', fontWeight: 'bold', margin: 0, color: 'var(--primary-color)' }}>{dataset.num_rows}</p>
        </div>
        <div className="glass-card" style={{ flex: '1', minWidth: '200px' }}>
          <h3 style={{ color: 'var(--text-secondary)', fontSize: '14px', textTransform: 'uppercase' }}>Columns</h3>
          <p style={{ fontSize: '32px', fontWeight: 'bold', margin: 0, color: 'var(--primary-color)' }}>{dataset.num_columns}</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 'var(--spacing-xl)', alignItems: 'start' }}>
        <div className="glass-card">
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Data Types</h3>
          <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
            <table className="glass-table">
              <tbody>
                {Object.entries(dataset.data_types).map(([col, type]) => (
                  <tr key={col}>
                    <td style={{ fontWeight: '600' }}>{col}</td>
                    <td><span style={{ backgroundColor: 'rgba(0,0,0,0.05)', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>{type}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-card">
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Data Preview</h3>
          <div className="table-responsive" style={{ maxHeight: '400px', overflowY: 'auto' }}>
            <table className="glass-table">
              <thead>
                <tr>
                  {dataset.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataset.preview.map((row, index) => (
                  <tr key={index}>
                    {dataset.columns.map((col) => (
                      <td key={col}>
                        {row[col] !== null ? String(row[col]) : <span style={{ color: 'var(--text-muted)' }}>N/A</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DatasetOverview;
