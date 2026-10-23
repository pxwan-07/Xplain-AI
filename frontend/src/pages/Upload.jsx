import React, { useState, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';

const Upload = () => {
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const { setAuditState, setDataset, auditState, updateAuditName } = useContext(AuditContext);
  const navigate = useNavigate();

  const [auditName, setAuditName] = useState(() => auditState?.name || '');
  const [nameError, setNameError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (auditState?.name) {
      setAuditName(auditState.name);
    }
  }, [auditState?.name]);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
      setError('');
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFile(e.dataTransfer.files[0]);
      setError('');
    }
  };

  const clearFile = () => {
    setFile(null);
    setError('');
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a file first.');
      return;
    }

    const trimmedName = auditName.trim();
    const finalName = trimmedName ? trimmedName.slice(0, 100) : "Untitled Audit";
    updateAuditName(finalName);

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    setError('');

    try {
      const response = await api.post('/dataset/upload', formData);
      
      const responseData = response.data;
      if (responseData.status === 'success') {
        if (setDataset) {
          setDataset(responseData.data);
        } else {
          setAuditState(prev => ({
            ...prev,
            name: finalName,
            dataset: responseData.data
          }));
        }
        navigate('/dataset');
      } else {
        setError(responseData.message || 'An error occurred during upload.');
      }
    } catch (err) {
      console.error('Upload failed:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      if (serverMsg) {
        setError(serverMsg);
      } else if (err.message) {
        setError(`Upload request failed: ${err.message}`);
      } else {
        setError('Server-side processing error during dataset upload.');
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="animate-slide-up" style={{ maxWidth: '700px', margin: '0 auto' }}>
      <div className="page-header text-center">
        <h1 className="text-3xl font-bold tracking-tight mb-2 text-text">Upload Dataset</h1>
        <p className="text-text-muted">
          Upload your dataset to begin the AI audit process.
        </p>
      </div>
      
      <div className="glass p-8 text-center mt-6">
        <form onSubmit={handleUpload} className="flex flex-col gap-6 items-center w-full">
          {/* Audit Name Field */}
          <div className="w-full text-left space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="audit-name-input" className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Audit Name
              </label>
              <span className={`text-xs ${auditName.length >= 90 ? 'text-warning font-semibold' : 'text-text-muted'}`}>
                {auditName.length}/100
              </span>
            </div>
            <input
              id="audit-name-input"
              type="text"
              value={auditName}
              onChange={(e) => {
                const val = e.target.value;
                setAuditName(val);
                if (val.trim()) {
                  setNameError('');
                  updateAuditName(val);
                }
              }}
              onBlur={() => {
                const trimmed = auditName.trim();
                if (!trimmed) {
                  setAuditName('Untitled Audit');
                  updateAuditName('Untitled Audit');
                } else {
                  setAuditName(trimmed.slice(0, 100));
                  updateAuditName(trimmed.slice(0, 100));
                }
              }}
              placeholder="e.g., Recruitment Policy Bias Audit"
              maxLength={100}
              className="glass-input text-sm sm:text-base text-text"
              style={{ color: 'var(--text)' }}
            />
            {nameError ? (
              <p className="text-xs text-danger font-medium">{nameError}</p>
            ) : (
              <p className="text-xs text-text-muted">
                Give your audit a descriptive title so you can easily reference it on your dashboard.
              </p>
            )}
          </div>
          {!file ? (
            <div 
              className={`group w-full border-2 rounded-2xl p-10 flex flex-col items-center justify-center transition-all duration-300 relative ${
                isDragging 
                  ? 'border-solid border-[var(--accent)] bg-[rgba(47,123,255,0.08)] shadow-[0_0_30px_rgba(47,123,255,0.2)]' 
                  : 'border-dashed border-[rgba(47,123,255,0.5)] hover:border-solid hover:border-[var(--accent)] hover:bg-[rgba(47,123,255,0.08)] bg-[var(--tile-bg)]'
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className={`w-16 h-16 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] mb-6  transition-transform duration-300 ${isDragging ? 'scale-[1.08]' : 'scale-100 group-hover:scale-[1.08]'}`}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="17 8 12 3 7 8"></polyline>
                  <line x1="12" y1="3" x2="12" y2="15"></line>
                </svg>
              </div>
              <h3 className="text-xl font-bold mb-2">Drag & drop your CSV or Excel file</h3>
              <p className="text-text-muted mb-6">Or click to browse from your computer</p>
              
              <input 
                type="file" 
                id="file-upload"
                className="hidden"
                accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
                onChange={handleFileChange}
              />
              <label htmlFor="file-upload" className="btn btn-tonal cursor-pointer">
                Browse files
              </label>
              
              <p className="text-text-muted text-xs mt-6 font-semibold tracking-wide">SUPPORTED: .CSV .XLSX</p>
            </div>
          ) : (
            <div className="w-full">
              <div className="glass-strong p-4 rounded-xl flex items-center justify-between border border-[var(--glass-border)]">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-[rgba(10,132,255,0.15)] text-[var(--blue)] flex items-center justify-center shrink-0">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14 2 14 8 20 8"></polyline>
                      <line x1="16" y1="13" x2="8" y2="13"></line>
                      <line x1="16" y1="17" x2="8" y2="17"></line>
                      <polyline points="10 9 9 9 8 9"></polyline>
                    </svg>
                  </div>
                  <div className="text-left overflow-hidden">
                    <div className="font-semibold text-text truncate">{file.name}</div>
                    <div className="text-xs text-text-muted mt-1">{(file.size / 1024).toFixed(1)} KB</div>
                  </div>
                </div>
                <button 
                  type="button" 
                  onClick={clearFile} 
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--glass-border)] text-text-muted hover:text-text transition-colors"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold">
              {error}
            </div>
          )}
          
          <button 
            type="submit" 
            className={`btn ${file ? 'btn-primary' : 'btn-tonal'} w-full text-base py-3 h-[48px]`}
            disabled={uploading || !file}
          >
            {uploading ? (
              <>
                <svg className="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="2" x2="12" y2="6"></line>
                  <line x1="12" y1="18" x2="12" y2="22"></line>
                  <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
                  <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
                  <line x1="2" y1="12" x2="6" y2="12"></line>
                  <line x1="18" y1="12" x2="22" y2="12"></line>
                  <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
                  <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
                </svg>
                Uploading...
              </>
            ) : 'Upload & Analyze'}
          </button>
        </form>
      </div>
      <style>{`
        @keyframes spin {
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default Upload;
