import React, { useState, useMemo } from 'react';
import api from '../services/api';
import { 
  FileText, UploadCloud, Edit3, Trash2, CheckCircle2, 
  AlertCircle, RefreshCw, Copy, Check, FileUp, FileCheck, Info,
  Sparkles, ListChecks, Tag, Layers, Lock, ShieldAlert,
  Search, Filter, BarChart3, ChevronDown, ChevronUp, AlertTriangle,
  HelpCircle, ArrowUpDown, X
} from 'lucide-react';
import { 
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell
} from 'recharts';
import TextAuditReportPreview from '../components/text-audit/TextAuditReportPreview';
import '../styles/text-bias-audit.css';

const MAX_CHAR_LIMIT = 200000;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const TextBiasAudit = () => {
  // Mode: 'paste' | 'upload'
  const [activeTab, setActiveTab] = useState('paste');

  // Paste mode state
  const [pastedText, setPastedText] = useState('');
  const [pasteError, setPasteError] = useState('');

  // Upload mode state
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Common preparation state
  const [isProcessing, setIsProcessing] = useState(false);
  const [globalError, setGlobalError] = useState('');

  // Prepared/Extracted result state
  const [preparedData, setPreparedData] = useState(null);
  const [editedText, setEditedText] = useState('');
  const [copiedText, setCopiedText] = useState(false);

  // Phase T2: Summarization state
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [summaryError, setSummaryError] = useState('');
  const [summaryNotice, setSummaryNotice] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Phase T3: Text Bias & Toxicity Analysis state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisData, setAnalysisData] = useState(null);
  const [analysisError, setAnalysisError] = useState('');
  const [analysisNotice, setAnalysisNotice] = useState('');

  // Phase T4: Report Generation & PDF Export state
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [reportError, setReportError] = useState('');
  const [reportNotice, setReportNotice] = useState('');
  const [reportTitle, setReportTitle] = useState('Text Bias & Toxicity Audit Report');

  // Phase T3: Evidence Explorer Filters & Sorting
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dimensionFilter, setDimensionFilter] = useState('all'); // 'all' | 'bias' | 'toxicity' | 'both'
  const [classificationFilter, setClassificationFilter] = useState('all'); // 'all' | 'explicit' | 'implicit' | 'ambiguous' | 'not_applicable'
  const [confidenceFilter, setConfidenceFilter] = useState('all'); // 'all' | 'High' | 'Medium' | 'Low'
  const [searchFilter, setSearchFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('source'); // 'source' | 'category'
  const [expandedFindings, setExpandedFindings] = useState({});

  // Helper for formatting file size
  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Helper to calculate counts locally
  const getCounts = (text) => {
    if (!text) return { chars: 0, paragraphs: 0 };
    const chars = text.length;
    const paras = text.trim() ? text.trim().split(/\n\s*\n/).filter(p => p.trim().length > 0).length : 0;
    return { chars, paragraphs: Math.max(paras, text.trim() ? 1 : 0) };
  };

  // Handle Pasted Text submission
  const handlePreparePastedText = async (e) => {
    e.preventDefault();
    setPasteError('');
    setGlobalError('');

    const trimmed = pastedText.trim();
    if (!trimmed) {
      setPasteError('Please enter or paste text to prepare.');
      return;
    }

    if (pastedText.length > MAX_CHAR_LIMIT) {
      setPasteError(`Text exceeds the maximum limit of ${MAX_CHAR_LIMIT.toLocaleString()} characters.`);
      return;
    }

    setIsProcessing(true);
    try {
      const response = await api.post('/text-audit/prepare', { text: pastedText });
      if (response.data && response.data.status === 'success') {
        const data = response.data.data;
        setPreparedData(data);
        setEditedText(data.text || data.extracted_text || '');
        // Reset summary state on fresh preparation
        setSummaryData(null);
        setSummaryError('');
        setSummaryNotice('');
      } else {
        setPasteError(response.data?.message || 'Failed to prepare text.');
      }
    } catch (err) {
      console.error('Error preparing pasted text:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      setPasteError(serverMsg || 'An error occurred while preparing text. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle file selection
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (file) => {
    setUploadError('');
    setGlobalError('');
    
    if (!file) return;

    const ext = file.name.split('.').pop().toLowerCase();
    if (!['txt', 'pdf', 'docx'].includes(ext)) {
      setUploadError(`Unsupported file format (.${ext}). Please select a .txt, .pdf, or .docx document.`);
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUploadError(`File size (${formatFileSize(file.size)}) exceeds the 10 MB maximum limit.`);
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  // Drag and drop handlers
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
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  // Handle Document Upload submission
  const handlePrepareDocument = async (e) => {
    e.preventDefault();
    setUploadError('');
    setGlobalError('');

    if (!selectedFile) {
      setUploadError('Please select a .txt, .pdf, or .docx file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);

    setIsProcessing(true);
    try {
      const response = await api.post('/text-audit/prepare', formData);
      if (response.data && response.data.status === 'success') {
        const data = response.data.data;
        setPreparedData(data);
        setEditedText(data.text || data.extracted_text || '');
        // Reset summary state on fresh preparation
        setSummaryData(null);
        setSummaryError('');
        setSummaryNotice('');
      } else {
        setUploadError(response.data?.message || 'Failed to extract text from document.');
      }
    } catch (err) {
      console.error('Error extracting document:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      setUploadError(serverMsg || 'An error occurred while extracting document text.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Clear text action
  const handleClearPaste = () => {
    setPastedText('');
    setPasteError('');
  };

  // Reset file action
  const handleClearFile = () => {
    setSelectedFile(null);
    setUploadError('');
  };

  // Reset entire audit session
  const handleResetSession = () => {
    setPreparedData(null);
    setEditedText('');
    setPastedText('');
    setSelectedFile(null);
    setPasteError('');
    setUploadError('');
    setGlobalError('');
    setSummaryData(null);
    setSummaryError('');
    setSummaryNotice('');
    setAnalysisData(null);
    setAnalysisError('');
    setAnalysisNotice('');
    setReportData(null);
    setReportError('');
    setReportNotice('');
    setCategoryFilter('all');
    setDimensionFilter('all');
    setClassificationFilter('all');
    setConfidenceFilter('all');
    setSearchFilter('');
    setExpandedFindings({});
  };

  // Copy preview text to clipboard
  const handleCopyText = async () => {
    if (!editedText) return;
    try {
      await navigator.clipboard.writeText(editedText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  // Handle text edit in preview buffer:
  // Invalidate previous summary, analysis, and report when source text changes
  const handleTextChange = (e) => {
    const newText = e.target.value;
    setEditedText(newText);
    if (summaryData) {
      setSummaryData(null);
      setSummaryNotice('Text was edited. Click "Generate Summary" to produce a summary of your updated text.');
    }
    if (analysisData) {
      setAnalysisData(null);
      setAnalysisNotice('Text was edited. Click "Analyze Text" to re-run bias and toxicity analysis on your updated text.');
    }
    if (reportData) {
      setReportData(null);
      setReportNotice('Text was edited. Click "Generate Report" to compile a fresh report for your updated text.');
    }
  };

  // Phase T2: Generate Summary Action
  const handleGenerateSummary = async () => {
    const trimmed = editedText.trim();
    if (!trimmed) {
      setSummaryError('Cannot summarize empty text. Please prepare or enter text first.');
      return;
    }

    if (editedText.length > MAX_CHAR_LIMIT) {
      setSummaryError(`Text exceeds the maximum limit of ${MAX_CHAR_LIMIT.toLocaleString()} characters.`);
      return;
    }

    setIsSummarizing(true);
    setSummaryError('');
    setSummaryNotice('');

    try {
      const payload = {
        text: editedText,
        metadata: {
          filename: preparedData?.filename || null,
          input_type: preparedData?.input_type || 'pasted',
          original_char_count: preparedData?.character_count || null
        }
      };

      const response = await api.post('/text-audit/summarize', payload);
      if (response.data && response.data.status === 'success') {
        setSummaryData(response.data.data);
      } else {
        setSummaryError(response.data?.message || 'Failed to generate document summary.');
      }
    } catch (err) {
      console.error('Error generating summary:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      setSummaryError(serverMsg || 'An error occurred while generating document summary.');
    } finally {
      setIsSummarizing(false);
    }
  };

  // Phase T3: Analyze Text Action (Local Ollama)
  const handleAnalyzeText = async () => {
    const trimmed = editedText.trim();
    if (!trimmed) {
      setAnalysisError('Cannot analyze empty text. Please prepare or enter text first.');
      return;
    }

    if (editedText.length > MAX_CHAR_LIMIT) {
      setAnalysisError(`Text exceeds the maximum limit of ${MAX_CHAR_LIMIT.toLocaleString()} characters.`);
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError('');
    setAnalysisNotice('');

    try {
      const payload = {
        text: editedText,
        metadata: {
          filename: preparedData?.filename || null,
          input_type: preparedData?.input_type || 'pasted',
          original_char_count: preparedData?.character_count || null
        }
      };

      const response = await api.post('/text-audit/analyze', payload);
      if (response.data && response.data.status === 'success') {
        setAnalysisData(response.data.data);
        setReportData(null); // invalidate earlier report on fresh analysis
        setReportNotice('');
      } else {
        setAnalysisError(response.data?.message || 'Failed to analyze text for bias and toxicity.');
      }
    } catch (err) {
      console.error('Error analyzing text:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      setAnalysisError(serverMsg || 'An error occurred while analyzing text with local Ollama.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Phase T4: Generate Audit Report Action
  const handleGenerateReport = async () => {
    if (!analysisData) {
      setReportError('Cannot generate a report without completed text bias analysis results.');
      return;
    }

    setIsGeneratingReport(true);
    setReportError('');
    setReportNotice('');

    try {
      const payload = {
        title: reportTitle.trim() || 'Text Bias & Toxicity Audit Report',
        prepared_data: {
          filename: preparedData?.filename || null,
          input_type: preparedData?.input_type || 'pasted',
          character_count: preparedData?.character_count || editedText.length
        },
        summary_data: summaryData || null,
        analysis_data: analysisData
      };

      const response = await api.post('/text-audit/report/generate', payload);
      if (response.data && response.data.status === 'success') {
        setReportData(response.data.data);
        setTimeout(() => {
          const reportEl = document.getElementById('text-audit-report-section');
          if (reportEl) reportEl.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      } else {
        setReportError(response.data?.message || 'Failed to generate audit report.');
      }
    } catch (err) {
      console.error('Error generating audit report:', err);
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      setReportError(serverMsg || 'An error occurred while compiling the audit report and PDF.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  // Toggle finding expanded state
  const toggleFindingExpand = (id) => {
    setExpandedFindings(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Copy structured summary to clipboard
  const handleCopySummary = async () => {
    if (!summaryData) return;
    const parts = [
      `OVERALL SUMMARY:\n${summaryData.overall_summary}\n`,
      `KEY POINTS:\n${(summaryData.key_points || []).map((kp, i) => `${i + 1}. ${kp}`).join('\n')}\n`,
      `MAIN TOPICS:\n${(summaryData.main_topics || []).join(', ')}`
    ];
    if (summaryData.section_summaries && summaryData.section_summaries.length > 0) {
      parts.push(`\nSECTION SUMMARIES:\n` + summaryData.section_summaries.map(s => `• ${s.section_title}: ${s.summary}`).join('\n\n'));
    }
    try {
      await navigator.clipboard.writeText(parts.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch (err) {
      console.error('Failed to copy summary:', err);
    }
  };

  // Evidence Explorer: Unique categories present in returned findings
  const uniqueCategories = useMemo(() => {
    if (!analysisData || !analysisData.findings) return [];
    const set = new Set(analysisData.findings.map(f => f.category));
    return Array.from(set).sort();
  }, [analysisData]);

  // Evidence Explorer: Filtered and sorted findings
  const filteredFindings = useMemo(() => {
    if (!analysisData || !analysisData.findings) return [];

    let list = [...analysisData.findings];

    // Filter by Category
    if (categoryFilter !== 'all') {
      list = list.filter(f => f.category === categoryFilter);
    }

    // Filter by Dimension (bias / toxicity / both)
    if (dimensionFilter !== 'all') {
      if (dimensionFilter === 'both') {
        list = list.filter(f => f.dimension === 'both');
      } else if (dimensionFilter === 'bias') {
        list = list.filter(f => f.dimension === 'bias' || f.dimension === 'both');
      } else if (dimensionFilter === 'toxicity') {
        list = list.filter(f => f.dimension === 'toxicity' || f.dimension === 'both');
      }
    }

    // Filter by Classification (explicit / implicit / ambiguous / not_applicable)
    if (classificationFilter !== 'all') {
      list = list.filter(f => f.classification === classificationFilter);
    }

    // Filter by Confidence
    if (confidenceFilter !== 'all') {
      list = list.filter(f => f.confidence === confidenceFilter);
    }

    // Filter by Search Query (searches in quote, explanation, or concern type)
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      list = list.filter(f => 
        (f.quote && f.quote.toLowerCase().includes(q)) ||
        (f.explanation && f.explanation.toLowerCase().includes(q)) ||
        (f.concern_type && f.concern_type.toLowerCase().includes(q)) ||
        (f.category && f.category.toLowerCase().includes(q))
      );
    }

    // Sort order
    if (sortOrder === 'category') {
      list.sort((a, b) => a.category.localeCompare(b.category));
    }
    // Default 'source' preserves source order from backend deduplicated list

    return list;
  }, [analysisData, categoryFilter, dimensionFilter, classificationFilter, confidenceFilter, searchFilter, sortOrder]);

  const currentPreviewCounts = getCounts(editedText);

  return (
    <div className="animate-fade-in max-w-5xl mx-auto space-y-8 pb-24 text-audit-container">
      {/* Header Banner */}
      <div className="glass px-8 py-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 rounded-2xl border border-[var(--glass-border)]">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shadow-lg shrink-0">
            <FileText size={28} />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight text-text">Text Bias Audit</h1>
              <span className="badge badge-pass text-xs">Phase T1 - T4 Complete</span>
            </div>
            <p className="text-text-muted text-base mt-1">
              Prepare documents, generate grounded summaries, conduct evidence-based audits, and export certified PDF reports.
            </p>
          </div>
        </div>

        {preparedData && (
          <button 
            onClick={handleResetSession}
            className="btn btn-secondary text-sm h-[42px] px-4 shrink-0 flex items-center gap-2"
          >
            <RefreshCw size={16} />
            Start New Input
          </button>
        )}
      </div>

      {globalError && (
        <div className="glass p-4 rounded-xl border border-red-500/30 bg-red-500/10 flex items-start gap-3 text-red-300">
          <AlertCircle size={20} className="shrink-0 mt-0.5" />
          <div className="text-sm">{globalError}</div>
        </div>
      )}

      {/* Main Preparation Section (When text is not yet prepared) */}
      {!preparedData ? (
        <div className="glass p-6 sm:p-8 rounded-2xl space-y-6">
          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-2 p-1.5 glass-subtle rounded-xl max-w-md border border-[var(--glass-border)]">
            <button
              type="button"
              onClick={() => { setActiveTab('paste'); setPasteError(''); setUploadError(''); }}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                activeTab === 'paste'
                  ? 'bg-[var(--accent)] text-white shadow-md'
                  : 'tba-tab-inactive'
              }`}
            >
              <Edit3 size={16} />
              Paste Text
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('upload'); setPasteError(''); setUploadError(''); }}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                activeTab === 'upload'
                  ? 'bg-[var(--accent)] text-white shadow-md'
                  : 'tba-tab-inactive'
              }`}
            >
              <FileUp size={16} />
              Upload Document
            </button>
          </div>

          {/* TAB 1: PASTE TEXT */}
          {activeTab === 'paste' && (
            <form onSubmit={handlePreparePastedText} className="space-y-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="pasted-text-input" className="font-semibold text-text">
                    Input Text
                  </label>
                  <div className="flex items-center gap-4">
                    <span className={`text-xs font-mono ${
                      pastedText.length > MAX_CHAR_LIMIT 
                        ? 'text-red-400 font-bold' 
                        : pastedText.length > MAX_CHAR_LIMIT * 0.9 
                          ? 'text-amber-400' 
                          : 'text-text-muted'
                    }`}>
                      {pastedText.length.toLocaleString()} / {MAX_CHAR_LIMIT.toLocaleString()} characters
                    </span>
                    {pastedText && (
                      <button
                        type="button"
                        onClick={handleClearPaste}
                        className="tba-clear-btn text-xs font-medium"
                      >
                        <Trash2 size={13} /> Clear
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  id="pasted-text-input"
                  rows={10}
                  className="text-audit-textarea font-sans custom-scrollbar resize-y"
                  placeholder="Paste policy documents, AI-generated responses, job postings, performance reviews, articles, or other text to prepare for bias analysis..."
                  value={pastedText}
                  onChange={(e) => {
                    setPastedText(e.target.value);
                    if (pasteError) setPasteError('');
                  }}
                  disabled={isProcessing}
                />
              </div>

              {pasteError && (
                <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm flex items-start gap-2.5">
                  <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-400" />
                  <span>{pasteError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-4 mt-2 border-t border-[var(--glass-border)]">
                <p className="text-xs text-text-muted flex items-center gap-1.5">
                  <Info size={14} className="shrink-0 text-indigo-400" />
                  <span>Supports up to 200,000 characters. Paragraph breaks and sentence structure are preserved.</span>
                </p>
                <button
                  type="submit"
                  disabled={isProcessing || !pastedText.trim() || pastedText.length > MAX_CHAR_LIMIT}
                  className="btn btn-primary h-[48px] px-8 text-sm font-semibold shrink-0 shadow-md flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Preparing Text...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={18} />
                      Prepare Text
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: UPLOAD DOCUMENT */}
          {activeTab === 'upload' && (
            <form onSubmit={handlePrepareDocument} className="space-y-6">
              {!selectedFile ? (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`border-2 rounded-2xl p-10 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                    isDragging
                      ? 'border-solid border-[var(--accent)] bg-[var(--accent)]/10 shadow-lg'
                      : 'border-dashed border-[var(--glass-border)] hover:border-[var(--accent)] hover:bg-[var(--hover-tonal)]'
                  }`}
                  onClick={() => document.getElementById('document-file-input')?.click()}
                >
                  <input
                    id="document-file-input"
                    type="file"
                    accept=".txt,.pdf,.docx"
                    className="hidden"
                    onChange={handleFileChange}
                    disabled={isProcessing}
                  />
                  <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mb-4">
                    <UploadCloud size={32} />
                  </div>
                  <h3 className="text-lg font-semibold text-text mb-1">
                    Drag and drop your document here
                  </h3>
                  <p className="text-text-muted text-sm mb-4">
                    Supported formats: <span className="font-semibold text-text">.txt</span>, <span className="font-semibold text-text">.pdf</span>, <span className="font-semibold text-text">.docx</span> (up to 10 MB)
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary text-sm px-5 h-[38px]"
                  >
                    Browse Files
                  </button>
                </div>
              ) : (
                <div className="glass-subtle p-5 rounded-2xl border border-[var(--glass-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
                      <FileCheck size={24} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-text truncate max-w-md">
                        {selectedFile.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5">
                        <span className="badge badge-neutral uppercase font-mono">
                          {selectedFile.name.split('.').pop()}
                        </span>
                        <span>•</span>
                        <span>{formatFileSize(selectedFile.size)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <label
                      htmlFor="document-file-input-replace"
                      className="btn btn-secondary text-xs px-3 h-[36px] cursor-pointer"
                    >
                      Replace
                    </label>
                    <input
                      id="document-file-input-replace"
                      type="file"
                      accept=".txt,.pdf,.docx"
                      className="hidden"
                      onChange={handleFileChange}
                      disabled={isProcessing}
                    />
                    <button
                      type="button"
                      onClick={handleClearFile}
                      className="btn text-xs px-3 h-[36px] text-red-400 hover:bg-red-500/10 border border-red-500/20"
                      title="Remove file"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              )}

              {uploadError && (
                <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm flex items-start gap-2.5">
                  <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-400" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-4 mt-2 border-t border-[var(--glass-border)]">
                <div className="text-xs text-text-muted flex items-center gap-1.5">
                  <Info size={14} className="shrink-0 text-indigo-400" />
                  <span>Text is extracted locally and validated. Scanned image-only PDFs require selectable text.</span>
                </div>
                <button
                  type="submit"
                  disabled={isProcessing || !selectedFile}
                  className="btn btn-primary h-[48px] px-8 text-sm font-semibold shrink-0 shadow-md flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Extracting Document...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={18} />
                      Prepare Text
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        /* Prepared / Extracted Preview & Summarization Section */
        <div className="space-y-8 animate-slide-up">
          {/* Metadata and Stats Card */}
          <div className="glass p-6 rounded-2xl border border-[var(--glass-border)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--glass-border)]">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Extracted Document Content
                </span>
                <h2 className="text-xl font-bold text-text mt-0.5">
                  Prepared Text Preview
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge badge-pass flex items-center gap-1.5 py-1 px-3">
                  <CheckCircle2 size={13} />
                  Validated & Extracted
                </span>
                <span className="badge badge-neutral py-1 px-3">
                  {preparedData.input_type === 'document' ? `File: ${preparedData.filename}` : 'Direct Text Input'}
                </span>
              </div>
            </div>

            {/* Metrics Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="tba-metric-chip p-3.5 rounded-xl">
                <div className="text-xs tba-metric-label font-medium">Characters</div>
                <div className="text-xl font-bold tba-metric-value mt-1">
                  {currentPreviewCounts.chars.toLocaleString()}
                </div>
              </div>
              <div className="tba-metric-chip p-3.5 rounded-xl">
                <div className="text-xs tba-metric-label font-medium">Paragraphs</div>
                <div className="text-xl font-bold tba-metric-value mt-1">
                  {currentPreviewCounts.paragraphs.toLocaleString()}
                </div>
              </div>
              <div className="tba-metric-chip p-3.5 rounded-xl">
                <div className="text-xs tba-metric-label font-medium">Input Type</div>
                <div className="text-sm font-semibold tba-metric-value capitalize mt-1.5">
                  {preparedData.input_type || 'Text'}
                </div>
              </div>
              <div className="tba-metric-chip p-3.5 rounded-xl">
                <div className="text-xs tba-metric-label font-medium">Status</div>
                <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5">
                  Ready for Summary
                </div>
              </div>
            </div>
          </div>

          {/* Editable Preview Editor */}
          <div className="glass p-6 rounded-2xl border border-[var(--glass-border)] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-text text-base">Editable Text Buffer</h3>
                <p className="text-xs text-text-muted">
                  You can edit or refine the text below before generating an AI summary. Modifying text automatically invalidates previous summaries.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="btn btn-secondary text-xs h-[36px] px-3 flex items-center gap-1.5"
                >
                  {copiedText ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  {copiedText ? 'Copied!' : 'Copy Text'}
                </button>
              </div>
            </div>

            <textarea
              rows={12}
              className="text-audit-textarea font-mono custom-scrollbar resize-y"
              value={editedText}
              onChange={handleTextChange}
              placeholder="Extracted text preview..."
            />

            {summaryNotice && (
              <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs flex items-center gap-2">
                <Info size={16} className="shrink-0 text-amber-400" />
                <span>{summaryNotice}</span>
              </div>
            )}

            {analysisNotice && (
              <div className="p-3.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 text-xs flex items-center gap-2">
                <Info size={16} className="shrink-0 text-indigo-400" />
                <span>{analysisNotice}</span>
              </div>
            )}

            {/* Preparation Action Bar */}
            <div className="pt-4 mt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-t border-[var(--glass-border)]">
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <Lock size={15} className="text-indigo-400 shrink-0" />
                <span>All summarization and bias audits run 100% locally via Ollama. No data leaves your machine.</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleResetSession}
                  className="btn btn-secondary text-sm h-[46px] px-4 flex items-center justify-center gap-2 shrink-0"
                >
                  <RefreshCw size={15} />
                  Change Input
                </button>

                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  disabled={isSummarizing || isAnalyzing || !editedText.trim() || editedText.length > MAX_CHAR_LIMIT}
                  className="btn btn-secondary text-sm h-[46px] px-5 font-semibold flex items-center justify-center gap-2 shrink-0 hover:border-indigo-400"
                  title="Generate structured document summary"
                >
                  {isSummarizing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                      Summarizing...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} className="text-indigo-500" />
                      Generate Summary
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleAnalyzeText}
                  disabled={isAnalyzing || isSummarizing || !editedText.trim() || editedText.length > MAX_CHAR_LIMIT}
                  className="btn btn-primary h-[46px] px-6 text-sm font-semibold flex-1 sm:flex-none flex items-center justify-center gap-2 bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-600 hover:from-violet-700 hover:to-indigo-700 shadow-lg shrink-0 transition-all rounded-xl"
                  title="Run evidence-based bias and toxicity analysis"
                >
                  {isAnalyzing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Analyzing Bias...
                    </>
                  ) : (
                    <>
                      <ShieldAlert size={17} />
                      Analyze Text
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Summarization Error Banner */}
          {summaryError && (
            <div className="glass p-5 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-200 space-y-2">
              <div className="flex items-center gap-2.5 font-semibold text-sm text-red-300">
                <AlertCircle size={18} className="shrink-0 text-red-400" />
                <span>Summary Generation Error</span>
              </div>
              <p className="text-xs text-red-300/90 leading-relaxed pl-7">
                {summaryError}
              </p>
              {(summaryError.includes('Ollama') || summaryError.includes('ollama')) && (
                <div className="text-xs text-text-muted pl-7 pt-1 space-y-1">
                  <div className="font-medium text-text">Setup instructions for local Ollama:</div>
                  <ul className="list-disc list-inside space-y-0.5 text-text-muted">
                    <li>Start the local Ollama daemon: <code className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-indigo-300">ollama serve</code></li>
                    <li>Ensure the configured model is installed: <code className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-indigo-300">ollama pull llama3.2</code></li>
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Summarization Loading Shimmer */}
          {isSummarizing && (
            <div className="glass p-8 rounded-2xl border border-indigo-500/30 space-y-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                <h3 className="font-semibold text-text text-base">Synthesizing Document Locally with Ollama...</h3>
              </div>
              <p className="text-xs text-text-muted">
                Extracting central themes, grounding claims, and compiling structured key points without bias evaluation...
              </p>
              <div className="space-y-2 pt-2">
                <div className="h-4 bg-white/10 rounded-lg w-full" />
                <div className="h-4 bg-white/10 rounded-lg w-5/6" />
                <div className="h-4 bg-white/10 rounded-lg w-4/6" />
              </div>
            </div>
          )}

          {/* PHASE T2: STRUCTURED DOCUMENT SUMMARY OUTPUT */}
          {summaryData && !isSummarizing && (
            <div className="space-y-6 animate-slide-up">
              {/* Summary Header Card */}
              <div className="glass p-6 sm:p-7 rounded-2xl border border-[var(--glass-border)] space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--glass-border)]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shadow-sm shrink-0">
                      <Sparkles size={20} />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-text">Document Summary</h2>
                      <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5">
                        <span className="text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 size={13} /> Grounded Summary
                        </span>
                        <span>•</span>
                        <span>Model: {summaryData.model || 'Local Model'} ({summaryData.provider || 'Ollama Local'})</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="btn btn-secondary text-xs h-[36px] px-3.5 flex items-center gap-1.5"
                    >
                      {copiedSummary ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                      {copiedSummary ? 'Summary Copied!' : 'Copy Summary'}
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateSummary}
                      className="btn btn-secondary text-xs h-[36px] px-3 flex items-center gap-1.5"
                      title="Re-generate summary"
                    >
                      <RefreshCw size={14} />
                      Re-run
                    </button>
                  </div>
                </div>

                {/* 1. Overall Summary */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Central Message
                  </span>
                  <div className="tba-summary-box p-4 rounded-xl leading-relaxed text-sm sm:text-base font-normal shadow-sm">
                    {summaryData.overall_summary || 'No summary text returned.'}
                  </div>
                </div>

                {/* 2. Main Topics */}
                {summaryData.main_topics && summaryData.main_topics.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      <Tag size={13} />
                      Main Topics
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {summaryData.main_topics.map((topic, idx) => (
                        <span
                          key={idx}
                          className="tba-topic-tag px-3.5 py-1.5 rounded-full text-xs font-semibold"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Key Points */}
                {summaryData.key_points && summaryData.key_points.length > 0 && (
                  <div className="space-y-3 pt-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      <ListChecks size={14} />
                      Key Points
                    </div>
                    <ul className="space-y-2.5">
                      {summaryData.key_points.map((point, idx) => (
                        <li 
                          key={idx}
                          className="tba-key-point flex items-start gap-3 p-3.5 rounded-xl text-sm leading-relaxed shadow-sm"
                        >
                          <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 4. Section Summaries */}
                {summaryData.section_summaries && summaryData.section_summaries.length > 0 && (
                  <div className="space-y-3 pt-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                      <Layers size={14} />
                      Section Summaries ({summaryData.section_summaries.length})
                    </div>
                    <div className="space-y-3">
                      {summaryData.section_summaries.map((sec, idx) => (
                        <div
                          key={idx}
                          className="tba-section-card p-4 rounded-xl space-y-1.5 shadow-sm"
                        >
                          <h4 className="font-semibold text-sm flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-sky-500" />
                            {sec.section_title || `Section ${idx + 1}`}
                          </h4>
                          <p className="text-xs leading-relaxed pl-4">
                            {sec.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Grounding and Privacy Guarantee Note */}
                <div className="tba-disclaimer-box p-4 rounded-xl text-xs flex items-start gap-2.5 mt-4 leading-relaxed">
                  <Info size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Local Processing & Factual Grounding: </span>
                    Summary was generated 100% locally on your device using Ollama ({summaryData.model || 'local model'}) with zero cloud transmission. Grounding is strictly restricted to claims in the source text. Potential bias evaluation and context-aware text analysis are separate local analytical dimensions.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* PHASE T3: TEXT BIAS & TOXICITY ANALYSIS OUTPUT                            */}
          {/* ========================================================================= */}

          {/* Analysis Error Banner */}
          {analysisError && (
            <div className="glass p-5 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-200 space-y-2 animate-slide-up">
              <div className="flex items-center gap-2.5 font-semibold text-sm text-red-300">
                <AlertCircle size={18} className="shrink-0 text-red-400" />
                <span>Text Bias Analysis Error</span>
              </div>
              <p className="text-xs text-red-300/90 leading-relaxed pl-7">
                {analysisError}
              </p>
              {(analysisError.includes('Ollama') || analysisError.includes('ollama')) && (
                <div className="text-xs text-text-muted pl-7 pt-1 space-y-1">
                  <div className="font-medium text-text">Local Ollama troubleshooting:</div>
                  <ul className="list-disc list-inside space-y-0.5 text-text-muted">
                    <li>Ensure the local Ollama daemon is running: <code className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-indigo-300">ollama serve</code></li>
                    <li>Ensure the configured model is installed: <code className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-indigo-300">ollama pull llama3.2</code></li>
                    <li>Verify the Ollama port is accessible at <code className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-indigo-300">http://localhost:11434</code></li>
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Analysis Loading Shimmer */}
          {isAnalyzing && (
            <div className="glass p-8 rounded-2xl border border-violet-500/30 space-y-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-violet-400 border-t-transparent rounded-full animate-spin" />
                <h3 className="font-semibold text-text text-base">Auditing Text for Potential Bias & Toxicity Locally...</h3>
              </div>
              <p className="text-xs text-text-muted">
                Evaluating 15 context-aware bias and toxicity categories, checking explicit vs. implicit framing, and grounding evidence with local Ollama...
              </p>
              <div className="space-y-2 pt-2">
                <div className="h-4 bg-white/10 rounded-lg w-full" />
                <div className="h-4 bg-white/10 rounded-lg w-5/6" />
                <div className="h-4 bg-white/10 rounded-lg w-4/6" />
              </div>
            </div>
          )}

          {/* Completed Phase T3 Analysis Output */}
          {analysisData && !isAnalyzing && (
            <div className="space-y-8 animate-slide-up">
              {/* Analysis Header Card */}
              <div className="glass p-6 sm:p-7 rounded-2xl border border-[var(--glass-border)] space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--glass-border)]">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-600 flex items-center justify-center text-white shadow-md shrink-0">
                      <ShieldAlert size={24} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-bold text-text">Text Bias & Toxicity Analysis</h2>
                        <span className="badge badge-pass text-xs">Phase T3</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted mt-0.5">
                        <span className="text-indigo-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 size={13} /> Evidence-Grounded Audit
                        </span>
                        <span>•</span>
                        <span>Model: {analysisData.metadata?.model_used || 'llama3.2:latest'} ({analysisData.metadata?.provider || 'Ollama Local'})</span>
                        <span>•</span>
                        <span>{analysisData.total_findings} distinct finding{analysisData.total_findings === 1 ? '' : 's'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAnalyzeText}
                      disabled={isAnalyzing || isGeneratingReport}
                      className="btn btn-secondary text-xs h-[36px] px-3.5 flex items-center gap-1.5"
                      title="Re-run text bias analysis"
                    >
                      <RefreshCw size={14} />
                      Re-run Analysis
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateReport}
                      disabled={isGeneratingReport || isAnalyzing}
                      className="btn btn-primary text-xs h-[36px] px-3.5 flex items-center gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm hover:from-violet-700 hover:to-indigo-700 rounded-lg"
                      title="Generate official audit report and downloadable PDF"
                    >
                      {isGeneratingReport ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Compiling Report...
                        </>
                      ) : (
                        <>
                          <FileText size={14} />
                          Generate Report
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* 1. OVERALL ASSESSMENT BANNER */}
                <div className={`tba-assessment-card ${
                  analysisData.assessment === 'Potential concerns identified'
                    ? 'assessment-concerns'
                    : analysisData.assessment === 'No clear concerns identified in the analyzed text'
                      ? 'assessment-clean'
                      : 'assessment-inconclusive'
                } space-y-3.5`}>
                  <div className="flex items-start gap-3">
                    {analysisData.assessment === 'Potential concerns identified' && (
                      <AlertTriangle size={24} className="text-amber-500 shrink-0 mt-0.5" />
                    )}
                    {analysisData.assessment === 'No clear concerns identified in the analyzed text' && (
                      <CheckCircle2 size={24} className="text-emerald-500 shrink-0 mt-0.5" />
                    )}
                    {analysisData.assessment === 'Inconclusive — more context needed' && (
                      <HelpCircle size={24} className="text-indigo-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                        Overall Analytical Assessment
                      </span>
                      <h3 className="text-lg sm:text-xl font-bold text-text">
                        {analysisData.assessment}
                      </h3>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-text pl-9">
                    {analysisData.assessment_explanation || 'Assessment completed based on the provided document text.'}
                  </p>

                  <div className="pt-3 pl-9 text-xs text-text-muted border-t border-[var(--glass-border)] flex items-start gap-2">
                    <Info size={14} className="shrink-0 mt-0.5 text-indigo-400" />
                    <span>
                      <strong className="text-text font-semibold">Core Principle & Boundary: </strong>
                      AI identifies and explains potential concerns. It does not automatically establish intent, prove legal discrimination, or make consequential decisions. A clean result means no clear concerns were identified in the submitted text, not that the text is guaranteed bias-free.
                    </span>
                  </div>
                </div>

                {/* 2. STATISTICAL METRICS SUMMARY CHIPS */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
                  <div className="tba-metric-chip p-3.5 rounded-xl">
                    <div className="text-xs tba-metric-label font-medium">Total Findings</div>
                    <div className="text-xl font-bold tba-metric-value mt-1">
                      {analysisData.total_findings}
                    </div>
                  </div>
                  <div className="tba-metric-chip p-3.5 rounded-xl">
                    <div className="text-xs tba-metric-label font-medium">Bias Concerns</div>
                    <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                      {(analysisData.dimension_counts?.bias || 0) + (analysisData.dimension_counts?.both || 0)}
                    </div>
                  </div>
                  <div className="tba-metric-chip p-3.5 rounded-xl">
                    <div className="text-xs tba-metric-label font-medium">Toxicity & Abuse</div>
                    <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">
                      {(analysisData.dimension_counts?.toxicity || 0) + (analysisData.dimension_counts?.both || 0)}
                    </div>
                  </div>
                  <div className="tba-metric-chip p-3.5 rounded-xl">
                    <div className="text-xs tba-metric-label font-medium">Explicit Statements</div>
                    <div className="text-xl font-bold text-red-600 dark:text-red-400 mt-1">
                      {analysisData.classification_counts?.explicit || 0}
                    </div>
                  </div>
                  <div className="tba-metric-chip p-3.5 rounded-xl col-span-2 sm:col-span-1">
                    <div className="text-xs tba-metric-label font-medium">Implicit Framing</div>
                    <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                      {analysisData.classification_counts?.implicit || 0}
                    </div>
                  </div>
                </div>

                {/* ========================================================================= */}
                {/* 3. INTERACTIVE VISUALIZATIONS SECTION                                     */}
                {/* ========================================================================= */}
                <div className="space-y-4 pt-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 size={18} className="text-indigo-500" />
                    <h3 className="text-base font-bold text-text">Visual Analytical Breakdowns</h3>
                  </div>
                  <p className="text-xs text-text-muted">
                    Interactive visualizations derived strictly from actual model findings. Values reflect identified concerns, not calibrated probabilities.
                  </p>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* VISUALIZATION A: Category-wise Finding Counts */}
                    <div className="tba-chart-card space-y-3">
                      <div>
                        <h4 className="text-sm font-bold text-text">Finding Counts by Category</h4>
                        <p className="text-xs text-text-muted mt-0.5">
                          Distribution of distinct findings across bias and toxicity categories.
                        </p>
                      </div>

                      {analysisData.category_chart_data && analysisData.category_chart_data.length > 0 ? (
                        <div className="h-[260px] pt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              layout="vertical"
                              data={analysisData.category_chart_data}
                              margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--glass-border)" />
                              <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--tba-text-muted)', fontSize: 11 }} />
                              <YAxis 
                                type="category" 
                                dataKey="category" 
                                width={160} 
                                tick={{ fill: 'var(--tba-text-main)', fontSize: 11 }} 
                              />
                              <Tooltip 
                                cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                                contentStyle={{ 
                                  backgroundColor: 'var(--tba-card-bg)', 
                                  borderRadius: '10px', 
                                  border: '1px solid var(--tba-card-border)',
                                  color: 'var(--tba-text-main)',
                                  fontSize: '12px'
                                }} 
                              />
                              <Bar dataKey="count" name="Distinct Findings" fill="#6366F1" radius={[0, 4, 4, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-[180px] flex flex-col items-center justify-center text-center p-6 text-xs text-text-muted border border-dashed border-[var(--glass-border)] rounded-xl">
                          <CheckCircle2 size={24} className="text-emerald-500 mb-2 opacity-80" />
                          <span>No category-specific concerns identified in the analyzed text.</span>
                        </div>
                      )}
                    </div>

                    {/* VISUALIZATION B: Explicit vs. Implicit Classification */}
                    <div className="tba-chart-card space-y-3">
                      <div>
                        <h4 className="text-sm font-bold text-text">Explicit vs. Implicit Classification</h4>
                        <p className="text-xs text-text-muted mt-0.5">
                          Directly stated vs. indirect contextual framing across applicable findings.
                        </p>
                      </div>

                      {analysisData.total_findings > 0 ? (
                        <div className="h-[260px] pt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={analysisData.classification_chart_data}
                              margin={{ top: 10, right: 20, left: -10, bottom: 5 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
                              <XAxis dataKey="name" tick={{ fill: 'var(--tba-text-main)', fontSize: 11 }} />
                              <YAxis allowDecimals={false} tick={{ fill: 'var(--tba-text-muted)', fontSize: 11 }} />
                              <Tooltip 
                                cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                                contentStyle={{ 
                                  backgroundColor: 'var(--tba-card-bg)', 
                                  borderRadius: '10px', 
                                  border: '1px solid var(--tba-card-border)',
                                  color: 'var(--tba-text-main)',
                                  fontSize: '12px'
                                }} 
                              />
                              <Bar dataKey="value" name="Findings Count" radius={[4, 4, 0, 0]}>
                                {analysisData.classification_chart_data.map((entry, index) => {
                                  const colors = {
                                    explicit: '#EF4444',
                                    implicit: '#F59E0B',
                                    ambiguous: '#64748B',
                                    not_applicable: '#94A3B8'
                                  };
                                  return <Cell key={`cell-${index}`} fill={colors[entry.key] || '#6366F1'} />;
                                })}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-[180px] flex flex-col items-center justify-center text-center p-6 text-xs text-text-muted border border-dashed border-[var(--glass-border)] rounded-xl">
                          <CheckCircle2 size={24} className="text-emerald-500 mb-2 opacity-80" />
                          <span>No findings available for explicit/implicit classification.</span>
                        </div>
                      )}
                    </div>

                    {/* VISUALIZATION C: Bias vs. Toxicity Breakdown */}
                    <div className="tba-chart-card space-y-3 lg:col-span-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-text">Bias vs. Toxicity Dimension Breakdown</h4>
                          <p className="text-xs text-text-muted mt-0.5">
                            Separation of protected-group bias from harmful/abusive toxicity. Overlapping findings belong to both.
                          </p>
                        </div>
                        <span className="text-[11px] text-text-muted italic">
                          Counting Rule: Overlapping findings are counted in each applicable dimension.
                        </span>
                      </div>

                      {analysisData.total_findings > 0 ? (
                        <div className="h-[200px] pt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={analysisData.dimension_chart_data}
                              margin={{ top: 10, right: 30, left: -10, bottom: 5 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--glass-border)" />
                              <XAxis dataKey="name" tick={{ fill: 'var(--tba-text-main)', fontSize: 12 }} />
                              <YAxis allowDecimals={false} tick={{ fill: 'var(--tba-text-muted)', fontSize: 11 }} />
                              <Tooltip 
                                cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                                contentStyle={{ 
                                  backgroundColor: 'var(--tba-card-bg)', 
                                  borderRadius: '10px', 
                                  border: '1px solid var(--tba-card-border)',
                                  color: 'var(--tba-text-main)',
                                  fontSize: '12px'
                                }} 
                              />
                              <Bar dataKey="count" name="Findings Count" radius={[4, 4, 0, 0]}>
                                <Cell fill="#6366F1" />
                                <Cell fill="#E11D48" />
                                <Cell fill="#9333EA" />
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-[140px] flex flex-col items-center justify-center text-center p-6 text-xs text-text-muted border border-dashed border-[var(--glass-border)] rounded-xl">
                          <CheckCircle2 size={24} className="text-emerald-500 mb-2 opacity-80" />
                          <span>No bias or toxicity findings detected in the analyzed text.</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ========================================================================= */}
                {/* 4. EVIDENCE EXPLORER                                                      */}
                {/* ========================================================================= */}
                <div className="space-y-5 pt-4 border-t border-[var(--glass-border)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <ListChecks size={20} className="text-[var(--accent)]" />
                        <h3 className="text-lg font-bold text-text">Evidence Explorer</h3>
                        <span className="badge badge-neutral text-xs font-mono">
                          {filteredFindings.length} of {analysisData.total_findings}
                        </span>
                      </div>
                      <p className="text-xs text-text-muted mt-0.5">
                        Inspect exact source sentences, classification justifications, contextual uncertainty, and constructive alternatives.
                      </p>
                    </div>

                    {/* Sort Order Selector */}
                    <div className="flex items-center gap-2 self-start sm:self-center">
                      <ArrowUpDown size={14} className="text-text-muted" />
                      <span className="text-xs text-text-muted font-medium">Sort:</span>
                      <select
                        value={sortOrder}
                        onChange={(e) => setSortOrder(e.target.value)}
                        className="text-xs py-1 px-2.5 rounded-lg border border-[var(--glass-border)] bg-[var(--tba-chip-bg)] text-text outline-none cursor-pointer"
                      >
                        <option value="source">Document Order</option>
                        <option value="category">Category Name</option>
                      </select>
                    </div>
                  </div>

                  {/* Interactive Filters Toolbar */}
                  <div className="glass-subtle p-4 rounded-xl border border-[var(--glass-border)] space-y-3">
                    {/* Row 1: Search & Category Select */}
                    <div className="flex flex-col sm:flex-row gap-3">
                      <div className="relative flex-1">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input
                          type="text"
                          value={searchFilter}
                          onChange={(e) => setSearchFilter(e.target.value)}
                          placeholder="Search in excerpts, explanations, or concern types..."
                          className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-[var(--glass-border)] bg-[var(--tba-textarea-bg)] text-text placeholder:text-text-muted outline-none"
                        />
                        {searchFilter && (
                          <button
                            type="button"
                            onClick={() => setSearchFilter('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>

                      {uniqueCategories.length > 0 && (
                        <div className="sm:w-64">
                          <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            className="w-full py-2 px-3 text-xs rounded-xl border border-[var(--glass-border)] bg-[var(--tba-chip-bg)] text-text outline-none cursor-pointer"
                          >
                            <option value="all">All Categories ({analysisData.total_findings})</option>
                            {uniqueCategories.map(cat => (
                              <option key={cat} value={cat}>
                                {cat} ({analysisData.findings.filter(f => f.category === cat).length})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Row 2: Filter Pills (Dimension & Classification) */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--glass-border)]">
                      <span className="text-[11px] font-semibold uppercase text-text-muted tracking-wider mr-1">
                        Dimension:
                      </span>
                      <button
                        type="button"
                        onClick={() => setDimensionFilter('all')}
                        className={`tba-filter-pill ${dimensionFilter === 'all' ? 'active' : ''}`}
                      >
                        All Dimensions
                      </button>
                      <button
                        type="button"
                        onClick={() => setDimensionFilter('bias')}
                        className={`tba-filter-pill ${dimensionFilter === 'bias' ? 'active' : ''}`}
                      >
                        Bias Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setDimensionFilter('toxicity')}
                        className={`tba-filter-pill ${dimensionFilter === 'toxicity' ? 'active' : ''}`}
                      >
                        Toxicity Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setDimensionFilter('both')}
                        className={`tba-filter-pill ${dimensionFilter === 'both' ? 'active' : ''}`}
                      >
                        Overlapping (Both)
                      </button>

                      <div className="h-4 w-px bg-[var(--glass-border)] mx-1 hidden sm:block" />

                      <span className="text-[11px] font-semibold uppercase text-text-muted tracking-wider mr-1">
                        Framing:
                      </span>
                      <button
                        type="button"
                        onClick={() => setClassificationFilter('all')}
                        className={`tba-filter-pill ${classificationFilter === 'all' ? 'active' : ''}`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setClassificationFilter('explicit')}
                        className={`tba-filter-pill ${classificationFilter === 'explicit' ? 'active' : ''}`}
                      >
                        Explicit
                      </button>
                      <button
                        type="button"
                        onClick={() => setClassificationFilter('implicit')}
                        className={`tba-filter-pill ${classificationFilter === 'implicit' ? 'active' : ''}`}
                      >
                        Implicit
                      </button>
                      <button
                        type="button"
                        onClick={() => setClassificationFilter('ambiguous')}
                        className={`tba-filter-pill ${classificationFilter === 'ambiguous' ? 'active' : ''}`}
                      >
                        Ambiguous
                      </button>

                      {/* Reset Filters button if any filter is active */}
                      {(categoryFilter !== 'all' || dimensionFilter !== 'all' || classificationFilter !== 'all' || confidenceFilter !== 'all' || searchFilter) && (
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryFilter('all');
                            setDimensionFilter('all');
                            setClassificationFilter('all');
                            setConfidenceFilter('all');
                            setSearchFilter('');
                          }}
                          className="text-xs text-[var(--accent)] hover:underline ml-auto font-medium"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Findings Cards List */}
                  {filteredFindings.length > 0 ? (
                    <div className="space-y-4">
                      {filteredFindings.map((finding) => {
                        const isExpanded = expandedFindings[finding.id] !== false; // expanded by default

                        return (
                          <div 
                            key={finding.id}
                            className="tba-finding-card space-y-4 shadow-sm"
                          >
                            {/* Card Header */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--glass-border)]">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                                    {finding.category}
                                  </span>
                                  <span className="text-sm font-bold text-text">
                                    {finding.concern_type}
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
                                {/* Dimension badge */}
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                  finding.dimension === 'toxicity' 
                                    ? 'tba-badge-toxicity' 
                                    : finding.dimension === 'both' 
                                      ? 'tba-badge-both' 
                                      : 'tba-badge-bias'
                                }`}>
                                  {finding.dimension === 'both' ? 'Bias & Toxicity' : finding.dimension === 'toxicity' ? 'Toxicity' : 'Bias Concern'}
                                </span>

                                {/* Classification badge */}
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                  finding.classification === 'explicit' 
                                    ? 'tba-badge-explicit' 
                                    : finding.classification === 'implicit' 
                                      ? 'tba-badge-implicit' 
                                      : 'tba-badge-ambiguous'
                                }`}>
                                  {finding.classification === 'explicit' ? 'Explicit' : finding.classification === 'implicit' ? 'Implicit' : 'Ambiguous'}
                                </span>

                                {/* Confidence badge */}
                                {finding.confidence && (
                                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-500/10 text-text-muted border border-slate-500/20">
                                    {finding.confidence} Confidence
                                  </span>
                                )}

                                {/* Location chip */}
                                {finding.source_location && (
                                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-black/10 text-text-muted border border-[var(--glass-border)]">
                                    {finding.source_location}
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() => toggleFindingExpand(finding.id)}
                                  className="text-text-muted hover:text-text p-1 ml-1"
                                  title={isExpanded ? 'Collapse card' : 'Expand card'}
                                >
                                  {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                </button>
                              </div>
                            </div>

                            {/* Exact Verbatim Excerpt */}
                            <div className="space-y-1.5">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                                <FileText size={12} />
                                Exact Source Excerpt (Ground Truth)
                              </span>
                              <div className="tba-quote-box text-sm leading-relaxed italic">
                                &ldquo;{finding.quote}&rdquo;
                              </div>
                            </div>

                            {/* Detailed Explanation and Safeguards (Collapsible) */}
                            {isExpanded && (
                              <div className="space-y-3.5 pt-1 animate-fade-in text-xs leading-relaxed">
                                {/* Explanation */}
                                <div className="space-y-1">
                                  <span className="font-semibold text-text uppercase tracking-wider text-[11px] block">
                                    Why this wording may be concerning
                                  </span>
                                  <p className="text-text-muted">
                                    {finding.explanation}
                                  </p>
                                </div>

                                {/* Context & Uncertainty Safeguard */}
                                {finding.context_and_uncertainty && (
                                  <div className="p-3 rounded-xl bg-slate-500/5 border border-[var(--glass-border)] space-y-1">
                                    <span className="font-semibold text-text text-[11px] flex items-center gap-1.5">
                                      <Info size={13} className="text-indigo-400" />
                                      Context & Alternative Interpretations
                                    </span>
                                    <p className="text-text-muted">
                                      {finding.context_and_uncertainty}
                                    </p>
                                  </div>
                                )}

                                {/* Classification Reason */}
                                {finding.classification_reason && (
                                  <div className="text-text-muted">
                                    <strong className="text-text font-medium">Classification Basis: </strong>
                                    {finding.classification_reason}
                                  </div>
                                )}

                                {/* Neutral Rewrite Suggestion (Optional, Non-Destructive) */}
                                {finding.neutral_rewrite && (
                                  <div className="tba-rewrite-box space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                                        <Sparkles size={13} />
                                        Constructive Neutral Rewrite (Optional Suggestion)
                                      </span>
                                      <span className="text-[10px] text-emerald-600/80 italic">
                                        Source text is preserved
                                      </span>
                                    </div>
                                    <p className="text-sm font-sans text-text leading-relaxed">
                                      &ldquo;{finding.neutral_rewrite}&rdquo;
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Empty filtered state */
                    <div className="p-8 rounded-2xl border border-dashed border-[var(--glass-border)] text-center space-y-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-500/10 text-slate-400 mx-auto flex items-center justify-center">
                        <Filter size={22} />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-semibold text-text text-sm">No findings match the selected filters</h4>
                        <p className="text-xs text-text-muted max-w-sm mx-auto">
                          Try relaxing your search query or selecting &quot;All&quot; across category, dimension, or classification filters.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter('all');
                          setDimensionFilter('all');
                          setClassificationFilter('all');
                          setConfidenceFilter('all');
                          setSearchFilter('');
                        }}
                        className="btn btn-secondary text-xs h-[34px] px-4"
                      >
                        Reset All Filters
                      </button>
                    </div>
                  )}
                </div>

                  {/* PHASE T4: REPORT COMPILATION ACTION CARD */}
                  <div className="glass-subtle p-5 rounded-2xl border border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-6">
                    <div className="space-y-1 max-w-xl">
                      <div className="flex items-center gap-2">
                        <span className="badge badge-pass text-xs">Phase T4</span>
                        <h4 className="text-sm font-bold text-text">Compile Certified Audit Report & PDF</h4>
                      </div>
                      <p className="text-xs text-text-muted">
                        Synthesize your document summary, 15-category bias & toxicity metrics, verbatim quotations, and human-review considerations into an executive-ready PDF report.
                      </p>
                      <div className="pt-2">
                        <input
                          type="text"
                          value={reportTitle}
                          onChange={(e) => setReportTitle(e.target.value)}
                          placeholder="Report Title (e.g., HR Policy Review Audit Report)..."
                          className="w-full sm:w-80 py-1.5 px-3 text-xs rounded-xl border border-[var(--glass-border)] bg-[var(--tba-textarea-bg)] text-text outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleGenerateReport}
                      disabled={isGeneratingReport || isAnalyzing}
                      className="btn btn-primary h-[44px] px-6 text-xs font-semibold flex items-center justify-center gap-2 bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-600 text-white shadow-md hover:from-violet-700 hover:to-indigo-700 transition-all rounded-xl shrink-0"
                    >
                      {isGeneratingReport ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Generating Report & PDF...
                        </>
                      ) : (
                        <>
                          <FileText size={16} />
                          Generate Audit Report
                        </>
                      )}
                    </button>
                  </div>

                  {/* Audit Integrity & Privacy Notice */}
                  <div className="tba-disclaimer-box p-4 rounded-xl text-xs flex items-start gap-2.5 mt-4 leading-relaxed">
                    <Lock size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Local Execution & Neutrality Guarantee: </span>
                      Analysis was computed locally via Ollama ({analysisData.metadata?.model_used || 'llama3.2'}). Submitted documents are never stored or sent to external servers. The model highlights potential language patterns for human review and does not establish verified intent, legal wrongdoing, or consequential decisions.
                    </div>
                  </div>
                </div>

              {/* ========================================================================= */}
              {/* PHASE T4: REPORT OUTPUT & PDF EXPORT SECTION                              */}
              {/* ========================================================================= */}

              {/* Stale Report Invalidation Notice */}
              {reportNotice && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs flex items-center gap-2">
                  <Info size={16} className="shrink-0 text-amber-400" />
                  <span>{reportNotice}</span>
                </div>
              )}

              {/* Report Generation Error Banner */}
              {reportError && (
                <div className="glass p-5 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-200 space-y-2 animate-slide-up">
                  <div className="flex items-center gap-2.5 font-semibold text-sm text-red-300">
                    <AlertCircle size={18} className="shrink-0 text-red-400" />
                    <span>Report Generation Error</span>
                  </div>
                  <p className="text-xs text-red-300/90 leading-relaxed pl-7">
                    {reportError}
                  </p>
                </div>
              )}

              {/* Report Generation Loading Shimmer */}
              {isGeneratingReport && (
                <div className="glass p-8 rounded-2xl border border-indigo-500/30 space-y-4 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                    <h3 className="font-semibold text-text text-base">Compiling Official Audit Report & High-Resolution PDF...</h3>
                  </div>
                  <p className="text-xs text-text-muted">
                    Formatting executive summary, generating publication-ready vector charts, assembling verbatim evidence tables, and applying cryptographic local signatures...
                  </p>
                  <div className="space-y-2 pt-2">
                    <div className="h-4 bg-white/10 rounded-lg w-full" />
                    <div className="h-4 bg-white/10 rounded-lg w-5/6" />
                    <div className="h-4 bg-white/10 rounded-lg w-4/6" />
                  </div>
                </div>
              )}

              {/* Render Structured Report Preview & PDF Export */}
              {reportData && !isGeneratingReport && (
                <TextAuditReportPreview
                  reportData={reportData}
                  preparedData={preparedData}
                  summaryData={summaryData}
                  analysisData={analysisData}
                  onRegenerate={handleGenerateReport}
                  reportTitle={reportTitle}
                  setReportTitle={setReportTitle}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TextBiasAudit;
