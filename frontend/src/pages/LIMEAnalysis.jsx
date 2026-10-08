import React, { useContext, useState, useEffect } from 'react';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { motion } from 'framer-motion';
import { Fingerprint, Play, AlertCircle, Info, Hash, ListFilter } from 'lucide-react';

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
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--text-muted)]">
          <Fingerprint size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-2xl font-bold mb-4">Model Required</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-8 max-w-[400px]">
          No trained model is available for LIME analysis. Please go to the <strong className="text-text font-bold">SHAP Analysis</strong> tab to upload a compatible model first.
        </motion.p>
      </motion.div>
    );
  }

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-32 max-w-[1000px] mx-auto">
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Fingerprint size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">LIME Explainability</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-2">Local Interpretable Model-agnostic Explanations.</p>
          </div>
        </div>
      </motion.div>

      {/* Configuration Card */}
      <motion.div variants={itemVariants} className="glass rounded-[24px] overflow-hidden p-8 flex flex-col gap-6">
        <div>
          <h2 className="text-xl font-bold mb-2">LIME Configuration</h2>
          <p className="text-sm text-text-muted">
            LIME explains local model behavior by perturbing the data around a single prediction.
            Select a row from your dataset to explain its prediction.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="flex flex-col gap-3">
            <label className="font-semibold text-text flex items-center gap-2">
              <Hash size={18} className="text-[var(--indigo)]" /> Row Index
            </label>
            <input
              type="number"
              min="0"
              className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl p-3 focus:outline-none focus:border-[var(--indigo)] transition-colors w-full"
              value={selectedRow}
              onChange={(e) => setSelectedRow(e.target.value)}
              disabled={loading}
            />
            <p className="text-text-muted text-xs">Select which row from the dataset to explain (0-indexed).</p>
          </div>
          <div className="flex flex-col gap-3">
            <label className="font-semibold text-text flex items-center gap-2">
              <ListFilter size={18} className="text-[var(--indigo)]" /> Max Features to Display
            </label>
            <input
              type="number"
              min="1"
              max="20"
              className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl p-3 focus:outline-none focus:border-[var(--indigo)] transition-colors w-full"
              value={numFeatures}
              onChange={(e) => setNumFeatures(e.target.value)}
              disabled={loading}
            />
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <button
            onClick={handleRunLIME}
            disabled={loading || !hasConfig}
            className="btn btn-primary h-[48px] px-8 text-base shadow-[0_8px_32px_rgba(88,86,214,0.4)]"
          >
            {loading ? (
                <>
                <svg className="animate-spin mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                Running LIME...
                </>
            ) : (
                <><Play size={18} className="mr-2" /> Run LIME Analysis</>
            )}
          </button>
        </div>

        {error && (
          <div className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mt-4 flex items-center gap-3">
            <AlertCircle size={20} />
            {error}
          </div>
        )}
      </motion.div>

      {/* Results Card */}
      {limeResults && !loading && !error && (
        <motion.div variants={itemVariants} className="flex flex-col gap-8">

          <div className="glass rounded-[16px] overflow-hidden p-6">
            <h3 className="text-lg font-bold mb-6">Analysis Summary</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <div className="flex flex-col gap-1">
                <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Selected Row</span>
                <span className="font-bold text-text truncate">{limeResults.metadata.selected_row}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Predicted Class</span>
                <span className="font-bold text-[var(--indigo)] truncate">{limeResults.prediction.class}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Probability</span>
                <span className="font-bold text-text truncate">{(limeResults.prediction.probability * 100).toFixed(2)}%</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Model Type</span>
                <span className="font-bold text-text truncate" title={limeResults.metadata.model_type}>{limeResults.metadata.model_type}</span>
              </div>
            </div>
          </div>

          <div className="glass rounded-[24px] overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-[var(--glass-border)]">
              <h3 className="text-lg font-bold mb-2">Local Feature Contributions</h3>
              <p className="text-sm text-text-muted m-0">
                This chart shows the features that most strongly contributed to the model's prediction for this specific row.
                Features in <span className="text-[var(--green)] font-bold">green</span> pushed the prediction probability higher for the predicted class,
                while features in <span className="text-[var(--red)] font-bold">red</span> pushed it lower.
              </p>
            </div>

            <div className="h-[400px] p-6 bg-[rgba(0,0,0,0.1)]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={limeResults.local_explanation}
                  margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
                >
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="feature" stroke="var(--text-muted)" tick={{fill: 'var(--text-muted)', fontSize: 12}} width={150} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--glass-border)', color: 'var(--text)', borderRadius: '12px', backdropFilter: 'var(--blur-md)', boxShadow: '0 4px 24px rgba(0,0,0,0.2)' }}
                    formatter={(value) => [value, "Contribution"]}
                  />
                  <Bar dataKey="contribution" radius={[0, 4, 4, 0]}>
                    {
                      limeResults.local_explanation.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.contribution > 0 ? 'var(--green)' : 'var(--red)'} />
                      ))
                    }
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass rounded-[24px] overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-[var(--glass-border)]">
              <h3 className="text-lg font-bold">Detailed Contributions</h3>
            </div>
            <div className="overflow-x-auto max-h-[400px]">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10 shadow-sm">
                  <tr>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Feature Condition</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Feature Value</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Contribution</th>
                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Effect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border)]">
                  {limeResults.local_explanation.map((item, idx) => (
                    <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors">
                      <td className="px-6 py-[14px] font-medium">{item.feature}</td>
                      <td className="px-6 py-[14px] text-text-muted font-mono text-sm">{item.value !== null ? item.value : 'N/A'}</td>
                      <td className="px-6 py-[14px] font-mono text-sm font-bold">{item.contribution}</td>
                      <td className="px-6 py-[14px]">
                        {item.direction === 'positive' && <span className="badge badge-completed text-[10px] px-2 py-1 bg-[rgba(52,199,89,0.15)] text-[var(--green)]">Pushed Higher</span>}
                        {item.direction === 'negative' && <span className="badge badge-active text-[10px] px-2 py-1 bg-[rgba(255,59,48,0.15)] text-[var(--red)]">Pushed Lower</span>}
                        {item.direction === 'neutral' && <span className="text-text-muted text-sm">Neutral</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="glass-strong p-5 rounded-xl border border-[rgba(50,173,230,0.3)] bg-[rgba(50,173,230,0.05)] flex gap-4 items-start">
            <Info size={24} className="text-[var(--teal)] shrink-0 mt-1" />
            <div>
              <h4 className="text-[var(--teal)] mb-1 font-bold">Interpretation Note</h4>
              <p className="text-text-muted text-sm leading-relaxed m-0">
                LIME explains an individual prediction by creating nearby variations of the selected data point and fitting a simple interpretable model around that local neighborhood.
                These contributions indicate how much a feature influenced this specific prediction, but should not be interpreted as causal evidence for the underlying real-world mechanism.
              </p>
            </div>
          </div>

        </motion.div>
      )}
    </motion.div>
  );
}

export default LIMEAnalysis;
