import React, { useContext, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const SHAPAnalysis = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, shapConfig, shapResults } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedColumns, setSelectedColumns] = useState({});
  const fileInputRef = useRef(null);
  const [activeSampleIndex, setActiveSampleIndex] = useState(0);

  if (!activeDataset) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2>Dataset Required</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-lg)' }}>
          Please upload a dataset before running SHAP analysis.
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/upload')}>Go to Upload</button>
      </div>
    );
  }

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setLoading(true);
    setError('');

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await api.post('/shap/upload-model', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (response.data.status === 'success') {
        const metadata = response.data.data;
        setAuditState(prev => ({
          ...prev,
          shapConfig: metadata,
          shapResults: null // Reset results on new model
        }));

        // Auto-map columns if feature_names exist
        const initialMapping = {};
        if (metadata.feature_names && activeDataset.columns) {
            for (const feat of metadata.feature_names) {
                if (activeDataset.columns.includes(feat)) {
                    initialMapping[feat] = feat;
                }
            }
        }
        setSelectedColumns(initialMapping);
      } else {
        setError(response.data.message || 'Failed to upload model.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server error while uploading model.');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRunSHAP = async () => {
    // Validate mapping
    const requiredFeatures = shapConfig.n_features || (shapConfig.feature_names ? shapConfig.feature_names.length : 0);
    const mappedFeaturesCount = Object.keys(selectedColumns).filter(k => selectedColumns[k]).length;

    if (requiredFeatures > 0 && mappedFeaturesCount !== requiredFeatures) {
        setError(`Please map exactly ${requiredFeatures} dataset columns to match the model's expected features.`);
        return;
    }

    if (mappedFeaturesCount === 0) {
        setError("Please map at least one feature column.");
        return;
    }

    setLoading(true);
    setError('');

    // Extract the selected dataset columns in the order defined by the model (if available), or just values
    let featureList = [];
    if (shapConfig.feature_names && shapConfig.feature_names.length > 0) {
        featureList = shapConfig.feature_names.map(f => selectedColumns[f]);
    } else {
        featureList = Object.values(selectedColumns).filter(Boolean);
    }

    try {
      const response = await api.post('/shap/explain', {
        model_id: shapConfig.model_id,
        dataset_path: activeDataset.saved_path,
        feature_columns: featureList
      });

      if (response.data.status === 'success') {
        const result = response.data.data;
        if (!result.available) {
            setError(result.reason || "SHAP analysis unavailable for this model.");
            return;
        }
        setAuditState(prev => ({
          ...prev,
          shapResults: result
        }));
        setActiveSampleIndex(0);
      } else {
        setError(response.data.message || 'Failed to run SHAP analysis.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Server error while running SHAP analysis.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setAuditState(prev => ({
        ...prev,
        shapConfig: null,
        shapResults: null
    }));
    setSelectedColumns({});
    setError('');
  };

  if (loading) {
    return (
      <div className="glass-card" style={{ maxWidth: '600px', margin: 'var(--spacing-xl) auto', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 'var(--spacing-md)' }}>Processing...</h2>
        <p style={{ color: 'var(--text-secondary)' }}>Please wait while the model and dataset are processed.</p>
      </div>
    );
  }

  // STATE 1: No Model Uploaded
  if (!shapConfig) {
    return (
      <div style={{ maxWidth: '800px', margin: '0 auto', marginTop: 'var(--spacing-xl)' }}>
        <h1 style={{ marginBottom: '4px' }}>SHAP Explainability</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-xl)' }}>
          Explain AI audits an existing model. Upload your trained sklearn model (.pkl or .joblib) to generate SHAP explanations.
        </p>

        {error && (
          <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
            {error}
          </div>
        )}

        <div className="glass-card" style={{ textAlign: 'center', padding: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Upload Existing Model</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-lg)' }}>
            Supported formats: <strong>.pkl</strong>, <strong>.joblib</strong> (Max 100 MB).<br/>
            Model must be a trained scikit-learn compatible estimator.
          </p>
          <input
            type="file"
            accept=".pkl,.joblib"
            ref={fileInputRef}
            onChange={handleFileUpload}
            style={{ display: 'none' }}
            id="model-upload"
          />
          <label htmlFor="model-upload" className="btn btn-primary" style={{ cursor: 'pointer' }}>
            Select Model File
          </label>
        </div>
      </div>
    );
  }

  // STATE 2: Model Uploaded, configuration needed
  if (shapConfig && !shapResults) {
    // Generate mapping UI
    const modelFeatures = shapConfig.feature_names || Array.from({length: shapConfig.n_features || 1}, (_, i) => `Feature_${i}`);

    return (
      <div style={{ maxWidth: '800px', margin: '0 auto', marginTop: 'var(--spacing-xl)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
            <div>
                <h1 style={{ marginBottom: '4px' }}>Map Model Features</h1>
                <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Map the expected model features to your dataset columns.</p>
            </div>
            <button className="btn btn-secondary" onClick={handleReset}>Upload Different Model</button>
        </div>

        {error && (
          <div style={{ color: 'var(--danger-color)', backgroundColor: 'rgba(255,59,48,0.1)', padding: 'var(--spacing-md)', borderRadius: 'var(--border-radius-sm)', marginBottom: 'var(--spacing-lg)' }}>
            {error}
          </div>
        )}

        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Model Information</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-md)' }}>
              <div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Model Type</div>
                  <div style={{ fontWeight: 'bold' }}>{shapConfig.model_type}</div>
              </div>
              <div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Filename</div>
                  <div style={{ fontWeight: 'bold' }}>{shapConfig.filename}</div>
              </div>
              <div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Predict Capability</div>
                  <div style={{ fontWeight: 'bold' }}>{shapConfig.has_predict ? 'Yes' : 'No'}</div>
              </div>
              <div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Predict Proba</div>
                  <div style={{ fontWeight: 'bold' }}>{shapConfig.has_predict_proba ? 'Yes' : 'No'}</div>
              </div>
          </div>
        </div>

        <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
          <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Feature Mapping</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--spacing-md)' }}>
              Select the corresponding dataset column for each feature the model expects.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
            {modelFeatures.map((feat, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)' }}>
                    <div style={{ flex: 1, fontWeight: '500' }}>{feat}</div>
                    <div style={{ flex: 2 }}>
                        <select
                            className="form-control"
                            style={{ width: '100%', padding: '10px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
                            value={selectedColumns[feat] || ''}
                            onChange={e => setSelectedColumns({...selectedColumns, [feat]: e.target.value})}
                        >
                            <option value="">-- Select Dataset Column --</option>
                            {activeDataset.columns.map(col => (
                                <option key={col} value={col}>{col}</option>
                            ))}
                        </select>
                    </div>
                </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 'var(--spacing-xl)' }}>
          <button onClick={handleRunSHAP} className="btn btn-primary">Run SHAP Analysis</button>
        </div>
      </div>
    );
  }

  // STATE 4: Results
  if (shapResults) {
      const { summary, explainer_type, global_importance, local_samples } = shapResults;
      const activeSample = local_samples[activeSampleIndex];

      return (
        <div style={{ paddingBottom: 'var(--spacing-xl)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xl)' }}>
                <div>
                    <h1 style={{ marginBottom: '4px' }}>SHAP Explainability</h1>
                    <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Understanding feature contributions to model predictions.</p>
                </div>
                <button className="btn btn-secondary" onClick={handleReset}>Reconfigure Model</button>
            </div>

            <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)', borderLeft: '4px solid var(--primary-color)' }}>
                <p style={{ margin: 0 }}>
                    <strong>Educational Note:</strong> SHAP values show how individual features contributed to the model's prediction.
                    Larger absolute values indicate greater influence. Positive values push the prediction higher, while negative values push it lower.
                </p>
            </div>

            <div className="glass-card" style={{ marginBottom: 'var(--spacing-xl)' }}>
                <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Analysis Summary</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-md)' }}>
                    <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Model Type</div>
                        <div style={{ fontWeight: 'bold' }}>{summary.model_type}</div>
                    </div>
                    <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>SHAP Explainer</div>
                        <div style={{ fontWeight: 'bold' }}>{explainer_type}</div>
                    </div>
                    <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Features Explained</div>
                        <div style={{ fontWeight: 'bold' }}>{summary.n_features}</div>
                    </div>
                    <div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Rows Evaluated</div>
                        <div style={{ fontWeight: 'bold' }}>{summary.explained_rows} / {summary.original_rows}</div>
                        {summary.sampled && <div style={{ fontSize: '12px', color: 'var(--warning-color)' }}>Sampled to max {summary.max_display} rows</div>}
                    </div>
                </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-xl)' }}>

                <div className="glass-card" style={{ flex: '1 1 500px' }}>
                    <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Global Feature Importance</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: 'var(--spacing-lg)' }}>
                        Top features by mean absolute SHAP value across the evaluated dataset.
                    </p>
                    <div style={{ height: '400px' }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={global_importance} layout="vertical" margin={{ top: 5, right: 30, left: 100, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" opacity={0.3} horizontal={false} />
                                <XAxis type="number" label={{ value: 'Mean |SHAP Value|', position: 'bottom', offset: -5 }} />
                                <YAxis dataKey="feature" type="category" width={90} />
                                <Tooltip formatter={(val) => val.toFixed(4)} />
                                <Bar dataKey="mean_abs_shap" fill="var(--primary-color)" radius={[0, 4, 4, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="glass-card" style={{ flex: '1 1 500px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
                        <h3 style={{ margin: 0 }}>Local Explanation</h3>
                        <select
                            value={activeSampleIndex}
                            onChange={(e) => setActiveSampleIndex(Number(e.target.value))}
                            style={{ padding: '6px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}
                        >
                            {local_samples.map((s, idx) => (
                                <option key={idx} value={idx}>Sample Row {s.row_index + 1}</option>
                            ))}
                        </select>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: 'var(--spacing-lg)' }}>
                        Feature contributions for the selected individual row.
                    </p>

                    <div className="table-responsive">
                        <table className="glass-table">
                            <thead>
                                <tr>
                                    <th>Feature</th>
                                    <th>Value</th>
                                    <th>SHAP Contribution</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activeSample.explanations.map((exp, idx) => {
                                    const isPos = exp.shap_contribution > 0;
                                    const isZero = exp.shap_contribution === 0;
                                    return (
                                        <tr key={idx}>
                                            <td>{exp.feature}</td>
                                            <td>{exp.value !== null ? String(exp.value) : 'N/A'}</td>
                                            <td style={{ color: isPos ? 'var(--success-color)' : (isZero ? 'inherit' : 'var(--danger-color)'), fontWeight: '500' }}>
                                                {isPos ? '+' : ''}{exp.shap_contribution.toFixed(4)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>
        </div>
      );
  }

  return null;
};

export default SHAPAnalysis;
