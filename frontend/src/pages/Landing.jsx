import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { AuditContext } from '../context/AuditContext';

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
    return <div className="p-8 text-center text-gray-400">Loading audits...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto mt-8">
      <div className="bg-gray-800 p-6 rounded shadow border border-gray-700 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white mb-2">Explain AI Audits</h1>
          <p className="text-gray-400">Select an existing audit or start a new one.</p>
        </div>
        <button
          onClick={handleCreateNew}
          className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded"
        >
          + New Audit
        </button>
      </div>

      <div className="grid gap-4">
        {audits.length === 0 ? (
          <div className="bg-gray-800 p-8 rounded shadow border border-gray-700 text-center text-gray-500">
            No audits found. Create one to get started.
          </div>
        ) : (
          audits.map(audit => (
            <div key={audit.auditId} className={`bg-gray-800 p-4 rounded shadow border flex justify-between items-center ${auditState.auditId === audit.auditId ? 'border-blue-500' : 'border-gray-700'}`}>
              <div>
                <h3 className="text-lg font-bold text-white">
                  {audit.name}
                  {auditState.auditId === audit.auditId && <span className="ml-3 text-xs bg-blue-900 text-blue-300 px-2 py-1 rounded">Active</span>}
                </h3>
                <div className="text-sm text-gray-400 mt-1 flex gap-4">
                  <span>Status: <span className="uppercase text-xs">{audit.status.replace('_', ' ')}</span></span>
                  <span>Updated: {new Date(audit.updatedAt).toLocaleString()}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleLoad(audit.auditId)}
                  className="px-4 py-1 bg-gray-700 hover:bg-gray-600 text-white rounded"
                >
                  Load
                </button>
                <button
                  onClick={() => handleDelete(audit.auditId)}
                  className="px-4 py-1 bg-red-900/50 hover:bg-red-800 text-red-300 rounded border border-red-800"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default Landing;
