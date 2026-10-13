import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import { motion } from 'framer-motion';
import { Database, FileText, ArrowRight, List, Grid } from 'lucide-react';
import {
  WhatIsThisCard,
  FindingCard,
  WhyItMattersCard,
  BottomLineCard,
  TechnicalDetails
} from '../components/explanations';
import { getFriendlyDataType, getDatasetOverviewInterpretation } from '../utils/interpretation';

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

const DatasetOverview = () => {
  const { auditState } = useContext(AuditContext);
  const { dataset, quality } = auditState;
  const navigate = useNavigate();

  if (!dataset) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 shadow-[0_0_20px_rgba(88,86,214,0.3)] text-[var(--indigo)]">
          <Database size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">No Dataset Found</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-6 max-w-[420px] mx-auto leading-relaxed">Please upload a dataset to begin the analysis.</motion.p>
        <motion.div variants={itemVariants}>
          <Link to="/upload" className="btn btn-primary">Go to Upload</Link>
        </motion.div>
      </motion.div>
    );
  }

  const interp = getDatasetOverviewInterpretation(dataset, quality);

  return (
    <motion.div 
      initial="hidden" 
      animate="visible" 
      exit="exit" 
      variants={containerVariants} 
      className="space-y-8 max-w-5xl mx-auto pb-16"
    >
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Database size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)]">
                Phase 1 — Discovery
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Dataset Overview</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
              Source file: <strong className="text-text font-mono">{dataset.filename}</strong>
            </p>
          </div>
        </div>
        <div className="flex gap-4 w-full sm:w-auto">
          <button onClick={() => navigate('/upload')} className="btn btn-tonal flex-1 sm:flex-none">Change File</button>
          <button onClick={() => navigate('/data-health')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
            Proceed to Data Health <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>

      {/* Layer 1: What is this? & Why does it matter? */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <WhatIsThisCard
          title="What is this?"
          badge="Orientation"
          description={interp?.what_is_this}
        />
        <WhyItMattersCard
          title="Why does it matter?"
          text={interp?.why_it_matters}
        />
      </motion.div>

      {/* Layer 2: What did we find? (Dataset at a Glance) */}
      <motion.div variants={itemVariants}>
        <FindingCard
          title="What did we find? — Dataset at a Glance"
          headline={interp?.headline}
          summary={interp?.summary}
          badge="Verified"
          status="pass"
        >
          {interp?.preparation_note && (
            <div className="mt-3 p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs sm:text-sm text-text-muted leading-relaxed">
              <strong className="text-text font-semibold">Preparation note: </strong>
              {interp.preparation_note}
            </div>
          )}
        </FindingCard>
      </motion.div>

      {/* Glass Stat Cards Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(94,92,230,0.15)] text-[var(--indigo)] flex items-center justify-center shrink-0">
            <List size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Total Records (Rows)</span>
            <span className="text-3xl sm:text-4xl font-bold text-text tracking-tight">{dataset.num_rows.toLocaleString()}</span>
            <span className="text-xs text-text-muted mt-1">Individual observations in file</span>
          </div>
        </div>
        
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(10,132,255,0.15)] text-[var(--blue)] flex items-center justify-center shrink-0">
            <Grid size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Total Columns (Features)</span>
            <span className="text-3xl sm:text-4xl font-bold text-text tracking-tight">{dataset.num_columns}</span>
            <span className="text-xs text-text-muted mt-1">Numerical, categorical, or identifier fields</span>
          </div>
        </div>
      </motion.div>

      {/* Column Data Types Table with Human Meanings */}
      <motion.div variants={itemVariants} className="glass rounded-[20px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--glass-border)] flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-lg font-bold text-text">Column Data Types & Meanings</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Human-friendly classifications identifying numbers, categories, and potential identifiers.
            </p>
          </div>
          <span className="badge badge-neutral text-xs">{Object.keys(dataset.data_types || {}).length} Columns</span>
        </div>
        <div className="max-h-[460px] overflow-y-auto">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10">
              <tr>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider">Column</th>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider">Type</th>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider">Meaning</th>
                <th className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Technical Dtype</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--glass-border)]">
              {Object.entries(dataset.data_types).map(([col, type]) => {
                const friendly = getFriendlyDataType(type, col);
                return (
                  <tr key={col} className="hover:bg-[var(--hover-tonal)] transition-colors group">
                    <td className="px-6 py-[14px] font-semibold text-text">{col}</td>
                    <td className="px-6 py-[14px]">
                      <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg" style={{ backgroundColor: `${friendly.badgeColor}20`, color: friendly.badgeColor }}>
                        {friendly.type}
                      </span>
                    </td>
                    <td className="px-6 py-[14px] text-xs sm:text-sm text-text-muted">
                      {friendly.meaning}
                    </td>
                    <td className="px-6 py-[14px] text-right">
                      <span className="bg-[rgba(128,128,128,0.1)] px-2.5 py-1 rounded-lg text-xs font-mono text-text-muted group-hover:text-text transition-colors">
                        {type}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Data Preview */}
      <motion.div variants={itemVariants} className="glass rounded-[20px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--glass-border)] flex justify-between items-center flex-wrap gap-2">
          <div>
            <h3 className="text-lg font-bold text-text">Dataset Preview</h3>
            <p className="text-xs text-text-muted mt-0.5">
              This is a sample of actual records in your dataset to verify columns and sample values.
            </p>
          </div>
          <span className="badge badge-neutral text-xs">First {dataset.preview.length} sample records</span>
        </div>
        <div className="max-h-[460px] overflow-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10">
              <tr>
                {dataset.columns.map((col) => (
                  <th key={col} className="px-6 py-3.5 text-xs font-semibold text-text-muted uppercase tracking-wider whitespace-nowrap">{col}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--glass-border)]">
              {dataset.preview.map((row, index) => (
                <tr key={index} className="hover:bg-[var(--hover-tonal)] transition-colors">
                  {dataset.columns.map((col) => (
                    <td key={col} className="px-6 py-[14px] whitespace-nowrap max-w-[200px] overflow-hidden text-ellipsis text-sm text-text-muted">
                      {row[col] !== null ? String(row[col]) : <span className="opacity-50 italic">N/A</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Layer 3: Bottom Line Card */}
      <motion.div variants={itemVariants}>
        <BottomLineCard
          title="Bottom Line"
          headline="Dataset Ready for Quality Audit"
          text={interp?.bottom_line}
          status="pass"
          actionButton={
            <button 
              onClick={() => navigate('/data-health')}
              className="btn btn-primary px-6 h-[46px] flex items-center gap-2 whitespace-nowrap"
            >
              Examine Data Health <ArrowRight size={16} />
            </button>
          }
        />
      </motion.div>

      {/* Layer 4: Technical Details Progressive Disclosure */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Raw Metadata"
          subtitle="File path, internal schema mappings, and storage hashes"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted block mb-1">SAVED PATH:</span>
              <span className="text-text break-all">{dataset.saved_path || 'N/A'}</span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted block mb-1">ORIGINAL FILENAME:</span>
              <span className="text-text">{dataset.filename}</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs">
            <span className="text-text-muted block mb-2 font-mono">RAW DATA TYPE MAP:</span>
            <pre className="text-text font-mono text-[11px] overflow-x-auto p-2 rounded bg-[rgba(0,0,0,0.1)]">
              {JSON.stringify(dataset.data_types, null, 2)}
            </pre>
          </div>
        </TechnicalDetails>
      </motion.div>
    </motion.div>
  );
};

export default DatasetOverview;
