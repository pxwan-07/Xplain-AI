import React, { useContext, useState, useEffect } from 'react';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell
} from 'recharts';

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
      <div className="bg-gray-800 p-6 rounded shadow border border-gray-700">
        <h2 className="text-xl font-bold text-white mb-4">LIME Local Explainability</h2>
        <p className="text-gray-300">
          No trained model is available for LIME analysis. Please go to the <strong>Explain AI (SHAP)</strong> phase to upload a compatible scikit-learn model first.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* Configuration Card */}
      <div className="bg-gray-800 p-6 rounded shadow border border-gray-700">
        <h2 className="text-xl font-bold text-white mb-4">LIME Configuration</h2>
        <p className="text-sm text-gray-400 mb-6">
          LIME explains local model behavior by perturbing the data around a single prediction.
          Select a row from your dataset to explain its prediction.
        </p>

        <div className="flex space-x-6">
          <div className="flex-1">
            <label className="block text-gray-300 text-sm font-bold mb-2">Row Index</label>
            <input
              type="number"
              min="0"
              className="w-full bg-gray-900 text-white border border-gray-700 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
              value={selectedRow}
              onChange={(e) => setSelectedRow(e.target.value)}
              disabled={loading}
            />
            <p className="text-xs text-gray-500 mt-1">Select which row from the dataset to explain (0-indexed).</p>
          </div>
          <div className="flex-1">
            <label className="block text-gray-300 text-sm font-bold mb-2">Max Features to Display</label>
            <input
              type="number"
              min="1"
              max="20"
              className="w-full bg-gray-900 text-white border border-gray-700 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
              value={numFeatures}
              onChange={(e) => setNumFeatures(e.target.value)}
              disabled={loading}
            />
          </div>
        </div>

        <div className="mt-6">
          <button
            onClick={handleRunLIME}
            disabled={loading || !hasConfig}
            className={`px-4 py-2 rounded text-white font-semibold transition ${
              loading || !hasConfig ? 'bg-blue-600 opacity-50 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            {loading ? 'Running LIME...' : 'Run LIME Analysis'}
          </button>
        </div>

        {error && (
          <div className="mt-4 p-4 bg-red-900/50 border border-red-500 rounded text-red-200 text-sm">
            {error}
          </div>
        )}
      </div>

      {/* Results Card */}
      {limeResults && !loading && !error && (
        <div className="bg-gray-800 p-6 rounded shadow border border-gray-700 space-y-8">

          <div className="border-b border-gray-700 pb-4">
            <h2 className="text-xl font-bold text-white mb-2">Analysis Summary</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
              <div className="bg-gray-900 p-3 rounded border border-gray-700">
                <p className="text-xs text-gray-400">Selected Row</p>
                <p className="text-lg text-white font-mono">{limeResults.metadata.selected_row}</p>
              </div>
              <div className="bg-gray-900 p-3 rounded border border-gray-700">
                <p className="text-xs text-gray-400">Predicted Class</p>
                <p className="text-lg text-white font-mono">{limeResults.prediction.class}</p>
              </div>
              <div className="bg-gray-900 p-3 rounded border border-gray-700">
                <p className="text-xs text-gray-400">Probability</p>
                <p className="text-lg text-white font-mono">{(limeResults.prediction.probability * 100).toFixed(2)}%</p>
              </div>
              <div className="bg-gray-900 p-3 rounded border border-gray-700">
                <p className="text-xs text-gray-400">Model Type</p>
                <p className="text-lg text-white font-mono truncate">{limeResults.metadata.model_type}</p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold text-white mb-2">Local Feature Contributions</h3>
            <p className="text-sm text-gray-400 mb-6">
              This chart shows the features that most strongly contributed to the model's prediction for this specific row.
              Features in <span className="text-green-400 font-semibold">green</span> pushed the prediction probability higher for the predicted class,
              while features in <span className="text-red-400 font-semibold">red</span> pushed it lower.
            </p>

            <div className="h-80 bg-gray-900 p-4 rounded border border-gray-700">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={limeResults.local_explanation}
                  margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
                >
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="feature" stroke="#9CA3AF" tick={{fill: '#9CA3AF', fontSize: 12}} width={150} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1F2937', borderColor: '#374151', color: '#F3F4F6' }}
                    formatter={(value) => [value, "Contribution"]}
                  />
                  <Bar dataKey="contribution" radius={[0, 4, 4, 0]}>
                    {
                      limeResults.local_explanation.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.contribution > 0 ? '#10B981' : '#EF4444'} />
                      ))
                    }
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold text-white mb-4">Detailed Contributions</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm text-gray-300">
                <thead className="bg-gray-900 text-gray-400 border-b border-gray-700">
                  <tr>
                    <th className="px-4 py-3 font-medium">Feature Condition</th>
                    <th className="px-4 py-3 font-medium">Feature Value</th>
                    <th className="px-4 py-3 font-medium">Contribution</th>
                    <th className="px-4 py-3 font-medium">Effect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {limeResults.local_explanation.map((item, idx) => (
                    <tr key={idx} className="hover:bg-gray-700/50">
                      <td className="px-4 py-3 font-mono text-xs">{item.feature}</td>
                      <td className="px-4 py-3">{item.value !== null ? item.value : 'N/A'}</td>
                      <td className="px-4 py-3 font-mono">{item.contribution}</td>
                      <td className="px-4 py-3">
                        {item.direction === 'positive' && <span className="text-green-400 font-semibold">Pushed Higher</span>}
                        {item.direction === 'negative' && <span className="text-red-400 font-semibold">Pushed Lower</span>}
                        {item.direction === 'neutral' && <span className="text-gray-400">Neutral</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-blue-900/20 border border-blue-800 rounded p-4 text-blue-200 text-sm">
            <h4 className="font-bold text-blue-300 mb-1">Interpretation Note</h4>
            <p>
              LIME explains an individual prediction by creating nearby variations of the selected data point and fitting a simple interpretable model around that local neighborhood.
              These contributions indicate how much a feature influenced this specific prediction, but should not be interpreted as causal evidence for the underlying real-world mechanism.
            </p>
          </div>

        </div>
      )}
    </div>
  );
}

export default LIMEAnalysis;
