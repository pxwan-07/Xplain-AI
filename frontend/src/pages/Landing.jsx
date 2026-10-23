import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { AuditContext } from '../context/AuditContext';
import { 
  Plus, 
  Database, 
  Trash2, 
  ArrowRight, 
  Activity, 
  ShieldCheck, 
  Zap, 
  FileText, 
  Edit3, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  X,
  Sparkles
} from 'lucide-react';

const formatDate = (dateStr) => {
  if (!dateStr) return 'Recently';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Recently';
    return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } catch {
    return 'Recently';
  }
};

const Landing = () => {
  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const { auditState, createAudit, loadAudit, deleteAudit, renameAudit } = useContext(AuditContext);
  const navigate = useNavigate();

  // Notification Banner
  const [notification, setNotification] = useState(null); // { type: 'success' | 'error', message: string }

  // Delete Modal State
  const [auditToDelete, setAuditToDelete] = useState(null); // { auditId: string, name: string }
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Rename Modal State
  const [auditToRename, setAuditToRename] = useState(null); // { auditId: string, currentName: string }
  const [renameInput, setRenameInput] = useState('');
  const [renameError, setRenameError] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  // Create Modal State
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newAuditName, setNewAuditName] = useState('');
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  const fetchAudits = async () => {
    try {
      const res = await api.get('/audits/');
      if (res.data.status === 'success') {
        setAudits(res.data.data.audits || []);
      }
    } catch (err) {
      console.error("Failed to fetch audits", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAudits();
  }, []);

  const handleOpenCreateModal = () => {
    setNewAuditName('');
    setIsCreatingNew(true);
  };

  const confirmCreateNew = async (e) => {
    if (e) e.preventDefault();
    if (isSubmittingCreate) return;
    setIsSubmittingCreate(true);
    try {
      const trimmed = newAuditName.trim();
      const finalName = trimmed ? trimmed.slice(0, 100) : "Untitled Audit";
      await createAudit(finalName);
      setIsCreatingNew(false);
      navigate('/upload');
    } catch (err) {
      console.error("Failed to create new audit", err);
      navigate('/upload');
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleLoad = async (auditId) => {
    await loadAudit(auditId);
    navigate('/dataset');
  };

  const initiateDelete = (audit) => {
    setDeleteError('');
    setAuditToDelete({ auditId: audit.auditId, name: audit.name });
  };

  const confirmDelete = async () => {
    if (!auditToDelete || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');

    try {
      const res = await deleteAudit(auditToDelete.auditId);
      if (res && res.success) {
        const deletedName = auditToDelete.name || 'Untitled Audit';
        // Immediately remove audit from visible list
        setAudits((prev) => prev.filter((a) => a.auditId !== auditToDelete.auditId));
        setAuditToDelete(null);
        showNotification('success', `Audit "${deletedName}" was successfully removed.`);
        // Synchronize with backend list
        await fetchAudits();
      } else if (res && (res.error === 'Audit not found' || res.status === 404)) {
        // Already removed on server: clean up from visible list immediately
        setAudits((prev) => prev.filter((a) => a.auditId !== auditToDelete.auditId));
        setAuditToDelete(null);
        showNotification('success', `Audit removed.`);
        await fetchAudits();
      } else {
        const errorMsg = res?.error || 'Failed to delete audit from server.';
        setDeleteError(errorMsg);
      }
    } catch (err) {
      if (err.response?.status === 404 || err.response?.data?.message === 'Audit not found') {
        setAudits((prev) => prev.filter((a) => a.auditId !== auditToDelete.auditId));
        setAuditToDelete(null);
        showNotification('success', `Audit removed.`);
        await fetchAudits();
      } else {
        const errorMsg = err.response?.data?.message || err.message || 'Unexpected error while deleting audit.';
        setDeleteError(errorMsg);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const initiateRename = (audit) => {
    setAuditToRename({ auditId: audit.auditId, currentName: audit.name });
    setRenameInput(audit.name || 'Untitled Audit');
    setRenameError('');
  };

  const confirmRename = async (e) => {
    if (e) e.preventDefault();
    if (!auditToRename || isRenaming) return;

    const trimmed = renameInput.trim();
    if (!trimmed) {
      setRenameError('Audit name cannot be empty.');
      return;
    }
    if (trimmed.length > 100) {
      setRenameError('Audit name cannot exceed 100 characters.');
      return;
    }

    setIsRenaming(true);
    setRenameError('');

    try {
      const res = await renameAudit(auditToRename.auditId, trimmed);
      if (res && res.success) {
        // Immediately update name in local state
        setAudits((prev) =>
          prev.map((a) =>
            a.auditId === auditToRename.auditId
              ? { ...a, name: trimmed, updatedAt: new Date().toISOString() }
              : a
          )
        );
        setAuditToRename(null);
        showNotification('success', `Audit renamed to "${trimmed}".`);
        fetchAudits();
      } else {
        setRenameError(res?.error || 'Failed to rename audit.');
      }
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message || 'Error occurred while renaming audit.';
      setRenameError(errorMsg);
    } finally {
      setIsRenaming(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4 animate-fade-in">
        <div className="w-[40px] h-[40px] border-4 border-[var(--accent)] border-t-transparent rounded-full animate-spin"></div>
        <div className="text-text-muted font-medium mt-2">Loading Audits...</div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in max-w-5xl mx-auto space-y-8 pb-10">
      
      {/* Hero Header */}
      <div className="glass px-8 py-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap rounded-3xl">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-white shadow-lg">
            <Database size={28} />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text">Welcome to Xplain AI</h1>
            <p className="text-text-muted text-lg">Next-generation fairness and explainability auditing.</p>
          </div>
        </div>
        <button onClick={handleOpenCreateModal} className="btn btn-primary h-[48px] px-6 whitespace-nowrap hover:shadow-xl transition-all">
          <Plus size={20} strokeWidth={2.5} />
          New Audit
        </button>
      </div>

      {/* Feature Selection Workflows */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-slide-up">
        {/* Existing Dataset Bias Audit Entry */}
        <div className="glass p-7 rounded-2xl flex flex-col justify-between border border-[var(--glass-border)] hover:border-[var(--accent)]/50 transition-all duration-300">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-white shadow-md">
                <Database size={24} />
              </div>
              <span className="badge badge-pass text-xs">Tabular Data & Models</span>
            </div>
            <h2 className="text-xl font-bold text-text mb-2">Dataset Bias Audit</h2>
            <p className="text-text-muted text-sm leading-relaxed mb-6">
              Evaluate structured datasets and machine learning models for demographic disparities, disparate impact, and model explainability.
            </p>
          </div>
          <div className="pt-4 border-t border-[var(--glass-border)] flex items-center justify-between">
            <span className="text-xs text-text-muted">Historical & ML Auditing</span>
            <button onClick={handleOpenCreateModal} className="btn btn-primary h-[42px] px-5 text-sm font-semibold flex items-center gap-2">
              <Plus size={16} strokeWidth={2.5} />
              New Audit
            </button>
          </div>
        </div>

        {/* Text Bias Audit Entry */}
        <div className="glass p-7 rounded-2xl flex flex-col justify-between border border-[var(--glass-border)] hover:border-indigo-400/50 transition-all duration-300">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shadow-md">
                <FileText size={24} />
              </div>
              <span className="badge badge-pass text-xs">Text & Documents</span>
            </div>
            <h2 className="text-xl font-bold text-text mb-2">Text Bias Audit</h2>
            <p className="text-text-muted text-sm leading-relaxed mb-6">
              Analyze text and documents to understand their content and identify potentially biased language.
            </p>
          </div>
          <div className="pt-4 border-t border-[var(--glass-border)] flex items-center justify-between">
            <span className="text-xs text-text-muted">TXT, PDF & DOCX Input</span>
            <button 
              onClick={() => navigate('/text-bias-audit')} 
              className="btn btn-primary h-[42px] px-5 text-sm font-semibold flex items-center gap-2 bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600"
            >
              Open Text Audit
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Stats/Features Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 animate-slide-up stagger-1">
        <div className="glass-subtle p-6 rounded-2xl flex items-start gap-4 hover:-translate-y-1 transition-transform">
          <div className="w-10 h-10 rounded-full bg-[rgba(16,185,129,0.15)] text-success flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h3 className="font-semibold text-text mb-1">Fairness</h3>
            <p className="text-sm text-text-muted">Analyze demographic parity and disparate impact securely.</p>
          </div>
        </div>
        <div className="glass-subtle p-6 rounded-2xl flex items-start gap-4 hover:-translate-y-1 transition-transform stagger-2">
          <div className="w-10 h-10 rounded-full bg-[rgba(99,102,241,0.15)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Zap size={20} />
          </div>
          <div>
            <h3 className="font-semibold text-text mb-1">Explainability</h3>
            <p className="text-sm text-text-muted">Uncover feature attributions globally with SHAP integrations.</p>
          </div>
        </div>
        <div className="glass-subtle p-6 rounded-2xl flex items-start gap-4 hover:-translate-y-1 transition-transform stagger-3">
          <div className="w-10 h-10 rounded-full bg-[rgba(245,158,11,0.15)] text-warning flex items-center justify-center shrink-0">
            <Activity size={20} />
          </div>
          <div>
            <h3 className="font-semibold text-text mb-1">Insights</h3>
            <p className="text-sm text-text-muted">Synthesize complex intersections into actionable PDF reports.</p>
          </div>
        </div>
      </div>

      {/* Recent Audits Section */}
      <div className="flex flex-col gap-4 pt-4 animate-slide-up stagger-2">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-text">Recent Audits</h2>
            {audits.length > 0 && (
              <span className="badge badge-neutral text-xs px-2.5 py-0.5">
                {audits.length} {audits.length === 1 ? 'audit' : 'audits'}
              </span>
            )}
          </div>
        </div>

        {/* Global Notification Banner */}
        {notification && (
          <div 
            className={`p-3.5 px-4 rounded-xl flex items-center justify-between gap-3 text-sm animate-fade-in border shadow-sm ${
              notification.type === 'success' 
                ? 'bg-success/15 border-success/30 text-success' 
                : 'bg-danger/15 border-danger/30 text-danger'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {notification.type === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0" />
              ) : (
                <AlertCircle size={18} className="shrink-0" />
              )}
              <span className="font-medium">{notification.message}</span>
            </div>
            <button 
              onClick={() => setNotification(null)}
              className="p-1 rounded-md hover:bg-black/10 transition-colors"
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        )}
        
        {audits.length === 0 ? (
          <div className="glass text-center px-6 py-16 flex flex-col items-center justify-center mt-2 border-dashed border-2 border-[var(--glass-border)] rounded-2xl">
            <div className="w-16 h-16 rounded-full glass-strong flex items-center justify-center mb-5 shadow-lg text-[var(--accent)]">
              <Database size={28} />
            </div>
            <h3 className="text-xl font-bold mb-2 text-text">No Audits Found</h3>
            <p className="text-text-muted mb-6 max-w-[400px] mx-auto text-center text-sm leading-relaxed">
              Create your first audit to get started evaluating models and datasets for fairness and explainability.
            </p>
            <button onClick={handleOpenCreateModal} className="btn btn-primary h-[44px] px-6 text-sm font-semibold">
              <Plus size={18} />
              Create Audit
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {audits.map((audit) => {
              const isActive = auditState.auditId === audit.auditId;
              return (
                <div 
                  key={audit.auditId} 
                  className={`glass p-4 sm:p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-200 border ${
                    isActive 
                      ? 'border-[var(--accent)] shadow-[0_0_24px_rgba(99,102,241,0.18)] bg-[rgba(99,102,241,0.04)]' 
                      : 'border-[var(--glass-border)] hover:border-[var(--glass-border-highlight)] hover:shadow-md'
                  }`}
                >
                  {/* Left Column: Title & Metadata */}
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-[rgba(99,102,241,0.12)] text-[var(--accent)] flex items-center justify-center shrink-0 border border-[var(--glass-border)]">
                      <Database size={18} />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 
                          className="text-base sm:text-lg font-bold text-text truncate max-w-full sm:max-w-md lg:max-w-lg" 
                          title={audit.name || 'Untitled Audit'}
                        >
                          {audit.name || 'Untitled Audit'}
                        </h3>
                        {isActive && (
                          <span className="badge badge-pass text-[10px] px-2 py-0.5">
                            Active
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className={`badge text-[10px] px-2.5 py-0.5 ${
                          audit.status === 'completed' ? 'badge-pass' :
                          audit.status === 'in_progress' ? 'badge-warning' : 'badge-neutral'
                        }`}>
                          {audit.status ? audit.status.replace('_', ' ') : 'draft'}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-text-muted font-medium bg-[var(--hover-tonal)] px-2.5 py-0.5 rounded-full border border-[var(--glass-border)]">
                          <Clock size={11} className="opacity-70" />
                          <span>Updated {formatDate(audit.updatedAt)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Consistent Action Buttons */}
                  <div className="flex items-center gap-2 sm:gap-2.5 self-end sm:self-auto shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--glass-border)]/50">
                    <button 
                      onClick={() => handleLoad(audit.auditId)} 
                      className="btn btn-primary h-[38px] px-4 text-xs font-semibold flex-1 sm:flex-none flex items-center justify-center gap-2 hover:shadow-lg transition-all"
                      title="Open and load this audit"
                    >
                      <span>Load Audit</span>
                      <ArrowRight size={15} />
                    </button>
                    <button 
                      onClick={() => initiateRename(audit)}
                      className="btn btn-tonal h-[38px] px-3.5 text-xs font-medium flex items-center justify-center gap-1.5 text-text hover:border-[var(--accent)]/50 transition-all"
                      title="Rename this audit"
                    >
                      <Edit3 size={14} />
                      <span>Rename</span>
                    </button>
                    <button 
                      onClick={() => initiateDelete(audit)} 
                      className="h-[38px] px-3 rounded-full flex items-center justify-center gap-1.5 text-xs font-medium text-danger hover:bg-danger/10 border border-danger/30 hover:border-danger/60 transition-all cursor-pointer shrink-0"
                      title="Delete audit"
                      aria-label={`Delete audit ${audit.name || 'Untitled Audit'}`}
                    >
                      <Trash2 size={14} />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {auditToDelete && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => { if (!isDeleting) setAuditToDelete(null); }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
        >
          <div 
            className="glass-strong p-6 sm:p-7 rounded-3xl max-w-md w-full border border-[var(--glass-border-highlight)] shadow-2xl animate-scale-in space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-danger/15 text-danger flex items-center justify-center shrink-0 border border-danger/25 shadow-sm">
                <Trash2 size={24} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 id="delete-dialog-title" className="text-xl font-bold text-text">Delete Audit?</h3>
                <p className="text-sm text-text-muted mt-1 leading-relaxed">
                  Are you sure you want to delete <span className="font-semibold text-text">"{auditToDelete.name || 'Untitled Audit'}"</span>? This action cannot be undone and will permanently remove this audit and its results.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-medium flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAuditToDelete(null)}
                disabled={isDeleting}
                className="btn btn-tonal h-[40px] px-5 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeleting}
                className="btn btn-danger h-[40px] px-5 text-sm flex items-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    <span>Delete Audit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Audit Modal */}
      {auditToRename && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => { if (!isRenaming) setAuditToRename(null); }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-dialog-title"
        >
          <div 
            className="glass-strong p-6 sm:p-7 rounded-3xl max-w-md w-full border border-[var(--glass-border-highlight)] shadow-2xl animate-scale-in space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--hover-tonal)] text-[var(--accent)] flex items-center justify-center shrink-0 border border-[var(--glass-border)] shadow-sm">
                <Edit3 size={24} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 id="rename-dialog-title" className="text-xl font-bold text-text">Rename Audit</h3>
                <p className="text-sm text-text-muted mt-1 leading-relaxed">
                  Give your audit a descriptive name to easily recognize it in your dashboard.
                </p>
              </div>
            </div>

            <form onSubmit={confirmRename} className="space-y-4">
              <div>
                <label htmlFor="rename-input" className="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-2">
                  Audit Name
                </label>
                <input 
                  id="rename-input"
                  type="text"
                  value={renameInput}
                  onChange={(e) => {
                    setRenameInput(e.target.value);
                    if (renameError) setRenameError('');
                  }}
                  placeholder="e.g., Recruitment Policy Bias Audit"
                  maxLength={100}
                  autoFocus
                  className="glass-input text-sm sm:text-base text-text"
                  style={{ color: 'var(--text)' }}
                  disabled={isRenaming}
                />
                <div className="flex items-center justify-between mt-1.5 text-xs">
                  <span className="text-danger font-medium">{renameError}</span>
                  <span className={`text-text-muted ${renameInput.length >= 90 ? 'text-warning font-semibold' : ''}`}>
                    {renameInput.length}/100
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAuditToRename(null)}
                  disabled={isRenaming}
                  className="btn btn-tonal h-[40px] px-5 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRenaming}
                  className="btn btn-primary h-[40px] px-5 text-sm flex items-center gap-2"
                >
                  {isRenaming ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Name</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create New Audit Modal */}
      {isCreatingNew && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => { if (!isSubmittingCreate) setIsCreatingNew(false); }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-dialog-title"
        >
          <div 
            className="glass-strong p-6 sm:p-7 rounded-3xl max-w-md w-full border border-[var(--glass-border-highlight)] shadow-2xl animate-scale-in space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-white flex items-center justify-center shrink-0 shadow-md">
                <Plus size={24} strokeWidth={2.5} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 id="create-dialog-title" className="text-xl font-bold text-text">New Dataset Audit</h3>
                <p className="text-sm text-text-muted mt-1 leading-relaxed">
                  Enter an audit name to track demographic fairness and explainability.
                </p>
              </div>
            </div>

            <form onSubmit={confirmCreateNew} className="space-y-4">
              <div>
                <label htmlFor="new-audit-name-input" className="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-2">
                  Audit Name
                </label>
                <input 
                  id="new-audit-name-input"
                  type="text"
                  value={newAuditName}
                  onChange={(e) => setNewAuditName(e.target.value)}
                  placeholder="e.g., Recruitment Policy Bias Audit"
                  maxLength={100}
                  autoFocus
                  className="glass-input text-sm sm:text-base text-text"
                  style={{ color: 'var(--text)' }}
                  disabled={isSubmittingCreate}
                />
                <div className="flex items-center justify-between mt-1.5 text-xs text-text-muted">
                  <span>Leave blank for "Untitled Audit"</span>
                  <span>{newAuditName.length}/100</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingNew(false)}
                  disabled={isSubmittingCreate}
                  className="btn btn-tonal h-[40px] px-5 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate}
                  className="btn btn-primary h-[40px] px-5 text-sm flex items-center gap-2"
                >
                  {isSubmittingCreate ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <span>Continue to Upload</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default Landing;
