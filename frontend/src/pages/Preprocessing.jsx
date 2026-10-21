import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wand2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal
} from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import {
  formatFeatureName,
  getFriendlyDataType,
  getColumnSimpleDescription
} from '../utils/interpretation';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 }
  },
  exit: { opacity: 0, transition: { duration: 0.2 } }
};

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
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

  // Expanded cards state for "Why was this column excluded?"
  const [expandedExcluded, setExpandedExcluded] = useState({});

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
        const analysisData = response.data.data;
        setAuditState(prev => ({
          ...prev,
          preprocessingAnalysis: analysisData
        }));

        // Automatically pre-populate default recommended operations for non-technical users
        const defaultOps = {};
        if (analysisData.issues) {
          analysisData.issues.forEach(iss => {
            if (iss.type === 'missing_values' && iss.recommended_strategies?.length > 0) {
              defaultOps[`missing_values_${iss.column}`] = {
                type: 'missing_values',
                column: iss.column,
                strategy: iss.recommended_strategies[0]
              };
            }
            if (iss.type === 'duplicate_rows' && iss.duplicate_count > 0) {
              defaultOps['remove_duplicates'] = { type: 'remove_duplicates' };
            }
            if (iss.type === 'constant_column') {
              defaultOps[`remove_constant_column_${iss.column}`] = {
                type: 'remove_constant_column',
                column: iss.column
              };
            }
            if (iss.type === 'identifier_column') {
              defaultOps[`exclude_from_model_features_${iss.column}`] = {
                type: 'exclude_from_model_features',
                column: iss.column
              };
            }
          });
        }
        setSelectedOperations(defaultOps);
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
    setPreviewData(null);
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

  const toggleExcludedExpand = (col) => {
    setExpandedExcluded(prev => ({
      ...prev,
      [col]: !prev[col]
    }));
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

  if (loading) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--accent)]">
          <svg className="animate-spin" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="2" x2="12" y2="6"></line>
            <line x1="12" y1="18" x2="12" y2="22"></line>
            <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
            <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
            <line x1="2" y1="12" x2="6" y2="12"></line>
            <line x1="18" y1="12" x2="22" y2="12"></line>
            <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
            <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
          </svg>
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">Reviewing Columns & Data Preparation...</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Xplain is determining which candidate features can be used and identifying columns to exclude.</motion.p>
      </motion.div>
    );
  }

  if (error && !preprocessingAnalysis && !processedDataset) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--red)]">
          <AlertTriangle size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-4">Preparation Error</motion.h2>
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6">
          {error}
        </motion.div>
        <motion.div variants={itemVariants}>
          <button onClick={fetchAnalysis} className="btn btn-primary">Try Again</button>
        </motion.div>
      </motion.div>
    );
  }

  // Column definitions & classification
  const dataTypes = dataset.data_types || {};
  const allColumns = dataset.columns || Object.keys(dataTypes);
  const issues = preprocessingAnalysis?.issues || [];

  // Identify outcome / target column
  const targetCol = allColumns.find(c => {
    const l = c.toLowerCase();
    return l === 'hired' || l === 'target' || l === 'outcome' || l === 'selected' || l === 'decision' || l === 'label';
  }) || null;

  // Identify identifier columns
  const identifierIssueCols = issues.filter(i => i.type === 'identifier_column').map(i => i.column);
  const constantIssueCols = issues.filter(i => i.type === 'constant_column').map(i => i.column);

  const excludedColumnsList = [];
  const usedColumnsList = [];

  allColumns.forEach(col => {
    const lower = col.toLowerCase();
    const dtype = dataTypes[col] || '';
    const friendly = getFriendlyDataType(dtype, col);

    if (targetCol && col.toLowerCase() === targetCol.toLowerCase()) {
      excludedColumnsList.push({
        column: col,
        friendlyName: formatFeatureName(col),
        reason: 'This is the answer we are trying to explain. It should not be used as a prediction input.',
        technicalClassification: 'Target / Decision Outcome',
        badge: 'Target Outcome',
        badgeColor: 'var(--blue)',
        dtype
      });
    } else if (
      lower.includes('prediction') ||
      lower.includes('probability') ||
      lower.includes('predicted') ||
      lower.includes('proba') ||
      lower.includes('y_pred') ||
      lower.includes('y_hat')
    ) {
      excludedColumnsList.push({
        column: col,
        friendlyName: formatFeatureName(col),
        reason: 'Downstream model output. It should not be used as an input to evaluate historical decisions.',
        technicalClassification: 'Model Output / Prediction',
        badge: 'Model Output',
        badgeColor: 'var(--purple)',
        dtype
      });
    } else if (
      identifierIssueCols.includes(col) ||
      friendly.isId ||
      lower.endsWith('_id') ||
      lower === 'id' ||
      lower.includes('ticket') ||
      lower.includes('passenger') ||
      lower.includes('uuid') ||
      lower.includes('candidate_no')
    ) {
      excludedColumnsList.push({
        column: col,
        friendlyName: formatFeatureName(col),
        reason: 'An identifier, not a meaningful candidate characteristic. Using it could make the model memorize individual records.',
        technicalClassification: 'Identifier Column',
        badge: 'Identifier',
        badgeColor: 'var(--orange)',
        dtype
      });
    } else if (constantIssueCols.includes(col)) {
      excludedColumnsList.push({
        column: col,
        friendlyName: formatFeatureName(col),
        reason: 'Contains the same value across all records, so it cannot help compare candidates.',
        technicalClassification: 'Constant Feature (Zero Variance)',
        badge: 'Zero Variance',
        badgeColor: 'var(--red)',
        dtype
      });
    } else {
      usedColumnsList.push({
        column: col,
        friendlyName: formatFeatureName(col),
        reason: getColumnSimpleDescription(col, dtype),
        technicalClassification: friendly.type,
        badge: 'Ready for Analysis',
        badgeColor: 'var(--green)',
        dtype
      });
    }
  });

  const missingValuesIssues = issues.filter(i => i.type === 'missing_values');
  const duplicateIssue = issues.find(i => i.type === 'duplicate_rows');
  const whitespaceIssues = issues.filter(i => i.type === 'whitespace');

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="exit"
      variants={containerVariants}
      className="space-y-10 pb-24 max-w-5xl mx-auto"
    >
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-7 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Wand2 size={24} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
              Phase 3 — Preparation
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              Data Preprocessing
            </h1>
            <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
              Answering: <strong className="text-text">What did Xplain prepare, change, or exclude?</strong>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/fairness-config')} className="btn btn-primary text-xs flex-1 sm:flex-none flex items-center justify-center gap-2">
            Continue to Fairness Audit <ArrowRight size={14} />
          </button>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION A — EXECUTIVE HERO (IS THIS DATA READY FOR ANALYSIS?)              */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass-section glass-section-ready p-7 sm:p-9 space-y-5">
        <div className="glass-section-header">
          <div className="flex items-center gap-3">
            <div className="w-3.5 h-3.5 rounded-full status-dot-pulse bg-[var(--green)] shadow-[0_0_12px_rgba(52,211,153,0.6)]" />
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Preparation Status
            </span>
          </div>
          <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)] backdrop-blur-md shadow-sm">
            {processedDataset ? 'Dataset Ready' : 'Pipeline Configured'}
          </span>
        </div>

        {/* Primary Finding Layer */}
        <div className="glass-section-finding space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            IS THIS DATA READY FOR ANALYSIS?
          </h2>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight leading-snug">
            Yes. Xplain found {usedColumnsList.length} useful columns and excluded {excludedColumnsList.length} columns that should not be used for prediction.
          </h3>
          <p className="text-base text-text-muted font-medium leading-relaxed max-w-[68ch] m-0">
            Xplain separated actionable candidate qualification features from identifiers and outcome labels so your data is clean and fair before modeling.
          </p>
        </div>

        {/* Section Divider */}
        <div className="glass-divider my-2" />

        {/* Clean Pipeline Steps Flow — Refined Interactive Pipeline Steps */}
        <div className="space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
            Preprocessing Pipeline
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center text-xs">
            <div className="pipeline-step flex flex-col justify-center">
              <span className="text-[10px] font-bold text-text-muted uppercase tracking-wide">1. Your Data</span>
              <span className="text-text font-bold mt-1 font-mono text-sm">{dataset.num_rows || dataset.rows || 0} Records</span>
            </div>
            <div className="pipeline-step flex flex-col justify-center">
              <span className="text-[10px] font-bold text-text-muted uppercase tracking-wide">2. Checked Columns</span>
              <span className="text-text font-bold mt-1 font-mono text-sm">{allColumns.length} Total Columns</span>
            </div>
            <div className="pipeline-step bg-[rgba(52,211,153,0.08)] border-[rgba(52,211,153,0.25)] flex flex-col justify-center">
              <span className="text-[10px] font-bold text-[var(--green)] uppercase tracking-wide">3. Features Used</span>
              <span className="text-text font-bold mt-1 font-mono text-sm">{usedColumnsList.length} Kept</span>
            </div>
            <div className="pipeline-step bg-[rgba(255,159,10,0.08)] border-[rgba(255,159,10,0.25)] flex flex-col justify-center">
              <span className="text-[10px] font-bold text-[var(--orange)] uppercase tracking-wide">4. Excluded</span>
              <span className="text-text font-bold mt-1 font-mono text-sm">{excludedColumnsList.length} Excluded</span>
            </div>
            <div className="pipeline-step bg-[rgba(99,102,241,0.08)] border-[rgba(99,102,241,0.25)] col-span-2 sm:col-span-1 flex flex-col justify-center">
              <span className="text-[10px] font-bold text-[var(--accent)] uppercase tracking-wide">5. Outcome</span>
              <span className="text-text font-bold mt-1 text-xs">Ready for Analysis</span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION B — WHAT XPLAIN WILL USE VS WHAT XPLAIN WILL LEAVE OUT            */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          {/* Column Group 1: WHAT XPLAIN WILL USE */}
          <div className="glass rounded-[24px] p-6 sm:p-7 space-y-4 border border-[var(--glass-border)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--glass-border)] pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--green)] block">
                  Candidate Information
                </span>
                <h3 className="text-lg font-bold text-text">
                  WHAT XPLAIN WILL USE ({usedColumnsList.length})
                </h3>
              </div>
              <span className="badge badge-completed text-[11px]">
                Active Features
              </span>
            </div>

            <p className="text-xs text-text-muted leading-relaxed m-0">
              These columns contain information that may help understand candidate qualifications and selection.
            </p>

            <div className="space-y-3 pt-1">
              {usedColumnsList.map(col => (
                <div
                  key={col.column}
                  className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-text font-mono">
                        {col.friendlyName}
                      </span>
                      <span className="text-[10px] text-text-muted font-mono">
                        ({col.column})
                      </span>
                    </div>
                    <p className="text-xs text-text-muted leading-relaxed m-0">
                      {col.reason}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[rgba(52,211,153,0.12)] text-[var(--green)] border border-[rgba(52,211,153,0.25)] shrink-0">
                    Used
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Column Group 2: WHAT XPLAIN WILL LEAVE OUT */}
          <div className="glass rounded-[24px] p-6 sm:p-7 space-y-4 border border-[var(--glass-border)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--glass-border)] pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--orange)] block">
                  Excluded Columns
                </span>
                <h3 className="text-lg font-bold text-text">
                  WHAT XPLAIN WILL LEAVE OUT ({excludedColumnsList.length})
                </h3>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[rgba(255,159,10,0.12)] text-[var(--orange)] border border-[rgba(255,159,10,0.25)]">
                Excluded
              </span>
            </div>

            <p className="text-xs text-text-muted leading-relaxed m-0">
              These columns could cause misleading predictions, data leakage, or candidate memorization.
            </p>

            <div className="space-y-3 pt-1">
              {usedColumnsList.map(col => (
                <div
                  key={col.column}
                  className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-text font-mono">
                        {col.friendlyName}
                      </span>
                      <span className="text-[10px] text-text-muted font-mono">
                        ({col.column})
                      </span>
                    </div>
                    <p className="text-xs text-text-muted leading-relaxed m-0">
                      {col.reason}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[rgba(52,211,153,0.12)] text-[var(--green)] border border-[rgba(52,211,153,0.25)] shrink-0">
                    Used
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Column Group 2: INFORMATION XPLAIN WILL NOT USE */}
          <div className="glass rounded-[24px] p-6 sm:p-7 space-y-4 border border-[var(--glass-border)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--glass-border)] pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--orange)] block">
                  Protected & Excluded
                </span>
                <h3 className="text-lg font-bold text-text">
                  INFORMATION XPLAIN WILL NOT USE ({excludedColumnsList.length})
                </h3>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[rgba(255,159,10,0.12)] text-[var(--orange)] border border-[rgba(255,159,10,0.25)]">
                Excluded
              </span>
            </div>

            <p className="text-xs text-text-muted leading-relaxed m-0">
              These columns are excluded from predictive model inputs to prevent identifier memorization, data leakage, or noise.
            </p>

            <div className="space-y-3 pt-1">
              {excludedColumnsList.map(col => {
                const isExpanded = !!expandedExcluded[col.column];
                return (
                  <div
                    key={col.column}
                    className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[rgba(255,159,10,0.25)] space-y-2.5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-text font-mono">
                            {col.friendlyName}
                          </span>
                          <span className="text-[10px] text-text-muted font-mono">
                            ({col.column})
                          </span>
                        </div>
                        <p className="text-xs text-text-muted leading-relaxed m-0">
                          {col.reason}
                        </p>
                      </div>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border"
                        style={{
                          backgroundColor: `${col.badgeColor}15`,
                          color: col.badgeColor,
                          borderColor: `${col.badgeColor}30`
                        }}
                      >
                        {col.badge}
                      </span>
                    </div>

                    {/* Expandable "Why was this column excluded?" button */}
                    <button
                      type="button"
                      onClick={() => toggleExcludedExpand(col.column)}
                      className="text-[11px] font-semibold text-[var(--accent)] hover:underline flex items-center gap-1 pt-1"
                    >
                      {isExpanded ? (
                        <>
                          Hide exclusion details <ChevronUp size={13} />
                        </>
                      ) : (
                        <>
                          Why was this column excluded? → <ChevronDown size={13} />
                        </>
                      )}
                    </button>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="pt-2 border-t border-[var(--glass-border)] text-xs text-text-muted space-y-1.5 font-mono"
                        >
                          <div><strong className="text-text font-sans">Original column:</strong> {col.column}</div>
                          <div><strong className="text-text font-sans">Classification:</strong> {col.technicalClassification}</div>
                          <div><strong className="text-text font-sans">Data type:</strong> {col.dtype || 'object'}</div>
                          <div><strong className="text-text font-sans">Action taken:</strong> Excluded from model features and prediction inputs</div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION C — PREPARATION CONTROLS (IF NOT ALREADY APPLIED)                 */}
      {/* ========================================================================= */}
      {!processedDataset && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)]">
          <div className="flex items-center justify-between gap-4 flex-wrap border-b border-[var(--glass-border)] pb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <SlidersHorizontal size={18} className="text-[var(--accent)]" />
                <h3 className="text-lg font-bold text-text">AUTOMATED DATA PREPARATION</h3>
              </div>
              <p className="text-xs text-text-muted m-0">
                Xplain has pre-configured standard actions to clean whitespace, handle empty cells, and exclude identifiers.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={generatePreview}
                className="btn btn-tonal text-xs"
                disabled={previewLoading || Object.keys(selectedOperations).length === 0}
              >
                {previewLoading ? 'Generating Preview...' : 'Preview Changes'}
              </button>
              <button
                onClick={applyPreprocessing}
                className="btn btn-primary text-xs"
                disabled={applyLoading || Object.keys(selectedOperations).length === 0}
              >
                {applyLoading ? 'Applying...' : 'Apply Preprocessing'}
              </button>
            </div>
          </div>

          {/* Configuration List */}
          <div className="space-y-4">
            {/* Missing Values Handling */}
            {missingValuesIssues.length > 0 && (
              <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-3">
                <span className="text-xs font-bold text-text uppercase tracking-wider block">
                  Missing Values Preparation
                </span>
                {missingValuesIssues.map((iss, idx) => {
                  const key = `missing_values_${iss.column}`;
                  const selectedStrat = selectedOperations[key]?.strategy || null;
                  return (
                    <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--glass-border)]">
                      <div>
                        <strong className="text-xs text-text font-mono mr-2">{iss.column}</strong>
                        <span className="text-xs text-text-muted">({iss.missing_count} missing cells, {iss.missing_percentage.toFixed(1)}%)</span>
                      </div>
                      <div className="flex gap-2 flex-wrap text-xs">
                        {iss.recommended_strategies.map(strat => (
                          <label
                            key={strat}
                            className={`px-3 py-1.5 rounded-lg border cursor-pointer text-xs font-medium transition-colors ${
                              selectedStrat === strat
                                ? 'bg-[rgba(99,102,241,0.15)] border-[var(--accent)] text-[var(--accent)] font-semibold'
                                : 'bg-[var(--glass-bg-strong)] border-[var(--glass-border)] text-text-muted hover:text-text'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`missing_${iss.column}`}
                              checked={selectedStrat === strat}
                              onChange={() => handleOperationChange(iss.column, 'missing_values', strat)}
                              className="sr-only"
                            />
                            Fill with {strat.charAt(0).toUpperCase() + strat.slice(1).replace('_', ' ')}
                          </label>
                        ))}
                        <label
                          className={`px-3 py-1.5 rounded-lg border cursor-pointer text-xs font-medium transition-colors ${
                            !selectedStrat
                              ? 'bg-[rgba(255,159,10,0.15)] border-[var(--orange)] text-[var(--orange)] font-semibold'
                              : 'bg-[var(--glass-bg-strong)] border-[var(--glass-border)] text-text-muted hover:text-text'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`missing_${iss.column}`}
                            checked={!selectedStrat}
                            onChange={() => handleOperationChange(iss.column, 'missing_values', false)}
                            className="sr-only"
                          />
                          Do nothing
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Duplicate Rows Handling */}
            {duplicateIssue && (
              <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-text block mb-0.5">Duplicate Records</span>
                  <p className="text-xs text-text-muted m-0">Found {duplicateIssue.duplicate_count} duplicate rows ({duplicateIssue.duplicate_percentage.toFixed(1)}%).</p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-text">
                  <input
                    type="checkbox"
                    checked={!!selectedOperations['remove_duplicates']}
                    onChange={(e) => handleOperationChange(null, 'remove_duplicates', e.target.checked)}
                    className="w-4 h-4 rounded text-[var(--accent)]"
                  />
                  Remove duplicates
                </label>
              </div>
            )}

            {/* Trim Whitespace */}
            {whitespaceIssues.length > 0 && (
              <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-text block mb-0.5">Standardize Text Values</span>
                  <p className="text-xs text-text-muted m-0">Trim leading and trailing spaces across {whitespaceIssues.length} text columns.</p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-text">
                  <input
                    type="checkbox"
                    checked={whitespaceIssues.every(iss => !!selectedOperations[`trim_whitespace_${iss.column}`])}
                    onChange={(e) => {
                      whitespaceIssues.forEach(iss => {
                        handleOperationChange(iss.column, 'trim_whitespace', e.target.checked);
                      });
                    }}
                    className="w-4 h-4 rounded text-[var(--accent)]"
                  />
                  Trim spaces
                </label>
              </div>
            )}
          </div>

          {/* Interactive Preview Comparison if available */}
          {previewData && (
            <div className="pt-4 border-t border-[var(--glass-border)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                  Preview of Preprocessed Data
                </span>
                <span className="text-[11px] text-[var(--orange)] font-semibold flex items-center gap-1">
                  <AlertTriangle size={13} /> Preview only — not yet saved
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                  <span className="text-[10px] text-text-muted uppercase block">Rows Before</span>
                  <strong className="text-text font-mono text-sm">{previewData.rows_before.toLocaleString()}</strong>
                </div>
                <div className="p-3 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                  <span className="text-[10px] text-text-muted uppercase block">Rows After</span>
                  <strong className="text-[var(--green)] font-mono text-sm">{previewData.rows_after.toLocaleString()}</strong>
                </div>
                <div className="p-3 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                  <span className="text-[10px] text-text-muted uppercase block">Duplicates Removed</span>
                  <strong className="text-text font-mono text-sm">{(previewData.duplicates_before - previewData.duplicates_after).toLocaleString()}</strong>
                </div>
                <div className="p-3 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)]">
                  <span className="text-[10px] text-text-muted uppercase block">Usable Columns</span>
                  <strong className="text-text font-mono text-sm">{previewData.columns_after.length}</strong>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* SECTION D — PREPROCESSED CONFIRMATION (WHEN COMPLETED)                    */}
      {/* ========================================================================= */}
      {processedDataset && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-4 border border-[rgba(52,211,153,0.3)] bg-[rgba(52,211,153,0.04)]">
          <div className="flex items-center gap-3">
            <CheckCircle2 size={24} className="text-[var(--green)]" />
            <div>
              <h3 className="text-lg font-bold text-text m-0">Your dataset is ready for model analysis</h3>
              <p className="text-xs text-text-muted m-0 mt-0.5">
                Saved prepared file: <code className="text-text font-mono">{processedDataset.filename}</code>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-[10px] text-text-muted uppercase block">Prepared Rows</span>
              <strong className="text-text font-mono text-sm">{processedDataset.num_rows.toLocaleString()}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-[10px] text-text-muted uppercase block">Active Columns</span>
              <strong className="text-text font-mono text-sm">{processedDataset.num_columns}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-[10px] text-text-muted uppercase block">Operations Applied</span>
              <strong className="text-[var(--green)] font-mono text-sm">{processedDataset.operations_applied.length}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-[10px] text-text-muted uppercase block">Status</span>
              <strong className="text-[var(--green)] font-mono text-sm">Verified Clean</strong>
            </div>
          </div>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* SECTION E — TECHNICAL DETAILS (COLLAPSED BY DEFAULT)                      */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Preprocessing Pipeline Architecture"
          subtitle="Operation definitions, execution plan JSON, and raw data issues"
        >
          <div className="space-y-4 text-xs font-mono">
            <div className="p-3 bg-[var(--tile-bg)] rounded-lg">
              <span className="text-[var(--indigo)] font-bold font-sans">Pipeline Architecture:</span>
              <div className="text-text-muted mt-1 font-sans">
                Raw Input &rarr; Column Profiling &rarr; Imputation (Median/Mode) &rarr; Identifier Pruning &rarr; Clean Feature Matrix &rarr; Model Training
              </div>
            </div>

            <div>
              <span className="text-text-muted font-sans font-bold">Active Operation Plan:</span>
              <pre className="mt-1 p-3 bg-[var(--tile-bg)] rounded-lg overflow-x-auto text-text text-[11px]">
                {JSON.stringify(Object.values(selectedOperations), null, 2)}
              </pre>
            </div>

            {processedDataset && processedDataset.operations_applied && (
              <div>
                <span className="text-text-muted font-sans font-bold">Applied Operations:</span>
                <pre className="mt-1 p-3 bg-[var(--tile-bg)] rounded-lg overflow-x-auto text-text text-[11px]">
                  {JSON.stringify(processedDataset.operations_applied, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </TechnicalDetails>
      </motion.div>

      {/* ========================================================================= */}
      {/* SECTION F — ONE CLEAR NEXT ACTION                                         */}
      {/* ========================================================================= */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Next Action
          </span>
          <h3 className="text-lg font-bold text-text">
            CONTINUE TO FAIRNESS AUDIT
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            Check whether historical selection decisions treat different candidate groups fairly when comparing candidates with similar qualifications.
          </p>
        </div>

        <button
          onClick={() => navigate('/fairness-config')}
          className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md whitespace-nowrap"
        >
          CONTINUE TO FAIRNESS AUDIT →
        </button>
      </motion.div>
    </motion.div>
  );
};

export default Preprocessing;
