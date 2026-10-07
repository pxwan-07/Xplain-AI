import React, { createContext, useState } from 'react';

export const AuditContext = createContext();

export const AuditProvider = ({ children }) => {
  const [auditState, setAuditState] = useState({
    auditId: null,
    dataset: null,
    quality: null,
    preprocessing: null,
    fairnessConfig: null,
    fairnessResults: null,
    modelResults: null,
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
