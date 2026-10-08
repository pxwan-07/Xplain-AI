import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import { motion } from 'framer-motion';
import { Database, FileText, ArrowRight, List, Grid, Trash2 } from 'lucide-react';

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
  const { dataset } = auditState;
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

  return (
    <motion.div 
      initial="hidden" 
      animate="visible" 
      exit="exit" 
      variants={containerVariants} 
      className="space-y-8"
    >
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Database size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Dataset Overview</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-2">Filename: {dataset.filename}</p>
          </div>
        </div>
        <div className="flex gap-4 w-full sm:w-auto">
          <button onClick={() => navigate('/upload')} className="btn btn-tonal flex-1 sm:flex-none">Change File</button>
          <button onClick={() => navigate('/data-health')} className="btn btn-primary flex-1 sm:flex-none">
            Data Health <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>

      {/* Glass Stat Cards Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(94,92,230,0.15)] text-[var(--indigo)] flex items-center justify-center shrink-0">
            <List size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Total Rows</span>
            <span className="text-4xl font-bold text-text tracking-tight">{dataset.num_rows.toLocaleString()}</span>
          </div>
        </div>
        
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(10,132,255,0.15)] text-[var(--blue)] flex items-center justify-center shrink-0">
            <Grid size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Total Columns</span>
            <span className="text-4xl font-bold text-text tracking-tight">{dataset.num_columns}</span>
          </div>
        </div>
      </motion.div>

      <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Data Types */}
        <div className="glass rounded-[16px] overflow-hidden lg:col-span-1">
          <div className="px-6 py-5 border-b border-[var(--glass-border)]">
            <h3 className="text-lg font-bold">Data Types</h3>
          </div>
          <div className="max-h-[500px] overflow-y-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10">
                <tr>
                  <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Column</th>
                  <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {Object.entries(dataset.data_types).map(([col, type]) => (
                  <tr key={col} className="hover:bg-[var(--hover-tonal)] transition-colors group">
                    <td className="px-6 py-[14px] font-medium">{col}</td>
                    <td className="px-6 py-[14px] text-right">
                      <span className="bg-[rgba(128,128,128,0.1)] px-2.5 py-1 rounded-md text-[13px] font-mono text-text-muted group-hover:text-text transition-colors">{type}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Data Preview */}
        <div className="glass rounded-[16px] overflow-hidden lg:col-span-2">
          <div className="px-6 py-5 border-b border-[var(--glass-border)] flex justify-between items-center">
            <h3 className="text-lg font-bold">Data Preview</h3>
            <span className="badge badge-neutral">First {dataset.preview.length} rows</span>
          </div>
          <div className="max-h-[500px] overflow-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10 shadow-sm">
                <tr>
                  {dataset.columns.map((col) => (
                    <th key={col} className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider whitespace-nowrap">{col}</th>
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
        </div>
      </motion.div>
    </motion.div>
  );
};

export default DatasetOverview;
