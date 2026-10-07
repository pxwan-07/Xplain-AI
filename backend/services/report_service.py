import os
import uuid
import datetime
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from config import Config

class ReportService:
    @classmethod
    def generate_report(cls, audit_state):
        if not audit_state:
            return {"error": "No audit state provided"}, 400

        reports_dir = os.path.abspath(Config.REPORTS_FOLDER)
        os.makedirs(reports_dir, exist_ok=True)

        report_id = str(uuid.uuid4())
        filename = f"audit_report_{report_id}.pdf"
        filepath = os.path.join(reports_dir, filename)

        doc = SimpleDocTemplate(
            filepath,
            pagesize=letter,
            rightMargin=72,
            leftMargin=72,
            topMargin=72,
            bottomMargin=18
        )

        styles = getSampleStyleSheet()
        styles.add(ParagraphStyle(name='SectionHeader', fontSize=14, spaceAfter=10, textColor=colors.HexColor("#2C3E50"), fontName="Helvetica-Bold"))
        styles.add(ParagraphStyle(name='SubsectionHeader', fontSize=12, spaceAfter=8, textColor=colors.HexColor("#34495E"), fontName="Helvetica-Bold"))
        styles.add(ParagraphStyle(name='BodyTextCustom', fontSize=10, spaceAfter=6, fontName="Helvetica"))
        styles.add(ParagraphStyle(name='HighlightText', fontSize=10, spaceAfter=6, textColor=colors.HexColor("#C0392B"), fontName="Helvetica-Bold"))
        styles.add(ParagraphStyle(name='InsightTitle', fontSize=11, spaceAfter=4, textColor=colors.HexColor("#2980B9"), fontName="Helvetica-Bold"))

        elements = []

        # 1. Executive Summary
        elements.append(Paragraph("Xplain AI: Audit Report", styles['Title']))
        elements.append(Paragraph(f"Generated on: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}", styles['BodyTextCustom']))
        elements.append(Spacer(1, 20))

        elements.append(Paragraph("1. Executive Summary", styles['SectionHeader']))
        dataset_name = audit_state.get('dataset', {}).get('filename', 'Unknown Dataset')
        insights = audit_state.get('insights', {}).get('insights', [])

        summary_text = f"This report provides an automated audit interpretation of the dataset '{dataset_name}'. "
        if insights:
            high_count = sum(1 for i in insights if i.get('severity') == 'high')
            review_count = sum(1 for i in insights if i.get('severity') == 'review')
            summary_text += f"The Insights Engine generated {len(insights)} total findings ({high_count} High Priority, {review_count} Review Required)."
        else:
            summary_text += "No insights were generated for this audit."

        elements.append(Paragraph(summary_text, styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 2. Dataset Overview
        elements.append(Paragraph("2. Dataset Overview", styles['SectionHeader']))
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

        # 3. Data Quality
        elements.append(Paragraph("3. Data Quality", styles['SectionHeader']))
        quality = audit_state.get('quality')
        if quality:
            summary = quality.get('summary', {})
            elements.append(Paragraph(f"Missing Values: {summary.get('missing_percentage', 0):.2f}%", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Duplicate Rows: {summary.get('duplicate_percentage', 0):.2f}%", styles['BodyTextCustom']))
            issues = quality.get('issues', [])
            if issues:
                elements.append(Spacer(1, 5))
                elements.append(Paragraph("Identified Issues:", styles['SubsectionHeader']))
                for issue in issues[:5]: # limit to 5
                    elements.append(Paragraph(f"• {issue.get('column')}: {issue.get('type')}", styles['BodyTextCustom']))
                if len(issues) > 5:
                    elements.append(Paragraph(f"• ... and {len(issues) - 5} more.", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 4. Preprocessing
        elements.append(Paragraph("4. Preprocessing", styles['SectionHeader']))
        preprocessing = audit_state.get('preprocessingAnalysis')
        if preprocessing:
            elements.append(Paragraph("RECOMMENDED preprocessing operations based on analysis:", styles['BodyTextCustom']))
            ops = preprocessing.get('operations', [])
            if ops:
                for op in ops:
                    elements.append(Paragraph(f"• {op.get('description', op.get('type'))}", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("No specific operations recommended.", styles['BodyTextCustom']))
            elements.append(Spacer(1, 5))
            elements.append(Paragraph("Note: These represent recommended transformations. Explain AI does not silently remove sensitive/protected attributes.", styles['HighlightText']))
        else:
            elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 5. Fairness Analysis
        elements.append(Paragraph("5. Fairness Analysis", styles['SectionHeader']))
        fairness = audit_state.get('fairnessResults')
        if fairness:
            elements.append(Paragraph(f"Sensitive Attribute: {fairness.get('sensitive_column', 'N/A')}", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Target Column: {fairness.get('target_column', 'N/A')} (Positive Label: {fairness.get('positive_label', 'N/A')})", styles['BodyTextCustom']))
            elements.append(Paragraph(f"Reference Group: {fairness.get('reference_group', 'N/A')}", styles['BodyTextCustom']))

            disparities = fairness.get('disparities', [])
            if disparities:
                elements.append(Spacer(1, 5))
                elements.append(Paragraph("Disparities:", styles['SubsectionHeader']))
                for d in disparities:
                    metric = d.get('metric', 'Unknown')
                    di = d.get('disparate_impact', {}).get('value', 'N/A')
                    dpd = d.get('demographic_parity_difference', {}).get('value', 'N/A')
                    di_str = f"{di:.4f}" if isinstance(di, float) else str(di)
                    dpd_str = f"{dpd:.4f}" if isinstance(dpd, float) else str(dpd)
                    elements.append(Paragraph(f"• {metric} — Disparate Impact: {di_str}, Demographic Parity Diff: {dpd_str}", styles['BodyTextCustom']))
            if not fairness.get('prediction_metrics', {}).get('available', False):
                elements.append(Spacer(1, 5))
                elements.append(Paragraph("Note: Model-based fairness metrics (using prediction data) were unavailable.", styles['HighlightText']))
        else:
            elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 6. Model Performance
        elements.append(Paragraph("6. Model Performance", styles['SectionHeader']))
        model_perf = audit_state.get('modelResults')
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
            elements.append(Paragraph("Model performance analysis was not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 7. SHAP
        elements.append(Paragraph("7. SHAP Explainability", styles['SectionHeader']))
        shap = audit_state.get('shapResults')
        if shap and shap.get('available'):
            elements.append(Paragraph("SHAP describes how features contributed to model output for the analyzed data; it does not establish causation.", styles['HighlightText']))
            global_imp = shap.get('global_importance', [])
            if global_imp:
                elements.append(Spacer(1, 5))
                elements.append(Paragraph("Top Global Features:", styles['SubsectionHeader']))
                for g in global_imp[:10]:
                    elements.append(Paragraph(f"• {g.get('feature')}: {g.get('mean_abs_shap', 0):.4f}", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 8. LIME
        elements.append(Paragraph("8. LIME Explainability", styles['SectionHeader']))
        lime = audit_state.get('limeResults')
        if lime and lime.get('available'):
            elements.append(Paragraph("LIME provides a local explanation for the selected observation and should not be interpreted as a causal explanation.", styles['HighlightText']))
            local_expl = lime.get('local_explanation', [])
            if local_expl:
                elements.append(Spacer(1, 5))
                elements.append(Paragraph("Top Local Contributions:", styles['SubsectionHeader']))
                for l in local_expl[:5]:
                    elements.append(Paragraph(f"• {l.get('feature')}: {l.get('contribution', 0):.4f} ({l.get('direction')})", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))

        elements.append(PageBreak())

        # 9. Insights
        elements.append(Paragraph("9. Evidence-Based Insights", styles['SectionHeader']))
        if insights:
            for ins in insights:
                elements.append(Paragraph(f"[{ins.get('severity', 'info').upper()}] {ins.get('title', '')}", styles['InsightTitle']))
                elements.append(Paragraph(f"Category: {ins.get('category', '')}", styles['BodyTextCustom']))
                elements.append(Paragraph(f"{ins.get('description', '')}", styles['BodyTextCustom']))
                elements.append(Spacer(1, 10))
        else:
            elements.append(Paragraph("Analysis not available for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 10. Recommendations
        elements.append(Paragraph("10. Recommendations", styles['SectionHeader']))
        if insights:
            recs = [ins.get('recommendation') for ins in insights if ins.get('recommendation')]
            if recs:
                for idx, r in enumerate(recs, 1):
                    elements.append(Paragraph(f"{idx}. {r}", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("No recommendations were generated from the available evidence.", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("No recommendations were generated from the available evidence.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 15))

        # 11. Limitations
        elements.append(Paragraph("11. Limitations", styles['SectionHeader']))
        elements.append(Paragraph("• Analysis depends on the supplied dataset.", styles['BodyTextCustom']))
        elements.append(Paragraph("• Fairness interpretation depends on the selected columns.", styles['BodyTextCustom']))
        elements.append(Paragraph("• SHAP and LIME are explanatory, not causal.", styles['BodyTextCustom']))
        elements.append(Paragraph("• Fairness thresholds are contextual and not universal.", styles['BodyTextCustom']))
        elements.append(Paragraph("• This report reflects analyses available at generation time.", styles['BodyTextCustom']))

        doc.build(elements)

        return {
            "available": True,
            "report_id": report_id,
            "filename": filename
        }, 200

    @classmethod
    def get_report_path(cls, report_id):
        if not report_id or not isinstance(report_id, str):
            return None, "Invalid report ID"

        reports_dir = os.path.abspath(Config.REPORTS_FOLDER)
        filename = f"audit_report_{report_id}.pdf"
        filepath = os.path.abspath(os.path.join(reports_dir, filename))

        # Security: ensure file is inside the reports directory
        if os.path.commonpath([reports_dir, filepath]) != reports_dir:
            return None, "Path traversal attempt detected"

        if not os.path.exists(filepath):
            return None, "Report not found"

        return filepath, None
