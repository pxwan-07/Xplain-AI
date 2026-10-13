import re

with open("frontend/src/pages/FairnessConfig.jsx", "r") as f:
    content = f.read()

# Replace config state
old_config_state = """  const [config, setConfig] = useState({
    sensitive_column: fairnessConfig?.sensitive_column || '',
    intersectional_column: fairnessConfig?.intersectional_column || '',
    target_column: fairnessConfig?.target_column || '',
    positive_label: fairnessConfig?.positive_label || '',
    prediction_column: fairnessConfig?.prediction_column || '',
    reference_group: fairnessConfig?.reference_group || '',
    disparate_impact_threshold: fairnessConfig?.disparate_impact_threshold || '0.80',
    demographic_parity_difference_threshold: fairnessConfig?.demographic_parity_difference_threshold || '0.20'
  });"""

new_config_state = """  const [config, setConfig] = useState({
    protected_columns: fairnessConfig?.protected_columns || (fairnessConfig?.sensitive_column ? [fairnessConfig.sensitive_column] : []),
    target_column: fairnessConfig?.target_column || '',
    positive_label: fairnessConfig?.positive_label || '',
    prediction_column: fairnessConfig?.prediction_column || '',
    reference_group: fairnessConfig?.reference_group || '',
    minimum_group_size: fairnessConfig?.minimum_group_size || '10',
    disparate_impact_threshold: fairnessConfig?.disparate_impact_threshold || '0.80',
    demographic_parity_difference_threshold: fairnessConfig?.demographic_parity_difference_threshold || '0.20'
  });"""
content = content.replace(old_config_state, new_config_state)

# Replace auto-select
old_auto = """        // Auto-select suggestions if config is currently empty
        if (!config.sensitive_column && response.data.data.suggested_sensitive_columns.length > 0) {
          setConfig(prev => ({ ...prev, sensitive_column: response.data.data.suggested_sensitive_columns[0] }));
        }"""
new_auto = """        // Auto-select suggestions if config is currently empty
        if (config.protected_columns.length === 0 && response.data.data.suggested_sensitive_columns.length > 0) {
          setConfig(prev => ({ ...prev, protected_columns: [response.data.data.suggested_sensitive_columns[0]] }));
        }"""
content = content.replace(old_auto, new_auto)

# Replace validation
old_val = """    if (!config.sensitive_column) {
      setError('Please select a sensitive attribute.');
      return;
    }
    if (config.intersectional_column && config.intersectional_column === config.sensitive_column) {
      setError('Intersectional column must be different from the primary sensitive column.');
      return;
    }"""
new_val = """    if (config.protected_columns.length === 0) {
      setError('Please select at least one protected attribute.');
      return;
    }"""
content = content.replace(old_val, new_val)

# Replace UI blocks for sensitive_column and intersectional_column
old_ui_start = """        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--accent)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            Sensitive Attribute"""

old_ui_end = """              <option key={col.name} value={col.name} disabled={config.sensitive_column === col.name}>{col.name} ({col.dtype})</option>
            ))}
          </select>
        </div>"""

new_ui = """        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--accent)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            Protected Attributes
          </label>
          <p className="text-text-text-muted mb-4" style={{ fontSize: '13px', lineHeight: '1.5' }}>
            Select one or more attributes to evaluate fairness independently or across their intersections.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {options.columns.map(col => {
              const isSelected = config.protected_columns.includes(col.name);
              return (
                <label key={col.name} className={`flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer ${isSelected ? 'border-[var(--accent)] bg-[rgba(var(--accent-rgb),0.1)]' : 'border-[var(--glass-border)] bg-surface-glass hover:bg-[var(--hover-tonal)]'}`}>
                  <input
                    type="checkbox"
                    className="accent-[var(--accent)] w-4 h-4 cursor-pointer"
                    checked={isSelected}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setConfig({ ...config, protected_columns: [...config.protected_columns, col.name] });
                      } else {
                        setConfig({ ...config, protected_columns: config.protected_columns.filter(c => c !== col.name) });
                      }
                    }}
                  />
                  <span className="text-sm font-medium text-text">{col.name}</span>
                </label>
              );
            })}
          </div>
          {config.protected_columns.length > 1 && (
            <div className="mt-4 p-3 rounded-lg bg-[rgba(0,0,0,0.1)] border border-[var(--glass-border)] flex items-start gap-3">
              <svg className="shrink-0 text-text-muted mt-0.5" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
              <div className="text-sm">
                <span className="text-text-muted">Intersectional analysis: </span>
                <strong className="text-text">{config.protected_columns.join(' × ')}</strong>
              </div>
            </div>
          )}
        </div>"""

start_idx = content.find(old_ui_start)
end_idx = content.find(old_ui_end) + len(old_ui_end)
content = content[:start_idx] + new_ui + content[end_idx:]

# Add minimum group size before thresholds
min_group_size_html = """
        <div className="form-group">
          <label className="flex items-center gap-4 mb-2" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>
            <svg style={{ color: 'var(--accent)' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
            Minimum Group Size
          </label>
          <p className="text-text-text-muted mb-6" style={{ fontSize: '13px', lineHeight: '1.5' }}>
            Groups with fewer samples than this threshold will be marked as INSUFFICIENT_DATA and excluded from reliable metric comparison.
          </p>
          <input 
            type="number" 
            step="1"
            min="1"
            className="w-full px-4 py-2 rounded-md bg-surface-glass border border-border-glass focus:outline-none focus:ring-2 focus:ring-accent text-text transition-all"
            value={config.minimum_group_size}
            onChange={(e) => setConfig({...config, minimum_group_size: e.target.value})}
          />
        </div>
"""
content = content.replace("        <hr style={{ border: 'none', borderTop: '1px solid var(--border-glass)', margin: '1.5rem 0' }} />\n\n        <div className=\"form-group\">\n          <label className=\"flex items-center gap-4 mb-2\" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>\n            <svg style={{ color: 'var(--accent)' }} width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M22 12h-4l-3 9L9 3l-3 9H2\"></path></svg>\n            Disparate Impact Threshold", min_group_size_html + "\n        <hr style={{ border: 'none', borderTop: '1px solid var(--border-glass)', margin: '1.5rem 0' }} />\n\n        <div className=\"form-group\">\n          <label className=\"flex items-center gap-4 mb-2\" style={{ display: 'flex', fontWeight: '600', color: 'var(--text-text)' }}>\n            <svg style={{ color: 'var(--accent)' }} width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><path d=\"M22 12h-4l-3 9L9 3l-3 9H2\"></path></svg>\n            Disparate Impact Threshold")

with open("frontend/src/pages/FairnessConfig.jsx", "w") as f:
    f.write(content)
