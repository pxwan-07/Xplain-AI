import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { Scale, Users, AlertTriangle, ArrowRight, Info, HelpCircle } from 'lucide-react';
import { TechnicalDetails } from '../components/explanations';
import { getFairnessAttributeGuidance } from '../utils/interpretation';

const FairnessConfig = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, fairnessConfig, quality } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState(null);

  const [config, setConfig] = useState({
    protected_columns: fairnessConfig?.protected_columns || (fairnessConfig?.sensitive_column ? [fairnessConfig.sensitive_column] : []),
    target_column: fairnessConfig?.target_column || (auditState.modelState?.status === 'baseline' ? auditState.modelState.data.target_column : ''),
    positive_label: fairnessConfig?.positive_label || (auditState.modelState?.status === 'baseline' ? String(auditState.modelState.data.positive_label) : ''),
    prediction_column: fairnessConfig?.prediction_column || (auditState.modelState?.status === 'baseline' ? auditState.modelState.data.prediction_column : ''),
    test_predictions_path: fairnessConfig?.test_predictions_path || (auditState.modelState?.status === 'baseline' ? auditState.modelState.data.test_predictions_path : ''),
    reference_group: fairnessConfig?.reference_group || '',
    minimum_group_size: fairnessConfig?.minimum_group_size || '10',
    disparate_impact_threshold: fairnessConfig?.disparate_impact_threshold || '0.80',
    demographic_parity_difference_threshold: fairnessConfig?.demographic_parity_difference_threshold || '0.20'
  });

  useEffect(() => {
    if (!activeDataset) {
      navigate('/upload');
      return;
    }
    fetchOptions();
  }, [activeDataset, navigate]);

  const fetchOptions = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/fairness/config-options', {
        params: { filepath: activeDataset.saved_path }
      });
      if (response.data.status === 'success') {
        setOptions(response.data.data);
        const data = response.data.data;
        
        // Auto-select suggestions if config is currently empty
        if (config.protected_columns.length === 0 && data.suggested_sensitive_columns?.length > 0) {
          setConfig(prev => ({ ...prev, protected_columns: [data.suggested_sensitive_columns[0]] }));
        }

        const recTarget = data.recommended_target || (data.suggested_target_columns && data.suggested_target_columns[0]);
        if (!config.target_column && recTarget) {
          let posLabel = '';
          const targetDetail = data.target_candidates?.find(t => t.column === recTarget);
          if (targetDetail?.likely_positive != null) {
            posLabel = String(targetDetail.likely_positive);
          } else if (targetDetail?.classes?.length > 0) {
            posLabel = String(targetDetail.classes[0]);
          }
          setConfig(prev => ({
            ...prev,
            target_column: recTarget,
            positive_label: prev.positive_label || posLabel
          }));
        }
      } else {
        setError(response.data.message || 'Failed to fetch configuration options.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while fetching options.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunAudit = async () => {
    if (config.protected_columns.length === 0) {
      setError('Please select at least one column/group to audit.');
      return;
    }
    if (!config.target_column) {
      setError('Please select a target/outcome column.');
      return;
    }
    if (config.positive_label === '') {
      setError('Please provide the favorable/positive outcome value.');
      return;
    }

    setAuditState(prev => ({
      ...prev,
      fairnessConfig: {
        filepath: activeDataset.saved_path,
        ...config
      }
    }));
    navigate('/fairness-audit');
  };

  if (!activeDataset) return null;

  if (loading || !options) {
    return (
      <div className="glass p-8 text-center max-w-md mx-auto mt-16 space-y-4">
        <svg className="animate-spin mx-auto text-[var(--accent)]" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="2" x2="12" y2="6"></line>
          <line x1="12" y1="18" x2="12" y2="22"></line>
          <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
          <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
          <line x1="2" y1="12" x2="6" y2="12"></line>
          <line x1="18" y1="12" x2="22" y2="12"></line>
          <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
          <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
        </svg>
        <h2 className="text-xl font-bold text-text">Loading Fairness Options...</h2>
        <p className="text-xs text-text-muted">Profiling columns for demographic groups and candidate target outcomes.</p>
      </div>
    );
  }

  const profilesMap = (quality?.column_profiles || []).reduce((acc, p) => {
    acc[p.column] = p;
    return acc;
  }, {});

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-24">
      {/* Header Block */}
      <div className="glass px-7 py-8 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--tile-bg)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Scale size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[rgba(99,102,241,0.12)] text-[var(--accent)]">
                Phase 4 — Fairness Setup
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Fairness Configuration</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-1 text-sm">
              Define which demographic or organizational groups you wish to audit for unequal outcomes.
            </p>
          </div>
        </div>
        <div className="flex gap-4 w-full sm:w-auto">
          <button onClick={() => navigate('/data-health')} className="btn btn-tonal flex-1 sm:flex-none">
            Back to Health
          </button>
        </div>
      </div>

      {/* Conceptual Distinction Card: Dataset Fairness vs Model Fairness */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass p-6 rounded-2xl border-l-4 border-l-[var(--indigo)] space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--indigo)]">
            <Users size={16} /> Dataset Fairness (Pre-Model)
          </div>
          <h4 className="font-bold text-text text-base m-0">Checks Raw Historical Data</h4>
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed m-0">
            Evaluates whether historical decisions in your observational data favored one group over another before any ML algorithm touches it.
          </p>
        </div>

        <div className="glass p-6 rounded-2xl border-l-4 border-l-[var(--purple)] space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--purple)]">
            <Scale size={16} /> Model Fairness (Post-Training)
          </div>
          <h4 className="font-bold text-text text-base m-0">Checks Model Predictions</h4>
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed m-0">
            Evaluates whether the trained model predicts positive outcomes or false alarms at different rates across groups. A dataset can be balanced while a model behaves unfairly, and vice versa.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[rgba(255,69,58,0.15)] border border-[rgba(255,69,58,0.3)] text-[var(--red)] text-sm font-semibold flex items-center gap-3">
          <AlertTriangle size={18} />
          {error}
        </div>
      )}

      {/* Active Dataset Context */}
      <div className="glass p-6 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted block mb-1">Active Audit Dataset</span>
          <strong className="text-text font-mono text-base">{activeDataset.filename}</strong>
        </div>
        <span className={`text-xs font-bold px-3 py-1 rounded-full ${processedDataset ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)]' : 'bg-[rgba(99,102,241,0.15)] text-[var(--accent)]'}`}>
          {processedDataset ? 'Preprocessed Dataset (Cleaned)' : 'Original Dataset'}
        </span>
      </div>

      {/* Step 1: Attribute Selection with "Which columns should I select?" Guide */}
      <div className="glass p-6 sm:p-8 rounded-2xl space-y-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center">1</span>
            <h3 className="text-lg sm:text-xl font-bold text-text">Select Groups to Check (Protected Attributes)</h3>
          </div>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            Choose the columns representing groups you want to compare for equal outcomes.
          </p>
        </div>

        {/* User Guidance Box: "Which columns should I select?" */}
        <div className="glass-strong p-5 rounded-xl border border-[rgba(99,102,241,0.25)] bg-[rgba(99,102,241,0.04)] space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            <HelpCircle size={15} /> Which columns should I select?
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
            <div className="space-y-1">
              <strong className="text-text block font-semibold text-[var(--green)]">✓ Typical recommended groups:</strong>
              <p className="text-text-muted m-0">
                Gender, Department, Region, Age Group, Education Level, Tier. These represent meaningful categories where equal opportunity matters.
              </p>
            </div>
            <div className="space-y-1">
              <strong className="text-text block font-semibold text-[var(--orange)]">⚠ Columns to avoid:</strong>
              <p className="text-text-muted m-0">
                ID numbers, Names, Transaction IDs, Ticket numbers. These uniquely identify individual records rather than meaningful groups.
              </p>
            </div>
          </div>
        </div>

        {/* Attribute Cards with Dynamic Classification and Plain-English Reasons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {options.columns.map(col => {
            const isSelected = config.protected_columns.includes(col.name);
            const guidance = getFairnessAttributeGuidance(col.name, profilesMap[col.name], options.qualification_columns);
            return (
              <label 
                key={col.name} 
                className={`flex flex-col justify-between p-4 rounded-xl border transition-all cursor-pointer ${
                  isSelected 
                    ? 'border-[var(--accent)] bg-[rgba(99,102,241,0.1)] ring-1 ring-[var(--accent)] shadow-sm' 
                    : 'border-[var(--glass-border)] bg-[var(--surface-glass)] hover:bg-[var(--hover-tonal)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        className="accent-[var(--accent)] w-4 h-4 cursor-pointer shrink-0"
                        checked={isSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setConfig({ ...config, protected_columns: [...config.protected_columns, col.name] });
                          } else {
                            setConfig({ ...config, protected_columns: config.protected_columns.filter(c => c !== col.name) });
                          }
                        }}
                      />
                      <span className="text-sm font-bold text-text truncate font-mono">{col.name}</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-text-muted leading-relaxed line-clamp-2 mb-3">
                    {guidance.description}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-[var(--glass-border)] flex items-center justify-between">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    guidance.badge === 'RECOMMENDED'
                      ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)]'
                      : guidance.badge === 'NOT RECOMMENDED'
                      ? 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border border-[rgba(255,159,10,0.3)]'
                      : guidance.badge === 'USE AS QUALIFICATION'
                      ? 'bg-[rgba(10,132,255,0.15)] text-[var(--blue)] border border-[rgba(10,132,255,0.3)]'
                      : 'bg-[var(--tile-bg)] text-text-muted'
                  }`}>
                    {guidance.badge}
                  </span>
                  <span className="text-[10px] font-mono text-text-muted">{col.dtype}</span>
                </div>
              </label>
            );
          })}
        </div>

        {config.protected_columns.length > 1 && (
          <div className="p-3.5 rounded-xl bg-[rgba(99,102,241,0.08)] border border-[rgba(99,102,241,0.25)] flex items-center gap-3">
            <Info size={16} className="text-[var(--accent)] shrink-0" />
            <div className="text-xs sm:text-sm">
              <span className="text-text-muted">Intersectional Audit Active: </span>
              <strong className="text-text font-mono">{config.protected_columns.join(' × ')}</strong>
              <span className="text-text-muted"> (audits combined subgroups)</span>
            </div>
          </div>
        )}
      </div>

      {/* Step 2: Target Decision Column & Positive Outcome */}
      <div className="glass p-6 sm:p-8 rounded-2xl space-y-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center">2</span>
            <h3 className="text-lg sm:text-xl font-bold text-text">Decision Outcome & Favorable Result</h3>
          </div>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            Specify which column records the final decision and what value represents success or a favorable opportunity.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-text">
              Target Outcome Column
            </label>
            <p className="text-xs text-text-muted m-0">
              The decision field (e.g. 'Hired', 'Approved', 'Income', 'Promoted').
            </p>
            <select 
              className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-medium focus:ring-2 focus:ring-[var(--accent)] outline-none" 
              value={config.target_column} 
              onChange={(e) => setConfig({...config, target_column: e.target.value})}
            >
              <option value="">-- Select Target Column --</option>
              {options.columns.map(col => (
                <option key={col.name} value={col.name}>{col.name} ({col.dtype})</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-text">
              Favorable / Successful Outcome Label
            </label>
            <p className="text-xs text-text-muted m-0">
              The outcome value considered positive (e.g. '1', 'Yes', 'Hired', '&gt;50K').
            </p>
            <input 
              type="text" 
              className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-medium focus:ring-2 focus:ring-[var(--accent)] outline-none font-mono"
              placeholder="e.g. 1, Yes, Approved"
              value={config.positive_label}
              onChange={(e) => setConfig({...config, positive_label: e.target.value})}
            />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[var(--glass-border)]">
          <label className="block text-xs font-bold uppercase tracking-wider text-text-muted">
            Comparison Baseline Group (Optional Reference Group)
          </label>
          <p className="text-xs text-text-muted m-0">
            Other groups are compared against this baseline to calculate outcome differences. If left blank, Xplain automatically selects the group with the highest historical positive rate.
          </p>
          <input 
            type="text" 
            className="w-full p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-medium focus:ring-2 focus:ring-[var(--accent)] outline-none max-w-sm"
            placeholder="e.g. Sales, Male (or leave blank for auto)"
            value={config.reference_group}
            onChange={(e) => setConfig({...config, reference_group: e.target.value})}
          />
        </div>
      </div>

      {/* Step 3: Advanced Thresholds (Progressive Disclosure) */}
      <TechnicalDetails
        title="Advanced Thresholds & Legal Tolerances"
        subtitle="Configure the 80% rule (Disparate Impact), statistical tolerance, and minimum sample sizes"
        defaultOpen={false}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-text block">
              Disparate Impact Threshold
            </label>
            <span className="text-[11px] text-text-muted block">The 80% (0.80) rule standard under EEOC legal guidelines.</span>
            <input 
              type="number" 
              step="0.01"
              min="0.01"
              className="w-full p-2.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-mono"
              value={config.disparate_impact_threshold}
              onChange={(e) => setConfig({...config, disparate_impact_threshold: e.target.value})}
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-text block">
              Demographic Parity Tolerance
            </label>
            <span className="text-[11px] text-text-muted block">Max absolute percentage difference allowed (default: 0.20 = 20%).</span>
            <input 
              type="number" 
              step="0.01"
              min="0"
              className="w-full p-2.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-mono"
              value={config.demographic_parity_difference_threshold}
              onChange={(e) => setConfig({...config, demographic_parity_difference_threshold: e.target.value})}
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-text block">
              Minimum Group Sample Size
            </label>
            <span className="text-[11px] text-text-muted block">Groups with fewer samples will be flagged as insufficient data.</span>
            <input 
              type="number" 
              step="1"
              min="1"
              className="w-full p-2.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-mono"
              value={config.minimum_group_size}
              onChange={(e) => setConfig({...config, minimum_group_size: e.target.value})}
            />
          </div>
        </div>
      </TechnicalDetails>

      {/* Run Audit Action CTA */}
      <div className="flex justify-end pt-4">
        <button 
          onClick={handleRunAudit}
          className="btn btn-primary h-[50px] px-8 text-base font-bold flex items-center gap-2 shadow-[0_8px_32px_rgba(88,86,214,0.35)]"
        >
          Run Fairness & Bias Audit <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
};

export default FairnessConfig;
