import React, { createContext, useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import api from '../services/api';

export const AuditContext = createContext();

const getInitialState = () => ({
  auditId: uuidv4(),
  name: "Untitled Audit",
  status: "draft",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),

  dataset: null,
  quality: null,
  preprocessing: null,
  preprocessingAnalysis: null,
  preprocessingPlan: null,
  preprocessingPreview: null,
  processedDataset: null,
  fairnessConfig: null,
  fairnessResults: null,
  modelResults: null,
    modelState: { status: 'none', data: null },
  shapConfig: null,
  shapResults: null,
  limeResults: null,
  insights: null,
  recommendations: null,
  report: null,
});



export const AuditProvider = ({ children }) => {
  const [auditState, setAuditState] = useState(getInitialState());
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [lastSavedAt, setLastSavedAt] = useState(null);

  // Load initial audit from localStorage on mount
  useEffect(() => {
    const init = async () => {
      const activeAuditId = localStorage.getItem('xplain_active_audit_id');
      if (activeAuditId) {
        try {
          const res = await api.get(`/audits/${activeAuditId}`);
          if (res.data.status === 'success' && res.data.data.audit) {
            const loadedState = res.data.data.audit.audit_state;
            setAuditState(loadedState);
            setIsInitializing(false);
            return;
          }
        } catch (err) {
          console.warn("Failed to load active audit, creating new one", err);
          localStorage.removeItem('xplain_active_audit_id');
        }
      }

      // If no valid audit was loaded, we create a new one in the backend
      try {
        const initialState = getInitialState();
        const res = await api.post('/audits/', initialState);
        if (res.data.status === 'success') {
          // Use authoritative initial state from backend response where applicable, but we know it's same structure
          setAuditState(res.data.data.audit.audit_state);
          localStorage.setItem('xplain_active_audit_id', initialState.auditId);
        } else {
          setAuditState(initialState);
        }
      } catch (err) {
        console.error("Failed to create initial audit", err);
        setAuditState(getInitialState());
      }
      setIsInitializing(false);
    };
    init();
  }, []);

  const saveAudit = async (stateToSave) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await api.put(`/audits/${stateToSave.auditId}`, stateToSave);
      if (res.data.status === 'success') {
        setLastSavedAt(new Date().toISOString());
      } else {
        setSaveError("Server failed to save audit state.");
      }
    } catch (err) {
      console.error("Failed to save audit state", err);
      setSaveError(err.response?.data?.message || err.message || "Network error while saving audit.");
    } finally {
      setIsSaving(false);
    }
  };

  // Effect to handle debounced saving safely outside of setState
  useEffect(() => {
    if (isInitializing) return; // Do not save during initial load

    const timer = setTimeout(() => {
      saveAudit(auditState);
    }, 1000);

    return () => clearTimeout(timer); // Cleanup on unmount or re-render
  }, [auditState, isInitializing]);

  // Intercept state updates to manage lifecycle
  const handleSetAuditState = (newStateOrUpdater) => {
    setAuditState(prev => {
      const updated = typeof newStateOrUpdater === 'function' ? newStateOrUpdater(prev) : newStateOrUpdater;

      let newStatus = updated.status;

      const hasMeaningfulActivity = !!(
        updated.dataset ||
        updated.quality ||
        updated.preprocessing ||
        updated.preprocessingAnalysis ||
        updated.preprocessingPlan ||
        updated.processedDataset ||
        updated.fairnessResults ||
        updated.modelResults ||
        updated.shapResults ||
        updated.limeResults ||
        updated.insights
      );

      if (newStatus === 'draft' && hasMeaningfulActivity) {
        newStatus = 'in_progress';
      }

      if (updated.report && newStatus !== 'completed') {
        newStatus = 'completed';
      }

      return {
        ...updated,
        status: newStatus,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const createAudit = async () => {
    const newState = getInitialState();
    try {
      const res = await api.post('/audits/', newState);
      if (res.data.status === 'success') {
        setAuditState(newState);
        localStorage.setItem('xplain_active_audit_id', newState.auditId);
      }
    } catch (err) {
      console.error("Failed to create new audit", err);
    }
  };

  const loadAudit = async (auditId) => {
    try {
      const res = await api.get(`/audits/${auditId}`);
      if (res.data.status === 'success') {
        setAuditState(res.data.data.audit.audit_state);
        localStorage.setItem('xplain_active_audit_id', auditId);
      }
    } catch (err) {
      console.error("Failed to load audit", err);
    }
  };

  const deleteAudit = async (auditId) => {
    try {
      await api.delete(`/audits/${auditId}`);
      if (auditState.auditId === auditId) {
        resetAudit();
      }
    } catch (err) {
      console.error("Failed to delete audit", err);
    }
  };

  const resetAudit = async () => {
    await createAudit();
  };

  const updateAuditName = (name) => {
    handleSetAuditState(prev => ({ ...prev, name }));
  };

  const setReport = (reportMeta) => {
    handleSetAuditState(prev => ({
      ...prev,
      report: reportMeta,
      status: 'completed'
    }));
  };

  // Derived progress
  const progress = {
    dataset: !!auditState.dataset,
    quality: !!auditState.quality,
    preprocessing: !!(auditState.preprocessingAnalysis || auditState.preprocessingPlan),
    fairness: !!auditState.fairnessResults,
    modelPerformance: !!auditState.modelResults,
    shap: !!(auditState.shapResults && auditState.shapResults.available),
    lime: !!(auditState.limeResults && auditState.limeResults.available),
    insights: !!auditState.insights,
    report: !!auditState.report,
  };

  if (isInitializing) {
    return <div style={{ padding: '20px', color: 'white' }}>Initializing Audit Context...</div>;
  }

  return (
    <AuditContext.Provider value={{
      auditState,
      setAuditState: handleSetAuditState,
      createAudit,
      loadAudit,
      deleteAudit,
      saveAudit: () => saveAudit(auditState),
      resetAudit,
      updateAuditName,
      setReport,
      progress,
      persistence: { isSaving, saveError, lastSavedAt }
    }}>
      {children}
    </AuditContext.Provider>
  );
};
