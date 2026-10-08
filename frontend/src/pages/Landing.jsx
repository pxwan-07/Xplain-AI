import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { AuditContext } from '../context/AuditContext';
import { Plus, Database, Trash2, ArrowRight } from 'lucide-react';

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
        <div className="skeleton w-[200px] h-[40px]"></div>
        <div className="skeleton w-[300px] h-[20px]"></div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in max-w-5xl mx-auto space-y-6">
      
      <div className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Database size={24} />
          </div>
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Xplain Audits</h1>
            <p className="text-text-muted">Select an existing audit or start a new one.</p>
          </div>
        </div>
        <button onClick={handleCreateNew} className="btn btn-primary whitespace-nowrap mt-2 sm:mt-0">
          <Plus size={18} />
          New Audit
        </button>
      </div>

      <div className="flex flex-col gap-4">
        {audits.length === 0 ? (
          <div className="glass text-center px-6 py-16 flex flex-col items-center justify-center">
            <div className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 shadow-[0_0_20px_rgba(88,86,214,0.3)] text-[var(--indigo)]">
              <Database size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2">No Audits Found</h3>
            <p className="text-text-muted mb-6 max-w-[420px] mx-auto leading-relaxed">Create your first audit to get started with Xplain and evaluate your models for fairness and explainability.</p>
            <button onClick={handleCreateNew} className="btn btn-primary">Create Audit</button>
          </div>
        ) : (
          audits.map((audit, index) => {
            const isActive = auditState.auditId === audit.auditId;
            return (
              <div 
                key={audit.auditId} 
                className={`glass p-5 md:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 animate-slide-up stagger-${Math.min(index + 1, 3)}`}
                style={{
                  border: isActive ? '1px solid var(--accent)' : undefined,
                  boxShadow: isActive ? '0 0 0 1px var(--accent), var(--shadow)' : undefined
                }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-lg font-semibold truncate">{audit.name}</h3>
                    {isActive && (
                      <span className="badge" style={{ background: 'var(--accent)', color: 'white', border: 'none' }}>
                        Active
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-text-text-muted">
                    <span className={`badge ${
                      audit.status === 'completed' ? 'badge-completed' :
                      audit.status === 'in_progress' ? 'badge-active' : 'badge-neutral'
                    }`}>
                      {audit.status.replace('_', ' ')}
                    </span>
                    <span>Updated: {new Date(audit.updatedAt).toLocaleDateString()} {new Date(audit.updatedAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                  </div>
                </div>
                <div className="flex gap-3 w-full sm:w-auto">
                  <button onClick={() => handleLoad(audit.auditId)} className="btn btn-tonal flex-1 sm:flex-none whitespace-nowrap">
                    Load Audit <ArrowRight size={16} />
                  </button>
                  <button onClick={() => handleDelete(audit.auditId)} className="btn btn-danger btn-icon" aria-label="Delete audit">
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default Landing;
