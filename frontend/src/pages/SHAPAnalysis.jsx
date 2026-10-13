import React, { useContext, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import { Network, UploadCloud, RefreshCw, FileText, Brain, Lightbulb, AlertCircle, Play, ArrowRight, Sparkles } from 'lucide-react';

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

const SHAPAnalysis = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, shapConfig, shapResults, modelState } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedColumns, setSelectedColumns] = useState({});
  const fileInputRef = useRef(null);
  const [activeSampleIndex, setActiveSampleIndex] = useState(0);

  if (!activeDataset) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--text-muted)]">
          <FileText size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-2xl font-bold mb-4">Dataset Required</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-8 max-w-[400px]">Please upload a dataset before running SHAP analysis.</motion.p>
        <motion.button variants={itemVariants} className="btn btn-primary h-[44px] px-6" onClick={() => navigate('/upload')}>
          Go to Upload
        </motion.button>
      </motion.div>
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
      const response = await api.post('/shap/upload-model', formData);

      if (response.data.status === 'success') {
        const metadata = response.data.data;
        setAuditState(prev => ({
          ...prev,
          shapConfig: metadata,
          shapResults: null // Reset results on new model
        }));
        const initialMapping = {};
        const availableCols = (activeDataset && activeDataset.columns) || (activeDataset && Object.keys(activeDataset.data_types || {})) || [];
        if (metadata.feature_names && availableCols.length > 0) {
            for (const feat of metadata.feature_names) {
                if (availableCols.includes(feat)) {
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
      <div className="glass p-12 text-center max-w-lg mx-auto mt-12">
        <Brain className="mx-auto mb-4 text-[var(--accent)] animate-pulse" size={48} />
        <h2 className="text-xl font-bold mb-2">Generating SHAP Explanations...</h2>
        <p className="text-text-muted">This involves complex calculations and may take up to a minute.</p>
      </div>
    );
  }
  
  if (modelState?.status === 'baseline' && !shapResults && !loading && !shapConfig) {
    const data = modelState.data || {};
    const runBaselineSHAP = async () => {
      const featureColumns = data.feature_columns;
      if (!Array.isArray(featureColumns) || featureColumns.length === 0) {
        setError("The baseline model has no feature metadata. Please retrain the baseline model.");
        return;
      }

      setLoading(true);
      setError('');
      try {
        const datasetPath = activeDataset?.saved_path || data.test_predictions_path;
        const response = await api.post('/shap/explain', {
          filepath: datasetPath,
          dataset_path: datasetPath,
          model_path: data.model_path,
          model_id: 'baseline',
          feature_columns: featureColumns,
          audit_id: auditState?.auditId || data.audit_id
        });
        if (response.data.status === 'success') {
          if (!response.data.data.available) {
            setError(response.data.data.reason || "SHAP unavailable.");
          } else {
            setAuditState(prev => ({ ...prev, shapResults: response.data.data }));
            setActiveSampleIndex(0);
          }
        } else {
          setError(response.data.message || 'Failed to analyze model.');
        }
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to analyze model.');
      } finally {
        setLoading(false);
      }
    };

    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[800px] mx-auto pb-16">
        <motion.div variants={itemVariants} className="text-center mb-6 pt-6">
          <div className="w-[72px] h-[72px] rounded-[22px] glass-strong flex items-center justify-center mx-auto mb-4 text-[var(--accent)] shadow-[0_8px_32px_rgba(88,86,214,0.2)]">
            <Brain size={36} />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-2">SHAP Explainability</h1>
          <p className="text-text-muted text-base max-w-[500px] mx-auto">
            Explain feature contributions to predictions using your trained baseline model.
          </p>
        </motion.div>

        {error && (
          <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6 flex items-center gap-3">
            <AlertCircle size={20} />
            {error}
          </motion.div>
        )}

        <motion.div variants={itemVariants} className="glass p-8 rounded-2xl border-l-4 border-l-[var(--accent)] space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--glass-border)] pb-4">
            <div>
              <span className="text-xs uppercase font-bold text-[var(--accent)] tracking-wider">Active Model</span>
              <h3 className="text-xl font-bold text-text mt-0.5">{data.model_name || 'Xplain Baseline Model'}</h3>
            </div>
            <span className="badge badge-pass">Ready</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="glass-strong p-3.5 rounded-xl">
              <span className="text-xs text-text-muted uppercase font-semibold">Algorithm</span>
              <div className="font-bold text-text truncate mt-1">{data.model_type || 'Logistic Regression'}</div>
            </div>
            <div className="glass-strong p-3.5 rounded-xl">
              <span className="text-xs text-text-muted uppercase font-semibold">Target</span>
              <div className="font-bold text-text truncate mt-1">{data.target_column}</div>
            </div>
            <div className="glass-strong p-3.5 rounded-xl">
              <span className="text-xs text-text-muted uppercase font-semibold">Features</span>
              <div className="font-bold text-[var(--indigo)] mt-1">{data.feature_columns?.length || 0} features</div>
            </div>
            <div className="glass-strong p-3.5 rounded-xl">
              <span className="text-xs text-text-muted uppercase font-semibold">Evaluation Data</span>
              <div className="font-bold text-text mt-1">{data.test_rows || 0} test rows</div>
            </div>
          </div>

          <button 
            onClick={runBaselineSHAP}
            className="btn btn-primary w-full py-4 text-base font-bold flex items-center justify-center gap-2"
          >
            <Brain size={18} /> Run SHAP Analysis on Baseline Model
          </button>

          <div className="pt-2 border-t border-[var(--glass-border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
            <span>Want to explain an external model instead?</span>
            <div>
              <input
                type="file"
                accept=".pkl,.joblib"
                ref={fileInputRef}
                onChange={handleFileUpload}
                className="hidden"
                id="model-upload-alt"
              />
              <label htmlFor="model-upload-alt" className="cursor-pointer text-[var(--accent)] font-semibold hover:underline flex items-center gap-1">
                <UploadCloud size={14} /> Upload custom .pkl / .joblib model
              </label>
            </div>
          </div>
        </motion.div>
      </motion.div>
    );
  }

  // SCENARIO 2: No model trained and no model file uploaded yet
  if (!shapConfig && (!modelState || modelState.status !== 'baseline')) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[850px] mx-auto pb-16">
        <motion.div variants={itemVariants} className="text-center mb-6 pt-6">
          <div className="w-[72px] h-[72px] rounded-[22px] glass-strong flex items-center justify-center mx-auto mb-4 text-[var(--indigo)] shadow-[0_8px_32px_rgba(88,86,214,0.2)]">
            <Network size={36} />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-2">SHAP Explainability</h1>
          <p className="text-text-muted text-base max-w-[560px] mx-auto leading-relaxed">
            SHAP explains how input features influence model predictions. Select how you would like to audit your model:
          </p>
        </motion.div>

        {error && (
          <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6 flex items-center gap-3">
            <AlertCircle size={20} />
            {error}
          </motion.div>
        )}

        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Option 1: Baseline model (Recommended) */}
          <div className="glass p-7 flex flex-col justify-between rounded-2xl border-2 border-[var(--accent)] hover:bg-[var(--glass-bg-strong)] transition-all">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[rgba(99,102,241,0.15)] text-[var(--accent)] text-xs font-bold uppercase tracking-wider mb-4">
                <Sparkles size={14} /> Recommended
              </div>
              <h3 className="text-xl font-bold mb-3">Option 1: Train Baseline Model</h3>
              <p className="text-text-muted text-sm leading-relaxed mb-6">
                Don't have a pre-trained model file? Xplain can train a baseline model (Logistic Regression) on your dataset in seconds. Zero ML coding or file export required!
              </p>
            </div>
            <button 
              onClick={() => navigate('/model-performance')}
              className="btn btn-primary w-full py-3.5 flex items-center justify-center gap-2 text-sm font-semibold"
            >
              Train Model in Model Performance <ArrowRight size={16} />
            </button>
          </div>

          {/* Option 2: Upload custom model */}
          <div className="glass p-7 flex flex-col justify-between rounded-2xl border border-[var(--glass-border)] hover:bg-[var(--glass-bg-strong)] transition-all">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[rgba(10,132,255,0.15)] text-[var(--blue)] text-xs font-bold uppercase tracking-wider mb-4">
                <UploadCloud size={14} /> Custom Model
              </div>
              <h3 className="text-xl font-bold mb-3">Option 2: Upload Existing Model</h3>
              <p className="text-text-muted text-sm leading-relaxed mb-6">
                Already trained a model in Python? Upload your scikit-learn compatible estimator (<strong className="text-text">.pkl</strong> or <strong className="text-text">.joblib</strong>, max 100MB).
              </p>
            </div>
            <div>
              <input
                type="file"
                accept=".pkl,.joblib"
                ref={fileInputRef}
                onChange={handleFileUpload}
                className="hidden"
                id="model-upload"
              />
              <label 
                htmlFor="model-upload" 
                className="btn btn-tonal w-full py-3.5 flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer"
              >
                <UploadCloud size={16} /> Select Model File
              </label>
            </div>
          </div>
        </motion.div>
      </motion.div>
    );
  }
  if (shapConfig && !shapResults) {
    const modelFeatures = shapConfig.feature_names || Array.from({length: shapConfig.n_features || 1}, (_, i) => `Feature_${i}`);

    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[800px] mx-auto pb-32">
        {/* Header Block */}
        <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <Network size={24} />
            </div>
            <div className="flex flex-col gap-1">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Map Model Features</h1>
              <p className="text-text-muted font-medium max-w-[60ch] mt-2">Map the expected model features to your dataset columns.</p>
            </div>
          </div>
          <div className="flex gap-4 w-full sm:w-auto">
            <button className="btn btn-tonal flex-1 sm:flex-none" onClick={handleReset}>
              <RefreshCw size={16} /> Upload Different
            </button>
          </div>
        </motion.div>

        {error && (
          <motion.div variants={itemVariants} className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold mb-6 flex items-center gap-3">
            <AlertCircle size={20} />
            {error}
          </motion.div>
        )}

        <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden p-6">
          <h3 className="text-lg font-bold mb-6">Model Information</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Model Type</span>
              <span className="font-bold text-text truncate">{shapConfig.model_type}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Filename</span>
              <span className="font-bold text-text truncate" title={shapConfig.filename}>{shapConfig.filename}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Predict Capability</span>
              <span className={`font-bold ${shapConfig.has_predict ? 'text-[var(--green)]' : 'text-[var(--red)]'}`}>{shapConfig.has_predict ? 'Yes' : 'No'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Predict Proba</span>
              <span className={`font-bold ${shapConfig.has_predict_proba ? 'text-[var(--green)]' : 'text-[var(--red)]'}`}>{shapConfig.has_predict_proba ? 'Yes' : 'No'}</span>
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden p-6">
          <h3 className="text-lg font-bold mb-2">Feature Mapping</h3>
          <p className="text-text-muted mb-8 text-sm">Select the corresponding dataset column for each feature the model expects.</p>

          <div className="flex flex-col gap-4">
            {modelFeatures.map((feat, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 bg-[var(--tile-bg)] p-4 rounded-xl border border-[var(--glass-border)]">
                    <div className="flex-1 font-semibold text-text">{feat}</div>
                    <div className="flex-[2]">
                        <select
                            className="w-full px-4 py-3 rounded-xl bg-[var(--hover-tonal)] border border-[var(--glass-border)] focus:outline-none focus:border-[var(--indigo)] text-text transition-all"
                            value={selectedColumns[feat] || ''}
                            onChange={e => setSelectedColumns({...selectedColumns, [feat]: e.target.value})}
                        >
                            <option value="" className="bg-[var(--glass-bg-strong)] text-text">-- Select Dataset Column --</option>
                            {((activeDataset && activeDataset.columns) || (activeDataset && Object.keys(activeDataset.data_types || {})) || []).map(col => (
                                <option key={col} value={col} className="bg-[var(--glass-bg-strong)] text-text">{col}</option>
                            ))}
                        </select>
                    </div>
                </div>
            ))}
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="sticky bottom-[20px] z-10 flex justify-end">
          <button onClick={handleRunSHAP} className="btn btn-primary h-[56px] px-8 text-lg shadow-[0_8px_32px_rgba(88,86,214,0.4)]">
            <Play size={20} /> Run SHAP Analysis
          </button>
        </motion.div>
      </motion.div>
    );
  }

  // STATE 4: Results
  if (shapResults) {
      const { summary, explainer_type, global_importance, local_samples } = shapResults;
      const activeSample = local_samples[activeSampleIndex];

      return (
        <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 pb-32">
            {/* Header Block */}
            <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
                        <Brain size={24} />
                    </div>
                    <div className="flex flex-col gap-1">
                        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">SHAP Explainability</h1>
                        <p className="text-text-muted font-medium max-w-[60ch] mt-2">Understanding feature contributions to model predictions.</p>
                    </div>
                </div>
                <div className="flex gap-4 w-full sm:w-auto">
                    <button onClick={handleReset} className="btn btn-tonal flex-1 sm:flex-none">
                        <RefreshCw size={16} /> Reconfigure Model
                    </button>
                    <button onClick={() => navigate('/lime')} className="btn btn-primary flex-1 sm:flex-none">
                        Continue to LIME <ArrowRight size={16} />
                    </button>
                </div>
            </motion.div>

            <motion.div variants={itemVariants} className="glass-strong p-5 rounded-xl border-l-4 border-l-[var(--indigo)] flex gap-4 items-center">
                <Lightbulb size={24} className="text-[var(--indigo)] shrink-0" />
                <p className="m-0 text-text leading-relaxed">
                    <strong className="text-text font-bold">Educational Note:</strong> SHAP values show how individual features contributed to the model's prediction. Larger absolute values indicate greater influence. <span className="text-[var(--green)] font-bold">Positive values</span> push the prediction higher, while <span className="text-[var(--red)] font-bold">negative values</span> push it lower.
                </p>
            </motion.div>

            {/* Audit Summary Grid */}
            <motion.div variants={itemVariants} className="glass rounded-[16px] overflow-hidden p-6">
                <h3 className="text-lg font-bold mb-6">Analysis Summary</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div className="flex flex-col gap-1">
                        <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Model Type</span>
                        <span className="font-bold text-text truncate">{summary.model_type}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                        <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">SHAP Explainer</span>
                        <span className="font-bold text-[var(--indigo)] truncate">{explainer_type}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                        <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Features Explained</span>
                        <span className="font-bold text-text truncate">{summary.n_features}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                        <span className="text-text-muted text-xs font-semibold uppercase tracking-wider">Rows Evaluated</span>
                        <span className="font-bold text-text truncate">{summary.explained_rows.toLocaleString()} / {summary.original_rows.toLocaleString()}</span>
                        {summary.sampled && <span className="text-[11px] text-[var(--orange)] font-medium mt-1">Sampled to max {summary.max_display.toLocaleString()} rows</span>}
                    </div>
                </div>
            </motion.div>

            <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                
                {/* Global Importance */}
                <div className="glass rounded-[24px] overflow-hidden flex flex-col">
                    <div className="px-6 py-5 border-b border-[var(--glass-border)]">
                        <h3 className="text-lg font-bold mb-2">Global Feature Importance</h3>
                        <p className="text-sm text-text-muted m-0">Top features by mean absolute SHAP value across the evaluated dataset.</p>
                    </div>
                    <div className="h-[400px] p-6">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={global_importance} layout="vertical" margin={{ top: 5, right: 30, left: 80, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--glass-border)" />
                                <XAxis type="number" axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} />
                                <YAxis dataKey="feature" type="category" axisLine={false} tickLine={false} tick={{fill: 'var(--text-muted)', fontSize: 12}} width={80} />
                                <Tooltip cursor={{ fill: 'var(--hover-tonal)' }} contentStyle={{ backgroundColor: 'var(--surface-glass)', borderRadius: '12px', border: '1px solid var(--border-glass)', boxShadow: '0 4px 24px rgba(0,0,0,0.2)', backdropFilter: 'var(--blur-md)' }} formatter={(val) => val.toFixed(4)} />
                                <Bar dataKey="mean_abs_shap" fill="url(#colorShapGlob)" radius={[0, 4, 4, 0]} />
                                <defs>
                                    <linearGradient id="colorShapGlob" x1="0" y1="0" x2="1" y2="0">
                                        <stop offset="0%" stopColor="var(--indigo)" stopOpacity={0.7}/>
                                        <stop offset="100%" stopColor="var(--blue)" stopOpacity={1}/>
                                    </linearGradient>
                                </defs>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Local Explanation */}
                <div className="glass rounded-[24px] overflow-hidden flex flex-col">
                    <div className="px-6 py-5 border-b border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-bold mb-2">Local Explanation</h3>
                            <p className="text-sm text-text-muted m-0">Feature contributions for the selected individual row.</p>
                        </div>
                        <select
                            value={activeSampleIndex}
                            onChange={(e) => setActiveSampleIndex(Number(e.target.value))}
                            className="bg-[var(--hover-tonal)] border border-[var(--glass-border)] text-text rounded-xl px-3 py-2 focus:outline-none focus:border-[var(--indigo)] text-sm transition-colors"
                        >
                            {local_samples.map((s, idx) => (
                                <option key={idx} value={idx} className="bg-[var(--glass-bg-strong)]">Sample Row {s.row_index + 1}</option>
                            ))}
                        </select>
                    </div>

                    <div className="flex-1 overflow-y-auto max-h-[400px]">
                        <table className="w-full text-left border-collapse min-w-[600px]">
                            <thead className="sticky top-0 bg-[var(--glass-bg-strong)] backdrop-blur-md z-10 ">
                                <tr>
                                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Feature</th>
                                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Value</th>
                                    <th className="px-6 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider text-right">SHAP Contribution</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--glass-border)]">
                                {activeSample.explanations.map((exp, idx) => {
                                    const isPos = exp.shap_contribution > 0;
                                    const isZero = exp.shap_contribution === 0;
                                    return (
                                        <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors group">
                                            <td className="px-6 py-[14px] font-medium">{exp.feature}</td>
                                            <td className="px-6 py-[14px] text-text-muted font-mono text-sm">{exp.value !== null ? String(exp.value) : 'N/A'}</td>
                                            <td className="px-6 py-[14px] text-right">
                                                <span className={`font-mono font-bold text-sm ${isPos ? 'text-[var(--green)]' : (isZero ? 'text-text-muted' : 'text-[var(--red)]')}`}>
                                                    {isPos ? '+' : ''}{exp.shap_contribution.toFixed(4)}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

            </motion.div>
        </motion.div>
      );
  }

  return null;
};

export default SHAPAnalysis;
