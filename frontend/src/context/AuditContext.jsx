import React, { createContext, useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';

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
  shapConfig: null,
  shapResults: null,
  limeResults: null,
  insights: null,
  recommendations: null,
  report: null,
});

export const AuditProvider = ({ children }) => {
  const [auditState, setAuditState] = useState(getInitialState());

  // Intercept state updates to manage lifecycle
  const handleSetAuditState = (newStateOrUpdater) => {
    setAuditState(prev => {
      const updated = typeof newStateOrUpdater === 'function' ? newStateOrUpdater(prev) : newStateOrUpdater;

      // Determine if we should move to in_progress
      let newStatus = updated.status;
      if (newStatus === 'draft' && (updated.dataset || updated.quality || updated.fairnessResults || updated.modelResults)) {
        newStatus = 'in_progress';
      }

      // If report is generated, mark as completed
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

  const resetAudit = () => {
    setAuditState(getInitialState());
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

  return (
    <AuditContext.Provider value={{
      auditState,
      setAuditState: handleSetAuditState,
      resetAudit,
      updateAuditName,
      setReport,
      progress
    }}>
      {children}
    </AuditContext.Provider>
  );
};
