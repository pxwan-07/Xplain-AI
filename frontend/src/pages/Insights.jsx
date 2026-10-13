import React, { useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, Lightbulb, AlertCircle, AlertTriangle, Info, ListFilter, ShieldAlert, Sparkles, FolderOpen, ArrowRight, RefreshCw } from 'lucide-react';
import {
  WhatIsThisCard,
  FindingCard,
  WhyItMattersCard,
  BottomLineCard,
  TechnicalDetails
} from '../components/explanations';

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

const Insights = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [insightsData, setInsightsData] = useState(auditState?.insights || null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');

  const fetchInsights = async (force = false) => {
    // Check if we have any results at all
    const hasAnyResults =
      auditState.quality ||
      auditState.fairnessResults ||
      auditState.modelResults ||
      (auditState.shapResults && auditState.shapResults.available) ||
      (auditState.limeResults && auditState.limeResults.available);

    if (!hasAnyResults) {
      setInsightsData(null);
      return;
    }

    if (!force && auditState?.insights) {
      setInsightsData(auditState.insights);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // Send the entire audit state (or relevant parts)
      const response = await api.post('/insights/generate', auditState);
      if (response.data.status === 'success') {
        const generated = response.data.data;
        setInsightsData(generated);
        if (setAuditState) {
          setAuditState(prev => ({
            ...prev,
            insights: generated
          }));
        }
      } else {
        setError(response.data.message || 'Failed to generate insights');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server error while generating insights.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (auditState?.insights) {
      setInsightsData(auditState.insights);
    } else {
      fetchInsights(false);
    }
  }, [
    auditState.quality,
    auditState.fairnessResults,
    auditState.modelResults,
    auditState.shapResults,
    auditState.limeResults
  ]);

  if (!insightsData && !loading && !error) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--text-muted)]">
          <FolderOpen size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-2xl font-bold mb-4">No audit evidence is available yet</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-8 max-w-[420px] leading-relaxed">
          Complete dataset analysis, fairness evaluation, model evaluation, or explainability analysis to generate insights.
          The Insights Engine requires evidence from other phases to provide interpretations.
        </motion.p>
        <motion.div variants={itemVariants} className="flex flex-wrap gap-4 justify-center">
          <button onClick={() => navigate('/data-health')} className="btn btn-tonal px-6">
            Run Data Health Audit
          </button>
          <button onClick={() => navigate('/report')} className="btn btn-primary px-6 flex items-center gap-2">
            Continue to Report <ArrowRight size={16} />
          </button>
        </motion.div>
      </motion.div>
    );
  }

  // Filtering
  const allInsights = insightsData?.insights || [];
  const filteredInsights = allInsights.filter(insight => {
    const catMatch = categoryFilter === 'All' || insight.category.includes(categoryFilter);
    const sevMatch = severityFilter === 'All' || insight.severity === severityFilter.toLowerCase();
    return catMatch && sevMatch;
  });

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-32 max-w-[1000px] mx-auto">
      
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass p-8 md:p-10 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <Sparkles size={24} />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)]">
                  Phase 7 — Synthesis
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">What Xplain Found</h1>
              <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
                Clear, factual synthesis of empirical findings across Data Health, Historical Bias, Model Accuracy, and Explainability.
              </p>
            </div>
          </div>
          <button
            onClick={() => fetchInsights(true)}
            disabled={loading}
            className="btn btn-tonal h-[42px] px-5 text-sm font-semibold flex items-center gap-2 self-start sm:self-auto shrink-0"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Re-synthesize
          </button>
        </div>
      </motion.div>

      {/* Layer 1: What is this? & Why does it matter? */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <WhatIsThisCard
          title="What is this?"
          badge="Executive Summary"
          description="Key Findings aggregates factual signals from Data Health, Fairness & Bias Audits, Model Performance, and Feature Explainability (SHAP & LIME) into unified, prioritized observations."
        />
        <WhyItMattersCard
          title="Why does it matter?"
          text="Rather than forcing stakeholders to parse 10 separate metric tables, Key Findings translates multi-phase evidence into clear, actionable recommendations."
          recommendation="Insights serve as decision-support findings for human review and governance, not proof of causation."
        />
      </motion.div>

      <AnimatePresence>
      {loading && (
        <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
          <div className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--accent)]">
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
          </div>
          <h2 className="text-xl font-bold mb-2">Synthesizing Evidence...</h2>
          <p className="text-text-muted max-w-[420px] mx-auto leading-relaxed">Generating AI insights from audit data.</p>
        </motion.div>
      )}
      </AnimatePresence>

      {error && (
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6 flex items-center gap-3">
          <AlertCircle size={20} />
          {error}
        </motion.div>
      )}

      {insightsData && !loading && !error && (
        <>
          {/* Summary Cards */}
          <motion.div variants={itemVariants} className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="glass p-6 flex flex-col items-center justify-center text-center rounded-[20px]">
              <span className="text-4xl font-bold text-text leading-none">{insightsData.counts.total}</span>
              <span className="text-text-muted text-[11px] font-bold uppercase tracking-wider mt-3">Total Findings</span>
            </div>
            <div className="glass p-6 flex flex-col items-center justify-center text-center rounded-[20px] bg-[rgba(255,69,58,0.05)] border border-[rgba(255,69,58,0.2)]">
              <span className="text-4xl font-bold text-[var(--red)] leading-none">{insightsData.counts.high}</span>
              <span className="text-text-muted text-[11px] font-bold uppercase tracking-wider mt-3">High Priority</span>
            </div>
            <div className="glass p-6 flex flex-col items-center justify-center text-center rounded-[20px] bg-[rgba(255,159,10,0.05)] border border-[rgba(255,159,10,0.2)]">
              <span className="text-4xl font-bold text-[var(--orange)] leading-none">{insightsData.counts.review}</span>
              <span className="text-text-muted text-[11px] font-bold uppercase tracking-wider mt-3">Review Required</span>
            </div>
            <div className="glass p-6 flex flex-col items-center justify-center text-center rounded-[20px] bg-[rgba(10,132,255,0.05)] border border-[rgba(10,132,255,0.2)]">
              <span className="text-4xl font-bold text-[var(--blue)] leading-none">{insightsData.counts.info}</span>
              <span className="text-text-muted text-[11px] font-bold uppercase tracking-wider mt-3">Informational</span>
            </div>
          </motion.div>

          <motion.div variants={itemVariants} className="glass py-4 px-6 rounded-[16px] text-text-muted flex flex-wrap items-center gap-3">
            <FileText size={18} className="text-text" />
            <strong className="text-text">Evidence Sources Available:</strong>
            <span className="font-mono text-sm">{insightsData.sources_available.length === 0 ? "None" : insightsData.sources_available.join(', ')}</span>
          </motion.div>

          {/* Filters */}
          <motion.div variants={itemVariants} className="glass rounded-[24px] p-6 flex flex-col sm:flex-row gap-6">
            <div className="flex-1 flex flex-col gap-2">
              <label className="text-xs font-bold text-text uppercase tracking-wider flex items-center gap-2">
                <ListFilter size={14} className="text-[var(--indigo)]" /> Category Filter
              </label>
              <select
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl px-4 py-3 focus:outline-none focus:border-[var(--indigo)] transition-colors w-full appearance-none"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="All" className="bg-[var(--glass-bg-strong)] text-text">All Categories</option>
                <option value="Data Quality" className="bg-[var(--glass-bg-strong)] text-text">Data Quality</option>
                <option value="Fairness" className="bg-[var(--glass-bg-strong)] text-text">Fairness</option>
                <option value="Performance" className="bg-[var(--glass-bg-strong)] text-text">Performance</option>
                <option value="Explainability" className="bg-[var(--glass-bg-strong)] text-text">Explainability</option>
              </select>
            </div>
            <div className="flex-1 flex flex-col gap-2">
              <label className="text-xs font-bold text-text uppercase tracking-wider flex items-center gap-2">
                <ShieldAlert size={14} className="text-[var(--indigo)]" /> Severity Filter
              </label>
              <select
                className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl px-4 py-3 focus:outline-none focus:border-[var(--indigo)] transition-colors w-full appearance-none"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
              >
                <option value="All" className="bg-[var(--glass-bg-strong)] text-text">All Severities</option>
                <option value="High" className="bg-[var(--glass-bg-strong)] text-text">High</option>
                <option value="Review" className="bg-[var(--glass-bg-strong)] text-text">Review</option>
                <option value="Info" className="bg-[var(--glass-bg-strong)] text-text">Info</option>
              </select>
            </div>
          </motion.div>

          {/* Insights List */}
          <motion.div variants={itemVariants} className="flex flex-col gap-6">
            <AnimatePresence>
              {filteredInsights.length === 0 ? (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="glass rounded-[24px] p-12 text-center text-text-muted">
                  No findings match the selected filters.
                </motion.div>
              ) : (
                filteredInsights.map((insight, index) => (
                  <motion.div key={insight.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }} className="glass rounded-[24px] overflow-hidden flex flex-col border border-[var(--glass-border)]">
                    <div className={`px-6 py-4 flex justify-between items-center ${insight.severity === 'high' ? 'bg-[rgba(255,69,58,0.15)] border-b border-[rgba(255,69,58,0.2)] text-[var(--red)]' : insight.severity === 'review' ? 'bg-[rgba(255,159,10,0.15)] border-b border-[rgba(255,159,10,0.2)] text-[var(--orange)]' : 'bg-[rgba(10,132,255,0.15)] border-b border-[rgba(10,132,255,0.2)] text-[var(--blue)]'}`}>
                      <div className="flex items-center gap-3">
                        {insight.severity === 'high' ? <AlertTriangle size={20} /> : insight.severity === 'review' ? <AlertCircle size={20} /> : <Info size={20} />}
                        <span className="font-bold text-xs uppercase tracking-widest">{insight.severity}</span>
                      </div>
                      <span className="text-[10px] font-bold px-3 py-1 bg-[rgba(0,0,0,0.2)] rounded-full uppercase tracking-wider text-text">
                        {insight.category}
                      </span>
                    </div>

                    <div className="p-6 md:p-8">
                      <h3 className="text-xl font-bold mb-3">{insight.title}</h3>
                      <p className="text-text-muted mb-8 leading-relaxed">{insight.description}</p>

                      <div className="mb-8">
                        <h4 className="text-text-muted text-xs font-bold uppercase tracking-wider mb-4 flex items-center gap-2">
                          <FileText size={14} /> Why was this flagged? (Evidence)
                        </h4>
                        <ul className="list-none p-0 m-0 flex flex-col gap-2">
                          {insight.evidence.map((ev, i) => (
                            <li key={i} className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-xl px-4 py-3 flex items-center gap-3">
                               <div className="w-2 h-2 rounded-full bg-[var(--indigo)]" />
                               <div>
                                 <span className="font-semibold text-text mr-2">{ev.source}:</span>
                                 <span className="font-mono text-sm text-text-muted">{ev.metric} = {typeof ev.value === 'number' ? ev.value.toFixed(4) : String(ev.value)}</span>
                               </div>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="glass-strong p-6 rounded-xl border border-[rgba(10,132,255,0.3)] bg-[rgba(10,132,255,0.05)] relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-1 h-full bg-[var(--blue)]" />
                        <h4 className="text-[var(--blue)] text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2">
                          <Lightbulb size={14} /> Recommendation
                        </h4>
                        <p className="m-0 text-text leading-relaxed font-medium">{insight.recommendation}</p>
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </motion.div>

          {/* Layer 3: Bottom Line Card */}
          <motion.div variants={itemVariants} className="mt-8">
            <BottomLineCard
              title="Bottom Line"
              headline={`${insightsData.counts.total} Findings Cataloged Across Audit Pipeline`}
              text={`Audits across available modules (${insightsData.sources_available.join(', ') || 'quality, fairness, model'}) produced ${insightsData.counts.high} high-priority, ${insightsData.counts.review} review-level, and ${insightsData.counts.info} informational findings ready for final report generation.`}
              status={insightsData.counts.high > 0 ? "warning" : "pass"}
              actionButton={
                <button
                  onClick={() => navigate('/report')}
                  className="btn btn-primary px-6 h-[46px] flex items-center gap-2 whitespace-nowrap"
                >
                  Compile PDF Report <ArrowRight size={16} />
                </button>
              }
            />
          </motion.div>

          {/* Bottom Navigation CTA to Report */}
          <motion.div variants={itemVariants} className="glass p-6 md:p-8 rounded-[24px] flex flex-col sm:flex-row items-center justify-between gap-6 border border-[var(--glass-border)] mt-6">
            <div className="flex flex-col gap-1">
              <h4 className="text-xl font-bold text-text">Ready to Generate Final Audit Report?</h4>
              <p className="text-sm text-text-muted m-0">
                Proceed to compile your dataset health, fairness metrics, model performance, and explainability findings into a comprehensive PDF report.
              </p>
            </div>
            <button
              onClick={() => navigate('/report')}
              className="btn btn-primary h-[50px] px-8 text-base font-semibold flex items-center gap-2 whitespace-nowrap shadow-[0_8px_24px_rgba(88,86,214,0.35)] shrink-0"
            >
              Continue to Report <ArrowRight size={18} />
            </button>
          </motion.div>
        </>
      )}

    </motion.div>
  );
};

export default Insights;
