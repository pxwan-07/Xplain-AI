import React, { useContext, useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuditContext } from '../context/AuditContext';
import api from '../services/api';
import { Scale, AlertTriangle, ArrowRight, CheckCircle2, Sparkles, Check, Briefcase, Users } from 'lucide-react';

const FairnessConfig = () => {
  const { auditState, setAuditState } = useContext(AuditContext);
  const { dataset, processedDataset, fairnessConfig } = auditState;
  const navigate = useNavigate();

  const activeDataset = processedDataset || dataset;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState(null);

  // Group values within the selected role/job
  const [roleGroupValues, setRoleGroupValues] = useState([]);
  const [roleAnalysis, setRoleAnalysis] = useState(null);
  const [loadingRoleGroups, setLoadingRoleGroups] = useState(false);

  // UX toggles
  const [showAllRoleCols, setShowAllRoleCols] = useState(false);

  // Core configuration state - NO automatic preselection of role, groups, factors, or missing factors!
  const [config, setConfig] = useState({
    decision_context: fairnessConfig?.decision_context || 'Hiring',
    target_column: fairnessConfig?.target_column || '',
    positive_label: fairnessConfig?.positive_label != null ? String(fairnessConfig.positive_label) : '',
    role_column: fairnessConfig?.role_column || fairnessConfig?.pool_column || '',
    role_value: fairnessConfig?.role_value || fairnessConfig?.pool_value || '', // Starts empty - user must select!
    group_column: fairnessConfig?.group_column || '', // NO automatic preselection of group column!
    selected_groups: fairnessConfig?.comparison_groups?.length === 2 ? fairnessConfig.comparison_groups : (
      fairnessConfig?.reference_group && fairnessConfig?.comparison_group ? [fairnessConfig.reference_group, fairnessConfig.comparison_group] : []
    ), // Starts empty - user must select exactly 2!
    control_factors: fairnessConfig?.control_factors || [], // Starts empty - NO automatic selection!
    missing_factors: fairnessConfig?.missing_factors || '', // Starts empty - NO default selection!
    minimum_sample_size: fairnessConfig?.minimum_sample_size || '30'
  });

  const fetchOptions = useCallback(async () => {
    if (!activeDataset) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/fairness/config-options', {
        params: { filepath: activeDataset.saved_path }
      });
      if (response.data.status === 'success') {
        const data = response.data.data;
        setOptions(data);

        setConfig(prev => {
          const recTarget = prev.target_column || data.recommended_target || (data.suggested_target_columns && data.suggested_target_columns[0]) || '';
          
          let posLabel = prev.positive_label;
          if (posLabel === '' && recTarget) {
            const targetDetail = data.target_candidates?.find(t => t.column === recTarget);
            if (targetDetail?.likely_positive != null) {
              posLabel = String(targetDetail.likely_positive);
            } else if (targetDetail?.classes?.length > 0) {
              posLabel = String(targetDetail.classes[0]);
            }
          }

          // Prioritize specific role column over department
          const preferredRoleCol = prev.role_column || data.suggested_role_column || (data.role_candidates?.length > 0 ? data.role_candidates[0].column : (data.suggested_role_columns?.[0] || ''));

          return {
            ...prev,
            decision_context: prev.decision_context || data.suggested_decision_context || 'Hiring',
            target_column: recTarget,
            positive_label: posLabel || '',
            role_column: preferredRoleCol,
            role_value: prev.role_value || '', // Keep unselected by default!
            group_column: prev.group_column || '', // NO automatic preselection of group column!
            selected_groups: prev.selected_groups || [], // Keep empty by default!
            control_factors: prev.control_factors || [], // ZERO preselected factors!
            missing_factors: prev.missing_factors || '', // NO preselected default!
          };
        });
      } else {
        setError(response.data.message || 'Failed to fetch configuration options.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Server error while fetching configuration options.');
    } finally {
      setLoading(false);
    }
  }, [activeDataset]);

  useEffect(() => {
    if (!activeDataset) {
      navigate('/upload');
      return;
    }
    fetchOptions();
  }, [activeDataset, navigate, fetchOptions]);

  // Fetch group analysis and values specifically within the selected role/job
  // Fetch group analysis and values specifically within the selected role/job
  const fetchRoleGroupValues = useCallback(async (roleCol, roleVal, groupCol, targetCol) => {
    if (!activeDataset) {
      setRoleGroupValues([]);
      setRoleAnalysis(null);
      setLoadingRoleGroups(false);
      return;
    }
    // For hiring, only fetch role-scoped values when role_value is selected
    if (config.decision_context === 'Hiring' && !roleVal) {
      setRoleGroupValues([]);
      setRoleAnalysis(null);
      setLoadingRoleGroups(false);
      return;
    }

    setLoadingRoleGroups(true);
    try {
      const res = await api.get('/fairness/role-group-values', {
        params: {
          filepath: activeDataset.saved_path,
          role_column: roleCol || undefined,
          role_value: roleVal || undefined,
          group_column: groupCol || undefined,
          target_column: targetCol || undefined
        }
      });
      if (res.data.status === 'success') {
        const analysisData = res.data.data;
        setRoleAnalysis(analysisData);
        const groupCols = analysisData.grouping_columns || analysisData.available_group_columns || [];
        
        // Only populate roleGroupValues when a groupCol is actively chosen
        if (groupCol) {
          const colData = groupCols.find(
            c => String(c.column).toLowerCase().trim() === String(groupCol).toLowerCase().trim()
          );
          if (colData && colData.values && colData.values.length > 0) {
            setRoleGroupValues(colData.values);
          } else if (analysisData.groups && analysisData.groups.length > 0) {
            setRoleGroupValues(analysisData.groups);
          } else {
            setRoleGroupValues([]);
          }
        } else {
          setRoleGroupValues([]);
        }

        // If the current group_column is not available in this role's records, reset it
        if (groupCol && groupCols.length > 0) {
          const isStillAvailable = groupCols.some(
            c => String(c.column).toLowerCase().trim() === String(groupCol).toLowerCase().trim()
          );
          if (!isStillAvailable) {
            setConfig(prev => ({ ...prev, group_column: '', selected_groups: [] }));
            setRoleGroupValues([]);
          }
        }
      } else {
        setRoleGroupValues([]);
        setRoleAnalysis(null);
      }
    } catch (err) {
      console.warn("Failed to fetch role group values", err);
      setRoleGroupValues([]);
      setRoleAnalysis(null);
    } finally {
      setLoadingRoleGroups(false);
    }
  }, [activeDataset, config.decision_context]);

  useEffect(() => {
    if (config.role_value) {
      fetchRoleGroupValues(config.role_column, config.role_value, config.group_column, config.target_column);
    } else {
      setRoleGroupValues([]);
      setRoleAnalysis(null);
    }
  }, [config.role_column, config.role_value, config.group_column, config.target_column, fetchRoleGroupValues]);

  // =========================================================================
  // STATE RESET RULES
  // =========================================================================
  // Changing decision type clears dependent selections
  const handleDecisionContextChange = (ctx) => {
    setRoleAnalysis(null);
    setRoleGroupValues([]);
    setConfig(prev => ({
      ...prev,
      decision_context: ctx,
      role_value: '',
      group_column: '',
      selected_groups: [],
      control_factors: [],
      missing_factors: ''
    }));
  };

  // Changing outcome clears/revalidates dependent configuration
  const handleTargetChange = (colName) => {
    const targetDetail = options?.target_candidates?.find(t => t.column === colName);
    let posLabel = '';
    if (targetDetail?.likely_positive != null) {
      posLabel = String(targetDetail.likely_positive);
    } else if (targetDetail?.classes?.length > 0) {
      posLabel = String(targetDetail.classes[0]);
    }
    setConfig(prev => ({
      ...prev,
      target_column: colName,
      positive_label: posLabel,
      control_factors: prev.control_factors.filter(c => c !== colName)
    }));
  };

  // Changing role column resets role and groups
  const handleRoleColumnChange = (colName) => {
    setRoleAnalysis(null);
    setRoleGroupValues([]);
    setConfig(prev => ({
      ...prev,
      role_column: colName,
      role_value: '', // Reset selected role
      group_column: '', // Reset selected group column
      selected_groups: [], // Reset selected groups
      control_factors: prev.control_factors.filter(c => c !== colName)
    }));
  };

  // Changing role clears selected groups, group column, and previous group counts
  const handleRoleValueChange = (val) => {
    setRoleAnalysis(null);
    setRoleGroupValues([]);
    setLoadingRoleGroups(Boolean(val));
    setConfig(prev => ({
      ...prev,
      role_value: val,
      group_column: '', // Clear group column when role changes
      selected_groups: [] // Clear selected groups when role changes!
    }));
  };

  // Changing group column clears selected group values and loads groups
  const handleGroupColumnChange = (groupCol) => {
    const groupCols = roleAnalysis?.grouping_columns || roleAnalysis?.available_group_columns || [];
    const colData = groupCols.find(
      c => String(c.column).toLowerCase().trim() === String(groupCol).toLowerCase().trim()
    );
    if (colData && colData.values) {
      setRoleGroupValues(colData.values);
    } else {
      setRoleGroupValues([]);
    }
    setConfig(prev => ({
      ...prev,
      group_column: groupCol,
      selected_groups: [], // Clear selected groups when grouping column changes!
      control_factors: prev.control_factors.filter(c => c !== groupCol)
    }));
  };

  // Group selection: user MUST explicitly select exactly TWO values. More than 2 is blocked!
  const handleToggleGroupValue = (val) => {
    const strVal = String(val);
    const current = config.selected_groups.map(String);
    if (current.includes(strVal)) {
      setConfig(prev => ({
        ...prev,
        selected_groups: current.filter(g => g !== strVal)
      }));
    } else {
      if (current.length >= 2) {
        // More than two must not be allowed!
        setError('Exactly two candidate groups can be selected. Please uncheck one before selecting another.');
        return;
      }
      setError('');
      setConfig(prev => ({
        ...prev,
        selected_groups: [...current, strVal]
      }));
    }
  };

  // Comparison factors: NO preselection, maximum 3
  const handleControlFactorToggle = (colName) => {
    const current = [...config.control_factors];
    if (current.includes(colName)) {
      setConfig(prev => ({ ...prev, control_factors: current.filter(c => c !== colName) }));
    } else {
      if (current.length >= 3) {
        setError('Maximum 3 comparison factors can be selected.');
        return;
      }
      setError('');
      setConfig(prev => ({ ...prev, control_factors: [...current, colName] }));
    }
  };

  const handleRunAudit = () => {
    setError('');

    if (!config.target_column) {
      setError('Please select which column contains the decision.');
      return;
    }
    if (config.positive_label === '') {
      setError('Please specify which value represents a positive decision.');
      return;
    }
    if (config.decision_context === 'Hiring' && availableRoleColumns.length > 0 && !config.role_value) {
      setError('Please select which role/job you are checking.');
      return;
    }
    if (!config.group_column) {
      setError('Please select a group column to compare.');
      return;
    }
    if (config.selected_groups.length !== 2) {
      setError('Please select exactly two candidate groups to compare.');
      return;
    }
    if (!config.missing_factors) {
      setError('Please answer whether any important decision factors are missing from this dataset.');
      return;
    }

    // Sanitize control factors: never include group, role, or target
    const sanitizedControls = config.control_factors
      .filter(c => c !== config.group_column && c !== config.role_column && c !== config.target_column)
      .slice(0, 3);

    // Dataset Bias Audit operates strictly model-free on historical dataset records
    const fullConfig = {
      decision_context: config.decision_context,
      role_column: config.role_column || undefined,
      role_value: config.role_value || undefined,
      pool_column: config.role_column || undefined,
      pool_value: config.role_value || undefined,
      pool_mode: 'single_pool',
      group_column: config.group_column,
      protected_columns: [config.group_column],
      sensitive_column: config.group_column,
      reference_group: config.selected_groups[0],
      comparison_group: config.selected_groups[1],
      comparison_groups: [config.selected_groups[0], config.selected_groups[1]],
      control_factors: sanitizedControls,
      target_column: config.target_column,
      positive_label: config.positive_label,
      missing_factors: config.missing_factors,
      minimum_sample_size: parseInt(config.minimum_sample_size || '30', 10),
      filepath: activeDataset.saved_path
    };

    setAuditState(prev => ({
      ...prev,
      fairnessConfig: fullConfig,
      fairnessResults: null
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
        <h2 className="text-xl font-bold text-text">Loading Configuration Options...</h2>
        <p className="text-xs text-text-muted">Analyzing decision columns, roles, candidate groups, and qualifications.</p>
      </div>
    );
  }

  const idColSet = new Set(options.id_columns || []);
  const availableRoleColumns = options.role_candidates || [];
  const currentRoleColDetail = availableRoleColumns.find(r => r.column === config.role_column) || availableRoleColumns[0];
  const availableRolesInCol = currentRoleColDetail?.roles || [];

  // Sensitive columns list - must NOT appear in normal comparison factors
  const sensitivePatterns = [
    'gender', 'sex', 'race', 'ethnicity', 'religion', 'caste', 'age',
    'disability', 'region', 'nationality', 'marital', 'citizenship'
  ];
  const isSensitiveColumn = (colName) => {
    const lower = String(colName).toLowerCase().trim();
    return sensitivePatterns.some(pat => lower.includes(pat)) ||
      (options.suggested_sensitive_columns || []).includes(colName);
  };

  // Group dimension candidate columns evaluated specifically within the selected role
  const availableGroupColumnsForRole = (roleAnalysis?.grouping_columns && roleAnalysis.grouping_columns.length > 0)
    ? roleAnalysis.grouping_columns
    : (roleAnalysis?.available_group_columns || []);

  const activeRoleSuggestedGroupCol = roleAnalysis?.suggested_group_column || '';
  const activeRoleSuggestionReason = roleAnalysis?.suggestion_reason || (
    activeRoleSuggestedGroupCol
      ? `Xplain suggests ${activeRoleSuggestedGroupCol} because it contains multiple candidate categories within ${config.role_value || 'this dataset'}.`
      : ''
  );
  const suggestedFactors = (options.suggested_control_factors || []).filter(f => !isSensitiveColumn(f));

  // Current target details
  const currentTargetDetail = options.target_candidates?.find(t => t.column === config.target_column);
  const targetClasses = currentTargetDetail?.classes || [];

  // Validation state for Run button
  const hasSelectedTwoGroups = config.selected_groups.length === 2;
  const hasRoleSelected = config.decision_context !== 'Hiring' || availableRoleColumns.length === 0 || Boolean(config.role_value);
  const hasOutcomeSelected = Boolean(config.target_column) && config.positive_label !== '';
  const hasMissingFactorsAnswered = Boolean(config.missing_factors);
  const canRunAudit = hasOutcomeSelected && hasRoleSelected && Boolean(config.group_column) && hasSelectedTwoGroups && hasMissingFactorsAnswered;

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
                Dataset Bias Audit
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Audit Configuration</h1>
            <p className="text-text-muted font-medium max-w-[65ch] mt-1 text-sm">
              Investigate historical selection outcomes among comparable candidates without training any machine-learning model.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[rgba(255,69,58,0.15)] border border-[rgba(255,69,58,0.3)] text-[var(--red)] text-sm font-semibold flex items-center gap-3">
          <AlertTriangle size={18} />
          {error}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. WHAT DECISION ARE YOU CHECKING?                                       */}
      {/* ========================================================================= */}
      <div className="glass p-6 sm:p-7 rounded-2xl space-y-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center shrink-0">1</span>
            <h3 className="text-lg font-bold text-text">What decision are you checking?</h3>
          </div>
          <p className="text-xs text-text-muted">
            Check whether hiring outcomes show a selection difference between candidate groups for a specific role.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => handleDecisionContextChange('Hiring')}
            className={`p-4 rounded-xl text-left border transition-all ${
              config.decision_context === 'Hiring'
                ? 'border-[var(--accent)] bg-[rgba(99,102,241,0.12)] ring-2 ring-[var(--accent)] shadow-md'
                : 'border-[var(--glass-border)] bg-[var(--tile-bg)] hover:bg-[var(--hover-tonal)]'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold text-text mb-1">
              <span>Hiring</span>
              {config.decision_context === 'Hiring' && <Check size={16} className="text-[var(--accent)]" />}
            </div>
            <p className="text-xs text-text-muted m-0 leading-relaxed">
              Check whether hiring outcomes show a selection difference between candidate groups for a specific role.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleDecisionContextChange('Other')}
            className={`p-4 rounded-xl text-left border transition-all ${
              config.decision_context === 'Other'
                ? 'border-[var(--accent)] bg-[rgba(99,102,241,0.12)] ring-2 ring-[var(--accent)] shadow-md'
                : 'border-[var(--glass-border)] bg-[var(--tile-bg)] hover:bg-[var(--hover-tonal)]'
            }`}
          >
            <div className="flex items-center justify-between text-sm font-bold text-text mb-1">
              <span>Other</span>
              {config.decision_context === 'Other' && <Check size={16} className="text-[var(--accent)]" />}
            </div>
            <p className="text-xs text-text-muted m-0 leading-relaxed">
              General evaluation of historical selection rates across candidate groups.
            </p>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. WHAT WAS THE OUTCOME? (MUST APPEAR BEFORE ROLE!)                       */}
      {/* ========================================================================= */}
      <div className="glass p-6 sm:p-7 rounded-2xl space-y-5">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center shrink-0">2</span>
            <h3 className="text-lg font-bold text-text">What outcome should we check?</h3>
          </div>
          <p className="text-xs text-text-muted">
            Specify the actual outcome column and the value that indicates positive selection. The user must confirm both.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-text">
              Outcome column
            </label>
            <select
              className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-medium focus:ring-2 focus:ring-[var(--accent)] outline-none"
              value={config.target_column}
              onChange={(e) => handleTargetChange(e.target.value)}
            >
              <option value="">-- Choose outcome column --</option>
              {options.columns.filter(c => !idColSet.has(c.name)).map(col => (
                <option key={col.name} value={col.name}>
                  {col.name} {options.recommended_target === col.name ? '★ (Xplain suggests)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-text">
              Positive outcome
            </label>
            {targetClasses.length > 0 ? (
              <select
                className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-medium focus:ring-2 focus:ring-[var(--accent)] outline-none"
                value={config.positive_label}
                onChange={(e) => setConfig(prev => ({ ...prev, positive_label: e.target.value }))}
              >
                <option value="">-- Confirm positive outcome value --</option>
                {targetClasses.map(clsVal => (
                  <option key={String(clsVal)} value={String(clsVal)}>
                    {String(clsVal)} {currentTargetDetail?.likely_positive != null && String(currentTargetDetail.likely_positive) === String(clsVal) ? '★ (Xplain suggests)' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                className="w-full p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-text text-sm font-mono font-medium focus:ring-2 focus:ring-[var(--accent)] outline-none"
                placeholder="e.g. 1, Yes, Selected, Hired"
                value={config.positive_label}
                onChange={(e) => setConfig(prev => ({ ...prev, positive_label: e.target.value }))}
              />
            )}
            <span className="text-[11px] text-text-muted block">
              The user must confirm which value represents the positive outcome.
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. WHICH ROLE/JOB ARE YOU CHECKING?                                       */}
      {/* ========================================================================= */}
      <div className="glass p-6 sm:p-7 rounded-2xl space-y-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center shrink-0">3</span>
            <h3 className="text-lg font-bold text-text">Which role or job are you checking?</h3>
          </div>
          <p className="text-xs text-text-muted">
            Role/Position is the primary scope for a hiring audit. Candidates competing for the same role are evaluated under similar job requirements.
          </p>
        </div>

        {availableRoleColumns.length > 0 ? (
          <div className="space-y-4 pt-1">
            {availableRoleColumns.length > 1 && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-muted">
                  Role column: <strong className="text-text font-mono">{config.role_column}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllRoleCols(!showAllRoleCols)}
                  className="text-[var(--accent)] hover:underline font-semibold"
                >
                  {showAllRoleCols ? 'Hide column options' : 'Change role column'}
                </button>
              </div>
            )}

            {showAllRoleCols && (
              <div className="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 text-xs">
                <span className="text-text-muted font-bold block">Available role columns:</span>
                <div className="flex flex-wrap gap-2">
                  {availableRoleColumns.map(rc => (
                    <button
                      type="button"
                      key={rc.column}
                      onClick={() => {
                        handleRoleColumnChange(rc.column);
                        setShowAllRoleCols(false);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border ${
                        config.role_column === rc.column
                          ? 'border-[var(--accent)] bg-[rgba(99,102,241,0.15)] text-[var(--accent)]'
                          : 'border-[var(--glass-border)] bg-[var(--tile-bg)] text-text'
                      }`}
                    >
                      {rc.column} {rc.is_specific_role ? '★ (Role)' : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Role dropdown: Default has NO role selected */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-text">
                Select role / job <span className="text-[var(--red)]">*</span>
              </label>
              <select
                className={`w-full p-3.5 rounded-xl border text-sm font-semibold outline-none transition-all ${
                  !config.role_value
                    ? 'bg-[var(--surface-glass)] border-[rgba(255,159,10,0.4)] text-[var(--orange)] focus:ring-2 focus:ring-[var(--accent)]'
                    : 'bg-[var(--surface-glass)] border-[var(--glass-border)] text-text focus:ring-2 focus:ring-[var(--accent)]'
                }`}
                value={config.role_value}
                onChange={(e) => handleRoleValueChange(e.target.value)}
              >
                <option value="">-- No role selected (please select a role) --</option>
                {availableRolesInCol.map(r => (
                  <option key={r.value} value={r.value}>
                    {r.value} ({r.count.toLocaleString()} candidates)
                  </option>
                ))}
              </select>
              {!config.role_value && (
                <p className="text-xs text-[var(--orange)] font-medium m-0">
                  Please select which role or job you are checking. The audit action remains unavailable until a role is selected.
                </p>
              )}
            </div>

            {/* Quick role chips */}
            {availableRolesInCol.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] text-text-muted font-bold block uppercase tracking-wide">
                  Quick select:
                </span>
                <div className="flex flex-wrap gap-2">
                  {availableRolesInCol.slice(0, 6).map(r => {
                    const isSelected = config.role_value === r.value;
                    return (
                      <button
                        type="button"
                        key={r.value}
                        onClick={() => handleRoleValueChange(r.value)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-[var(--accent)] text-white shadow-md ring-2 ring-[var(--accent)]'
                            : 'bg-[var(--tile-bg)] text-text border border-[var(--glass-border)] hover:bg-[var(--hover-tonal)]'
                        }`}
                      >
                        <Briefcase size={13} />
                        <span>{r.value}</span>
                        <span className={`text-[10px] ${isSelected ? 'text-white/80' : 'text-text-muted font-normal'}`}>
                          ({r.count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-text-muted">
            No distinct role/job column detected in this dataset. All candidates will be evaluated under a single decision scope.
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 4. WHICH TWO CANDIDATE GROUPS SHOULD BE COMPARED?                         */}
      {/* ========================================================================= */}
      <div className="glass p-6 sm:p-7 rounded-2xl space-y-5">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center shrink-0">4</span>
            <h3 className="text-lg font-bold text-text">Which candidate groups do you want to compare?</h3>
          </div>
          <p className="text-xs text-text-muted">
            First choose what candidate characteristic you want to compare, such as Education, Gender, Region, or College Type. Xplain may suggest a relevant option based on the selected role.
          </p>
        </div>

        {config.decision_context === 'Hiring' && !config.role_value ? (
          <div className="p-5 rounded-xl bg-[rgba(255,159,10,0.08)] border border-[rgba(255,159,10,0.25)] text-xs text-[var(--orange)] font-medium">
            Please select a role or job in Step 3 first. Candidate groupings and suggestions will be inspected from records belonging to that role.
          </div>
        ) : (
          <div className="space-y-5">
            {/* ================================================================= */}
            {/* XPLAIN SUGGESTION (ROLE-AWARE)                                   */}
            {/* ================================================================= */}
            {activeRoleSuggestedGroupCol && (
              <div className="p-4 rounded-xl bg-[rgba(99,102,241,0.06)] border border-[rgba(99,102,241,0.2)] flex items-start justify-between gap-4 flex-wrap sm:flex-nowrap">
                <div className="flex items-start gap-3">
                  <Sparkles size={18} className="text-[var(--accent)] shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] block">
                      Xplain Suggestion (Role-Specific)
                    </span>
                    <p className="text-text font-medium m-0">
                      {activeRoleSuggestionReason}
                    </p>
                    <span className="text-[11px] text-text-muted block">
                      This is only a recommendation based on <strong className="text-text font-mono">{config.role_value || 'role'}</strong> records. You must confirm or choose your own candidate grouping column below.
                    </span>
                  </div>
                </div>
                {config.group_column !== activeRoleSuggestedGroupCol ? (
                  <button
                    type="button"
                    onClick={() => handleGroupColumnChange(activeRoleSuggestedGroupCol)}
                    className="btn btn-tonal text-xs py-1.5 px-3 shrink-0 self-center font-bold"
                  >
                    Use this suggestion
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-[var(--accent)] bg-[rgba(99,102,241,0.12)] px-2.5 py-1 rounded-full shrink-0 self-center">
                    ✓ Currently chosen
                  </span>
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* GROUP COLUMN SELECTOR (ACTUAL DATASET NAMES)                     */}
            {/* ================================================================= */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-text">
                Candidate grouping column <span className="text-[var(--red)]">*</span>
              </label>
              <select
                className={`w-full p-3.5 rounded-xl border text-sm font-semibold outline-none transition-all ${
                  !config.group_column
                    ? 'bg-[var(--surface-glass)] border-[rgba(255,159,10,0.4)] text-[var(--orange)] focus:ring-2 focus:ring-[var(--accent)]'
                    : 'bg-[var(--surface-glass)] border-[var(--glass-border)] text-text focus:ring-2 focus:ring-[var(--accent)]'
                }`}
                value={config.group_column}
                onChange={(e) => handleGroupColumnChange(e.target.value)}
              >
                <option value="">-- Choose candidate grouping column --</option>
                {availableGroupColumnsForRole.map(col => (
                  <option key={col.column} value={col.column}>
                    {col.column} ({col.unique_count || col.category_count} categories in {config.role_value || 'dataset'}) {col.is_suggested ? '★ (Xplain suggests)' : ''}
                  </option>
                ))}
              </select>
              {!config.group_column && availableGroupColumnsForRole.length > 0 && (
                <p className="text-xs text-[var(--orange)] font-medium m-0">
                  Please select a candidate grouping column. No column is automatically assumed.
                </p>
              )}
              {!loadingRoleGroups && roleAnalysis && availableGroupColumnsForRole.length === 0 && config.role_value && (
                <p className="text-xs text-[var(--orange)] font-medium m-0">
                  No candidate grouping columns with multiple categories found for {config.role_value}.
                </p>
              )}
            </div>

            {/* ================================================================= */}
            {/* AVAILABLE GROUPS INSIDE SELECTED ROLE                             */}
            {/* ================================================================= */}
            {config.group_column ? (
              <div className="space-y-4 pt-1">
                <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                  <span className="text-text-muted">
                    Candidate groups inside <strong className="text-text font-mono">{config.role_value || 'dataset'}</strong>:
                  </span>
                  <span className={`px-2.5 py-1 rounded-full font-bold ${
                    hasSelectedTwoGroups
                      ? 'bg-[rgba(52,211,153,0.15)] text-[var(--green)] border border-[rgba(52,211,153,0.3)]'
                      : 'bg-[rgba(255,159,10,0.15)] text-[var(--orange)] border border-[rgba(255,159,10,0.3)]'
                  }`}>
                    {config.selected_groups.length} of 2 groups selected
                  </span>
                </div>

                {loadingRoleGroups ? (
                  <div className="p-6 text-center text-xs text-text-muted italic">
                    Loading candidate categories within {config.role_value}...
                  </div>
                ) : roleGroupValues.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {roleGroupValues.map(g => {
                      const isSelected = config.selected_groups.map(String).includes(String(g.value));
                      return (
                        <div
                          key={String(g.value)}
                          onClick={() => handleToggleGroupValue(String(g.value))}
                          className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[rgba(99,102,241,0.15)] ring-2 ring-[var(--accent)] shadow-md'
                              : 'border-[var(--glass-border)] bg-[var(--tile-bg)] hover:bg-[var(--hover-tonal)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <span className="text-sm font-bold text-text truncate">
                              {String(g.value)}
                            </span>
                            <span className="text-xs text-text-muted shrink-0">
                              — {Number(g.count).toLocaleString()} candidates
                            </span>
                          </div>
                          <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                            isSelected
                              ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                              : 'border-[var(--glass-border)] bg-[var(--surface-glass)]'
                          }`}>
                            {isSelected && <Check size={14} />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-text-muted text-center">
                    No candidate categories found for {config.group_column} in {config.role_value}.
                  </div>
                )}


                {hasSelectedTwoGroups ? (
                  <div className="p-3.5 rounded-xl bg-[rgba(52,211,153,0.08)] border border-[rgba(52,211,153,0.25)] text-xs text-text flex items-center justify-between">
                    <span className="font-semibold">
                      Comparing: <strong className="text-text font-mono">{config.selected_groups[0]}</strong> vs <strong className="text-text font-mono">{config.selected_groups[1]}</strong>
                    </span>
                    <span className="text-[var(--green)] font-bold flex items-center gap-1">
                      <CheckCircle2 size={15} /> Confirmed (exactly 2)
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--orange)] font-medium m-0">
                    The user MUST explicitly select exactly TWO values (e.g. MCA + B.Tech).
                  </p>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-text-muted">
                Please select a candidate grouping column above to view available candidate groups for this role.
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 5. WHAT SHOULD BE CONSIDERED SIMILAR BETWEEN CANDIDATES?                  */}
      {/* ========================================================================= */}
      <div className="glass p-6 sm:p-7 rounded-2xl space-y-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center shrink-0">5</span>
            <h3 className="text-lg font-bold text-text">What should be considered similar between candidates?</h3>
          </div>
          <p className="text-xs text-text-muted">
            The user explicitly chooses comparison factors (e.g. Test Score, Experience, Interview Score). No factor is preselected.
          </p>
        </div>

        {/* Suggestion prompt banner */}
        {suggestedFactors.length > 0 && (
          <div className="p-4 rounded-xl bg-[rgba(99,102,241,0.06)] border border-[rgba(99,102,241,0.2)] space-y-2">
            <div className="flex items-center gap-1.5 text-xs text-[var(--accent)] font-bold">
              <Sparkles size={15} />
              <span>Xplain suggests these measurable comparison factors (click to add):</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestedFactors.map(f => {
                const isSelected = config.control_factors.includes(f);
                return (
                  <button
                    type="button"
                    key={f}
                    onClick={() => handleControlFactorToggle(f)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[var(--green)] text-white shadow-sm ring-1 ring-[var(--green)]'
                        : 'bg-[var(--tile-bg)] text-text border border-[var(--glass-border)] hover:bg-[var(--hover-tonal)]'
                    }`}
                  >
                    <span>{f}</span>
                    {isSelected ? <Check size={13} /> : <span className="text-[10px] text-text-muted font-normal">+ Add</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Counter & selected summary */}
        <div className="flex items-center justify-between text-xs">
          <span className="text-text-muted">
            Selected factors: <strong className="text-text">{config.control_factors.length} of 3</strong>
          </span>
          {config.control_factors.length > 0 && (
            <button
              type="button"
              onClick={() => setConfig(prev => ({ ...prev, control_factors: [] }))}
              className="text-[var(--red)] hover:underline text-xs"
            >
              Clear all factors
            </button>
          )}
        </div>

        {/* Comparison factors list (sensitive columns EXCLUDED!) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
          {options.columns
            .filter(col => {
              const lower = col.name.toLowerCase();
              const predKeywords = ['prediction', 'predicted', 'probability', 'proba', 'propensity', 'y_pred', 'y_hat'];
              return (
                col.name !== config.target_column &&
                col.name !== config.role_column &&
                col.name !== config.group_column &&
                !idColSet.has(col.name) &&
                !isSensitiveColumn(col.name) &&
                !predKeywords.some(k => lower.includes(k)) &&
                (col.dtype.includes('int') || col.dtype.includes('float'))
              );
            })
            .map(col => {
              const isSelected = config.control_factors.includes(col.name);
              return (
                <div
                  key={col.name}
                  onClick={() => handleControlFactorToggle(col.name)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                    isSelected
                      ? 'border-[var(--green)] bg-[rgba(52,211,153,0.12)] ring-1 ring-[var(--green)] shadow-sm'
                      : 'border-[var(--glass-border)] bg-[var(--tile-bg)] hover:bg-[var(--hover-tonal)]'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0 pr-2">
                    <span className="text-xs font-bold text-text font-mono block truncate">
                      {col.name}
                    </span>
                    <span className="text-[11px] text-text-muted block">
                      Measurable numeric factor
                    </span>
                  </div>
                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                    isSelected
                      ? 'bg-[var(--green)] border-[var(--green)] text-white'
                      : 'border-[var(--glass-border)] bg-[var(--surface-glass)]'
                  }`}>
                    {isSelected && <Check size={14} />}
                  </div>
                </div>
              );
            })}
        </div>

        {config.control_factors.length === 0 && (
          <p className="text-xs text-text-muted italic m-0">
            No factors selected. If no factors are selected, Xplain will evaluate the raw historical selection difference without qualification matching.
          </p>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 6. ARE IMPORTANT DECISION FACTORS MISSING?                                 */}
      {/* ========================================================================= */}
      <div className="glass p-6 sm:p-7 rounded-2xl space-y-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white text-xs font-bold flex items-center justify-center shrink-0">6</span>
            <h3 className="text-lg font-bold text-text">Are important decision factors missing from this dataset?</h3>
          </div>
          <p className="text-xs text-text-muted">
            The user must explicitly select an answer. No option is preselected.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {[
            {
              value: 'yes',
              label: 'Yes, important factors are missing',
              desc: 'Important factors (e.g. interview notes, portfolio assessments) were considered in decisions but are not recorded in this dataset.'
            },
            {
              value: 'none',
              label: 'No, important factors are recorded',
              desc: 'All major qualification factors considered in hiring decisions are recorded in this dataset.'
            },
            {
              value: 'unsure',
              label: "I'm not sure",
              desc: 'Unclear whether unrecorded factors significantly influenced original hiring decisions.'
            }
          ].map(opt => {
            const isSelected = config.missing_factors === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() => setConfig(prev => ({ ...prev, missing_factors: opt.value }))}
                className={`p-4 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[rgba(99,102,241,0.15)] ring-2 ring-[var(--accent)] shadow-md'
                    : 'border-[var(--glass-border)] bg-[var(--tile-bg)] hover:bg-[var(--hover-tonal)]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-text mb-1">
                  <span>{opt.label}</span>
                  {isSelected && <CheckCircle2 size={16} className="text-[var(--accent)]" />}
                </div>
                <p className="text-[11px] text-text-muted m-0 leading-relaxed">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>

        {!config.missing_factors && (
          <p className="text-xs text-[var(--orange)] font-medium m-0">
            Please answer this question to proceed.
          </p>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 7. RUN DATASET BIAS AUDIT                                                  */}
      {/* ========================================================================= */}
      <div className="p-6 rounded-2xl glass border border-[var(--glass-border)] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">7</span>
            <span className="text-xs font-bold uppercase tracking-wider text-text">
              Run Dataset Bias Audit
            </span>
          </div>
          <p className="text-xs text-text-muted m-0 mt-0.5">
            {canRunAudit
              ? `Ready to audit ${config.role_value || 'all candidates'}: comparing ${config.selected_groups[0]} vs ${config.selected_groups[1]}.`
              : 'Complete the required selections above to enable the audit action.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunAudit}
          disabled={!canRunAudit}
          className={`px-8 py-3.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-md ${
            canRunAudit
              ? 'btn btn-primary cursor-pointer hover:shadow-xl'
              : 'opacity-40 bg-[var(--tile-bg)] text-text-muted border border-[var(--glass-border)] cursor-not-allowed'
          }`}
        >
          <span>Run Dataset Bias Audit</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};

export default FairnessConfig;
