import os
import re

with open("backend/services/report_service.py", "r") as f:
    content = f.read()

# I will completely rewrite the elements creation part of report_service.py
# First find the boundary
start_idx = content.find("        # 1. Executive Summary")
end_idx = content.find("        doc.build(elements)")

new_logic = """
        model_state = audit_state.get('modelState', {})
        has_model = model_state.get('status') == 'baseline' or model_state.get('status') == 'external'

        # 1. Dataset Overview
        elements.append(Paragraph("1. Dataset Overview", styles['SectionHeader']))
        dataset = audit_state.get('dataset')
        if dataset:
            data = [
                ["Filename", dataset.get('filename', 'N/A')],
                ["Rows", str(dataset.get('rows', 'N/A'))],
                ["Columns", str(dataset.get('columns', 'N/A'))]
            ]
            t = Table(data, colWidths=[150, 300])
            t.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8F9F9")),
                ('GRID', (0,0), (-1,-1), 1, colors.HexColor("#BDC3C7")),
                ('FONTNAME', (0,0), (0,-1), 'Helvetica-Bold')
            ]))
            elements.append(t)
        else:
            elements.append(Paragraph("Dataset overview not available.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 2. Data Quality
        elements.append(Paragraph("2. Data Quality", styles['SectionHeader']))
        quality = audit_state.get('quality')
        if quality:
            summary = quality.get('summary', {})
            elements.append(Paragraph(f"Missing Values: {summary.get('missing_percentage', 0):.2f}%", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Duplicate Rows: {summary.get('duplicate_percentage', 0):.2f}%", styles['BodyTextCustom']))
            issues = quality.get('issues', [])
            if issues:
                elements.append(Spacer(1, 5))
                elements.append(Paragraph("Identified Issues:", styles['SubsectionHeader']))
                for issue in issues[:5]:
                    elements.append(Paragraph(f"• {issue.get('column')}: {issue.get('type')}", styles['BodyTextCustom']))
                if len(issues) > 5:
                    elements.append(Paragraph(f"• ... and {len(issues) - 5} more.", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 3. Model Performance
        elements.append(Paragraph("3. Model Performance", styles['SectionHeader']))
        if not has_model:
            elements.append(Paragraph("Unavailable — no model has been trained.", styles['BodyTextCustom']))
        else:
            model_perf = audit_state.get('modelResults')
            md_data = model_state.get('data', {})
            elements.append(Paragraph(f"Model Name: {md_data.get('model_name', 'Xplain Baseline Model')}", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Model Type: {md_data.get('model_type', 'Logistic Regression')}", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Target Column: {md_data.get('target_column', 'N/A')}", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Positive Outcome: {md_data.get('positive_label', 'N/A')}", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Negative Outcome: {md_data.get('negative_label', 'N/A')}", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Training Rows: {md_data.get('training_rows', 'N/A')}", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Test Rows: {md_data.get('test_rows', 'N/A')}", styles['BodyTextCustom']))
            elements.append(Spacer(1, 5))
            
            if model_perf:
                metrics = model_perf.get('metrics', {})
                data = [["Metric", "Value"]]
                for k, v in metrics.items():
                    if isinstance(v, float):
                        data.append([k, f"{v:.4f}"])
                    else:
                        data.append([k, str(v)])
                if len(data) > 1:
                    t = Table(data, colWidths=[200, 150])
                    t.setStyle(TableStyle([
                        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#D5DBDB")),
                        ('GRID', (0,0), (-1,-1), 1, colors.black)
                    ]))
                    elements.append(t)
            else:
                elements.append(Paragraph("Metrics unavailable.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 4. Fairness
        elements.append(Paragraph("4. Fairness Analysis", styles['SectionHeader']))
        if not has_model:
            elements.append(Paragraph("Model-dependent fairness analysis unavailable.", styles['BodyTextCustom']))
        else:
            fairness = audit_state.get('fairnessResults')
            if fairness:
                disparities = fairness.get('disparities', [])
                if disparities:
                    for d in disparities:
                        metric = d.get('metric', 'Unknown')
                        di = d.get('disparate_impact', {}).get('value', 'N/A')
                        dpd = d.get('demographic_parity_difference', {}).get('value', 'N/A')
                        di_str = f"{di:.4f}" if isinstance(di, float) else str(di)
                        dpd_str = f"{dpd:.4f}" if isinstance(dpd, float) else str(dpd)
                        elements.append(Paragraph(f"• {metric} — Disparate Impact: {di_str}, Demographic Parity Diff: {dpd_str}", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 5. Intersectional Fairness
        elements.append(Paragraph("5. Intersectional Fairness", styles['SectionHeader']))
        if not has_model:
            elements.append(Paragraph("Model-dependent fairness analysis unavailable.", styles['BodyTextCustom']))
        else:
            intersectional = audit_state.get('intersectionalResults')
            if intersectional:
                groups = intersectional.get('groups', [])
                elements.append(Paragraph(f"Groups analyzed: {len(groups)}", styles['BodyTextCustom']))
                for g in groups[:5]:
                    metric_str = ", ".join([f"{k}={v}" for k,v in g.get('attributes', {}).items()])
                    di = g.get('metrics', {}).get('disparate_impact', 'N/A')
                    if isinstance(di, float): di = f"{di:.4f}"
                    elements.append(Paragraph(f"• {metric_str} — Disparate Impact: {di}", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 6. Explainability
        elements.append(Paragraph("6. Explainability", styles['SectionHeader']))
        if not has_model:
            elements.append(Paragraph("Unavailable — no model has been trained.", styles['BodyTextCustom']))
        else:
            shap = audit_state.get('shapResults')
            if shap and shap.get('available'):
                elements.append(Paragraph("SHAP availability: True", styles['BodyTextCustom']))
                global_imp = shap.get('global_importance', [])
                if global_imp:
                    elements.append(Paragraph("Top Global Features:", styles['SubsectionHeader']))
                    for g in global_imp[:5]:
                        elements.append(Paragraph(f"• {g.get('feature')}: {g.get('mean_abs_shap', 0):.4f}", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))
        
        # 7. Limitations
        elements.append(Paragraph("7. Limitations", styles['SectionHeader']))
        elements.append(Paragraph("• Binary classification scope.", styles['BodyTextCustom']))
        elements.append(Paragraph("• Dependent on supplied dataset limitations.", styles['BodyTextCustom']))
        elements.append(Paragraph("• Small subgroup limitations apply.", styles['BodyTextCustom']))
        elements.append(Paragraph("• Metric limitations and contextual thresholds apply.", styles['BodyTextCustom']))
        elements.append(Paragraph("• Explainability limitations: SHAP is explanatory, not causal.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

"""

content = content[:start_idx] + new_logic + content[end_idx:]

with open("backend/services/report_service.py", "w") as f:
    f.write(content)

