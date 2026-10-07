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
          dataset: responseData.data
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
    <div className="container">
      <h1>Upload Dataset</h1>
      <p>Upload your dataset (CSV or Excel) to begin the audit.</p>
      
      <div style={{ marginTop: '20px', padding: '20px', border: '1px solid var(--primary-color)', borderRadius: '8px' }}>
        <form onSubmit={handleUpload}>
          <div style={{ marginBottom: '15px' }}>
            <input 
              type="file" 
              accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
              onChange={handleFileChange} 
            />
          </div>
          {error && <div style={{ color: 'red', marginBottom: '15px' }}>{error}</div>}
          <button 
            type="submit" 
            disabled={uploading}
            style={{ 
              padding: '10px 20px', 
              backgroundColor: 'var(--primary-color)', 
              color: 'white', 
              border: 'none', 
              borderRadius: '4px',
              cursor: uploading ? 'not-allowed' : 'pointer'
            }}
          >
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Upload;
