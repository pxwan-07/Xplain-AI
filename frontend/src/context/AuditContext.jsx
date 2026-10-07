import React, { createContext, useState } from 'react';

export const AuditContext = createContext();

export const AuditProvider = ({ children }) => {
  const [auditState, setAuditState] = useState({
    auditId: null,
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
    recommendations: null
  });

  return (
    <AuditContext.Provider value={{ auditState, setAuditState }}>
      {children}
    </AuditContext.Provider>
  );
};
