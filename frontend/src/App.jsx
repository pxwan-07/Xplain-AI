import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Landing from './pages/Landing';
import Upload from './pages/Upload';
import DatasetOverview from './pages/DatasetOverview';
import DataHealth from './pages/DataHealth';
import Preprocessing from './pages/Preprocessing';
import FairnessConfig from './pages/FairnessConfig';
import FairnessAudit from './pages/FairnessAudit';
import ModelPerformance from './pages/ModelPerformance';
import SHAPAnalysis from './pages/SHAPAnalysis';
import LIMEAnalysis from './pages/LIMEAnalysis';
import Insights from './pages/Insights';
import Report from './pages/Report';
import TextBiasAudit from './pages/TextBiasAudit';

import { AuditProvider } from './context/AuditContext';
import AppLayout from './components/layout/AppLayout';
import ErrorBoundary from './components/ErrorBoundary';
import './styles/design-system.css';

function App() {
  return (
    <AuditProvider>
      <Router>
        <AppLayout>
          <ErrorBoundary>
            <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/text-bias-audit" element={<TextBiasAudit />} />
            <Route path="/upload" element={<Upload />} />
            <Route path="/dataset" element={<DatasetOverview />} />
            <Route path="/health" element={<DataHealth />} />
            <Route path="/data-health" element={<DataHealth />} />
            <Route path="/preprocessing" element={<Preprocessing />} />
            <Route path="/fairness-config" element={<FairnessConfig />} />
            <Route path="/fairness-audit" element={<FairnessAudit />} />
            <Route path="/model-performance" element={<ModelPerformance />} />
            <Route path="/shap" element={<SHAPAnalysis />} />
            <Route path="/shap-analysis" element={<SHAPAnalysis />} />
            <Route path="/lime" element={<LIMEAnalysis />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/report" element={<Report />} />
          </Routes>
        </ErrorBoundary>
      </AppLayout>
      </Router>
    </AuditProvider>
  );
}

export default App;
