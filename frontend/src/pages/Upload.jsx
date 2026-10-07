import React, { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';

const Upload = () => {
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const { setAuditState } = useContext(AuditContext);
  const navigate = useNavigate();

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
      setError('');
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    setError('');

    try {
      const response = await api.post('/dataset/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      const responseData = response.data;
      if (responseData.status === 'success') {
        setAuditState(prev => ({
          ...prev,
          dataset: responseData.data,
          quality: null // Reset quality when new dataset is uploaded
        }));
        navigate('/dataset');
      } else {
        setError(responseData.message || 'An error occurred during upload.');
      }
    } catch (err) {
      if (err.response && err.response.data && err.response.data.message) {
        setError(err.response.data.message);
      } else {
        setError('Server-side processing error during dataset upload.');
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', marginTop: 'var(--spacing-xl)' }}>
      <h1 style={{ marginBottom: 'var(--spacing-sm)' }}>Upload Dataset</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-xl)' }}>
        Upload your dataset to begin the AI audit process.
      </p>
      
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
        <form onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
          <div style={{ 
            border: '2px dashed var(--glass-border)', 
            borderRadius: 'var(--border-radius-md)', 
            padding: 'var(--spacing-xl)', 
            textAlign: 'center',
            backgroundColor: 'rgba(255,255,255,0.3)'
          }}>
            <h3 style={{ marginBottom: 'var(--spacing-sm)' }}>Select CSV or Excel</h3>
            <input 
              type="file" 
              accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
              onChange={handleFileChange}
              style={{ margin: '0 auto' }}
            />
          </div>

          {file && (
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
              Selected file: <strong style={{ color: 'var(--text-primary)' }}>{file.name}</strong>
            </div>
          )}

          {error && <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-sm)', borderRadius: 'var(--border-radius-sm)' }}>{error}</div>}
          
          <button 
            type="submit" 
            className="btn btn-primary"
            disabled={uploading}
            style={{ alignSelf: 'flex-start' }}
          >
            {uploading ? 'Uploading...' : 'Upload & Analyze'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Upload;
