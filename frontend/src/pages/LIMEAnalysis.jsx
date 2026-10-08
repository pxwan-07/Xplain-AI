import React, { useContext, useState, useEffect } from 'react';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { motion } from 'framer-motion';
import { Fingerprint, Play, AlertCircle, Info, Hash, ListFilter, Search } from 'lucide-react';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  },
  exit: { opacity: 0, transition: { duration: 0.2 } }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
};

function LIMEAnalysis() {
  const { auditState, setAuditState } = useContext(AuditContext);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // States for configuring LIME
  const [selectedRow, setSelectedRow] = useState(0);
  const [numFeatures, setNumFeatures] = useState(10);

  // Use SHAP's model and feature mapping configuration
  const shapConfig = auditState.shapConfig;
  const limeResults = auditState.limeResults;

  const hasConfig = shapConfig && shapConfig.modelId && shapConfig.featureColumns?.length > 0;

  const handleRunLIME = async () => {
    if (!hasConfig) return;

    setLoading(true);
    setError('');

    try {
      const response = await api.post('/lime/explain', {
        model_id: shapConfig.modelId,
        dataset_path: shapConfig.datasetPath,
        feature_columns: shapConfig.featureColumns,
        row_index: parseInt(selectedRow, 10),
        num_features: parseInt(numFeatures, 10)
      });

      const result = response.data?.data;
      if (result && result.available) {
        setAuditState(prev => ({ ...prev, limeResults: result }));
      } else {
        setError(result?.reason || 'LIME explanation failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'An error occurred during LIME analysis.');
    } finally {
      setLoading(false);
    }
  };

  if (!shapConfig?.modelId) {
    return (
    <div className="glass-panel p-8 text-center max-w-2xl mx-auto mt-12 animate-fade-in">
      <div className="w-16 h-16 rounded-full bg-[rgba(245,158,11,0.15)] text-warning flex items-center justify-center mx-auto mb-4">
        <Search size={32} />
      </div>
      <h2 className="text-2xl font-bold mb-4">LIME Analysis Coming Soon</h2>
      <p className="text-text-muted mb-6">Local Interpretable Model-Agnostic Explanations (LIME) is currently unavailable in this baseline build. It will be integrated natively in the next release.</p>
    </div>
  );
  }

  return (
    <div className="glass-panel p-8 text-center max-w-2xl mx-auto mt-12 animate-fade-in">
      <div className="w-16 h-16 rounded-full bg-[rgba(245,158,11,0.15)] text-warning flex items-center justify-center mx-auto mb-4">
        <Search size={32} />
      </div>
      <h2 className="text-2xl font-bold mb-4">LIME Analysis Coming Soon</h2>
      <p className="text-text-muted mb-6">Local Interpretable Model-Agnostic Explanations (LIME) is currently unavailable in this baseline build. It will be integrated natively in the next release.</p>
    </div>
  );
}

export default LIMEAnalysis;
