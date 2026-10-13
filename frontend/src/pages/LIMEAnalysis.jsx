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
  Search, ArrowRight, RefreshCw, CheckCircle2, TrendingUp, TrendingDown, Sparkles, FileText
} from 'lucide-react';
import {
  WhatIsThisCard,
  FindingCard,
  WhyItMattersCard,
  BottomLineCard,
  TechnicalDetails
} from '../components/explanations';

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
        <div className="font-bold text-text">{data.feature}</div>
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
          {isPos ? 'Supports this prediction' : 'Opposes this prediction'}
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

  const chartData = localExplanation.map((item) => ({
    feature: item.feature,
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
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">LIME Instance Analysis</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-1">
              Local Interpretable Model-agnostic Explanations for individual predictions.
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
            <span className="text-xs text-text-muted">{activeFeatures?.length || 0} features mapped</span>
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
              <Hash size={14} /> Instance Row Index
            </label>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min="0"
                value={selectedRow}
                onChange={(e) => setSelectedRow(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] text-text outline-none font-mono text-sm"
                placeholder="e.g. 0"
              />
              <span className="text-xs text-text-muted whitespace-nowrap">
                {metadata.total_rows ? `of ${metadata.total_rows} rows` : '0-indexed'}
              </span>
            </div>
          </div>

          <div className="md:col-span-4 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <ListFilter size={14} /> Top Features to Explain
            </label>
            <select
              value={numFeatures}
              onChange={(e) => setNumFeatures(parseInt(e.target.value, 10))}
              className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:ring-2 focus:ring-[var(--accent)] text-text outline-none text-sm"
            >
              <option value={5}>Top 5 Features</option>
              <option value={8}>Top 8 Features</option>
              <option value={10}>Top 10 Features</option>
              <option value={15}>Top 15 Features</option>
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
                  <span>Explain Row {selectedRow}</span>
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
              Sample #{idx + 1} (Row {idx})
            </button>
          ))}
        </div>
      </motion.div>

      {/* Loading state indicator */}
      {loading && (
        <motion.div variants={itemVariants} className="glass p-12 text-center max-w-md mx-auto rounded-2xl">
          <Brain className="mx-auto mb-4 text-[var(--accent)] animate-pulse" size={44} />
          <h3 className="text-lg font-bold mb-2">Perturbing Instance & Computing LIME Weights...</h3>
          <p className="text-text-muted text-xs">Training an interpretable local surrogate model for row {selectedRow}.</p>
        </motion.div>
      )}

      {/* RESULTS DISPLAY */}
      {limeResults && !loading && (
        <>
          {/* Layer 1: What is this? & Why does it matter? */}
          <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <WhatIsThisCard
              title="Why did the model make this prediction?"
              badge="Local Attribution"
              description="LIME explains the model’s reasoning for this one specific record by analyzing which observed values supported or opposed the predicted outcome."
            />
            <WhyItMattersCard
              title="Why does it matter?"
              text="Individual explanations support accountability, transparency, and the right to explanation. When an automated decision affects a person, LIME reveals the exact contributing factors."
              recommendation="This explains the model's internal reasoning for this specific record; it does not prove that the feature caused the outcome in the real world."
            />
          </motion.div>

          {/* Layer 2: What did we find? (Finding Card) */}
          {(() => {
            const posFactors = chartData.filter(c => c.contribution > 0).map(c => c.feature);
            const negFactors = chartData.filter(c => c.contribution < 0).map(c => c.feature);
            const topPos = posFactors.slice(0, 2).join(' and ');
            const topNeg = negFactors.slice(0, 2).join(' and ');
            const factualSummary = topPos
              ? `The model predicted "${prediction?.class}" mainly because factors that pushed the prediction higher were: ${topPos}.${topNeg ? ` Factors that pushed the prediction lower were: ${topNeg}.` : ''}`
              : `The model predicted "${prediction?.class}".`;
            const bottomLineText = topPos
              ? `This individual decision was influenced mainly by ${topPos}. Ensure these decision drivers are justifiable for this person.`
              : `This particular decision was evaluated with local surrogate perturbation weights.`;

            return (
              <>
                <motion.div variants={itemVariants}>
                  <FindingCard
                    title="What did we find? — Why did the model make this prediction?"
                    headline={`Record #${selectedRow}: Predicted "${prediction?.class}" ${probPercent ? `(${probPercent}% Confidence)` : ''}`}
                    summary={`${factualSummary} (Local reasoning does not prove real-world causation).`}
                    status="info"
                    badge={`Row ${selectedRow}`}
                  />
                </motion.div>

                {/* Prediction Overview Card */}
                <motion.div variants={itemVariants} className="glass p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6 border-l-4 border-l-[var(--green)]">
                  <div className="space-y-1">
                    <span className="text-xs uppercase font-bold text-text-muted tracking-wider">Model Decision for Record #{selectedRow}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-2xl font-extrabold text-text">
                        Predicted Outcome: <span className="text-[var(--accent)] font-mono">{prediction?.class}</span>
                      </span>
                      <span className="badge badge-pass flex items-center gap-1">
                        <CheckCircle2 size={13} /> Evaluated
                      </span>
                    </div>
                  </div>

                  {probPercent && (
                    <div className="glass-strong p-4 rounded-xl flex items-center gap-4 min-w-[240px]">
                      <div className="flex-1">
                        <div className="flex justify-between text-xs font-semibold mb-1.5">
                          <span className="text-text-muted">Prediction Probability</span>
                          <span className="text-[var(--green)] font-bold font-mono">{probPercent}%</span>
                        </div>
                        <div className="w-full bg-[rgba(255,255,255,0.1)] h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-[var(--green)] h-full rounded-full transition-all duration-500"
                            style={{ width: `${probPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>

                {/* Diverging Bar Chart */}
                <motion.div variants={itemVariants} className="glass rounded-2xl overflow-hidden flex flex-col p-6 sm:p-7 space-y-4">
                  <div className="border-b border-[var(--glass-border)] pb-4 flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h3 className="text-xl font-bold text-text">Factors Influencing This Prediction</h3>
                      <p className="text-xs sm:text-sm text-text-muted mt-0.5">
                        Green bars pushed toward "{prediction?.class}", while Red bars pushed in the opposite direction.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-semibold">
                      <span className="flex items-center gap-1.5 text-[var(--green)]">
                        <TrendingUp size={15} /> Supporting (+)
                      </span>
                      <span className="flex items-center gap-1.5 text-[var(--red)]">
                        <TrendingDown size={15} /> Opposing (-)
                      </span>
                    </div>
                  </div>

                  <div className="h-[380px] w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        layout="vertical"
                        margin={{ top: 10, right: 30, left: 110, bottom: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--glass-border)" />
                        <XAxis
                          type="number"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                        />
                        <YAxis
                          dataKey="feature"
                          type="category"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: 'var(--text)', fontSize: 11, fontWeight: 600 }}
                          width={130}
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

                {/* Layer 3: Bottom Line Card */}
                <motion.div variants={itemVariants}>
                  <BottomLineCard
                    title="Bottom Line"
                    headline={`Record #${selectedRow} Decision Explained`}
                    text={bottomLineText}
                    status="info"
                    actionButton={
                      <button 
                        onClick={() => navigate('/insights')}
                        className="btn btn-primary px-6 h-[46px] flex items-center gap-2 whitespace-nowrap"
                      >
                        Proceed to Key Findings <ArrowRight size={16} />
                      </button>
                    }
                  />
                </motion.div>

                {/* Layer 4: Technical Details Progressive Disclosure */}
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
              </>
            );
          })()}
        </>
      )}
    </motion.div>
  );
}

export default LIMEAnalysis;

