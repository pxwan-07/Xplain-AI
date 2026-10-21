import React, { useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine, CartesianGrid
} from 'recharts';
import { motion } from 'framer-motion';
import {
  Fingerprint, Brain, Play, AlertCircle, Hash, ListFilter,
  ArrowRight, RefreshCw, TrendingUp, TrendingDown, Sparkles, FileText
} from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import { formatLimeRuleLabel, getOutcomeLabel } from '../utils/interpretation';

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

const CustomTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const isPos = data.contribution > 0;
    return (
      <div className="glass-strong p-3.5 rounded-xl border border-[var(--glass-border)] shadow-xl text-xs space-y-1">
        <div className="font-bold text-text">{data.displayName || data.feature}</div>
        {data.displayName && data.displayName !== data.feature && (
          <div className="text-[10px] text-text-muted font-mono">{data.feature}</div>
        )}
        <div className="text-text-muted">
          Value: <span className="font-mono text-text">{data.value !== null ? String(data.value) : 'N/A'}</span>
        </div>
        <div className="flex items-center gap-1.5 font-semibold">
          <span>Contribution:</span>
          <span className={`font-mono ${isPos ? 'text-[var(--green)]' : 'text-[var(--red)]'}`}>
            {isPos ? '+' : ''}{data.contribution.toFixed(4)}
          </span>
        </div>
        <div className="text-[10px] text-text-muted italic">
          {isPos ? 'Supported this prediction' : 'Lowered this prediction'}
        </div>
      </div>
    );
  }
  return null;
};

function LIMEAnalysis() {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, modelState, shapConfig, limeResults } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedRow, setSelectedRow] = useState(0);
  const [numFeatures, setNumFeatures] = useState(10);

  // Identify active model & features
  const hasBaseline = modelState?.status === 'baseline' && modelState?.data;
  const hasCustom = Boolean(shapConfig?.model_id);

  const activeModelId = hasBaseline ? 'baseline' : (hasCustom ? shapConfig.model_id : null);
  const activeModelPath = hasBaseline ? modelState.data.model_path : (hasCustom ? shapConfig.model_path : null);
  const activeModelName = hasBaseline ? (modelState.data.model_name || 'Xplain Baseline Model') : (shapConfig?.filename || 'Custom Model');
  const activeModelType = hasBaseline ? (modelState.data.model_type || 'Logistic Regression') : (shapConfig?.model_type || 'Custom Sklearn Model');

  const activeFeatures = hasBaseline
    ? modelState.data.feature_columns
    : (hasCustom ? (shapConfig.feature_names || Object.values(shapConfig.feature_mapping || {})) : []);

  const activeDatasetPath = hasBaseline
    ? (modelState.data.test_predictions_path || activeDataset?.saved_path)
    : activeDataset?.saved_path;

  const canRunLIME = Boolean(activeModelId && activeDatasetPath && activeFeatures?.length > 0);

  const handleRunLIME = async (rowToRun = selectedRow) => {
    if (!canRunLIME) {
      setError('A trained model and dataset features are required to run LIME analysis.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await api.post('/lime/explain', {
        model_id: activeModelId,
        model_path: activeModelPath,
        dataset_path: activeDatasetPath,
        feature_columns: activeFeatures,
        row_index: parseInt(rowToRun, 10),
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

  const handleQuickRowSelect = (rowIdx) => {
    setSelectedRow(rowIdx);
    handleRunLIME(rowIdx);
  };

  // STATE 1: No dataset uploaded
  if (!activeDataset) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="glass text-center px-6 py-16 flex flex-col items-center justify-center max-w-[600px] mx-auto mt-12">
        <motion.div variants={itemVariants} className="w-[72px] h-[72px] rounded-full glass-strong flex items-center justify-center mb-6 text-[var(--text-muted)]">
          <FileText size={32} />
        </motion.div>
        <motion.h2 variants={itemVariants} className="text-2xl font-bold mb-4">Dataset Required</motion.h2>
        <motion.p variants={itemVariants} className="text-text-muted mb-8 max-w-[400px]">
          Please upload a dataset before running LIME instance explainability.
        </motion.p>
        <motion.button variants={itemVariants} className="btn btn-primary h-[44px] px-6" onClick={() => navigate('/upload')}>
          Go to Upload
        </motion.button>
      </motion.div>
    );
  }

  // STATE 2: No trained or uploaded model exists
  if (!hasBaseline && !hasCustom) {
    return (
      <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[850px] mx-auto pb-16">
        <motion.div variants={itemVariants} className="text-center mb-6 pt-6">
          <div className="w-[72px] h-[72px] rounded-[22px] glass-strong flex items-center justify-center mx-auto mb-4 text-[var(--indigo)] shadow-[0_8px_32px_rgba(88,86,214,0.2)]">
            <Fingerprint size={36} />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-2">LIME Instance Explainability</h1>
          <p className="text-text-muted text-base max-w-[560px] mx-auto leading-relaxed">
            LIME explains individual predictions by fitting an interpretable local surrogate model. A trained model is required to explain instance outcomes.
          </p>
        </motion.div>

        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="glass p-7 flex flex-col justify-between rounded-2xl border-2 border-[var(--accent)] hover:bg-[var(--glass-bg-strong)] transition-all">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[rgba(99,102,241,0.15)] text-[var(--accent)] text-xs font-bold uppercase tracking-wider mb-4">
                <Sparkles size={14} /> Recommended
              </div>
              <h3 className="text-xl font-bold mb-3">Option 1: Train Baseline Model</h3>
              <p className="text-text-muted text-sm leading-relaxed mb-6">
                Train a baseline model in Model Performance in seconds. Xplain will automatically enable LIME local explanations.
              </p>
            </div>
            <button
              onClick={() => navigate('/model-performance')}
              className="btn btn-primary w-full py-3.5 flex items-center justify-center gap-2 text-sm font-semibold"
            >
              Train Model in Model Performance <ArrowRight size={16} />
            </button>
          </div>

          <div className="glass p-7 flex flex-col justify-between rounded-2xl border border-[var(--glass-border)] hover:bg-[var(--glass-bg-strong)] transition-all">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[rgba(10,132,255,0.15)] text-[var(--blue)] text-xs font-bold uppercase tracking-wider mb-4">
                <Search size={14} /> Custom Model
              </div>
              <h3 className="text-xl font-bold mb-3">Option 2: Upload in SHAP</h3>
              <p className="text-text-muted text-sm leading-relaxed mb-6">
                Already have a pre-trained scikit-learn model (.pkl or .joblib)? Upload it on the SHAP page to explain its predictions with both SHAP and LIME.
              </p>
            </div>
            <button
              onClick={() => navigate('/shap')}
              className="btn btn-tonal w-full py-3.5 flex items-center justify-center gap-2 text-sm font-semibold"
            >
              Go to SHAP Analysis <ArrowRight size={16} />
            </button>
          </div>
        </motion.div>
      </motion.div>
    );
  }

  // STATE 3: Ready to run or results available
  const prediction = limeResults?.prediction;
  const localExplanation = limeResults?.local_explanation || [];
  const metadata = limeResults?.metadata || {};

  const positiveLabel = auditState.fairnessConfig?.target_column_positive_value || modelState?.data?.positive_label || 'Selected';
  const predictedOutcome = getOutcomeLabel(prediction?.class, positiveLabel, 'Not Selected');

  const chartData = localExplanation.map((item) => ({
    feature: item.feature,
    displayName: formatLimeRuleLabel(item.feature),
    contribution: item.contribution,
    value: item.value,
    direction: item.direction
  }));

  const probPercent = prediction?.probability ? (prediction.probability * 100).toFixed(1) : null;

  return (
    <motion.div initial="hidden" animate="visible" exit="exit" variants={containerVariants} className="space-y-8 max-w-[1050px] mx-auto pb-24">
      {/* Header Block */}
      <motion.div variants={itemVariants} className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Fingerprint size={26} />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)] inline-block mb-1 w-fit">
              Local Explainability
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
              Individual Prediction Explanation (LIME)
            </h1>
            <p className="text-text-muted font-medium mt-1 text-xs sm:text-sm">
              Inspect which specific candidate attributes pushed the model toward or away from selection.
            </p>
          </div>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/insights')} className="btn btn-primary flex-1 sm:flex-none flex items-center gap-2">
            Continue to Insights <ArrowRight size={16} />
          </button>
        </div>
      </motion.div>

      {/* Model Context & Selector Bar */}
      <motion.div variants={itemVariants} className="glass p-6 rounded-2xl space-y-6">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-[var(--glass-border)] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[rgba(99,102,241,0.12)] text-[var(--accent)] flex items-center justify-center">
              <Brain size={18} />
            </div>
            <div>
              <div className="text-xs uppercase font-bold text-text-muted tracking-wider">Explaining Model</div>
              <div className="text-base font-bold text-text">{activeModelName} <span className="text-text-muted text-xs font-normal">({activeModelType})</span></div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="badge badge-pass">Active</span>
            <span className="text-xs text-text-muted">{activeFeatures?.length || 0} factors mapped</span>
          </div>
        </div>

        {error && (
          <div className="w-full text-[var(--red)] bg-[rgba(255,69,58,0.15)] p-4 rounded-xl border border-[rgba(255,69,58,0.3)] text-sm font-semibold flex items-center gap-3">
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* Row selection & parameters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
          <div className="md:col-span-5 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Hash size={14} /> SELECT A CANDIDATE / SAMPLE
            </label>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min="0"
                value={selectedRow}
                onChange={(e) => setSelectedRow(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] text-text outline-none font-mono text-sm"
                placeholder="e.g. 5"
              />
              <span className="text-xs text-text-muted whitespace-nowrap">
                {metadata.total_rows ? `Candidate #${selectedRow + 1} of ${metadata.total_rows}` : `Candidate #${selectedRow + 1} (Row ${selectedRow})`}
              </span>
            </div>
          </div>

          <div className="md:col-span-4 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <ListFilter size={14} /> Factors to Display
            </label>
            <select
              value={numFeatures}
              onChange={(e) => setNumFeatures(parseInt(e.target.value, 10))}
              className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] text-text outline-none text-sm"
            >
              <option value={5}>Top 5 Factors</option>
              <option value={8}>Top 8 Factors</option>
              <option value={10}>Top 10 Factors</option>
              <option value={15}>Top 15 Factors</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              onClick={() => handleRunLIME(selectedRow)}
              disabled={loading}
              className="btn btn-primary w-full py-3.5 flex items-center justify-center gap-2 text-sm font-bold shadow-md"
            >
              {loading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Explaining...</span>
                </>
              ) : (
                <>
                  <Play size={16} />
                  <span>Explain this prediction</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quick sample chips */}
        <div className="pt-2 flex items-center gap-2 flex-wrap">
          <span className="text-xs text-text-muted font-semibold mr-1">Quick Select:</span>
          {[0, 1, 2, 3, 4].map((idx) => (
            <button
              key={idx}
              onClick={() => handleQuickRowSelect(idx)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                selectedRow === idx && limeResults
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'bg-[var(--hover-tonal)] text-text hover:bg-[var(--glass-bg-strong)] border border-[var(--glass-border)]'
              }`}
            >
              Candidate #{idx + 1}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Loading state indicator */}
      {loading && (
        <motion.div variants={itemVariants} className="glass p-12 text-center max-w-md mx-auto rounded-2xl">
          <Brain className="mx-auto mb-4 text-[var(--accent)] animate-pulse" size={44} />
          <h3 className="text-lg font-bold mb-2">Analyzing Candidate #{selectedRow + 1}...</h3>
          <p className="text-text-muted text-xs">Evaluating local decision factors for this individual candidate.</p>
        </motion.div>
      )}

      {/* RESULTS DISPLAY */}
      {limeResults && !loading && (
        <div className="space-y-10 pt-4">
          {(() => {
            const posFactors = chartData.filter(c => c.contribution > 0).map(c => c.displayName);
            const negFactors = chartData.filter(c => c.contribution < 0).map(c => c.displayName);

            return (
              <>
                {/* SECTION A — EXECUTIVE SUMMARY (HERO: WHY DID THE MODEL MAKE THIS PREDICTION?) */}
                <motion.div variants={itemVariants} className="glass-section glass-section-ready p-7 sm:p-9 space-y-5">
                  <div className="glass-section-header">
                    <div className="flex items-center gap-3">
                      <div className="w-3.5 h-3.5 rounded-full status-dot-pulse bg-[var(--green)] shadow-[0_0_12px_rgba(52,211,153,0.6)]" />
                      <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                        Candidate #{selectedRow + 1}
                      </span>
                    </div>
                    <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)] backdrop-blur-md shadow-sm">
                      Predicted: {predictedOutcome}
                    </span>
                  </div>

                  {/* Primary Finding Layer */}
                  <div className="glass-section-finding space-y-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                      WHY DID THE MODEL MAKE THIS PREDICTION?
                    </h2>
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="text-2xl sm:text-3xl font-extrabold text-text tracking-tight leading-snug">
                        Prediction: <span className="text-[var(--green)]">{predictedOutcome}</span>
                      </span>
                      {probPercent && (
                        <span className="text-sm font-bold text-text-muted font-mono">
                          ({probPercent}% Confidence)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Section Divider */}
                  <div className="glass-divider my-2" />

                  {/* Clean What Increased vs Decreased Row — Mini-Glass Panels */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="mini-glass-panel p-4 border-l-2 border-l-[var(--green)] space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--green)] flex items-center gap-1.5">
                        <TrendingUp size={14} /> WHAT INCREASED THE PREDICTION
                      </span>
                      {posFactors.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {posFactors.map(f => (
                            <span key={f} className="px-2 py-0.5 rounded-md bg-[rgba(52,211,153,0.15)] text-text font-medium text-xs">
                              {f}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-text-muted italic">No strong positive factors</span>
                      )}
                    </div>

                    <div className="mini-glass-panel p-4 border-l-2 border-l-[var(--red)] space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--red)] flex items-center gap-1.5">
                        <TrendingDown size={14} /> WHAT DECREASED THE PREDICTION
                      </span>
                      {negFactors.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {negFactors.map(f => (
                            <span key={f} className="px-2 py-0.5 rounded-md bg-[rgba(255,69,58,0.15)] text-text font-medium text-xs">
                              {f}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-text-muted italic">No strong negative factors</span>
                      )}
                    </div>
                  </div>
                </motion.div>

                {/* SECTION B — WHAT DOES THIS MEAN? */}
                <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 space-y-3 border border-[var(--glass-border)]">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] block">
                    WHAT DOES THIS MEAN?
                  </span>
                  <p className="text-base sm:text-lg text-text leading-relaxed font-medium m-0">
                    These factors influenced this individual prediction. They do not necessarily mean they caused the real-world outcome.
                  </p>
                  <p className="text-xs text-text-muted leading-relaxed m-0 pt-2 border-t border-[var(--glass-border)]">
                    Local instance explanations reveal why an automated system arrived at a decision for a particular candidate, supporting transparency and individual inquiry.
                  </p>
                </motion.div>

                {/* SECTION C — DIVERGING BAR CHART */}
                <motion.div variants={itemVariants} className="glass rounded-[24px] overflow-hidden flex flex-col p-7 sm:p-8 space-y-4 border border-[var(--glass-border)]">
                  <div className="border-b border-[var(--glass-border)] pb-4 flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-text">WHAT PUSHED THE PREDICTION HIGHER OR LOWER?</h3>
                      <p className="text-xs text-text-muted mt-0.5">
                        Green bars pushed toward "{predictedOutcome}", while red bars pushed the prediction lower.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-semibold">
                      <span className="flex items-center gap-1.5 text-[var(--green)]">
                        <TrendingUp size={14} /> Pushed higher (+)
                      </span>
                      <span className="flex items-center gap-1.5 text-[var(--red)]">
                        <TrendingDown size={14} /> Pushed lower (-)
                      </span>
                    </div>
                  </div>

                  <div className="h-[340px] w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        layout="vertical"
                        margin={{ top: 10, right: 30, left: 130, bottom: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--glass-border)" />
                        <XAxis
                          type="number"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                        />
                        <YAxis
                          dataKey="displayName"
                          type="category"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: 'var(--text)', fontSize: 11, fontWeight: 600 }}
                          width={150}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <ReferenceLine x={0} stroke="var(--glass-border)" strokeWidth={2} />
                        <Bar dataKey="contribution" radius={[4, 4, 4, 4]}>
                          {chartData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={entry.contribution >= 0 ? 'var(--green)' : 'var(--red)'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </motion.div>

                {/* SECTION D — TECHNICAL DETAILS (COLLAPSED BY DEFAULT) */}
                <motion.div variants={itemVariants}>
                  <TechnicalDetails
                    title="Technical Details — Local Rules & Surrogate Regression Weights"
                    subtitle="Observed feature thresholds, discretization rules, and linear perturbation weights"
                  >
                    <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)] max-h-[360px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[var(--glass-bg-strong)] text-text-muted sticky top-0">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold uppercase">Rule / Feature Condition</th>
                            <th className="px-3 py-2.5 font-semibold uppercase text-right">Observed Value</th>
                            <th className="px-4 py-2.5 font-semibold uppercase text-right">Surrogate Weight</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--glass-border)]">
                          {localExplanation.map((item, idx) => {
                            const isPos = item.contribution > 0;
                            return (
                              <tr key={idx} className="hover:bg-[var(--hover-tonal)]">
                                <td className="px-4 py-2 font-mono font-medium text-text">
                                  <span>{item.feature}</span>
                                  <span className={`inline-block ml-2 text-[10px] font-bold uppercase px-1.5 py-0.2 rounded ${
                                    isPos ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]' : 'bg-[rgba(239,68,68,0.15)] text-[var(--red)]'
                                  }`}>
                                    {isPos ? 'Supporting' : 'Opposing'}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-text-muted">
                                  {item.value !== null ? String(item.value) : 'N/A'}
                                </td>
                                <td className="px-4 py-2 text-right font-mono font-bold">
                                  <span className={isPos ? 'text-[var(--green)]' : 'text-[var(--red)]'}>
                                    {isPos ? '+' : ''}{item.contribution.toFixed(4)}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </TechnicalDetails>
                </motion.div>

                {/* SECTION E — ONE CLEAR NEXT ACTION */}
                <motion.div variants={itemVariants} className="glass rounded-[24px] p-7 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)]">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] block mb-1">
                      Next Step
                    </span>
                    <h3 className="text-lg font-bold text-text">
                      NEXT: REVIEW SYNTHESIS
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5 max-w-[55ch]">
                      Synthesize findings across dataset bias, model performance, and explainability into prioritized insights.
                    </p>
                  </div>

                  <button
                    onClick={() => navigate('/insights')}
                    className="btn btn-primary flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-semibold shadow-md whitespace-nowrap"
                  >
                    NEXT: REVIEW SYNTHESIS →
                  </button>
                </motion.div>
              </>
            );
          })()}
        </div>
      )}
    </motion.div>
  );
}

export default LIMEAnalysis;

