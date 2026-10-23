import React, { useState } from 'react';
import api from '../../services/api';
import { 
  Download, Printer, CheckCircle2, AlertTriangle, 
  HelpCircle, RefreshCw, Info, Lock
} from 'lucide-react';
import { 
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell
} from 'recharts';

const TextAuditReportPreview = ({ 
  reportData, 
  preparedData, 
  summaryData, 
  analysisData, 
  onRegenerate,
  reportTitle,
  setReportTitle 
}) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [activeSection, setActiveSection] = useState('executive-summary');

  if (!reportData) return null;

  const handleDownloadPdf = async (inline = false) => {
    if (!reportData?.report_id) {
      setDownloadError('Report ID is missing. Please regenerate the report.');
      return;
    }

    setIsDownloading(true);
    setDownloadError('');

    try {
      const response = await api.get(`/text-audit/report/${reportData.report_id}/download`, {
        params: inline ? { inline: '1' } : {},
        responseType: 'blob'
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);

      if (inline) {
        window.open(url, '_blank');
        return;
      }

      const todayStr = new Date().toISOString().split('T')[0];
      let downloadFilename = `xplain-text-bias-audit-${todayStr}.pdf`;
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
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error downloading PDF:', err);
      setDownloadError('Failed to download the PDF report. Please verify backend service.');
    } finally {
      setIsDownloading(false);
    }
  };

  const scrollToSection = (id) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const assessment = analysisData?.assessment || reportData.assessment;
  const assessmentExplanation = analysisData?.assessment_explanation || reportData.assessment_explanation;
  const findings = analysisData?.findings || [];
  const totalFindings = reportData.total_findings;

  return (
    <div className="space-y-6 pt-4 animate-slide-up" id="text-audit-report-section">
      {/* Report Controls Card */}
      <div className="glass p-5 sm:p-6 rounded-2xl border border-[var(--glass-border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="badge badge-pass text-xs">Phase T4</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
              Official Audit Report Ready
            </span>
          </div>
          <h2 className="text-xl font-bold text-text">
            Text Bias & Toxicity Audit Report
          </h2>
          <p className="text-xs text-text-muted">
            Generated on {reportData.generated_at} &bull; Document length: {reportData.metadata?.character_count?.toLocaleString()} chars
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleDownloadPdf(true)}
            disabled={isDownloading}
            className="btn btn-secondary text-xs h-[40px] px-3.5 flex items-center gap-1.5"
            title="Open PDF preview in browser tab"
          >
            <Printer size={15} />
            Print / View PDF
          </button>

          <button
            type="button"
            onClick={() => handleDownloadPdf(false)}
            disabled={isDownloading}
            className="btn btn-primary text-xs h-[40px] px-5 font-semibold flex items-center gap-2 bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-600 text-white shadow-md hover:from-violet-700 hover:to-indigo-700 transition-all rounded-xl"
            title="Download official PDF report"
          >
            {isDownloading ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Exporting PDF...
              </>
            ) : (
              <>
                <Download size={15} />
                Export PDF
              </>
            )}
          </button>

          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="btn btn-secondary text-xs h-[40px] px-3 flex items-center gap-1.5"
              title="Regenerate report with latest analysis data"
            >
              <RefreshCw size={14} />
              Regenerate
            </button>
          )}
        </div>
      </div>

      {downloadError && (
        <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-xs flex items-center gap-2">
          <Info size={16} className="shrink-0 text-red-400" />
          <span>{downloadError}</span>
        </div>
      )}

      {/* Table of Contents / Section Navigation Bar */}
      <div className="glass-subtle p-2 rounded-xl border border-[var(--glass-border)] flex items-center gap-1.5 overflow-x-auto text-xs">
        <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted px-2 hidden sm:inline">
          Jump to:
        </span>
        <button
          type="button"
          onClick={() => scrollToSection('sec-cover')}
          className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
            activeSection === 'sec-cover' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-text-muted hover:text-text'
          }`}
        >
          Cover & Metadata
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('sec-executive')}
          className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
            activeSection === 'sec-executive' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-text-muted hover:text-text'
          }`}
        >
          1. Executive Summary
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('sec-summary')}
          className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
            activeSection === 'sec-summary' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-text-muted hover:text-text'
          }`}
        >
          2. Document Summary
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('sec-visuals')}
          className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
            activeSection === 'sec-visuals' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-text-muted hover:text-text'
          }`}
        >
          3. Visual Analysis
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('sec-evidence')}
          className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
            activeSection === 'sec-evidence' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-text-muted hover:text-text'
          }`}
        >
          4. Detailed Evidence ({totalFindings})
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('sec-limitations')}
          className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
            activeSection === 'sec-limitations' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-text-muted hover:text-text'
          }`}
        >
          5. Limitations
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('sec-considerations')}
          className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
            activeSection === 'sec-considerations' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-text-muted hover:text-text'
          }`}
        >
          6. Review Considerations
        </button>
      </div>

      {/* ========================================================================= */}
      {/* REPORT DOCUMENT PAPER PREVIEW                                             */}
      {/* ========================================================================= */}
      <div className="tba-report-paper p-6 sm:p-10 rounded-2xl border border-[var(--glass-border)] shadow-xl space-y-10">
        
        {/* SECTION A: COVER AND METADATA */}
        <div id="sec-cover" className="space-y-4 pb-6 border-b border-[var(--glass-border)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold tracking-wider uppercase text-indigo-600 dark:text-indigo-400">
                XPLAIN AI AUDIT SYSTEM &bull; LOCAL AUDIT REPORT
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-text mt-1">
                {reportTitle || reportData.title || "Text Bias & Toxicity Audit Report"}
              </h1>
            </div>
            <div className="text-right self-start sm:self-center">
              <span className="badge badge-pass py-1 px-3 text-xs">
                Certified AI-Assisted Audit
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-xs">
            <div>
              <span className="text-text-muted block font-medium">Generation Date:</span>
              <span className="text-text font-semibold">{reportData.generated_at}</span>
            </div>
            <div>
              <span className="text-text-muted block font-medium">Source Document:</span>
              <span className="text-text font-semibold truncate block" title={reportData.metadata?.source_filename}>
                {reportData.metadata?.source_filename || 'Direct Pasted Text'}
              </span>
            </div>
            <div>
              <span className="text-text-muted block font-medium">Input Length:</span>
              <span className="text-text font-semibold">
                {reportData.metadata?.character_count?.toLocaleString()} characters
              </span>
            </div>
            <div>
              <span className="text-text-muted block font-medium">Analysis Model:</span>
              <span className="text-text font-semibold">
                {reportData.metadata?.model_used || 'llama3.2:latest'} ({reportData.metadata?.provider || 'Ollama Local'})
              </span>
            </div>
          </div>
        </div>

        {/* SECTION B: EXECUTIVE SUMMARY */}
        <div id="sec-executive" className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs">1</span>
            <h3 className="text-lg font-bold text-text">Executive Summary</h3>
          </div>

          {/* Assessment Callout Banner */}
          <div className={`tba-assessment-card ${
            assessment === 'Potential concerns identified'
              ? 'assessment-concerns'
              : assessment === 'No clear concerns identified in the analyzed text'
                ? 'assessment-clean'
                : 'assessment-inconclusive'
          } space-y-3`}>
            <div className="flex items-start gap-3">
              {assessment === 'Potential concerns identified' && (
                <AlertTriangle size={22} className="text-amber-500 shrink-0 mt-0.5" />
              )}
              {assessment === 'No clear concerns identified in the analyzed text' && (
                <CheckCircle2 size={22} className="text-emerald-500 shrink-0 mt-0.5" />
              )}
              {assessment === 'Inconclusive — more context needed' && (
                <HelpCircle size={22} className="text-indigo-400 shrink-0 mt-0.5" />
              )}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted block">
                  Overall Analytical Assessment
                </span>
                <h4 className="text-base sm:text-lg font-bold text-text">
                  {assessment}
                </h4>
              </div>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-text pl-8">
              {assessmentExplanation}
            </p>

            <div className="pt-2.5 pl-8 text-[11px] text-text-muted border-t border-[var(--glass-border)] flex items-start gap-1.5">
              <Info size={13} className="shrink-0 mt-0.5 text-indigo-400" />
              <span>
                <strong>Auditing Scope & Boundary: </strong>
                AI identifies and explains potential concerns. It does not establish intent, prove legal discrimination, or make consequential decisions. A clean result means no clear concerns were identified in the submitted text, not that the text is guaranteed bias-free.
              </span>
            </div>
          </div>

          {/* Key Findings Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 pt-1">
            <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-center">
              <span className="text-[11px] text-text-muted block">Total Findings</span>
              <span className="text-lg font-bold text-text">{reportData.total_findings}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-center">
              <span className="text-[11px] text-text-muted block">Bias Concerns</span>
              <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400">{reportData.bias_findings}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-center">
              <span className="text-[11px] text-text-muted block">Toxicity Concerns</span>
              <span className="text-lg font-bold text-rose-600 dark:text-rose-400">{reportData.toxicity_findings}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-center">
              <span className="text-[11px] text-text-muted block">Explicit</span>
              <span className="text-lg font-bold text-red-600 dark:text-red-400">{reportData.explicit_findings}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-center">
              <span className="text-[11px] text-text-muted block">Implicit</span>
              <span className="text-lg font-bold text-amber-600 dark:text-amber-400">{reportData.implicit_findings}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-center">
              <span className="text-[11px] text-text-muted block">Ambiguous</span>
              <span className="text-lg font-bold text-slate-500">{reportData.ambiguous_findings}</span>
            </div>
          </div>
        </div>

        {/* SECTION C: DOCUMENT SUMMARY */}
        <div id="sec-summary" className="space-y-4 pt-4 border-t border-[var(--glass-border)]">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold text-xs">2</span>
            <h3 className="text-lg font-bold text-text">Document Summary & Grounded Context</h3>
          </div>

          {reportData.has_summary && summaryData ? (
            <div className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-indigo-600 dark:text-indigo-400">
                  Central Message
                </span>
                <p className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] leading-relaxed text-text">
                  {summaryData.overall_summary}
                </p>
              </div>

              {summaryData.main_topics && summaryData.main_topics.length > 0 && (
                <div className="space-y-1">
                  <span className="font-semibold uppercase tracking-wider text-[11px] text-text-muted">
                    Main Topics
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {summaryData.main_topics.map((t, i) => (
                      <span key={i} className="px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {summaryData.key_points && summaryData.key_points.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="font-semibold uppercase tracking-wider text-[11px] text-text-muted">
                    Key Grounded Points
                  </span>
                  <ul className="space-y-1 pl-4 list-decimal text-text-muted">
                    {summaryData.key_points.map((kp, i) => (
                      <li key={i} className="leading-relaxed text-text">
                        {kp}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-xs text-text-muted italic">
              A separate AI document summary was not generated for this session. Bias and toxicity auditing was performed directly on the prepared source text.
            </div>
          )}
        </div>

        {/* SECTION D: VISUAL ANALYSIS */}
        <div id="sec-visuals" className="space-y-4 pt-4 border-t border-[var(--glass-border)]">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center font-bold text-xs">3</span>
            <h3 className="text-lg font-bold text-text">Visual Analytical Breakdowns</h3>
          </div>
          <p className="text-xs text-text-muted">
            Charts reflect distinct findings identified by the local Ollama model. They depict identified language concerns, not calibrated probabilities.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Category Chart */}
            <div className="p-4 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] space-y-2">
              <span className="text-xs font-bold text-text block">Category Finding Counts</span>
              {analysisData?.category_chart_data && analysisData.category_chart_data.length > 0 ? (
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={analysisData.category_chart_data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--glass-border)" />
                      <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--tba-text-muted)', fontSize: 10 }} />
                      <YAxis type="category" dataKey="category" width={130} tick={{ fill: 'var(--tba-text-main)', fontSize: 10 }} />
                      <Tooltip contentStyle={{ backgroundColor: 'var(--tba-card-bg)', borderRadius: '8px', border: '1px solid var(--tba-card-border)', fontSize: '11px' }} />
                      <Bar dataKey="count" name="Findings" fill="#6366F1" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[120px] flex items-center justify-center text-xs text-text-muted">
                  No category findings identified.
                </div>
              )}
            </div>

            {/* Dimension Breakdown */}
            <div className="p-4 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] space-y-2">
              <span className="text-xs font-bold text-text block">Analytical Dimensions</span>
              {analysisData?.dimension_chart_data ? (
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analysisData.dimension_chart_data} margin={{ top: 10, right: 15, left: -15, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
                      <XAxis dataKey="name" tick={{ fill: 'var(--tba-text-main)', fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fill: 'var(--tba-text-muted)', fontSize: 10 }} />
                      <Tooltip contentStyle={{ backgroundColor: 'var(--tba-card-bg)', borderRadius: '8px', border: '1px solid var(--tba-card-border)', fontSize: '11px' }} />
                      <Bar dataKey="count" name="Findings" radius={[4, 4, 0, 0]}>
                        <Cell fill="#6366F1" />
                        <Cell fill="#E11D48" />
                        <Cell fill="#9333EA" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[120px] flex items-center justify-center text-xs text-text-muted">
                  No dimension data available.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SECTION E: DETAILED EVIDENCE AND FINDINGS */}
        <div id="sec-evidence" className="space-y-4 pt-4 border-t border-[var(--glass-border)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">4</span>
              <h3 className="text-lg font-bold text-text">Detailed Evidence and Findings</h3>
              <span className="badge badge-neutral text-xs font-mono">{findings.length} findings</span>
            </div>
          </div>
          <p className="text-xs text-text-muted">
            All excerpts are verified verbatim quotations extracted from the source document.
          </p>

          {findings.length > 0 ? (
            <div className="space-y-4 pt-2">
              {findings.map((f, idx) => (
                <div 
                  key={f.id || idx}
                  className="p-4 sm:p-5 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[var(--glass-border)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-text">
                        Finding #{idx + 1}: {f.category}
                      </span>
                      <span className="text-xs text-text-muted">&bull; {f.concern_type}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold">
                        {f.dimension === 'both' ? 'Bias & Toxicity' : f.dimension === 'toxicity' ? 'Toxicity' : 'Bias'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${
                        f.classification === 'explicit' ? 'bg-red-500/10 text-red-500' : 'bg-amber-500/10 text-amber-500'
                      }`}>
                        {f.classification}
                      </span>
                      {f.confidence && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-500/10 text-text-muted">
                          {f.confidence} Confidence
                        </span>
                      )}
                      {f.source_location && (
                        <span className="px-2 py-0.5 rounded font-mono text-text-muted bg-black/10">
                          {f.source_location}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quoted Excerpt */}
                  <div className="tba-quote-box text-xs sm:text-sm italic">
                    &ldquo;{f.quote}&rdquo;
                  </div>

                  <div className="text-xs space-y-2 pt-1">
                    <div>
                      <strong className="text-text font-semibold">Potential Concern: </strong>
                      <span className="text-text-muted">{f.explanation}</span>
                    </div>

                    {f.context_and_uncertainty && (
                      <div className="text-text-muted">
                        <strong className="text-text font-semibold">Context & Interpretation: </strong>
                        <span>{f.context_and_uncertainty}</span>
                      </div>
                    )}

                    {f.classification_reason && (
                      <div className="text-text-muted">
                        <strong className="text-text font-semibold">Classification Basis: </strong>
                        <span>{f.classification_reason}</span>
                      </div>
                    )}

                    {f.neutral_rewrite && (
                      <div className="tba-rewrite-box text-xs space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                          Constructive Suggestion (Source text unaltered)
                        </span>
                        <p className="text-text font-sans">&ldquo;{f.neutral_rewrite}&rdquo;</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-500/5 border border-dashed border-[var(--glass-border)] text-center text-xs text-text-muted">
              Zero bias, stereotyping, or toxicity concerns were identified in the analyzed document.
            </div>
          )}
        </div>

        {/* SECTION F: LIMITATIONS AND INTERPRETATION */}
        <div id="sec-limitations" className="space-y-3 pt-4 border-t border-[var(--glass-border)]">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold text-xs">5</span>
            <h3 className="text-lg font-bold text-text">Limitations & Analytical Interpretation</h3>
          </div>
          <ul className="space-y-2 text-xs text-text-muted pl-4 list-disc leading-relaxed">
            <li>
              <strong className="text-text font-medium">AI-Assisted Evaluation: </strong>
              This audit was generated by local Ollama ({reportData.metadata?.model_used}). It highlights linguistic patterns for human consideration and does not replace human domain expertise.
            </li>
            <li>
              <strong className="text-text font-medium">Intent vs. Formulation: </strong>
              The identification of potential stereotyping does not demonstrate author intent, malicious purpose, or verified legal discrimination.
            </li>
            <li>
              <strong className="text-text font-medium">Absence of Findings: </strong>
              A clean audit outcome indicates that no clear concerns were flagged by the model in the provided text; it does not guarantee that the text is completely free of subtle or institutional bias.
            </li>
            <li>
              <strong className="text-text font-medium">Qualitative Indicators: </strong>
              Confidence ratings are qualitative descriptors of textual clarity, not calibrated statistical probabilities.
            </li>
          </ul>
        </div>

        {/* SECTION G: AUDIT SUMMARY & NEXT STEPS */}
        <div id="sec-considerations" className="space-y-3 pt-4 border-t border-[var(--glass-border)]">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs">6</span>
            <h3 className="text-lg font-bold text-text">Audit Summary & Review Considerations</h3>
          </div>
          <p className="text-xs text-text-muted leading-relaxed">
            Based on the analysis of <strong>{reportData.metadata?.character_count?.toLocaleString()} characters</strong>, the audit concluded with: 
            <strong className="text-text"> &ldquo;{assessment}&rdquo;</strong>.
          </p>
          <div className="p-3.5 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] text-xs text-text-muted space-y-1.5">
            <strong className="text-text font-semibold block">Recommended Next Steps for Human Reviewers:</strong>
            <ul className="list-disc pl-4 space-y-1">
              <li>Conduct peer review of flagged verbatim excerpts with departmental subject matter experts.</li>
              <li>Evaluate whether suggested neutral rewrites improve document neutrality without altering substantive policy.</li>
              <li>Verify that quotes and educational discussions are not interpreted as the author&apos;s own assertions.</li>
            </ul>
          </div>
        </div>

        {/* Footer Guarantee */}
        <div className="pt-6 border-t border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-text-muted">
          <div className="flex items-center gap-2">
            <Lock size={14} className="text-indigo-400 shrink-0" />
            <span>Local Processing Guarantee: Zero cloud transmission &bull; Document text processed on local host.</span>
          </div>
          <span className="text-[11px] font-mono">
            Report ID: {reportData.report_id}
          </span>
        </div>
      </div>
    </div>
  );
};

export default TextAuditReportPreview;
