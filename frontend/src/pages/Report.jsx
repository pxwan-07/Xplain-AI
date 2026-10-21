import React, { useContext, useState, useEffect } from 'react';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText, FolderOpen, CheckCircle2, Download, RefreshCw,
  AlertCircle, ExternalLink, Sparkles
} from 'lucide-react';
import { formatFeatureName } from '../utils/interpretation';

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

const getVerdictBadgeClass = (verdict = '') => {
  const v = typeof verdict === 'object' && verdict !== null
    ? String(verdict.canonical_verdict || verdict.badge || verdict.key || '').toLowerCase()
    : String(verdict || '').toLowerCase();
  if (v.includes('potential')) {
    return 'bg-[rgba(245,158,11,0.18)] text-amber-400 border border-amber-500/40 shadow-sm';
  }
  if (v.includes('largely explained') || v.includes('explained')) {
    return 'bg-[rgba(20,184,166,0.18)] text-teal-300 border border-teal-500/40 shadow-sm';
  }
  if (v.includes('no clear')) {
    return 'bg-[rgba(52,211,153,0.18)] text-emerald-300 border border-emerald-500/40 shadow-sm';
  }
  if (v.includes('evidence')) {
    return 'bg-[rgba(148,163,184,0.18)] text-slate-300 border border-slate-500/40 shadow-sm';
  }
  return 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)] border border-[rgba(99,102,241,0.3)]';
};

const Report = () => {
  const { auditState, setAuditState, setReport } = useContext(AuditContext);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const hasAnyResults =
    auditState.dataset ||
    auditState.auditId ||
    auditState.quality ||
    auditState.fairnessResults ||
    auditState.modelResults ||
    (auditState.shapResults && auditState.shapResults.available) ||
    (auditState.limeResults && auditState.limeResults.available) ||
    auditState.insights;

  // Auto-fetch insights if evidence exists but insights were not generated yet
  useEffect(() => {
    const hasEvidence =
      auditState.quality ||
      auditState.fairnessResults ||
      auditState.modelResults ||
      (auditState.shapResults && auditState.shapResults.available) ||
      (auditState.limeResults && auditState.limeResults.available);

    if (hasEvidence && (!auditState.insights || !auditState.insights.executive_summary) && !insightsLoading) {
      setInsightsLoading(true);
      api.post('/insights/generate', auditState)
        .then(res => {
          if (res.data.status === 'success' && setAuditState) {
            setAuditState(prev => ({
              ...prev,
              insights: res.data.data
            }));
          }
        })
        .catch(() => {})
        .finally(() => {
          setInsightsLoading(false);
        });
    }
  }, [
    auditState.quality,
    auditState.fairnessResults,
    auditState.modelResults,
    auditState.shapResults,
    auditState.limeResults,
    auditState.insights
  ]);

  const handleGenerateReport = async () => {
    setLoading(true);
    setError(null);
    try {
      let payload = { ...auditState };
      if (!payload.insights || !payload.insights.executive_summary) {
        try {
          const insRes = await api.post('/insights/generate', auditState);
          if (insRes.data.status === 'success') {
            payload.insights = insRes.data.data;
            if (setAuditState) {
              setAuditState(prev => ({ ...prev, insights: insRes.data.data }));
            }
          }
        } catch (_) {}
      }

      const response = await api.post('/report/generate', payload);
      if (response.data.status === 'success') {
        const generatedReport = response.data.data;
        setReportData(generatedReport);
        if (setReport) {
          setReport({
            reportId: generatedReport.report_id,
            filename: generatedReport.filename,
            generatedAt: new Date().toISOString()
          });
        }
      } else {
        setError(response.data.message || 'Failed to generate report.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server error while generating report.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (openInline = false) => {
    const reportId = reportData?.report_id || auditState?.report?.reportId;
    if (!reportId) {
      setError('Please generate the report first before downloading.');
      return;
    }

    try {
      const auditId = auditState?.auditId;
      const response = await api.get(`/report/${reportId}/download`, {
        params: {
          ...(auditId ? { audit_id: auditId } : {}),
          ...(openInline ? { inline: '1' } : {})
        },
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);

      if (openInline) {
        window.open(url, '_blank');
        return;
      }

      let downloadFilename = `xplain_ai_audit_${auditId || reportId}.pdf`;
      const disposition = response.headers?.['content-disposition'];
      if (disposition && disposition.includes('filename=')) {
        const match = disposition.match(/filename=["']?([^"';]+)["']?/);
        if (match && match[1] && match[1].endsWith('.pdf')) {
          downloadFilename = match[1];
        }
      }

      const link = document.createElement('a');
      link.href = url;
      link.download = downloadFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError('Failed to download the report.');
    }
  };

  if (!hasAnyResults) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--text-muted)]">
          <FolderOpen size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-2xl font-bold mb-4">No Audit Data Available</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-8 max-w-[400px]">
          Complete dataset upload, fairness evaluation, or model evaluation before generating a report.
        </motion.p>
      </motion.div>
    );
  }

  const dataset = auditState.dataset || {};
  const quality = auditState.quality || {};
  const qSummary = quality.summary || {};
  const fairness = auditState.fairnessResults || {};
  const modelState = auditState.modelState || {};
  const hasModel = modelState.status in { baseline: 1, external: 1 };
  const modelPerf = auditState.modelResults || {};
  const metrics = modelPerf.metrics || modelState.data?.metrics?.metrics || {};
  const shap = auditState.shapResults || {};
  const insights = auditState.insights || {};

  const execSummary = insights.executive_summary || {};
  const datasetBiasInfo = insights.dataset_bias_insights || {};
  const modelFairnessInfo = insights.model_fairness_insights || {};
  const datasetVsModelInfo = insights.dataset_vs_model_insights || {};
  const groupRemovalInfo = insights.group_removal_insights || {};

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-6 sm:space-y-10 pb-24 max-w-5xl mx-auto w-full min-w-0">
      {/* Header */}
      <motion.div variants={itemVariants} className="glass p-4 sm:p-7 lg:p-8 rounded-[20px] sm:rounded-[24px] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 sm:gap-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <FileText size={22} />
          </div>
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider px-2 sm:px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1">
              Final Governance Summary
            </span>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-text">
              Audit Report
            </h1>
            <p className="text-text-muted font-medium mt-0.5 sm:mt-1 text-xs sm:text-sm">
              Comprehensive audit documentation across historical dataset bias, predictive model accuracy, and decision drivers.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={handleGenerateReport}
            disabled={loading}
            className="btn btn-primary text-xs flex items-center justify-center gap-1.5 shadow-md w-full sm:w-auto py-2.5 px-4"
          >
            {loading ? <RefreshCw size={14} className="animate-spin" /> : <FileText size={14} />}
            Generate PDF
          </button>
        </div>
      </motion.div>

      {error && (
        <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold flex items-center gap-3">
          <AlertCircle size={20} />
          {error}
        </motion.div>
      )}

      {/* PDF Download banner if generated */}
      <AnimatePresence>
        {reportData && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass-strong p-6 rounded-2xl border border-[rgba(48,209,88,0.3)] bg-[rgba(48,209,88,0.05)] flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 size={32} className="text-[var(--green)] shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-text">Official Audit PDF Ready</h4>
                <p className="text-xs text-text-muted m-0">Generated comprehensive 13-section governance report ({reportData.filename}).</p>
              </div>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button onClick={() => handleDownload(false)} className="btn btn-primary text-xs px-4 py-2 flex items-center gap-1.5 w-full sm:w-auto justify-center">
                <Download size={14} /> Download PDF
              </button>
              <button onClick={() => handleDownload(true)} className="btn btn-tonal text-xs px-4 py-2 flex items-center gap-1.5 w-full sm:w-auto justify-center">
                <ExternalLink size={14} /> Open in Browser
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------------------------------------------- */}
      {/* 1. Executive Summary ("What did Xplain find?") */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass-section glass-section-ready p-4 sm:p-7 lg:p-9 space-y-5 rounded-[20px] sm:rounded-[24px]">
        <div className="glass-section-header flex-col sm:flex-row items-start sm:items-center gap-2">
          <div className="flex items-center gap-2.5">
            <Sparkles size={20} className="text-[var(--accent)] shrink-0" />
            <h2 className="text-lg sm:text-xl lg:text-2xl font-extrabold text-text tracking-tight">
              1. Executive Summary — What Xplain Found
            </h2>
          </div>
          <span className="text-xs font-semibold text-text-muted">Executive Decision-Maker Overview</span>
        </div>

        <div className="p-5 rounded-2xl bg-[var(--tile-bg)] border border-[rgba(99,102,241,0.3)] space-y-3.5">
          <p className="text-base sm:text-lg font-bold text-text leading-snug m-0">
            {execSummary.what_xplain_found || "Xplain completed the algorithmic audit."}
          </p>

          {execSummary.multiple_pools_summary && (
            <p className="text-xs text-text-muted leading-relaxed m-0">
              {execSummary.multiple_pools_summary}
            </p>
          )}

          {execSummary.model_fairness_summary && (
            <p className="text-xs text-text-muted leading-relaxed m-0">
              {execSummary.model_fairness_summary}
            </p>
          )}

          {execSummary.dataset_vs_model_summary && (
            <p className="text-xs text-text-muted leading-relaxed m-0">
              {execSummary.dataset_vs_model_summary}
            </p>
          )}

          <div className="pt-2 text-[11px] text-text-muted italic border-t border-[var(--glass-border)]">
            {execSummary.limitations_disclaimer || "These findings describe statistical patterns in the available data. They do not establish intent, causation, or legal discrimination."}
          </div>
        </div>
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* 2. Dataset Overview & 3. Data Quality */}
      {/* ---------------------------------------------------- */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-6 space-y-4 border border-[var(--glass-border)]">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--accent)]">
            2. Dataset Overview
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[var(--glass-border)]">
              <span className="text-text-muted">File Name</span>
              <span className="font-semibold text-text">{dataset.filename || 'dataset.csv'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[var(--glass-border)]">
              <span className="text-text-muted">Total Rows</span>
              <span className="font-semibold text-text">{dataset.rows || dataset.num_rows || qSummary.total_rows || 'N/A'}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-text-muted">Columns</span>
              <span className="font-semibold text-text">{dataset.num_columns || (Array.isArray(dataset.columns) ? dataset.columns.length : 'N/A')}</span>
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="glass rounded-[24px] p-6 space-y-4 border border-[var(--glass-border)]">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--accent)]">
            3. Data Quality & Health
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[var(--glass-border)]">
              <span className="text-text-muted">Health Status</span>
              <span className="font-bold text-[var(--green)]">{qSummary.status || 'Healthy'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[var(--glass-border)]">
              <span className="text-text-muted">Missing Rate</span>
              <span className="font-semibold text-text">{qSummary.missing_percentage != null ? `${qSummary.missing_percentage.toFixed(2)}%` : '0.00%'}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-text-muted">Duplicate Rows</span>
              <span className="font-semibold text-text">{qSummary.duplicate_rows || 0}</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* 4. Decision Context */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-6 space-y-4 border border-[var(--glass-border)]">
        <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--accent)]">
          4. Decision Context & Configuration
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
            <span className="text-text-muted block text-[10px] uppercase font-bold">Decision Context</span>
            <span className="font-bold text-text mt-1 block">{datasetBiasInfo.decision_context || fairness.decision_context || 'Hiring / Selection'}</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
            <span className="text-text-muted block text-[10px] uppercase font-bold">Target Outcome</span>
            <span className="font-bold text-text mt-1 block">{fairness.target_column || 'Outcome'} = {String(fairness.positive_label ?? '1')}</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
            <span className="text-text-muted block text-[10px] uppercase font-bold">Group Column</span>
            <span className="font-bold text-text mt-1 block">{datasetBiasInfo.group_column || fairness.sensitive_column || 'N/A'}</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
            <span className="text-text-muted block text-[10px] uppercase font-bold">Comparison Groups</span>
            <span className="font-bold text-text mt-1 block">{(datasetBiasInfo.selected_groups || []).join(' vs ') || 'Configured groups'}</span>
          </div>
        </div>
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* 5. Dataset Bias Audit */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[20px] sm:rounded-[24px] p-4 sm:p-7 lg:p-8 space-y-5 border border-[var(--glass-border)]">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Historical Findings
          </span>
          <h3 className="text-xl font-extrabold text-text">
            5. Dataset Bias Audit (Historical Data)
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            Evaluated on historical candidate records without predictive models. Evaluates whether selection rates differed among comparable candidates.
          </p>
        </div>

        {datasetBiasInfo.available && datasetBiasInfo.pools?.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-xs text-left min-w-[500px]">
              <thead className="bg-[var(--tile-bg)] text-text-muted font-bold uppercase border-b border-[var(--glass-border)]">
                <tr>
                  <th className="p-3">Decision Pool</th>
                  <th className="p-3">Compared Groups</th>
                  <th className="p-3">Historical Selection Rates</th>
                  <th className="p-3">Comparable Coverage</th>
                  <th className="p-3">Canonical Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)] text-text">
                {datasetBiasInfo.pools.map((p, idx) => {
                  const groups = p.groups || ['Group A', 'Group B'];
                  const rates = p.selection_rates || {};
                  const r0 = rates[groups[0]] != null ? `${rates[groups[0]].toFixed(1)}%` : 'N/A';
                  const r1 = rates[groups[1]] != null ? `${rates[groups[1]].toFixed(1)}%` : 'N/A';
                  const cov = p.coverage_pct != null ? `${p.coverage_pct.toFixed(1)}%` : 'N/A';

                  return (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                      <td className="p-3 font-semibold">{p.pool_definition || 'Overall'}</td>
                      <td className="p-3 text-text-muted">{groups[0]} vs {groups[1]}</td>
                      <td className="p-3">{groups[0]}: {r0} | {groups[1]}: {r1}</td>
                      <td className="p-3 text-text-muted">{cov}</td>
                      <td className="p-3">
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${getVerdictBadgeClass(p.canonical_verdict)}`}>
                          {typeof p.canonical_verdict === 'object' && p.canonical_verdict !== null
                            ? (p.canonical_verdict.canonical_verdict || p.canonical_verdict.badge || p.canonical_verdict.key || 'Verdict')
                            : String(p.canonical_verdict || p.verdict_label || 'Verdict')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-text-muted m-0">Dataset bias audit has not been completed.</p>
        )}
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* 6. Model Performance Evaluation */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-5 border border-[var(--glass-border)]">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Predictive Quality
          </span>
          <h3 className="text-xl font-extrabold text-text">
            6. Model Performance Evaluation
          </h3>
        </div>

        {hasModel ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted text-[10px] uppercase font-bold block">Accuracy</span>
              <span className="text-lg font-bold text-text mt-1 block">
                {metrics.accuracy != null ? `${(metrics.accuracy * 100).toFixed(1)}%` : 'N/A'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted text-[10px] uppercase font-bold block">Precision</span>
              <span className="text-lg font-bold text-text mt-1 block">
                {metrics.precision != null ? `${(metrics.precision * 100).toFixed(1)}%` : 'N/A'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted text-[10px] uppercase font-bold block">Recall</span>
              <span className="text-lg font-bold text-text mt-1 block">
                {metrics.recall != null ? `${(metrics.recall * 100).toFixed(1)}%` : 'N/A'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted text-[10px] uppercase font-bold block">F1 Score</span>
              <span className="text-lg font-bold text-text mt-1 block">
                {metrics.f1 != null ? `${(metrics.f1 * 100).toFixed(1)}%` : 'N/A'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)]">
              <span className="text-text-muted text-[10px] uppercase font-bold block">ROC-AUC</span>
              <span className="text-lg font-bold text-text mt-1 block">
                {metrics.roc_auc != null ? `${metrics.roc_auc.toFixed(3)}` : 'N/A'}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-text-muted m-0">Baseline predictive model was not trained.</p>
        )}
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* 7. Model Fairness (Held-Out Test Set) */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[20px] sm:rounded-[24px] p-4 sm:p-7 lg:p-8 space-y-5 border border-[var(--glass-border)]">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Held-Out Test Set
          </span>
          <h3 className="text-xl font-extrabold text-text">
            7. Model Fairness Evaluation
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            Xplain evaluated the model using candidates from the held-out test set. Fairness is evaluated independently per decision pool.
          </p>
        </div>

        {modelFairnessInfo.available && modelFairnessInfo.pools?.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-xs text-left min-w-[520px]">
              <thead className="bg-[var(--tile-bg)] text-text-muted font-bold uppercase border-b border-[var(--glass-border)]">
                <tr>
                  <th className="p-3">Decision Pool</th>
                  <th className="p-3">Compared Groups</th>
                  <th className="p-3">Test Sample Sizes</th>
                  <th className="p-3">Model Selection Rates</th>
                  <th className="p-3">Model Gap</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)] text-text">
                {modelFairnessInfo.pools.map((p, idx) => {
                  const groups = p.groups || ['Group A', 'Group B'];
                  const isInsufficient = p.status === 'insufficient_test_data';
                  const rates = p.positive_rates || {};
                  const r0 = rates[groups[0]] != null ? `${rates[groups[0]].toFixed(1)}%` : 'N/A';
                  const r1 = rates[groups[1]] != null ? `${rates[groups[1]].toFixed(1)}%` : 'N/A';
                  const gapStr = p.model_gap != null ? `${p.model_gap > 0 ? '+' : ''}${p.model_gap.toFixed(1)} pp` : 'N/A';
                  const counts = p.sample_sizes || {};

                  return (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                      <td className="p-3 font-semibold">{p.pool_definition || 'Overall'}</td>
                      <td className="p-3 text-text-muted">{groups[0]} vs {groups[1]}</td>
                      <td className="p-3 text-text-muted">{groups[0]}: {counts[groups[0]] ?? 'N/A'} | {groups[1]}: {counts[groups[1]] ?? 'N/A'}</td>
                      <td className="p-3">{isInsufficient ? 'Not enough test data' : `${groups[0]}: ${r0} | ${groups[1]}: ${r1}`}</td>
                      <td className="p-3 font-semibold">{isInsufficient ? '—' : gapStr}</td>
                      <td className="p-3">
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${isInsufficient ? 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border-[rgba(255,159,10,0.3)]' : 'bg-[rgba(48,209,88,0.15)] text-[var(--green)] border-[rgba(48,209,88,0.3)]'}`}>
                          {isInsufficient ? 'Not enough test data' : 'Sufficient test data'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-text-muted m-0">
            {hasModel ? "Model fairness metrics have not been generated." : "Model fairness is not available until a model is trained."}
          </p>
        )}
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* 8. Historical Data vs Model Comparison */}
      {/* ---------------------------------------------------- */}
      {datasetVsModelInfo.available && datasetVsModelInfo.comparisons?.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[20px] sm:rounded-[24px] p-4 sm:p-7 lg:p-8 space-y-5 border border-[var(--glass-border)]">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Comparative Contract
            </span>
            <h3 className="text-xl font-extrabold text-text">
              8. Historical Data vs Model Comparison
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              Difference = Model Gap − Historical Dataset Gap.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
            <table className="w-full text-xs text-left min-w-[500px]">
              <thead className="bg-[var(--tile-bg)] text-text-muted font-bold uppercase border-b border-[var(--glass-border)]">
                <tr>
                  <th className="p-3">Decision Pool</th>
                  <th className="p-3">Historical Dataset Gap</th>
                  <th className="p-3">Model Gap (Held-Out)</th>
                  <th className="p-3">Difference (Model − Dataset)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)] text-text">
                {datasetVsModelInfo.comparisons.map((comp, idx) => {
                  const hGap = comp.historical_gap != null ? `${comp.historical_gap > 0 ? '+' : ''}${comp.historical_gap.toFixed(1)} pp` : 'N/A';
                  const mGap = comp.model_gap != null ? `${comp.model_gap > 0 ? '+' : ''}${comp.model_gap.toFixed(1)} pp` : 'N/A';
                  const diff = comp.difference != null ? `${comp.difference > 0 ? '+' : ''}${comp.difference.toFixed(1)} pp` : 'N/A';

                  return (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                      <td className="p-3 font-semibold">{comp.pool || 'Overall'}</td>
                      <td className="p-3 text-text-muted">{hGap}</td>
                      <td className="p-3 text-text-muted">{mGap}</td>
                      <td className="p-3 font-bold text-[var(--accent)]">{diff}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* 9. Group Removal Experiment */}
      {/* ---------------------------------------------------- */}
      {groupRemovalInfo.available && groupRemovalInfo.applicable && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-4 border border-[var(--glass-border)]">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Group Removal
            </span>
            <h3 className="text-xl font-extrabold text-text">
              9. Group Removal Experiment
            </h3>
          </div>
          <p className="text-xs text-text-muted leading-relaxed m-0">
            Ablated group: <strong>{groupRemovalInfo.selected_group}</strong> ({groupRemovalInfo.group_description}).
          </p>
          <div className="p-3.5 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs text-text leading-relaxed">
            {groupRemovalInfo.interpretation}
          </div>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* 10. Explainability (SHAP & LIME) */}
      {/* ---------------------------------------------------- */}
      {shap.available && shap.global_importance?.length > 0 && (
        <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-4 border border-[var(--glass-border)]">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
              Attribution
            </span>
            <h3 className="text-xl font-extrabold text-text">
              10. Explainability & Decision Drivers (SHAP / LIME)
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              SHAP shows which features contributed most to predictions. Does not prove fairness or discrimination.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {shap.global_importance.slice(0, 5).map((f, i) => (
              <span key={i} className="px-3 py-1 rounded-lg bg-[var(--tile-bg)] border border-[var(--glass-border)] text-xs font-semibold text-text">
                #{i + 1} {formatFeatureName(f.feature)} ({f.mean_abs_shap?.toFixed(3) || f.importance?.toFixed(3)})
              </span>
            ))}
          </div>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* 11. Key Insights & Recommendations */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-4 border border-[var(--glass-border)]">
        <h3 className="text-xl font-extrabold text-text">
          11. Key Governance Recommendations
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-2.5">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <span>Review historical selection decisions for candidates in under-represented groups with similar qualifications.</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-2.5">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <span>Verify top decision factors to confirm they represent legitimate criteria.</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-2.5">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <span>Investigate unmeasured qualifications that may explain observed disparities.</span>
          </div>
          <div className="p-3 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] flex items-start gap-2.5">
            <CheckCircle2 size={16} className="text-[var(--accent)] mt-0.5 shrink-0" />
            <span>Maintain human oversight on automated predictions before decisions are finalized.</span>
          </div>
        </div>
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* 12. Audit Limitations & Safety Notice */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-4 border border-[var(--glass-border)]">
        <h3 className="text-xl font-extrabold text-text">
          12. Audit Limitations & Safety Notice
        </h3>
        <ul className="text-xs text-text-muted space-y-1.5 pl-4 list-disc">
          <li>Results depend on the quality and completeness of the uploaded dataset.</li>
          <li>Small groups or small held-out test slices may not provide enough evidence.</li>
          <li>Statistical differences do not establish causation or intent.</li>
          <li>Historical selection differences may have explanations not captured by the available comparison factors.</li>
          <li>Model fairness is evaluated on the held-out test set.</li>
          <li>SHAP/LIME explain model behavior but do not prove fairness or discrimination.</li>
          <li>Multiple pools were tested separately; isolated findings should be reviewed carefully.</li>
        </ul>
        <div className="p-4 rounded-xl bg-[rgba(255,69,58,0.06)] border border-[rgba(255,69,58,0.25)] text-xs text-text font-medium leading-relaxed">
          <strong>FINAL LEGAL & SAFETY STATEMENT: </strong>
          Xplain identifies statistical patterns and potential disparities. It does not establish intent, causation, or legal discrimination.
        </div>
      </motion.div>

      {/* ---------------------------------------------------- */}
      {/* 13. Technical Evidence & Action */}
      {/* ---------------------------------------------------- */}
      <motion.div variants={itemVariants} className="glass rounded-[20px] sm:rounded-[24px] p-4 sm:p-7 lg:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
        <div>
          <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
            Documentation Ready
          </span>
          <h3 className="text-base sm:text-lg font-bold text-text">
            Official Audit PDF Export
          </h3>
          <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
            Generate the certified 13-section report containing complete diagnostic evidence, statistical comparability tests, and compliance disclosures.
          </p>
        </div>

        <button
          onClick={handleGenerateReport}
          disabled={loading}
          className="btn btn-primary w-full sm:w-auto flex items-center justify-center gap-2 text-sm font-semibold shadow-md whitespace-nowrap h-[46px] px-6"
        >
          {loading ? (
            <>
              <RefreshCw size={16} className="animate-spin" /> Generating...
            </>
          ) : (
            <>
              <FileText size={16} /> Generate Certified PDF
            </>
          )}
        </button>
      </motion.div>
    </motion.div>
  );
};

export default Report;
