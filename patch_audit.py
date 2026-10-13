import re

with open("frontend/src/pages/FairnessAudit.jsx", "r") as f:
    content = f.read()

# Update destructuring
old_destruct = "  const { group_stats, disparities, prediction_metrics, status, sensitive_column, reference_group, target_column, positive_label, intersectional_analysis } = fairnessResults;"
new_destruct = "  const { group_stats, disparities, prediction_metrics, status, sensitive_column, reference_group, target_column, positive_label, intersectional, protected_columns, minimum_group_size } = fairnessResults;"
content = content.replace(old_destruct, new_destruct)

# Update header title and sensitive column text
old_header = """          <div className="flex flex-col gap-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">Fairness Audit Results</h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-2">Outcome and Disparity analysis for <strong className="text-text">{sensitive_column}</strong></p>
          </div>"""
new_header = """          <div className="flex flex-col gap-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text">
              {intersectional ? 'Intersectional Fairness Results' : 'Fairness Audit Results'}
            </h1>
            <p className="text-text-muted font-medium max-w-[60ch] mt-2">
              Outcome and Disparity analysis for <strong className="text-text">{protected_columns ? protected_columns.join(' × ') : sensitive_column}</strong>
            </p>
          </div>"""
content = content.replace(old_header, new_header)

old_sens_box = """        <div className="glass p-6 flex flex-col justify-center hover:bg-[var(--glass-bg-strong)] transition-colors">
          <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">Sensitive Attribute</span>
          <span className="text-xl font-bold text-text truncate">{sensitive_column}</span>
        </div>"""
new_sens_box = """        <div className="glass p-6 flex flex-col justify-center hover:bg-[var(--glass-bg-strong)] transition-colors">
          <span className="text-text-muted text-sm font-semibold uppercase tracking-wider mb-1">{intersectional ? 'Protected Attributes' : 'Sensitive Attribute'}</span>
          <span className="text-xl font-bold text-text truncate">{protected_columns ? protected_columns.join(' × ') : sensitive_column}</span>
        </div>"""
content = content.replace(old_sens_box, new_sens_box)

# Update Group Outcomes table for INSUFFICIENT_DATA
old_group_outcomes = """                  <td className="px-6 py-[14px] text-right">{g.positive_count.toLocaleString()}</td>
                  <td className="px-6 py-[14px] text-right font-semibold text-[var(--indigo)]">{g.positive_rate.toFixed(1)}%</td>"""
new_group_outcomes = """                  <td className="px-6 py-[14px] text-right">{g.positive_count.toLocaleString()}</td>
                  <td className="px-6 py-[14px] text-right font-semibold text-[var(--indigo)]">
                    {g.insufficient_data ? <span className="text-text-muted text-sm font-normal">N/A</span> : `${g.positive_rate.toFixed(1)}%`}
                  </td>"""
content = content.replace(old_group_outcomes, new_group_outcomes)

# Update the Disparity Table
old_disparity_table = """            <tbody className="divide-y divide-[var(--glass-border)]">
              {disparities.map((d, idx) => {
                const dpdObj = d.demographic_parity_difference;
                const diObj = d.disparate_impact;
                
                const dpdValue = dpdObj.value !== null ? dpdObj.value.toFixed(3) : 'N/A';
                const diValue = diObj.value !== null ? diObj.value.toFixed(3) : 'N/A';"""
# It doesn't have the exactly matching text because I modified it earlier, let's use regex or find

old_disp_tbody = """            <tbody className="divide-y divide-[var(--glass-border)]">
              {disparities.map((d, idx) => {
                const dpdObj = d.demographic_parity_difference;
                const diObj = d.disparate_impact;
                
                const dpdValue = dpdObj.value.toFixed(3);
                const diValue = diObj.value !== null ? diObj.value.toFixed(3) : 'N/A';
                
                const getStatusClass = (status) => {
                  if (status === 'WARNING') return 'badge-active';
                  if (status === 'PASS') return 'badge-completed';
                  return 'badge-neutral';
                };

                return (
                  <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors group">
                    <td className="px-6 py-[14px] font-medium align-top">{d.group}</td>
                    <td className="px-6 py-[14px] text-right align-top">
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-2">
                          <span className={`badge ${getStatusClass(dpdObj.status)} px-1.5 py-0.5 text-[10px]`}>{dpdObj.status}</span>
                          <span className="font-mono text-sm">{dpdValue}</span>
                        </div>
                        <div className="text-[11px] text-text-muted mt-1">Threshold: {dpdObj.threshold}</div>
                      </div>
                    </td>
                    <td className="px-6 py-[14px] text-right align-top">
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-2">
                          {diObj.status !== 'UNDEFINED' && <span className={`badge ${getStatusClass(diObj.status)} px-1.5 py-0.5 text-[10px]`}>{diObj.status}</span>}
                          {diValue !== 'N/A' ? <span className="font-mono text-sm">{diValue}</span> : <span className="text-text-muted opacity-50 text-sm font-mono">N/A</span>}
                        </div>
                        {diObj.status !== 'UNDEFINED' && <div className="text-[11px] text-text-muted mt-1">Threshold: {diObj.threshold}</div>}
                      </div>
                    </td>
                    <td className="px-6 py-[14px] text-sm text-text-muted max-w-[250px] align-top leading-relaxed">
                      <div className="mb-2"><strong className="text-text font-medium opacity-80">DI:</strong> {diObj.interpretation}</div>
                      <div><strong className="text-text font-medium opacity-80">DPD:</strong> {dpdObj.interpretation}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>"""

new_disp_tbody = """            <tbody className="divide-y divide-[var(--glass-border)]">
              {disparities.map((d, idx) => {
                const dpdObj = d.demographic_parity_difference;
                const diObj = d.disparate_impact;
                
                const dpdValue = dpdObj.value !== null && dpdObj.value !== undefined ? dpdObj.value.toFixed(3) : 'N/A';
                const diValue = diObj.value !== null && diObj.value !== undefined ? diObj.value.toFixed(3) : 'N/A';
                
                const getStatusClass = (status) => {
                  if (status === 'WARNING') return 'badge-active';
                  if (status === 'PASS') return 'badge-completed';
                  if (status === 'INSUFFICIENT_DATA') return 'badge-neutral bg-[rgba(255,255,255,0.1)] text-text-muted';
                  return 'badge-neutral';
                };

                const isInsufficient = dpdObj.status === 'INSUFFICIENT_DATA';

                return (
                  <tr key={idx} className="hover:bg-[var(--hover-tonal)] transition-colors group">
                    <td className="px-6 py-[14px] font-medium align-top">{d.group}</td>
                    <td className="px-6 py-[14px] text-right align-top">
                      {isInsufficient ? (
                        <span className="text-text-muted text-sm italic">Insufficient data</span>
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-2">
                            <span className={`badge ${getStatusClass(dpdObj.status)} px-1.5 py-0.5 text-[10px]`}>{dpdObj.status}</span>
                            <span className="font-mono text-sm">{dpdValue}</span>
                          </div>
                          <div className="text-[11px] text-text-muted mt-1">Threshold: {dpdObj.threshold}</div>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-[14px] text-right align-top">
                      {isInsufficient ? (
                        <span className="text-text-muted text-sm italic">Insufficient data</span>
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-2">
                            {diObj.status !== 'UNDEFINED' && <span className={`badge ${getStatusClass(diObj.status)} px-1.5 py-0.5 text-[10px]`}>{diObj.status}</span>}
                            {diValue !== 'N/A' ? <span className="font-mono text-sm">{diValue}</span> : <span className="text-text-muted opacity-50 text-sm font-mono">N/A</span>}
                          </div>
                          {diObj.status !== 'UNDEFINED' && <div className="text-[11px] text-text-muted mt-1">Threshold: {diObj.threshold}</div>}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-[14px] text-sm text-text-muted max-w-[250px] align-top leading-relaxed">
                      {isInsufficient ? (
                         <div><strong className="text-text font-medium opacity-80">Excluded:</strong> {diObj.interpretation}</div>
                      ) : (
                         <>
                           <div className="mb-2"><strong className="text-text font-medium opacity-80">DI:</strong> {diObj.interpretation}</div>
                           <div><strong className="text-text font-medium opacity-80">DPD:</strong> {dpdObj.interpretation}</div>
                         </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>"""
content = content.replace(old_disp_tbody, new_disp_tbody)

# Remove the old intersectional_analysis section completely, since it's now integrated natively
old_inter_section_start = "{/* Intersectional Analysis (Optional) */}"
old_inter_section_end = "{/* Prediction Metrics */}"
start_idx = content.find(old_inter_section_start)
end_idx = content.find(old_inter_section_end)

if start_idx != -1 and end_idx != -1:
    content = content[:start_idx] + content[end_idx:]

with open("frontend/src/pages/FairnessAudit.jsx", "w") as f:
    f.write(content)

