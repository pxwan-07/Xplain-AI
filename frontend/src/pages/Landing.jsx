import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { AuditContext } from '../context/AuditContext';
import { Plus, Database, Trash2, ArrowRight, Activity, ShieldCheck, Zap } from 'lucide-react';

const Landing = () => {
  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const { auditState, createAudit, loadAudit, deleteAudit } = useContext(AuditContext);
  const navigate = useNavigate();

  const fetchAudits = async () => {
    try {
      const res = await api.get('/audits/');
      if (res.data.status === 'success') {
        setAudits(res.data.data.audits);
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

  const handleCreateNew = async () => {
    await createAudit();
    navigate('/upload');
  };

  const handleLoad = async (auditId) => {
    await loadAudit(auditId);
    navigate('/dataset');
  };

  const handleDelete = async (auditId) => {
    await deleteAudit(auditId);
    fetchAudits();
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
    <div className="animate-fade-in max-w-5xl mx-auto space-y-8">
      
      {/* Hero Header */}
      <div className="glass px-8 py-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 rounded-[16px] bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-white ">
            <Database size={28} />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text">Welcome to Xplain AI</h1>
            <p className="text-text-muted text-lg">Next-generation fairness and explainability auditing.</p>
          </div>
        </div>
        <button onClick={handleCreateNew} className="btn btn-primary h-[48px] px-6 whitespace-nowrap  hover:shadow-xl transition-all">
          <Plus size={20} strokeWidth={2.5} />
          New Audit
        </button>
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

      <div className="flex flex-col gap-5 pt-4 animate-slide-up stagger-2">
        <h2 className="text-2xl font-bold px-2">Recent Audits</h2>
        
        {audits.length === 0 ? (
          <div className="glass text-center px-6 py-20 flex flex-col items-center justify-center mt-2 border-dashed border-2 border-[var(--glass-border)]">
            <div className="w-20 h-20 rounded-full glass-strong flex items-center justify-center mb-6 shadow-xl text-[var(--text-muted)]">
              <Database size={32} />
            </div>
            <h3 className="text-2xl font-bold mb-3">No Audits Found</h3>
            <p className="text-text-muted mb-8 max-w-[420px] mx-auto text-center leading-relaxed">
              Create your first audit to get started evaluating models for fairness and explainability.
            </p>
            <button onClick={handleCreateNew} className="btn btn-primary h-[48px] px-8">
              <Plus size={20} />
              Create Audit
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {audits.map((audit, index) => {
              const isActive = auditState.auditId === audit.auditId;
              return (
                <div 
                  key={audit.auditId} 
                  className={`glass p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-5 transition-all duration-300 ${isActive ? 'border-[var(--accent)] shadow-[0_0_20px_rgba(99,102,241,0.15)]' : 'hover:border-[var(--glass-border-highlight)]'}`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2.5">
                      <h3 className="text-xl font-semibold truncate text-text">{audit.name}</h3>
                      {isActive && (
                        <span className="badge badge-pass">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span className={`badge ${
                        audit.status === 'completed' ? 'badge-pass' :
                        audit.status === 'in_progress' ? 'badge-warning' : 'badge-neutral'
                      }`}>
                        {audit.status.replace('_', ' ')}
                      </span>
                      <span className="text-text-muted font-medium bg-[var(--hover-tonal)] px-3 py-1 rounded-full">
                        Updated: {new Date(audit.updatedAt).toLocaleDateString()} {new Date(audit.updatedAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 w-full sm:w-auto mt-2 sm:mt-0 shrink-0">
                    <button onClick={() => handleLoad(audit.auditId)} className="btn btn-tonal flex-1 sm:flex-none">
                      Load Audit <ArrowRight size={18} />
                    </button>
                    <button 
                      onClick={() => handleDelete(audit.auditId)} 
                      style={{
                        width: '44px',
                        height: '44px',
                        minWidth: '44px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: '#EF4444',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: '12px',
                        cursor: 'pointer',
                        boxShadow: '0 4px 12px rgba(239,68,68,0.35)',
                        padding: 0,
                        flexShrink: 0,
                        transition: 'background 0.2s, box-shadow 0.2s'
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = '#DC2626'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(239,68,68,0.5)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = '#EF4444'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(239,68,68,0.35)'; }}
                      aria-label="Delete audit"
                    >
                      <Trash2 size={18} color="#ffffff" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Landing;
