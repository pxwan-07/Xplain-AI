import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { motion } from 'framer-motion';
import { Wand2, Database, AlertTriangle, ShieldCheck } from 'lucide-react';
import { WhatIsThisCard, WhyItMattersCard, BottomLineCard, TechnicalDetails } from '../components/explanations';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  },
  exit: { opacity: 0, transition: { duration: 0.2 } }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
};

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
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 shadow-[0_0_20px_rgba(88,86,214,0.3)] text-[var(--indigo)]">
          <Wand2 size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">No Dataset Found</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-6 max-w-[420px] mx-auto leading-relaxed">Please upload a dataset first.</motion.p>
        <motion.div variants={itemVariants}>
          <Link to="/upload" className="btn btn-primary">Go to Upload</Link>
        </motion.div>
      </motion.div>
    );
  }

  if (processedDataset) {
    return (
      <div className="animate-slide-up">
        <div className="page-header flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight mb-2 text-text">Data Preprocessing</h1>
            <p className="text-text-muted">Processed dataset created successfully.</p>
          </div>
          <div>
            <button onClick={() => navigate('/fairness-audit')} className="btn btn-primary">
              Continue to Fairness
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </button>
          </div>
        </div>
        
        <div className="glass p-6 animate-slide-up stagger-1" style={{ borderLeft: '4px solid var(--success)' }}>
          <div className="flex items-center gap-4 mb-6">
            <svg style={{ color: 'var(--success)' }} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
              <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
            <h3 style={{ margin: 0 }}>Preprocessing Complete</h3>
          </div>
          <div className="glass p-4 mb-6">
            <p className="mb-2"><strong>Filename:</strong> <span className="text-text-muted">{processedDataset.filename}</span></p>
            <p className="mb-2"><strong>Rows:</strong> <span className="text-text-muted">{processedDataset.num_rows.toLocaleString()}</span></p>
            <p className="mb-2"><strong>Columns:</strong> <span className="text-text-muted">{processedDataset.num_columns}</span></p>
            <p><strong>Operations Applied:</strong> <span className="badge badge-completed">{processedDataset.operations_applied.length}</span></p>
          </div>
          <h4 className="mb-4">Operations List:</h4>
          <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-text-muted)' }}>
            {processedDataset.operations_applied.map((op, idx) => (
              <li key={idx} className="mb-2">
                <strong style={{ color: 'var(--text-text)' }}>{op.type}</strong> 
                {op.column ? <span> on column <strong style={{ color: 'var(--text-text)' }}>'{op.column}'</strong></span> : ''} 
                {op.strategy ? <span> using strategy <strong style={{ color: 'var(--text-text)' }}>'{op.strategy}'</strong></span> : ''}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="glass p-6 text-center animate-slide-up" style={{ maxWidth: '600px', margin: 'var(--spacing-2xl) auto', padding: 'var(--spacing-2xl)' }}>
        <svg className="animate-spin mb-6" style={{ margin: '0 auto', color: 'var(--accent)' }} width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12h4l3-9 5 18 3-9h5"></path>
        </svg>
        <h2 className="mb-6">Analyzing Preprocessing Opportunities...</h2>
        <p className="text-text-muted">Please wait while we review the dataset.</p>
        <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error && !preprocessingAnalysis) {
    return (
      <div className="glass p-6 text-center animate-slide-up" style={{ maxWidth: '600px', margin: 'var(--spacing-2xl) auto', padding: 'var(--spacing-2xl)' }}>
        <svg style={{ margin: '0 auto 1.5rem', color: 'var(--danger)' }} width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
        <h2 className="mb-6">Analysis Error</h2>
        <div style={{ color: 'var(--danger)', background: 'var(--danger-bg)', padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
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
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-32">
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Wand2 size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Data Preprocessing</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-2">Review and apply transparent preprocessing operations.</p>
          </div>
        </div>
        <div className="flex gap-4 w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-audit')} className="btn btn-tonal flex-1 sm:flex-none">
            Skip Preprocessing
          </button>
        </div>
      </motion.div>
      
      {/* Dataset Summary */}
      {/* Dataset Summary Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(94,92,230,0.15)] text-[var(--indigo)] flex items-center justify-center shrink-0">
            <Database size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Dataset</span>
            <span className="text-xl font-bold text-text tracking-tight truncate max-w-[300px]">{dataset.filename}</span>
          </div>
        </div>
        
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(10,132,255,0.15)] text-[var(--blue)] flex items-center justify-center shrink-0">
            <ShieldCheck size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Size</span>
            <span className="text-3xl font-bold text-text tracking-tight">
              {dataset.num_rows.toLocaleString()} <span className="text-sm font-medium text-text-muted mr-2">rows</span> 
              &times; {dataset.num_columns} <span className="text-sm font-medium text-text-muted ml-2">cols</span>
            </span>
          </div>
        </div>
      </motion.div>

      {/* Explanation Layer: What is this & Why it matters */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <WhatIsThisCard
          badge="Data Preparation"
          title="What is Data Preprocessing?"
          description="The preprocessing pipeline prepares raw data for model training — by handling missing values, encoding categories, and scaling numbers. Machine learning models do not clean or fix data on their own; they train strictly on prepared data."
        />
        <WhyItMattersCard
          title="Why Preprocessing Matters"
          description="Raw datasets often contain missing values, inconsistent text, or duplicate rows that prevent models from training properly or skew predictions. Transparent, auditable preprocessing ensures reliable, consistent model inputs without hidden data distortion."
        />
      </motion.div>

      {error && (
        <div style={{ color: 'var(--danger)', background: 'var(--danger-bg)', padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
          {error}
        </div>
      )}

      {/* Issues list */}
      <div className="flex-col gap-8 mb-12 animate-slide-up stagger-2">
        
        {missingValues.length > 0 && (
          <div className="glass p-6">
            <h3 className="mb-6 flex items-center gap-4">
              <svg style={{ color: 'var(--warning)' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
              Missing Values
            </h3>
            {missingValues.map((iss, idx) => {
              const key = `missing_values_${iss.column}`;
              const selectedStrat = selectedOperations[key]?.strategy || null;
              return (
                <div key={idx} className="glass p-4 mb-4">
                  <p className="mb-4">
                    <strong style={{ color: 'var(--text-text)' }}>{iss.column}</strong> 
                    <span className="text-text-muted ml-xs">({iss.missing_count} missing, {iss.missing_percentage.toFixed(1)}%)</span>
                  </p>
                  <div className="flex gap-6 flex-wrap">
                    {iss.recommended_strategies.map(strat => (
                      <label key={strat} className="flex items-center gap-2" style={{ cursor: 'pointer', padding: '8px 12px', background: selectedStrat === strat ? 'var(--primary-light)' : 'var(--tile-bg)', borderRadius: 'var(--radius-sm)', border: selectedStrat === strat ? '1px solid var(--accent)' : '1px solid transparent', transition: 'all var(--transition-fast)' }}>
                        <input 
                          type="radio" 
                          name={`missing_${iss.column}`} 
                          checked={selectedStrat === strat}
                          onChange={() => handleOperationChange(iss.column, 'missing_values', strat)}
                          style={{ margin: 0 }}
                        /> 
                        <span style={{ color: selectedStrat === strat ? 'var(--accent)' : 'var(--text-text)', fontWeight: selectedStrat === strat ? '600' : '500' }}>
                          {strat.charAt(0).toUpperCase() + strat.slice(1).replace('_', ' ')}
                        </span>
                      </label>
                    ))}
                    <label className="flex items-center gap-2" style={{ cursor: 'pointer', padding: '8px 12px', background: !selectedStrat ? 'var(--hover-tonal)' : 'var(--tile-bg)', borderRadius: 'var(--radius-sm)', border: '1px solid transparent', transition: 'all var(--transition-fast)' }}>
                      <input 
                        type="radio" 
                        name={`missing_${iss.column}`} 
                        checked={!selectedStrat}
                        onChange={() => handleOperationChange(iss.column, 'missing_values', false)}
                        style={{ margin: 0 }}
                      /> 
                      <span className="text-text-muted">Do nothing</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {duplicates && (
          <div className="glass p-6">
            <h3 className="mb-6 flex items-center gap-4">
              <svg style={{ color: 'var(--warning)' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              Duplicate Rows
            </h3>
            <div className="glass p-4 flex justify-between items-center">
              <p className="text-text-muted m-0">Found <strong style={{ color: 'var(--text-text)' }}>{duplicates.duplicate_count}</strong> duplicate rows ({duplicates.duplicate_percentage.toFixed(1)}%).</p>
              <label className="flex items-center gap-4" style={{ cursor: 'pointer' }}>
                <input 
                  type="checkbox" 
                  checked={!!selectedOperations['remove_duplicates']}
                  onChange={(e) => handleOperationChange(null, 'remove_duplicates', e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                /> 
                <span style={{ fontWeight: '500' }}>Remove duplicates</span>
              </label>
            </div>
          </div>
        )}

        {whitespace.length > 0 && (
          <div className="glass p-6">
            <h3 className="mb-6 flex items-center gap-4">
              <svg style={{ color: 'var(--accent)' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19V5a2 2 0 0 1 2-2h13.4a2 2 0 0 1 2 2v14"></path><path d="M2 19h20"></path><path d="M6 5v14"></path><path d="M10 5v14"></path><path d="M14 5v14"></path><path d="M18 5v14"></path></svg>
              Whitespace Issues
            </h3>
            <div className="flex-col gap-4">
              {whitespace.map((iss, idx) => (
                <div key={idx} className="glass p-4 flex justify-between items-center">
                  <p className="text-text-muted m-0">
                    Column <strong style={{ color: 'var(--text-text)' }}>{iss.column}</strong> has {iss.affected_count} rows with leading/trailing whitespace.
                  </p>
                  <label className="flex items-center gap-4" style={{ cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      checked={!!selectedOperations[`trim_whitespace_${iss.column}`]}
                      onChange={(e) => handleOperationChange(iss.column, 'trim_whitespace', e.target.checked)}
                      style={{ width: '16px', height: '16px' }}
                    /> 
                    <span style={{ fontWeight: '500' }}>Trim whitespace</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {constantCols.length > 0 && (
          <div className="glass p-6">
            <h3 className="mb-6 flex items-center gap-4">
              <svg style={{ color: 'var(--danger)' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
              Constant Columns
            </h3>
            <div className="flex-col gap-4">
              {constantCols.map((iss, idx) => (
                <div key={idx} className="glass p-4 flex justify-between items-center">
                  <p className="text-text-muted m-0">
                    Column <strong style={{ color: 'var(--text-text)' }}>{iss.column}</strong> has only one unique value: '{iss.unique_value}'.
                  </p>
                  <label className="flex items-center gap-4" style={{ cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      checked={!!selectedOperations[`remove_constant_column_${iss.column}`]}
                      onChange={(e) => handleOperationChange(iss.column, 'remove_constant_column', e.target.checked)}
                      style={{ width: '16px', height: '16px' }}
                    /> 
                    <span style={{ fontWeight: '500', color: 'var(--danger)' }}>Remove column</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {identifierCols.length > 0 && (
          <div className="glass p-6">
            <h3 className="mb-6 flex items-center gap-4">
              <svg style={{ color: 'var(--warning)' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
              Identifier Columns
            </h3>
            <div className="flex-col gap-4">
              {identifierCols.map((iss, idx) => (
                <div key={idx} className="glass p-4 flex justify-between items-center">
                  <p className="text-text-muted m-0">
                    Column <strong style={{ color: 'var(--text-text)' }}>{iss.column}</strong> appears to be an identifier ({iss.uniqueness_percentage.toFixed(1)}% unique).
                  </p>
                  <label className="flex items-center gap-4" style={{ cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      checked={!!selectedOperations[`exclude_from_model_features_${iss.column}`]}
                      onChange={(e) => handleOperationChange(iss.column, 'exclude_from_model_features', e.target.checked)}
                      style={{ width: '16px', height: '16px' }}
                    /> 
                    <span style={{ fontWeight: '500' }}>Exclude from features</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {(outliers.length > 0 || catConsistency.length > 0) && (
          <div className="glass p-6">
            <h3 className="mb-6 flex items-center gap-4">
              <svg style={{ color: 'var(--secondary)' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
              For Your Review (Manual Action Recommended)
            </h3>
            <div className="flex-col gap-4">
              {outliers.map((iss, idx) => (
                <div key={`outlier-${idx}`} className="glass p-4">
                  <p className="m-0"><span className="badge badge-neutral mr-sm">Outliers</span> Column <strong style={{ color: 'var(--text-text)' }}>{iss.column}</strong> has {iss.potential_outlier_count} potential outliers.</p>
                </div>
              ))}
              {catConsistency.map((iss, idx) => (
                <div key={`cat-${idx}`} className="glass p-4">
                  <p className="m-0"><span className="badge badge-neutral mr-sm">Consistency</span> Column <strong style={{ color: 'var(--text-text)' }}>{iss.column}</strong> has inconsistent capitalization: <span className="text-text-muted">{iss.detected_values.join(', ')}</span></p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Action Bar */}
      <motion.div variants={itemVariants} className="fixed bottom-6 left-1/2 -translate-x-1/2 w-full max-w-[800px] z-50 px-4">
        <div className="glass-strong p-4 flex gap-6 items-center justify-between rounded-full shadow-[0_8px_32px_rgba(0,0,0,0.2)] border border-[var(--glass-border)] backdrop-blur-xl">
          <span className="text-text font-semibold ml-4">
            <span className="text-[var(--accent)]">{Object.keys(selectedOperations).length}</span> operations selected
          </span>
          <div className="flex gap-4">
            <button onClick={generatePreview} className="btn btn-tonal" disabled={previewLoading || Object.keys(selectedOperations).length === 0}>
              {previewLoading ? 'Generating Preview...' : 'Preview Changes'}
            </button>
            <button onClick={applyPreprocessing} className="btn btn-primary" disabled={applyLoading || Object.keys(selectedOperations).length === 0}>
              {applyLoading ? 'Applying...' : 'Apply Preprocessing'}
              {!applyLoading && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              )}
            </button>
          </div>
        </div>
      </motion.div>
      
      {/* Preview Section */}
      {previewData && (
        <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden border border-[var(--indigo)] shadow-[0_0_20px_rgba(88,86,214,0.15)]">
          <div className="px-6 py-5 border-b border-[var(--glass-border)] flex justify-between items-center bg-[rgba(88,86,214,0.05)]">
            <h3 className="text-lg font-bold text-[var(--indigo)]">Preview Changes</h3>
            <span className="text-[var(--orange)] text-sm font-semibold flex items-center gap-2"><AlertTriangle size={16}/> Preview only — no changes have been saved yet.</span>
          </div>
          
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="glass-strong p-5 rounded-xl border border-[var(--glass-border)]">
                <h4 className="mb-4 text-text-muted uppercase text-xs font-bold tracking-wider">Before</h4>
                <div className="flex flex-col gap-2 text-sm">
                  <div className="flex justify-between"><span className="text-text-muted">Rows:</span> <span className="font-semibold">{previewData.rows_before.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-text-muted">Duplicates:</span> <span className="font-semibold">{previewData.duplicates_before.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-text-muted">Columns:</span> <span className="font-semibold">{previewData.columns_before.length}</span></div>
                </div>
              </div>
              <div className="glass-strong p-5 rounded-xl border border-[var(--indigo)] bg-[rgba(88,86,214,0.05)]">
                <h4 className="mb-4 text-[var(--indigo)] uppercase text-xs font-bold tracking-wider">After</h4>
                <div className="flex flex-col gap-2 text-sm">
                  <div className="flex justify-between"><span className="text-text-muted">Rows:</span> <span className="font-semibold text-text">{previewData.rows_after.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-text-muted">Duplicates:</span> <span className="font-semibold text-text">{previewData.duplicates_after.toLocaleString()}</span></div>
                  <div className="flex justify-between"><span className="text-text-muted">Columns:</span> <span className="font-semibold text-text">{previewData.columns_after.length}</span></div>
                </div>
              </div>
            </div>
            
            <h4 className="mb-4 font-bold">Missing Values Comparison</h4>
            <div className="max-h-[300px] overflow-y-auto rounded-xl border border-[var(--glass-border)]">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10 ">
                  <tr>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Column</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Before</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border)]">
                  {previewData.columns_before.map(col => {
                    const b = previewData.missing_before[col];
                    const a = previewData.missing_after[col];
                    if (b === 0 && (a === 0 || a === undefined)) return null;
                    return (
                      <tr key={col} className="hover:bg-[var(--hover-tonal)] transition-colors">
                        <td className="px-6 py-[14px] font-medium">{col}</td>
                        <td className={`px-6 py-[14px] text-right font-mono text-sm ${b > 0 ? 'text-[var(--orange)]' : 'text-text'}`}>{b}</td>
                        <td className={`px-6 py-[14px] text-right font-mono text-sm font-semibold ${a === 0 ? 'text-[var(--green)]' : a === undefined ? 'text-text-muted opacity-50' : 'text-text'}`}>
                          {a !== undefined ? a : 'N/A (removed)'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}

      {/* Bottom Line */}
      <BottomLineCard
        status={Object.keys(selectedOperations).length > 0 ? 'info' : 'neutral'}
        text={
          Object.keys(selectedOperations).length > 0
            ? `${Object.keys(selectedOperations).length} preprocessing operation(s) configured. Review the preview above and click 'Apply Preprocessing' to create your prepared dataset.`
            : "No preprocessing operations selected yet. If your dataset contains missing values or formatting inconsistencies, select the recommended strategies above or click 'Skip Preprocessing' to proceed directly with your raw dataset."
        }
        actionLabel="Continue to Fairness"
        onAction={() => navigate('/fairness-audit')}
      />

      {/* Technical Details: Progressive Disclosure */}
      <TechnicalDetails title="Technical Details — Preprocessing Pipeline Architecture">
        <div className="space-y-4 text-xs font-mono">
          <div className="p-3 bg-[var(--tile-bg)] rounded-lg">
            <span className="text-[var(--indigo)] font-bold">Pipeline Architecture:</span>
            <div className="text-text-muted mt-1">
              Raw Dataset &rarr; Data Health Inspection &rarr; Preprocessing Pipeline (Imputation / Encoding / Scaling) &rarr; Prepared Dataset &rarr; Model Training &rarr; Fairness &amp; Explainability
            </div>
          </div>
          <div>
            <span className="text-text-muted">Active Plan (Configured Operations):</span>
            <pre className="mt-1 p-3 bg-[var(--tile-bg)] rounded-lg overflow-x-auto text-text">
              {JSON.stringify(Object.values(selectedOperations), null, 2)}
            </pre>
          </div>
          <div>
            <span className="text-text-muted">Detected Data Health Issues:</span>
            <pre className="mt-1 p-3 bg-[var(--tile-bg)] rounded-lg overflow-x-auto text-text">
              {JSON.stringify(issues, null, 2)}
            </pre>
          </div>
        </div>
      </TechnicalDetails>

    </motion.div>
  );
};

export default Preprocessing;
