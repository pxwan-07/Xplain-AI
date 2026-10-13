import os
import uuid
import datetime
import io
import xml.sax.saxutils as saxutils
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image, HRFlowable
from config import Config

class ReportService:
    @classmethod
    def _create_group_disparity_chart(cls, group_stats, target_col, pos_label):
        """Generates a bar chart PNG buffer of positive selection rates by sensitive group."""
        if not group_stats or len(group_stats) < 2:
            return None
        try:
            groups = [str(g.get("group", ""))[:14] for g in group_stats]
            rates = [float(g.get("positive_rate", 0)) for g in group_stats]

            fig, ax = plt.subplots(figsize=(6.2, 2.4), dpi=150)
            fig.patch.set_facecolor('#FFFFFF')
            ax.set_facecolor('#F8FAFC')

            bar_colors = ['#4F46E5', '#06B6D4', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'][:len(groups)]
            bars = ax.bar(groups, rates, color=bar_colors, width=0.48, edgecolor='#CBD5E1', linewidth=0.8)

            ax.set_ylabel('Selection Rate (%)', fontsize=8, color='#475569', fontweight='bold')
            ax.set_title(f'Historical Selection Rate by Group ({target_col} = {pos_label})', fontsize=9.5, color='#1E293B', fontweight='bold', pad=8)
            ax.set_ylim(0, max(max(rates) * 1.25, 20) if rates else 100)
            ax.grid(axis='y', linestyle='--', alpha=0.5, color='#E2E8F0')
            ax.tick_params(axis='x', labelsize=8, colors='#334155')
            ax.tick_params(axis='y', labelsize=7.5, colors='#64748B')
            for spine in ax.spines.values():
                spine.set_color('#E2E8F0')

            # Add value labels on top of bars
            for bar in bars:
                height = bar.get_height()
                ax.annotate(f'{height:.1f}%',
                            xy=(bar.get_x() + bar.get_width() / 2, height),
                            xytext=(0, 3),
                            textcoords="offset points",
                            ha='center', va='bottom', fontsize=7.5, fontweight='bold', color='#1E293B')

            plt.tight_layout()
            buf = io.BytesIO()
            plt.savefig(buf, format='png', dpi=150, bbox_inches='tight')
            buf.seek(0)
            plt.close(fig)
            return buf
        except Exception:
            return None

    @classmethod
    def _create_shap_chart(cls, top_features):
        """Generates a horizontal bar chart PNG buffer of top SHAP global importance values."""
        if not top_features:
            return None
        try:
            feats = [str(f.get("feature", ""))[:18] for f in reversed(top_features[:6])]
            vals = [float(f.get("mean_abs_shap", f.get("importance", 0))) for f in reversed(top_features[:6])]

            fig, ax = plt.subplots(figsize=(6.2, 2.2), dpi=150)
            fig.patch.set_facecolor('#FFFFFF')
            ax.set_facecolor('#F8FAFC')

            bars = ax.barh(feats, vals, color='#6366F1', height=0.5, edgecolor='#4338CA', linewidth=0.8)
            ax.set_xlabel('Mean |SHAP Value| (Impact on Model Decision)', fontsize=8, color='#475569', fontweight='bold')
            ax.set_title('Top Model Driving Features (SHAP Global Importance)', fontsize=9.5, color='#1E293B', fontweight='bold', pad=8)
            ax.grid(axis='x', linestyle='--', alpha=0.5, color='#E2E8F0')
            ax.tick_params(axis='x', labelsize=7.5, colors='#64748B')
            ax.tick_params(axis='y', labelsize=8, colors='#334155')
            for spine in ax.spines.values():
                spine.set_color('#E2E8F0')

            for bar in bars:
                width = bar.get_width()
                ax.annotate(f'{width:.3f}',
                            xy=(width, bar.get_y() + bar.get_height() / 2),
                            xytext=(4, 0),
                            textcoords="offset points",
                            ha='left', va='center', fontsize=7, fontweight='bold', color='#1E293B')

            plt.tight_layout()
            buf = io.BytesIO()
            plt.savefig(buf, format='png', dpi=150, bbox_inches='tight')
            buf.seek(0)
            plt.close(fig)
            return buf
        except Exception:
            return None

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
            rightMargin=54,
            leftMargin=54,
            topMargin=54,
            bottomMargin=36
        )

        styles = getSampleStyleSheet()
        styles.add(ParagraphStyle(name='ReportTitle', fontSize=22, leading=26, textColor=colors.HexColor("#0F172A"), fontName="Helvetica-Bold", spaceAfter=4))
        styles.add(ParagraphStyle(name='ReportSubtitle', fontSize=10, leading=14, textColor=colors.HexColor("#64748B"), fontName="Helvetica", spaceAfter=14))
        styles.add(ParagraphStyle(name='SectionHeader', fontSize=13, leading=17, textColor=colors.HexColor("#1E293B"), fontName="Helvetica-Bold", spaceBefore=10, spaceAfter=8))
        styles.add(ParagraphStyle(name='SubsectionHeader', fontSize=10.5, leading=14, textColor=colors.HexColor("#334155"), fontName="Helvetica-Bold", spaceBefore=6, spaceAfter=4))
        styles.add(ParagraphStyle(name='BodyTextCustom', fontSize=9, leading=13, textColor=colors.HexColor("#334155"), fontName="Helvetica", spaceAfter=4))
        styles.add(ParagraphStyle(name='TableCellBold', fontSize=8.5, leading=11, fontName="Helvetica-Bold", textColor=colors.HexColor("#0F172A")))
        styles.add(ParagraphStyle(name='TableCellNormal', fontSize=8.5, leading=11, fontName="Helvetica", textColor=colors.HexColor("#334155")))
        styles.add(ParagraphStyle(name='BadgePass', fontSize=8, leading=10, fontName="Helvetica-Bold", textColor=colors.HexColor("#15803D")))
        styles.add(ParagraphStyle(name='BadgeWarn', fontSize=8, leading=10, fontName="Helvetica-Bold", textColor=colors.HexColor("#B91C1C")))

        elements = []

        # Header Title Banner
        elements.append(Paragraph("Xplain AI — Algorithmic Audit & Bias Report", styles['ReportTitle']))
        now_str = datetime.datetime.now().strftime("%B %d, %Y • %I:%M %p")
        elements.append(Paragraph(f"Generated on {now_str} • Audit ID: {audit_state.get('auditId', report_id)}", styles['ReportSubtitle']))
        elements.append(HRFlowable(width="100%", thickness=1.5, color=colors.HexColor("#E2E8F0"), spaceAfter=12))

        # 1. Dataset Overview
        elements.append(Paragraph("1. Dataset Overview", styles['SectionHeader']))
        dataset = audit_state.get('dataset') or {}
        quality = audit_state.get('quality') or {}
        q_summary = quality.get('summary', {}) if isinstance(quality, dict) else {}

        # Resolve total rows and columns safely across data shapes
        rows_val = dataset.get('num_rows') or dataset.get('rows') or q_summary.get('total_rows')
        if not rows_val and isinstance(dataset.get('profile'), dict):
            rows_val = dataset['profile'].get('total_rows')
        
        cols_val = dataset.get('num_columns')
        if cols_val is None:
            raw_cols = dataset.get('columns')
            if isinstance(raw_cols, list):
                cols_val = len(raw_cols)
            elif isinstance(raw_cols, int):
                cols_val = raw_cols
            elif isinstance(dataset.get('profile'), dict):
                cols_val = dataset['profile'].get('total_columns')

        rows_display = f"{int(rows_val):,}" if rows_val is not None else "N/A"
        cols_display = str(cols_val) if cols_val is not None else "N/A"
        filename_display = saxutils.escape(str(dataset.get('filename', 'dataset.csv')))

        raw_columns_list = dataset.get('columns')
        if isinstance(raw_columns_list, list):
            columns_str = saxutils.escape(", ".join(str(c) for c in raw_columns_list[:12]))
            if len(raw_columns_list) > 12:
                columns_str += f" ... (+{len(raw_columns_list)-12} more)"
        else:
            columns_str = "Available"

        ds_table_data = [
            [Paragraph("Dataset File", styles['TableCellBold']), Paragraph(str(filename_display), styles['TableCellNormal'])],
            [Paragraph("Total Rows", styles['TableCellBold']), Paragraph(rows_display, styles['TableCellNormal'])],
            [Paragraph("Total Columns", styles['TableCellBold']), Paragraph(f"{cols_display} ({columns_str})", styles['TableCellNormal'])],
        ]
        t_ds = Table(ds_table_data, colWidths=[120, 384])
        t_ds.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8FAFC")),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        elements.append(t_ds)
        elements.append(Spacer(1, 10))

        # 2. Data Health & Missing Values Check
        elements.append(Paragraph("2. Data Health & Missing Values", styles['SectionHeader']))
        if quality and isinstance(quality, dict):
            missing_pct = q_summary.get('missing_percentage', 0)
            dup_pct = q_summary.get('duplicate_percentage', 0)
            dup_rows = q_summary.get('duplicate_rows', 0)
            health_status = q_summary.get('status', 'Healthy')
            
            is_healthy = health_status == "Healthy" and missing_pct < 5.0
            health_badge = Paragraph("PASS — HEALTHY", styles['BadgePass']) if is_healthy else Paragraph(f"ATTENTION ({health_status})", styles['BadgeWarn'])

            health_data = [
                [Paragraph("Health Status", styles['TableCellBold']), health_badge],
                [Paragraph("Missing Cells Rate", styles['TableCellBold']), Paragraph(f"{missing_pct:.2f}% ({'Complete' if missing_pct == 0 else 'Missing data present'})", styles['TableCellNormal'])],
                [Paragraph("Duplicate Rows", styles['TableCellBold']), Paragraph(f"{dup_rows} rows ({dup_pct:.2f}%)", styles['TableCellNormal'])],
            ]
            t_health = Table(health_data, colWidths=[140, 364])
            t_health.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#FFFFFF")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LEFTPADDING', (0,0), (-1,-1), 8),
                ('RIGHTPADDING', (0,0), (-1,-1), 8),
            ]))
            elements.append(t_health)

            issues = quality.get('issues', [])
            if issues:
                elements.append(Spacer(1, 4))
                issue_lines = [f"• <b>{saxutils.escape(str(i.get('column', 'Dataset')))}</b>: {saxutils.escape(str(i.get('type', '')))} ({saxutils.escape(str(i.get('message', '')))})" for i in issues[:5]]
                elements.append(Paragraph("<br/>".join(issue_lines), styles['BodyTextCustom']))
                if len(issues) > 5:
                    elements.append(Paragraph(f"<i>... and {len(issues) - 5} more issues cataloged in quality inspection.</i>", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Data quality audit not available for this run.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # 3. Dataset Bias & Fairness Audit
        elements.append(Paragraph("3. Dataset Bias & Fairness Audit", styles['SectionHeader']))
        fairness = audit_state.get('fairnessResults')
        if fairness and isinstance(fairness, dict):
            sensitive_col = fairness.get('sensitive_column', 'N/A')
            target_col = fairness.get('target_column', 'N/A')
            pos_label = fairness.get('positive_label', 'N/A')
            audit_status = fairness.get('status', 'unknown')
            is_bias_free = audit_status == "no_major_disparity_detected"
            bias_badge = Paragraph("PASS — NO MAJOR DISPARITY DETECTED", styles['BadgePass']) if is_bias_free else Paragraph("BIAS DETECTED — REVIEW REQUIRED", styles['BadgeWarn'])

            f_summary_data = [
                [Paragraph("Bias Assessment", styles['TableCellBold']), bias_badge],
                [Paragraph("Sensitive Attribute", styles['TableCellBold']), Paragraph(saxutils.escape(str(sensitive_col)), styles['TableCellNormal'])],
                [Paragraph("Target Outcome", styles['TableCellBold']), Paragraph(f"{saxutils.escape(str(target_col))} = {saxutils.escape(str(pos_label))}", styles['TableCellNormal'])],
                [Paragraph("Reference Group", styles['TableCellBold']), Paragraph(saxutils.escape(str(fairness.get('reference_group', 'Auto-resolved highest group'))), styles['TableCellNormal'])],
            ]
            t_fsum = Table(f_summary_data, colWidths=[140, 364])
            t_fsum.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8FAFC")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LEFTPADDING', (0,0), (-1,-1), 8),
                ('RIGHTPADDING', (0,0), (-1,-1), 8),
            ]))
            elements.append(t_fsum)
            elements.append(Spacer(1, 6))

            # Disparities table (normalize group_stats and disparities safely)
            raw_group_stats = fairness.get('group_stats', [])
            group_stats = []
            if isinstance(raw_group_stats, dict):
                for g_k, g_v in raw_group_stats.items():
                    if isinstance(g_v, dict):
                        g_entry = dict(g_v)
                        g_entry.setdefault('group', g_k)
                        if 'count' not in g_entry and 'total_count' in g_entry:
                            g_entry['count'] = g_entry['total_count']
                        if 'positive_rate' not in g_entry and 'selection_rate' in g_entry:
                            rate_val = g_entry['selection_rate']
                            g_entry['positive_rate'] = (rate_val * 100.0) if rate_val <= 1.0 else rate_val
                        group_stats.append(g_entry)
            elif isinstance(raw_group_stats, list):
                for g in raw_group_stats:
                    if isinstance(g, dict):
                        group_stats.append(g)

            raw_disparities = fairness.get('disparities', [])
            disp_map = {}
            if isinstance(raw_disparities, dict):
                for d_k, d_v in raw_disparities.items():
                    if isinstance(d_v, dict):
                        d_entry = dict(d_v)
                        d_entry.setdefault('group', d_k)
                        disp_map[d_k] = d_entry
            elif isinstance(raw_disparities, list):
                for d in raw_disparities:
                    if isinstance(d, dict) and 'group' in d:
                        disp_map[d['group']] = d

            if group_stats:
                g_table = [[
                    Paragraph("Group", styles['TableCellBold']),
                    Paragraph("Sample Size", styles['TableCellBold']),
                    Paragraph("Positive Count", styles['TableCellBold']),
                    Paragraph("Selection Rate", styles['TableCellBold']),
                    Paragraph("Disparate Impact", styles['TableCellBold']),
                    Paragraph("Status", styles['TableCellBold'])
                ]]
                for g in group_stats:
                    g_name = str(g.get("group", ""))
                    pct = g.get('percentage')
                    pct_str = f" ({pct:.1f}%)" if isinstance(pct, (int, float)) else ""
                    g_count = f"{g.get('count', 0)}{pct_str}"
                    g_pos = str(g.get('positive_count', 0))
                    rate_num = g.get('positive_rate', 0)
                    g_rate = f"{rate_num:.1f}%" if isinstance(rate_num, (int, float)) else str(rate_num)
                    
                    d_item = disp_map.get(g_name)
                    if d_item and isinstance(d_item, dict):
                        di_raw = d_item.get('disparate_impact')
                        if isinstance(di_raw, dict):
                            di_val = di_raw.get('value')
                            st = di_raw.get('status', 'PASS')
                        else:
                            di_val = di_raw
                            st = d_item.get('status', 'PASS')

                        di_str = f"{di_val:.3f}" if isinstance(di_val, (int, float)) else str(di_val or "—")
                        st_cell = Paragraph("PASS", styles['BadgePass']) if str(st).upper() in ["PASS", "NO_MAJOR_DISPARITY_DETECTED"] else Paragraph("WARNING", styles['BadgeWarn'])
                    else:
                        di_str = "1.000 (Ref)"
                        st_cell = Paragraph("REFERENCE", styles['BadgePass'])

                    g_table.append([
                        Paragraph(saxutils.escape(g_name), styles['TableCellNormal']),
                        Paragraph(saxutils.escape(g_count), styles['TableCellNormal']),
                        Paragraph(saxutils.escape(g_pos), styles['TableCellNormal']),
                        Paragraph(saxutils.escape(g_rate), styles['TableCellNormal']),
                        Paragraph(saxutils.escape(di_str), styles['TableCellNormal']),
                        st_cell
                    ])

                t_groups = Table(g_table, colWidths=[100, 80, 74, 80, 85, 85])
                t_groups.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#E2E8F0")),
                    ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                    ('TOPPADDING', (0,0), (-1,-1), 4),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                    ('LEFTPADDING', (0,0), (-1,-1), 5),
                    ('RIGHTPADDING', (0,0), (-1,-1), 5),
                ]))
                elements.append(t_groups)

                # Visual Chart for Group Disparities
                chart_buf = cls._create_group_disparity_chart(group_stats, target_col, pos_label)
                if chart_buf:
                    elements.append(Spacer(1, 8))
                    elements.append(Image(chart_buf, width=420, height=160))

            # Conditional Disparity Check
            cond_disp = fairness.get('conditional_disparity', {})
            if isinstance(cond_disp, dict) and cond_disp.get('available'):
                elements.append(Spacer(1, 4))
                summary_text = saxutils.escape(str(cond_disp.get('summary', '')))
                elements.append(Paragraph(f"<b>Conditional Disparity Diagnostic:</b> {summary_text}", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Dataset bias and fairness audit has not been conducted yet.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # 4. Model Performance
        model_state = audit_state.get('modelState') or {}
        has_model = isinstance(model_state, dict) and model_state.get('status') in ('baseline', 'external')
        elements.append(Paragraph("4. Model Performance Evaluation", styles['SectionHeader']))
        if has_model:
            model_perf = audit_state.get('modelResults') or {}
            md_data = model_state.get('data') or {}
            
            m_info = [
                [Paragraph("Model Name", styles['TableCellBold']), Paragraph(saxutils.escape(str(md_data.get('model_name', 'Xplain Baseline Model'))), styles['TableCellNormal'])],
                [Paragraph("Architecture", styles['TableCellBold']), Paragraph(saxutils.escape(str(md_data.get('model_type', 'Logistic Regression'))), styles['TableCellNormal'])],
                [Paragraph("Dataset Splits", styles['TableCellBold']), Paragraph(f"Train: {md_data.get('training_rows', 'N/A')} records | Test: {md_data.get('test_rows', 'N/A')} records", styles['TableCellNormal'])],
            ]
            t_minfo = Table(m_info, colWidths=[120, 384])
            t_minfo.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#FFFFFF")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ]))
            elements.append(t_minfo)
            elements.append(Spacer(1, 6))

            metrics = model_perf.get('metrics', {}) if isinstance(model_perf, dict) else {}
            if metrics:
                m_table = [[
                    Paragraph("Accuracy", styles['TableCellBold']),
                    Paragraph("Precision", styles['TableCellBold']),
                    Paragraph("Recall", styles['TableCellBold']),
                    Paragraph("F1-Score", styles['TableCellBold']),
                    Paragraph("ROC-AUC", styles['TableCellBold'])
                ]]
                def fmt_m(v):
                    if v is None: return "N/A"
                    if isinstance(v, (int, float)): return f"{v:.4f}"
                    return str(v)

                m_table.append([
                    Paragraph(fmt_m(metrics.get('accuracy')), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('precision')), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('recall')), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('f1')), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('roc_auc')), styles['TableCellNormal']),
                ])
                t_metrics = Table(m_table, colWidths=[100, 100, 100, 104, 100])
                t_metrics.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#F1F5F9")),
                    ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                    ('TOPPADDING', (0,0), (-1,-1), 5),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 5),
                    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
                ]))
                elements.append(t_metrics)
        else:
            elements.append(Paragraph("Baseline model training not performed.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # 5. Explainability (SHAP Feature Importance)
        elements.append(Paragraph("5. Explainability & Driving Features (SHAP)", styles['SectionHeader']))
        shap = audit_state.get('shapResults')
        if shap and isinstance(shap, dict) and (shap.get('available') or shap.get('global_importance')):
            global_imp = shap.get('global_importance', [])
            if global_imp:
                chart_shap = cls._create_shap_chart(global_imp)
                if chart_shap:
                    elements.append(Image(chart_shap, width=420, height=150))
                    elements.append(Spacer(1, 6))

                s_table = [[
                    Paragraph("Rank", styles['TableCellBold']),
                    Paragraph("Feature", styles['TableCellBold']),
                    Paragraph("Mean |SHAP Value|", styles['TableCellBold'])
                ]]
                for idx, feat in enumerate(global_imp[:5], 1):
                    val = feat.get('mean_abs_shap', feat.get('importance', 0))
                    val_str = f"{float(val):.4f}" if isinstance(val, (int, float)) else str(val)
                    s_table.append([
                        Paragraph(f"#{idx}", styles['TableCellNormal']),
                        Paragraph(saxutils.escape(str(feat.get('feature', ''))), styles['TableCellNormal']),
                        Paragraph(val_str, styles['TableCellNormal'])
                    ])
                t_shap = Table(s_table, colWidths=[60, 260, 184])
                t_shap.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#F8FAFC")),
                    ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                    ('TOPPADDING', (0,0), (-1,-1), 4),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ]))
                elements.append(t_shap)
            else:
                elements.append(Paragraph("SHAP analysis summary available.", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Explainability metrics not generated for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # 6. Audit Recommendations & Limitations
        elements.append(Paragraph("6. Audit Findings & Recommendations", styles['SectionHeader']))
        raw_insights_obj = audit_state.get('insights')
        insights_list = []
        if isinstance(raw_insights_obj, dict):
            insights_list = raw_insights_obj.get('insights', []) or []
        elif isinstance(raw_insights_obj, list):
            insights_list = raw_insights_obj

        if insights_list:
            for ins in insights_list[:4]:
                cat = saxutils.escape(str(ins.get('category', 'Audit')))
                title = saxutils.escape(str(ins.get('title', 'Recommendation')))
                desc = saxutils.escape(str(ins.get('description', '')))
                rec = saxutils.escape(str(ins.get('recommendation', '')))
                elements.append(Paragraph(f"• <b>[{cat}] {title}:</b> {desc}", styles['BodyTextCustom']))
                if rec:
                    elements.append(Paragraph(f"&nbsp;&nbsp;&nbsp;&nbsp;<i>Action: {rec}</i>", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("• Regular fairness audits should be conducted prior to deployment.", styles['BodyTextCustom']))
            elements.append(Paragraph("• Monitor shifts in sensitive sub-population distributions in live production data.", styles['BodyTextCustom']))
            elements.append(Paragraph("• SHAP analysis indicates high-leverage features; verify they are legally and ethically compliant.", styles['BodyTextCustom']))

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
        try:
            if os.path.commonpath([reports_dir, filepath]) != reports_dir:
                return None, "Path traversal attempt detected"
        except ValueError:
            return None, "Path traversal attempt detected"

        if not os.path.exists(filepath):
            return None, "Report not found"

        return filepath, None
