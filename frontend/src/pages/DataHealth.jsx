import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Activity, ArrowRight, ShieldCheck, AlertTriangle, Layers, Sparkles, Sliders } from 'lucide-react';
import {
  WhatIsThisCard,
  FindingCard,
  WhyItMattersCard,
  BottomLineCard,
  TechnicalDetails,
  StatusBadge
} from '../components/explanations';
import {
  getDataHealthInterpretation,
  interpretCategoricalColumn,
  interpretNumericalColumn
} from '../utils/interpretation';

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
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 shadow-[0_0_20px_rgba(88,86,214,0.3)] text-[var(--indigo)]">
          <Activity size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">No Dataset Found</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-6 max-w-[420px] mx-auto leading-relaxed">Please upload a dataset to view its health analysis.</motion.p>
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
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-2">Analyzing Dataset Health...</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Checking for missing values, duplicates, and column variation.</motion.p>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--red)]">
          <AlertTriangle size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-xl font-bold mb-4">Analysis Error</motion.h2>
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6">
          {error}
        </motion.div>
        <motion.div variants={itemVariants}>
          <button onClick={fetchHealthData} className="btn btn-primary">Try Again</button>
        </motion.div>
      </motion.div>
    );
  }

  if (!quality) return null;

  const { summary, issues, column_profiles, missing_analysis, numerical_analysis, categorical_analysis, constant_columns, low_variation_columns } = quality;
  const isHealthy = summary.status === 'Healthy';
  const totalRows = dataset.num_rows || dataset.rows || 1;
  const interp = getDataHealthInterpretation(quality, totalRows);

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-5xl mx-auto pb-16">
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Activity size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)]">
                Phase 2 — Quality
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Data Health & Quality</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
              Comprehensive inspection of data cleanliness, missing patterns, and column distributions.
            </p>
          </div>
        </div>
        <div className="flex gap-4 w-full sm:w-auto">
          <button onClick={() => navigate('/preprocessing')} className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2">
            Proceed to Preprocessing <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>

      {/* Layer 1: What is this? & Why does it matter? */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <WhatIsThisCard
          title="What is this?"
          badge="Audit Phase"
          description={interp?.what_is_this}
        />
        <WhyItMattersCard
          title="Why does it matter?"
          text={interp?.why_it_matters}
          recommendation="Machine learning models do not repair missing or malformed data on their own. The preprocessing pipeline prepares the data."
        />
      </motion.div>

      {/* Layer 2: What did we find? (Finding Card) */}
      <motion.div variants={itemVariants}>
        <FindingCard
          title="What did we find?"
          headline={interp?.headline}
          summary={interp?.summary}
          status={interp?.status}
          badge={summary.status}
        />
      </motion.div>

      {/* Summary Stat Grid */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${isHealthy ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]' : 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]'}`}>
            <ShieldCheck size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Health Status</span>
            <span className={`text-2xl sm:text-3xl font-bold tracking-tight ${isHealthy ? 'text-[var(--green)]' : 'text-[var(--orange)]'}`}>{summary.status}</span>
            <span className="text-xs text-text-muted mt-1">{isHealthy ? 'Ready for pipeline' : 'Requires preparation'}</span>
          </div>
        </div>
        
        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${summary.missing_cells > 0 ? 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]' : 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]'}`}>
            <AlertTriangle size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Missing Cells</span>
            <span className={`text-2xl sm:text-3xl font-bold tracking-tight ${summary.missing_cells > 0 ? 'text-[var(--orange)]' : 'text-[var(--text)]'}`}>
              {summary.missing_cells.toLocaleString()}
            </span>
            <span className="text-xs text-text-muted mt-1">{summary.missing_percentage.toFixed(2)}% of dataset cells</span>
          </div>
        </div>

        <div className="glass p-6 flex items-center gap-5 hover:bg-[var(--glass-bg-strong)] transition-colors">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${summary.duplicate_rows > 0 ? 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)]' : 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]'}`}>
            <Layers size={28} />
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-xs font-semibold uppercase tracking-wider mb-1">Duplicate Rows</span>
            <span className={`text-2xl sm:text-3xl font-bold tracking-tight ${summary.duplicate_rows > 0 ? 'text-[var(--orange)]' : 'text-[var(--text)]'}`}>
              {summary.duplicate_rows.toLocaleString()}
            </span>
            <span className="text-xs text-text-muted mt-1">{summary.duplicate_percentage.toFixed(2)}% duplicate rate</span>
          </div>
        </div>
      </motion.div>

      {/* Detected Issues */}
      {issues.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[20px] overflow-hidden">
          <div className="px-6 py-5 border-b border-[var(--glass-border)] flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-text">Cataloged Issues & Warnings</h3>
              <p className="text-xs text-text-muted mt-0.5">Specific anomalies detected by the quality scan.</p>
            </div>
            <span className="badge badge-active text-xs">{issues.length} Issues</span>
          </div>
          <div className="p-6 flex flex-col gap-3">
            {issues.map((iss, idx) => (
              <div key={idx} className={`glass-strong p-4 rounded-xl flex items-start gap-4 border-l-4 ${iss.severity === 'warning' ? 'border-[var(--orange)] bg-[rgba(255,159,10,0.04)]' : 'border-[var(--indigo)] bg-[rgba(88,86,214,0.04)]'}`}>
                <div className={`mt-0.5 ${iss.severity === 'warning' ? 'text-[var(--orange)]' : 'text-[var(--indigo)]'}`}>
                  {iss.severity === 'warning' ? <AlertTriangle size={18} /> : <ShieldCheck size={18} />}
                </div>
                <div>
                  <div className="font-semibold text-text text-sm mb-0.5">
                    {iss.column ? <strong className="text-text font-mono mr-1.5">{iss.column}</strong> : null}
                    <span className="text-text-muted">• {iss.type}</span>
                  </div>
                  <div className="text-text-muted text-xs sm:text-sm leading-relaxed">{iss.message}</div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Categorical Analysis — Overhauled with Human Explanations & Identifier Detection */}
      {categorical_analysis.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[20px] overflow-hidden p-6 sm:p-7 space-y-5">
          <div className="border-b border-[var(--glass-border)] pb-4">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)]">
                Categorical Analysis
              </span>
            </div>
            <h3 className="text-xl font-bold text-text mt-1">Categorical Columns & Group Distributions</h3>
            <p className="text-sm text-text-muted mt-1 leading-relaxed max-w-3xl">
              Categorical columns contain labels or groups rather than continuous numbers (e.g. Department, Gender, Region). 
              Xplain inspects each category count and flags identifier-like columns that should not be used as fairness groups.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {categorical_analysis.map((cat, idx) => {
              const interpretation = interpretCategoricalColumn(cat, totalRows);
              return (
                <div key={idx} className={`glass-strong p-5 rounded-xl border flex flex-col justify-between transition-all ${interpretation.isIdentifier ? 'border-[rgba(255,159,10,0.35)] bg-[rgba(255,159,10,0.03)]' : 'border-[var(--glass-border)] hover:border-[var(--indigo)]'}`}>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h4 className="font-bold text-text text-base m-0 font-mono truncate">{cat.column}</h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0" style={{ borderColor: `${interpretation.badgeColor}40`, color: interpretation.badgeColor }}>
                        {interpretation.badge}
                      </span>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div>
                        <strong className="text-text block font-semibold mb-0.5">What this column contains:</strong>
                        <p className="text-text-muted m-0 leading-relaxed">{interpretation.whatContains}</p>
                      </div>
                      <div>
                        <strong className="text-text block font-semibold mb-0.5">What this may mean:</strong>
                        <p className="text-text-muted m-0 leading-relaxed">{interpretation.whatMeans}</p>
                      </div>
                      <div>
                        <strong className="text-text block font-semibold mb-0.5">Model impact:</strong>
                        <p className="text-text-muted m-0 leading-relaxed">{interpretation.modelImpact}</p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 mt-4 border-t border-[var(--glass-border)] space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-text-muted">Most frequent value:</span>
                      <strong className="text-text font-mono truncate max-w-[120px]">{cat.most_frequent}</strong>
                    </div>
                    <div className="w-full bg-[var(--glass-border)] rounded-full h-1.5 overflow-hidden">
                      <div className="bg-[var(--indigo)] h-1.5 rounded-full" style={{ width: `${Math.min(cat.most_frequent_percentage, 100)}%` }} />
                    </div>
                    <div className="flex justify-between items-center text-[11px] text-text-muted">
                      <span>Share of records:</span>
                      <span className="font-bold text-text">{cat.most_frequent_percentage.toFixed(1)}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Numerical Analysis — Overhauled with Human Explanations */}
      {numerical_analysis.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[20px] overflow-hidden p-6 sm:p-7 space-y-5">
          <div className="border-b border-[var(--glass-border)] pb-4">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(10,132,255,0.12)] text-[var(--blue)]">
                Numerical Analysis
              </span>
            </div>
            <h3 className="text-xl font-bold text-text mt-1">Numerical Column Variations & Spreads</h3>
            <p className="text-sm text-text-muted mt-1 leading-relaxed max-w-3xl">
              Numerical analysis helps us understand the spread and center of continuous columns. Large differences between median and average suggest outliers or skewness.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {numerical_analysis.map((col, idx) => {
              const numInterp = interpretNumericalColumn(col);
              return (
                <div key={idx} className="glass-strong p-5 rounded-xl border border-[var(--glass-border)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-text font-mono text-base m-0">{col.column}</h4>
                    {col.potential_outlier_count > 0 && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border border-[rgba(255,159,10,0.3)]">
                        {col.potential_outlier_count} Outliers
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-text leading-relaxed font-medium m-0">
                    {numInterp.summary}
                  </p>
                  <p className="text-xs text-text-muted leading-relaxed m-0">
                    {numInterp.skewNote}
                  </p>

                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[var(--glass-border)] text-center text-xs">
                    <div className="p-1.5 rounded bg-[var(--tile-bg)]">
                      <span className="text-[10px] text-text-muted uppercase block">Min</span>
                      <strong className="text-text font-mono">{col.min !== null ? col.min.toFixed(1) : 'N/A'}</strong>
                    </div>
                    <div className="p-1.5 rounded bg-[var(--tile-bg)]">
                      <span className="text-[10px] text-text-muted uppercase block">Median</span>
                      <strong className="text-text font-mono">{col.median !== null ? col.median.toFixed(1) : 'N/A'}</strong>
                    </div>
                    <div className="p-1.5 rounded bg-[var(--tile-bg)]">
                      <span className="text-[10px] text-text-muted uppercase block">Average</span>
                      <strong className="text-text font-mono">{col.mean !== null ? col.mean.toFixed(1) : 'N/A'}</strong>
                    </div>
                    <div className="p-1.5 rounded bg-[var(--tile-bg)]">
                      <span className="text-[10px] text-text-muted uppercase block">Max</span>
                      <strong className="text-text font-mono">{col.max !== null ? col.max.toFixed(1) : 'N/A'}</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Layer 3: Bottom Line Card */}
      <motion.div variants={itemVariants}>
        <BottomLineCard
          title="Bottom Line"
          headline={isHealthy ? "Data Ready for Preprocessing" : "Preprocessing Recommended"}
          text={interp?.bottom_line}
          status={interp?.status}
          actionButton={
            <button 
              onClick={() => navigate('/preprocessing')}
              className="btn btn-primary px-6 h-[46px] flex items-center gap-2 whitespace-nowrap"
            >
              Prepare in Preprocessing <ArrowRight size={16} />
            </button>
          }
        />
      </motion.div>

      {/* Layer 4: Technical Details Progressive Disclosure */}
      <motion.div variants={itemVariants}>
        <TechnicalDetails
          title="Technical Details — Column Profiles & Distributions"
          subtitle="Full numerical metrics, outlier detection counts, and missing value charts"
        >
          {/* Missing Value Analysis Chart */}
          {missing_analysis.length > 0 && missing_analysis.some(m => m.missing_count > 0) && (
            <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-4">Missing Cell Percentages by Column</h4>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={missing_analysis.filter(m => m.missing_count > 0)} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
                    <XAxis dataKey="column" axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 11}} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 11}} />
                    <Tooltip cursor={{ fill: 'var(--hover-tonal)' }} contentStyle={{ borderRadius: '12px', border: '1px solid var(--border-glass)', background: 'var(--surface-glass)', backdropFilter: 'var(--blur-md)' }} />
                    <Bar dataKey="missing_percentage" fill="var(--indigo)" name="Missing %" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Column Profile Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[var(--glass-bg-strong)] text-text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold uppercase">Column</th>
                  <th className="px-4 py-2.5 font-semibold uppercase">Data Type</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Missing</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Missing %</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Unique</th>
                  <th className="px-4 py-2.5 font-semibold uppercase text-right">Unique %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {column_profiles.map((col, idx) => {
                  const mData = missing_analysis.find(m => m.column === col.column);
                  return (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                      <td className="px-4 py-2 font-mono font-medium text-text">{col.column}</td>
                      <td className="px-4 py-2 font-mono text-text-muted">{col.data_type}</td>
                      <td className="px-4 py-2 text-right font-mono">{col.missing_count}</td>
                      <td className="px-4 py-2 text-right font-mono">{mData ? mData.missing_percentage.toFixed(2) : 0}%</td>
                      <td className="px-4 py-2 text-right font-mono">{col.unique_count}</td>
                      <td className="px-4 py-2 text-right font-mono">{col.unique_percentage.toFixed(2)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TechnicalDetails>
      </motion.div>
    </motion.div>
  );
};

export default DataHealth;
