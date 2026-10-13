import React, { useContext, useState, useEffect } from 'react';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, FolderOpen, CheckCircle2, XCircle, Download, RefreshCw, AlertCircle, ExternalLink, Sparkles } from 'lucide-react';
import { getExecutiveAuditSummary } from '../utils/interpretation';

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

  // Auto-fetch insights if evidence exists but insights were not visited yet
  useEffect(() => {
    const hasEvidence =
      auditState.quality ||
      auditState.fairnessResults ||
      auditState.modelResults ||
      (auditState.shapResults && auditState.shapResults.available) ||
      (auditState.limeResults && auditState.limeResults.available);

    if (hasEvidence && !auditState.insights && !insightsLoading) {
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
      // Ensure insights are attached if available
      let payload = { ...auditState };
      if (!payload.insights) {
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

      // Explicitly type the blob as application/pdf
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);

      if (openInline) {
        // Open directly in a new browser tab
        window.open(url, '_blank');
        return;
      }

      // Determine descriptive download filename ending in .pdf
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
          You need to complete at least one phase of the audit (e.g., Data Health, Fairness) before generating a report.
        </motion.p>
      </motion.div>
    );
  }

  const execSummary = getExecutiveAuditSummary(auditState);

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-32 max-w-[800px] mx-auto">
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <FileText size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Audit Report Generation</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-2">Generate a comprehensive PDF report summarizing all available audit evidence, insights, and recommendations.</p>
          </div>
        </div>
      </motion.div>

      {/* Executive Summary Hero Card */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-6 border border-[var(--glass-border)] shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--glass-border)]">
          <div className="flex items-center gap-2.5">
            <Sparkles size={20} className="text-[var(--accent)]" />
            <h2 className="text-xl font-bold text-text">Executive Summary</h2>
          </div>
          <span className="text-xs font-semibold text-text-muted">High-Level Governance Overview</span>
        </div>

        {/* 3 Status Badges Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted block">Dataset Bias</span>
            <span className={`text-sm font-extrabold block truncate ${execSummary.datasetBiasTone === 'warning' ? 'text-[var(--orange)]' : (execSummary.datasetBiasTone === 'pass' ? 'text-[var(--green)]' : 'text-text-muted')}`}>
              {execSummary.datasetBiasVerdict}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted block">Model Fairness</span>
            <span className="text-sm font-extrabold text-text block truncate">
              {execSummary.modelFairnessStatus}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-[var(--tile-bg)] border border-[var(--glass-border)] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted block">Explainability</span>
            <span className="text-sm font-extrabold text-text block truncate">
              {execSummary.explainabilityStatus}
            </span>
          </div>
        </div>

        {/* Core Findings Narrative */}
        <div className="space-y-3.5 text-xs sm:text-sm">
          <div className="p-4 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)]">
            <strong className="text-text block font-bold mb-1 uppercase tracking-wider text-[11px] text-[var(--accent)]">
              Main Finding:
            </strong>
            <p className="text-text leading-relaxed m-0 font-medium">
              {execSummary.mainFinding}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[rgba(255,159,10,0.06)] border border-[rgba(255,159,10,0.2)]">
            <strong className="text-[var(--orange)] block font-bold mb-1 uppercase tracking-wider text-[11px]">
              Model Risk:
            </strong>
            <p className="text-text-muted leading-relaxed m-0">
              {execSummary.risk}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[rgba(52,211,153,0.06)] border border-[rgba(52,211,153,0.2)]">
            <strong className="text-[var(--green)] block font-bold mb-1 uppercase tracking-wider text-[11px]">
              Recommended Next Step:
            </strong>
            <p className="text-text leading-relaxed m-0">
              {execSummary.nextStep}
            </p>
          </div>
        </div>
      </motion.div>

      <motion.div variants={itemVariants} className="glass rounded-[24px] overflow-hidden p-8 flex flex-col gap-6">
        <h2 className="text-xl font-bold">Available Sections</h2>
        
        <div className="flex flex-col gap-3 mb-8">
          <div className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-xl p-4 flex items-center justify-between">
            <span className="font-semibold text-text">Dataset Overview</span>
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--green)]">
              <CheckCircle2 size={16} /> Ready
            </span>
          </div>
          <div className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-xl p-4 flex items-center justify-between">
            <span className="font-semibold text-text">Data Quality & Health</span>
            {auditState.quality ? (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--green)]"><CheckCircle2 size={16} /> Ready</span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--orange)]"><XCircle size={16} /> Missing</span>
            )}
          </div>
          <div className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-xl p-4 flex items-center justify-between">
            <span className="font-semibold text-text">Dataset Bias & Fairness</span>
            {auditState.fairnessResults ? (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--green)]"><CheckCircle2 size={16} /> Ready</span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--orange)]"><XCircle size={16} /> Missing</span>
            )}
          </div>
          <div className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-xl p-4 flex items-center justify-between">
            <span className="font-semibold text-text">Model Performance</span>
            {auditState.modelResults ? (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--green)]"><CheckCircle2 size={16} /> Ready</span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--orange)]"><XCircle size={16} /> Missing</span>
            )}
          </div>
          <div className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-xl p-4 flex items-center justify-between">
            <span className="font-semibold text-text">Explainability (SHAP & LIME)</span>
            {auditState.shapResults || auditState.limeResults ? (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--green)]"><CheckCircle2 size={16} /> Ready</span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--orange)]"><XCircle size={16} /> Missing</span>
            )}
          </div>
          <div className="bg-[var(--tile-bg)] border border-[var(--glass-border)] rounded-xl p-4 flex items-center justify-between">
            <span className="font-semibold text-text">Insights & Recommendations</span>
            {auditState.insights ? (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--green)]"><CheckCircle2 size={16} /> Ready</span>
            ) : insightsLoading ? (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--blue)]"><RefreshCw size={14} className="animate-spin" /> Synthesizing...</span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--orange)]"><XCircle size={16} /> Missing</span>
            )}
          </div>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6 flex items-center gap-3">
              <AlertCircle size={20} />
              {error}
            </motion.div>
          )}
          {!reportData ? (
            <motion.div key="generate" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex justify-center mt-4">
              <button
                onClick={handleGenerateReport}
                disabled={loading}
                className="btn btn-primary h-[56px] px-8 text-lg shadow-[0_8px_32px_rgba(88,86,214,0.4)] w-full sm:w-auto"
              >
                {loading ? (
                  <>
                  <svg className="animate-spin mr-3 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                  Generating Report...
                  </>
                ) : (
                  <><FileText size={20} className="mr-2" /> Generate PDF Report</>
                )}
              </button>
            </motion.div>
          ) : (
            <motion.div key="success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass-strong p-8 rounded-2xl border border-[rgba(48,209,88,0.3)] bg-[rgba(48,209,88,0.05)] text-center flex flex-col items-center">
              <CheckCircle2 size={64} className="text-[var(--green)] mb-6" />
              <h3 className="text-2xl font-bold text-[var(--green)] mb-2">Report Generated Successfully</h3>
              <p className="text-text-muted mb-8 max-w-[440px]">
                Your audit report is ready. You can open it directly in your browser or download the file.
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-4 w-full sm:w-auto">
                <button onClick={() => handleDownload(false)} className="btn btn-primary h-[48px] px-8 text-base w-full sm:w-auto">
                  <Download size={18} className="mr-2" /> Download PDF
                </button>
                <button onClick={() => handleDownload(true)} className="btn btn-tonal h-[48px] px-8 text-base w-full sm:w-auto">
                  <ExternalLink size={18} className="mr-2" /> Open in Browser
                </button>
                <button onClick={() => setReportData(null)} className="btn btn-tonal h-[48px] px-6 text-base w-full sm:w-auto">
                  <RefreshCw size={18} className="mr-2" /> Regenerate
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
};

export default Report;
