import React, { useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';

const DatasetOverview = () => {
  const { auditState } = useContext(AuditContext);
  const { dataset } = auditState;

  if (!dataset) {
    return (
      <div className="container">
        <h1>Dataset Overview</h1>
        <p>No dataset has been uploaded yet.</p>
        <Link to="/upload" style={{
          display: 'inline-block',
          padding: '10px 20px',
          backgroundColor: 'var(--primary-color)',
          color: 'white',
          textDecoration: 'none',
          borderRadius: '4px'
        }}>Go to Upload</Link>
      </div>
    );
  }

  return (
    <div className="container">
      <h1>Dataset Overview</h1>
      <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: 'var(--background-dark)', borderRadius: '8px' }}>
        <h3>Metadata</h3>
        <p><strong>Filename:</strong> {dataset.filename}</p>
        <p><strong>Rows:</strong> {dataset.num_rows}</p>
        <p><strong>Columns:</strong> {dataset.num_columns}</p>
      </div>

      <div style={{ marginBottom: '20px' }}>
        <h3>Data Types</h3>
        <ul style={{ columnCount: 3 }}>
          {Object.entries(dataset.data_types).map(([col, type]) => (
            <li key={col}><strong>{col}:</strong> {type}</li>
          ))}
        </ul>
      </div>

      <div>
        <h3>Data Preview (First 5 Rows)</h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--primary-color)', color: 'white' }}>
                {dataset.columns.map((col) => (
                  <th key={col} style={{ padding: '10px', border: '1px solid #ddd' }}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dataset.preview.map((row, index) => (
                <tr key={index} style={{ backgroundColor: index % 2 === 0 ? 'var(--background-light)' : 'white' }}>
                  {dataset.columns.map((col) => (
                    <td key={col} style={{ padding: '10px', border: '1px solid #ddd' }}>
                      {row[col] !== null ? String(row[col]) : 'N/A'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default DatasetOverview;
