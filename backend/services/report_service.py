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
from services.insights_service import InsightsService

class ReportService:
    @classmethod
    def _create_group_disparity_chart(cls, group_stats, target_col, pos_label):
        """Generates a bar chart PNG buffer of positive selection rates by sensitive group."""
        if not group_stats or len(group_stats) < 2:
            return None
        try:
            groups = [str(g.get("group", ""))[:14] for g in group_stats]
            rates = [float(g.get("positive_rate", 0)) for g in group_stats]

            fig, ax = plt.subplots(figsize=(6.2, 2.2), dpi=150)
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

            fig, ax = plt.subplots(figsize=(6.2, 2.0), dpi=150)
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
        styles.add(ParagraphStyle(name='ReportSubtitle', fontSize=10, leading=14, textColor=colors.HexColor("#64748B"), fontName="Helvetica", spaceAfter=12))
        styles.add(ParagraphStyle(name='SectionHeader', fontSize=12, leading=16, textColor=colors.HexColor("#1E293B"), fontName="Helvetica-Bold", spaceBefore=12, spaceAfter=6))
        styles.add(ParagraphStyle(name='SubsectionHeader', fontSize=10, leading=13, textColor=colors.HexColor("#334155"), fontName="Helvetica-Bold", spaceBefore=6, spaceAfter=4))
        styles.add(ParagraphStyle(name='BodyTextCustom', fontSize=8.5, leading=12, textColor=colors.HexColor("#334155"), fontName="Helvetica", spaceAfter=4))
        styles.add(ParagraphStyle(name='ExecSummaryBody', fontSize=9, leading=13.5, textColor=colors.HexColor("#1E293B"), fontName="Helvetica", spaceAfter=6))
        styles.add(ParagraphStyle(name='ExecSummaryTitle', fontSize=12, leading=16, textColor=colors.HexColor("#4338CA"), fontName="Helvetica-Bold", spaceAfter=6))
        styles.add(ParagraphStyle(name='TableCellBold', fontSize=8, leading=10.5, fontName="Helvetica-Bold", textColor=colors.HexColor("#0F172A")))
        styles.add(ParagraphStyle(name='TableCellNormal', fontSize=8, leading=10.5, fontName="Helvetica", textColor=colors.HexColor("#334155")))
        styles.add(ParagraphStyle(name='BadgePass', fontSize=8, leading=10, fontName="Helvetica-Bold", textColor=colors.HexColor("#15803D")))
        styles.add(ParagraphStyle(name='BadgeWarn', fontSize=8, leading=10, fontName="Helvetica-Bold", textColor=colors.HexColor("#B91C1C")))
        styles.add(ParagraphStyle(name='BadgeInfo', fontSize=8, leading=10, fontName="Helvetica-Bold", textColor=colors.HexColor("#4338CA")))
        styles.add(ParagraphStyle(name='LegalNotice', fontSize=8, leading=11, fontName="Helvetica-Oblique", textColor=colors.HexColor("#64748B")))

        # Fetch synthesized insights data if not already present
        synthesized_insights = audit_state.get('insights')
        if not synthesized_insights or not isinstance(synthesized_insights, dict) or 'executive_summary' not in synthesized_insights:
            generated_insights, _ = InsightsService.generate_insights(audit_state)
            synthesized_insights = generated_insights

        exec_summary_data = synthesized_insights.get('executive_summary', {})
        dataset_bias_info = synthesized_insights.get('dataset_bias_insights', {})
        model_fairness_info = synthesized_insights.get('model_fairness_insights', {})
        dataset_vs_model_info = synthesized_insights.get('dataset_vs_model_insights', {})
        group_removal_info = synthesized_insights.get('group_removal_insights', {})
        limitations_info = synthesized_insights.get('limitations', {})

        dataset = audit_state.get('dataset') or {}
        quality = audit_state.get('quality') or {}
        q_summary = quality.get('summary', {}) if isinstance(quality, dict) else {}
        fairness = audit_state.get('fairnessResults') or {}
        model_state = audit_state.get('modelState') or {}
        has_model = isinstance(model_state, dict) and model_state.get('status') in ('baseline', 'external')
        model_perf = audit_state.get('modelResults') or {}
        shap_res = audit_state.get('shapResults') or {}

        elements = []

        # ----------------------------------------------------
        # Document Header
        # ----------------------------------------------------
        elements.append(Paragraph("Xplain AI — Algorithmic Audit & Bias Report", styles['ReportTitle']))
        now_str = datetime.datetime.now().strftime("%B %d, %Y • %I:%M %p")
        audit_id_str = str(audit_state.get('auditId', report_id))
        elements.append(Paragraph(f"Generated on {now_str} • Audit ID: {audit_id_str}", styles['ReportSubtitle']))
        elements.append(HRFlowable(width="100%", thickness=1.5, color=colors.HexColor("#CBD5E1"), spaceAfter=10))

        # ----------------------------------------------------
        # 1. Executive Summary ("What did Xplain find?")
        # ----------------------------------------------------
        elements.append(Paragraph("1. Executive Summary — What Xplain Found", styles['SectionHeader']))
        what_found_text = exec_summary_data.get('what_xplain_found', 'Xplain completed the algorithmic audit.')
        multi_pool_text = exec_summary_data.get('multiple_pools_summary')
        model_fair_text = exec_summary_data.get('model_fairness_summary')
        d_vs_m_text = exec_summary_data.get('dataset_vs_model_summary')
        grp_rem_text = exec_summary_data.get('group_removal_summary')
        disclaimer_text = exec_summary_data.get('limitations_disclaimer', (
            "These findings describe statistical patterns in the available data. "
            "They do not establish intent, causation, or legal discrimination."
        ))

        summary_paragraphs = [
            Paragraph(saxutils.escape(what_found_text), styles['ExecSummaryBody'])
        ]
        if multi_pool_text:
            summary_paragraphs.append(Paragraph(saxutils.escape(multi_pool_text), styles['ExecSummaryBody']))
        if model_fair_text:
            summary_paragraphs.append(Paragraph(saxutils.escape(model_fair_text), styles['ExecSummaryBody']))
        if d_vs_m_text:
            summary_paragraphs.append(Paragraph(saxutils.escape(d_vs_m_text), styles['ExecSummaryBody']))
        if grp_rem_text:
            summary_paragraphs.append(Paragraph(saxutils.escape(grp_rem_text), styles['ExecSummaryBody']))
        summary_paragraphs.append(Spacer(1, 4))
        summary_paragraphs.append(Paragraph(f"<i><b>Core Notice:</b> {saxutils.escape(disclaimer_text)}</i>", styles['LegalNotice']))

        exec_box = Table([[summary_paragraphs]], colWidths=[504])
        exec_box.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8FAFC")),
            ('BOX', (0,0), (-1,-1), 1, colors.HexColor("#6366F1")),
            ('TOPPADDING', (0,0), (-1,-1), 8),
            ('BOTTOMPADDING', (0,0), (-1,-1), 8),
            ('LEFTPADDING', (0,0), (-1,-1), 10),
            ('RIGHTPADDING', (0,0), (-1,-1), 10),
        ]))
        elements.append(exec_box)
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 2. Dataset Overview
        # ----------------------------------------------------
        elements.append(Paragraph("2. Dataset Overview", styles['SectionHeader']))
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
            columns_str = saxutils.escape(", ".join(str(c) for c in raw_columns_list[:10]))
            if len(raw_columns_list) > 10:
                columns_str += f" ... (+{len(raw_columns_list)-10} more)"
        else:
            columns_str = "Available"

        ds_table_data = [
            [Paragraph("Dataset File", styles['TableCellBold']), Paragraph(str(filename_display), styles['TableCellNormal'])],
            [Paragraph("Total Rows", styles['TableCellBold']), Paragraph(rows_display, styles['TableCellNormal'])],
            [Paragraph("Total Columns", styles['TableCellBold']), Paragraph(f"{cols_display} ({columns_str})", styles['TableCellNormal'])],
        ]
        t_ds = Table(ds_table_data, colWidths=[130, 374])
        t_ds.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8FAFC")),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        elements.append(t_ds)
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 3. Data Quality & Health
        # ----------------------------------------------------
        elements.append(Paragraph("3. Data Quality & Health", styles['SectionHeader']))
        if quality and isinstance(quality, dict):
            missing_pct = q_summary.get('missing_percentage', 0)
            dup_pct = q_summary.get('duplicate_percentage', 0)
            dup_rows = q_summary.get('duplicate_rows', 0)
            health_status = q_summary.get('status', 'Healthy')

            is_healthy = health_status == "Healthy" and missing_pct < 5.0
            health_badge = Paragraph("PASS — HEALTHY", styles['BadgePass']) if is_healthy else Paragraph(f"ATTENTION ({saxutils.escape(str(health_status))})", styles['BadgeWarn'])

            health_data = [
                [Paragraph("Health Status", styles['TableCellBold']), health_badge],
                [Paragraph("Missing Cells Rate", styles['TableCellBold']), Paragraph(f"{missing_pct:.2f}% ({'Complete' if missing_pct == 0 else 'Missing data present'})", styles['TableCellNormal'])],
                [Paragraph("Duplicate Rows", styles['TableCellBold']), Paragraph(f"{dup_rows} rows ({dup_pct:.2f}%)", styles['TableCellNormal'])],
            ]
            t_health = Table(health_data, colWidths=[130, 374])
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
                elements.append(Spacer(1, 3))
                issue_lines = [f"• <b>{saxutils.escape(str(i.get('column', 'Dataset')))}</b>: {saxutils.escape(str(i.get('type', '')))} ({saxutils.escape(str(i.get('message', '')))})" for i in issues[:4]]
                elements.append(Paragraph("<br/>".join(issue_lines), styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Data quality audit not available for this run.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 4. Decision Context
        # ----------------------------------------------------
        elements.append(Paragraph("4. Decision Context & Configuration", styles['SectionHeader']))
        context_str = dataset_bias_info.get('decision_context') or fairness.get('decision_context', 'Hiring / Selection')
        group_col_str = dataset_bias_info.get('group_column') or fairness.get('sensitive_column', 'N/A')
        target_col_str = fairness.get('target_column', 'N/A')
        pos_label_str = fairness.get('positive_label', 'N/A')
        sel_groups = dataset_bias_info.get('selected_groups') or []
        groups_str = saxutils.escape(" vs ".join(str(g) for g in sel_groups)) if sel_groups else "Configured comparison groups"

        dba_obj = fairness.get('dataset_bias_audit', {})
        factors = dba_obj.get('control_factors') or dba_obj.get('comparison_factors') or []
        factors_str = saxutils.escape(", ".join(str(f) for f in factors)) if factors else "None selected"

        ctx_data = [
            [Paragraph("Decision Context", styles['TableCellBold']), Paragraph(saxutils.escape(str(context_str)), styles['TableCellNormal'])],
            [Paragraph("Target Outcome", styles['TableCellBold']), Paragraph(f"{saxutils.escape(str(target_col_str))} = {saxutils.escape(str(pos_label_str))}", styles['TableCellNormal'])],
            [Paragraph("Group Evaluated", styles['TableCellBold']), Paragraph(f"{saxutils.escape(str(group_col_str))} ({groups_str})", styles['TableCellNormal'])],
            [Paragraph("Comparison Factors", styles['TableCellBold']), Paragraph(factors_str, styles['TableCellNormal'])],
        ]
        t_ctx = Table(ctx_data, colWidths=[130, 374])
        t_ctx.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8FAFC")),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        elements.append(t_ctx)
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 5. Dataset Bias Audit (Historical Data)
        # ----------------------------------------------------
        elements.append(Paragraph("5. Dataset Bias Audit (Historical Data)", styles['SectionHeader']))
        elements.append(Paragraph(
            "<i>Evaluated on the full historical dataset without predictive models. Evaluates whether historical selection rates differed among comparable candidates.</i>",
            styles['BodyTextCustom']
        ))

        if dataset_bias_info.get('available') and dataset_bias_info.get('pools'):
            dba_table_data = [[
                Paragraph("Decision Pool", styles['TableCellBold']),
                Paragraph("Compared Groups", styles['TableCellBold']),
                Paragraph("Historical Selection Rates", styles['TableCellBold']),
                Paragraph("Comparable Coverage", styles['TableCellBold']),
                Paragraph("Canonical Verdict", styles['TableCellBold'])
            ]]

            for p in dataset_bias_info.get('pools', []):
                p_name = str(p.get('pool_definition', 'Overall'))
                groups = p.get('groups') or ['Group A', 'Group B']
                g_str = f"{groups[0]} vs {groups[1]}" if len(groups) >= 2 else "Groups"
                rates = p.get('selection_rates') or {}
                if len(groups) >= 2:
                    r0 = rates.get(groups[0], rates.get(str(groups[0])))
                    r1 = rates.get(groups[1], rates.get(str(groups[1])))
                    r0_str = f"{r0:.1f}%" if isinstance(r0, (int, float)) else "N/A"
                    r1_str = f"{r1:.1f}%" if isinstance(r1, (int, float)) else "N/A"
                    rates_str = f"{groups[0]}: {r0_str}<br/>{groups[1]}: {r1_str}"
                else:
                    rates_str = "N/A"

                cov = p.get('coverage_pct')
                cov_str = f"{cov:.1f}%" if isinstance(cov, (int, float)) else "N/A"
                verdict_str = p.get('canonical_verdict', 'Not enough evidence')
                if isinstance(verdict_str, dict):
                    verdict_str = verdict_str.get('canonical_verdict') or verdict_str.get('badge') or verdict_str.get('key') or 'Not enough evidence'
                verdict_str = str(verdict_str or 'Not enough evidence')

                v_lower = verdict_str.lower()
                if "potential" in v_lower:
                    v_cell = Paragraph(saxutils.escape(verdict_str), styles['BadgeWarn'])
                elif "no clear" in v_lower or "explained" in v_lower:
                    v_cell = Paragraph(saxutils.escape(verdict_str), styles['BadgePass'])
                else:
                    v_cell = Paragraph(saxutils.escape(verdict_str), styles['TableCellBold'])

                dba_table_data.append([
                    Paragraph(saxutils.escape(p_name), styles['TableCellNormal']),
                    Paragraph(saxutils.escape(g_str), styles['TableCellNormal']),
                    Paragraph(rates_str, styles['TableCellNormal']),
                    Paragraph(cov_str, styles['TableCellNormal']),
                    v_cell
                ])

            t_dba = Table(dba_table_data, colWidths=[100, 100, 114, 75, 115])
            t_dba.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#E2E8F0")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LEFTPADDING', (0,0), (-1,-1), 6),
                ('RIGHTPADDING', (0,0), (-1,-1), 6),
            ]))
            elements.append(t_dba)
            elements.append(Spacer(1, 4))

            # Narrative interpretation per pool
            for p in dataset_bias_info.get('pools', []):
                p_name = saxutils.escape(str(p.get('pool_definition', 'Overall')))
                meaning = saxutils.escape(str(p.get('what_this_means', '')))
                elements.append(Paragraph(f"• <b>{p_name} — What does this mean?</b> {meaning}", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("Dataset bias audit has not been completed.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 6. Model Performance Evaluation
        # ----------------------------------------------------
        elements.append(Paragraph("6. Model Performance Evaluation", styles['SectionHeader']))
        if has_model:
            md_data = model_state.get('data') or {}
            m_arch = md_data.get('model_type', 'Logistic Regression')
            m_name = md_data.get('model_name', 'Xplain Baseline Model')
            tr_rows = md_data.get('training_rows', 'N/A')
            te_rows = md_data.get('test_rows', 'N/A')

            m_info = [
                [Paragraph("Model Architecture", styles['TableCellBold']), Paragraph(saxutils.escape(str(m_arch)), styles['TableCellNormal'])],
                [Paragraph("Model Identifier", styles['TableCellBold']), Paragraph(saxutils.escape(str(m_name)), styles['TableCellNormal'])],
                [Paragraph("Dataset Splits", styles['TableCellBold']), Paragraph(f"Train set: {tr_rows} records | Held-out test set: {te_rows} records", styles['TableCellNormal'])],
            ]
            t_minfo = Table(m_info, colWidths=[130, 374])
            t_minfo.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#FFFFFF")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#E2E8F0")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LEFTPADDING', (0,0), (-1,-1), 8),
                ('RIGHTPADDING', (0,0), (-1,-1), 8),
            ]))
            elements.append(t_minfo)
            elements.append(Spacer(1, 5))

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
                    Paragraph(fmt_m(metrics.get('accuracy', metrics.get('Accuracy'))), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('precision', metrics.get('Precision'))), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('recall', metrics.get('Recall'))), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('f1', metrics.get('F1 Score'))), styles['TableCellNormal']),
                    Paragraph(fmt_m(metrics.get('roc_auc', metrics.get('ROC-AUC'))), styles['TableCellNormal']),
                ])
                t_metrics = Table(m_table, colWidths=[100, 100, 100, 104, 100])
                t_metrics.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#F1F5F9")),
                    ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                    ('TOPPADDING', (0,0), (-1,-1), 4),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
                ]))
                elements.append(t_metrics)
        else:
            elements.append(Paragraph("Baseline predictive model was not trained. Historical dataset review was conducted independently.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 7. Model Fairness (Held-Out Test Set)
        # ----------------------------------------------------
        elements.append(Paragraph("7. Model Fairness Evaluation (Held-Out Test Set)", styles['SectionHeader']))
        elements.append(Paragraph(
            "<i>Xplain evaluated the model using candidates from the held-out test set. Fairness is evaluated independently per decision pool.</i>",
            styles['BodyTextCustom']
        ))

        if model_fairness_info.get('available') and model_fairness_info.get('pools'):
            mf_table_data = [[
                Paragraph("Decision Pool", styles['TableCellBold']),
                Paragraph("Compared Groups", styles['TableCellBold']),
                Paragraph("Test Sample Sizes", styles['TableCellBold']),
                Paragraph("Model Selection Rates", styles['TableCellBold']),
                Paragraph("Model Gap", styles['TableCellBold']),
                Paragraph("Status", styles['TableCellBold'])
            ]]

            for p in model_fairness_info.get('pools', []):
                p_name = str(p.get('pool_definition', 'Overall'))
                groups = p.get('groups') or ['Group A', 'Group B']
                g_str = f"{groups[0]} vs {groups[1]}" if len(groups) >= 2 else "Groups"
                status = p.get('status', 'sufficient_test_data')
                counts = p.get('sample_sizes') or {}
                rates = p.get('positive_rates') or {}
                gap = p.get('model_gap')

                if len(groups) >= 2:
                    c0 = counts.get(groups[0], 'N/A')
                    c1 = counts.get(groups[1], 'N/A')
                    samples_str = f"{groups[0]}: {c0}<br/>{groups[1]}: {c1}"

                    r0 = rates.get(groups[0])
                    r1 = rates.get(groups[1])
                    r0_str = f"{r0:.1f}%" if isinstance(r0, (int, float)) else "N/A"
                    r1_str = f"{r1:.1f}%" if isinstance(r1, (int, float)) else "N/A"
                    rates_str = f"{groups[0]}: {r0_str}<br/>{groups[1]}: {r1_str}"
                else:
                    samples_str = "N/A"
                    rates_str = "N/A"

                gap_str = f"{gap:+.1f} pp" if isinstance(gap, (int, float)) else "N/A"

                if status == "insufficient_test_data":
                    st_cell = Paragraph("Not enough test data", styles['BadgeWarn'])
                    rates_str = "Insufficient test data"
                    gap_str = "N/A"
                else:
                    st_cell = Paragraph("Sufficient test data", styles['BadgePass'])

                mf_table_data.append([
                    Paragraph(saxutils.escape(p_name), styles['TableCellNormal']),
                    Paragraph(saxutils.escape(g_str), styles['TableCellNormal']),
                    Paragraph(samples_str, styles['TableCellNormal']),
                    Paragraph(rates_str, styles['TableCellNormal']),
                    Paragraph(gap_str, styles['TableCellNormal']),
                    st_cell
                ])

            t_mf = Table(mf_table_data, colWidths=[94, 85, 85, 95, 65, 80])
            t_mf.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#E2E8F0")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LEFTPADDING', (0,0), (-1,-1), 5),
                ('RIGHTPADDING', (0,0), (-1,-1), 5),
            ]))
            elements.append(t_mf)
            elements.append(Spacer(1, 4))

            # Narrative interpretation per pool
            for p in model_fairness_info.get('pools', []):
                p_name = saxutils.escape(str(p.get('pool_definition', 'Overall')))
                if p.get('status') == 'insufficient_test_data':
                    elements.append(Paragraph(
                        f"• <b>{p_name}:</b> Xplain did not have enough held-out test data to reliably compare these groups.",
                        styles['BodyTextCustom']
                    ))
                else:
                    gap_val = p.get('model_gap')
                    gap_disp = f"{gap_val:+.1f} pp" if isinstance(gap_val, (int, float)) else "N/A"
                    groups = p.get('groups', ['A', 'B'])
                    g0 = groups[0] if len(groups) > 0 else 'Group A'
                    g1 = groups[1] if len(groups) > 1 else 'Group B'
                    elements.append(Paragraph(
                        f"• <b>{p_name} — What does this mean?</b> The model produced different selection rates for {saxutils.escape(str(g0))} and {saxutils.escape(str(g1))} in this pool (observed gap: {gap_disp}). This is an observed model difference on the held-out test set, not proof that the model is discriminatory.",
                        styles['BodyTextCustom']
                    ))
        else:
            if not has_model:
                elements.append(Paragraph("Model fairness is not available until a model is trained.", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("Model fairness metrics have not been generated for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 8. Historical Data vs Model Comparison
        # ----------------------------------------------------
        elements.append(Paragraph("8. Historical Data vs Model Comparison", styles['SectionHeader']))
        elements.append(Paragraph(
            "<i>Comparison formula: Difference = Model Gap − Historical Dataset Gap. Evaluates whether model predictions showed a higher or lower observed gap than the historical dataset.</i>",
            styles['BodyTextCustom']
        ))

        if dataset_vs_model_info.get('available') and dataset_vs_model_info.get('comparisons'):
            dvm_table_data = [[
                Paragraph("Decision Pool", styles['TableCellBold']),
                Paragraph("Historical Dataset Gap", styles['TableCellBold']),
                Paragraph("Model Gap (Held-Out)", styles['TableCellBold']),
                Paragraph("Difference (Model − Dataset)", styles['TableCellBold'])
            ]]

            for comp in dataset_vs_model_info.get('comparisons', []):
                p_name = str(comp.get('pool', 'Overall'))
                hist_gap = comp.get('historical_gap')
                mod_gap = comp.get('model_gap')
                diff = comp.get('difference')

                hist_str = f"{hist_gap:+.1f} pp" if hist_gap is not None else "N/A"
                mod_str = f"{mod_gap:+.1f} pp" if mod_gap is not None else "N/A"
                diff_str = f"{diff:+.1f} pp" if diff is not None else "N/A"

                dvm_table_data.append([
                    Paragraph(saxutils.escape(p_name), styles['TableCellNormal']),
                    Paragraph(hist_str, styles['TableCellNormal']),
                    Paragraph(mod_str, styles['TableCellNormal']),
                    Paragraph(diff_str, styles['TableCellBold'])
                ])

            t_dvm = Table(dvm_table_data, colWidths=[130, 120, 120, 134])
            t_dvm.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#E2E8F0")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LEFTPADDING', (0,0), (-1,-1), 6),
                ('RIGHTPADDING', (0,0), (-1,-1), 6),
            ]))
            elements.append(t_dvm)
            elements.append(Spacer(1, 4))

            for comp in dataset_vs_model_info.get('comparisons', []):
                p_name = saxutils.escape(str(comp.get('pool', 'Overall')))
                interp = saxutils.escape(str(comp.get('interpretation', '')))
                elements.append(Paragraph(f"• <b>{p_name}:</b> {interp}", styles['BodyTextCustom']))
        else:
            if not has_model:
                elements.append(Paragraph("The historical dataset vs model comparison is not available because a model has not been trained.", styles['BodyTextCustom']))
            elif not dataset_bias_info.get('available'):
                elements.append(Paragraph("The historical dataset comparison is not available because the Dataset Bias Audit has not been completed.", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("Dataset vs model comparison is not available for this run.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 9. Group Removal Experiment
        # ----------------------------------------------------
        elements.append(Paragraph("9. Group Removal Experiment", styles['SectionHeader']))
        if group_removal_info.get('available') and group_removal_info.get('applicable'):
            sel_grp = saxutils.escape(str(group_removal_info.get('selected_group', 'Selected Group')))
            desc = saxutils.escape(str(group_removal_info.get('group_description', 'feature')))
            interp = saxutils.escape(str(group_removal_info.get('interpretation', '')))

            b_acc = group_removal_info.get('baseline_accuracy')
            r_acc = group_removal_info.get('removed_accuracy')
            b_gap = group_removal_info.get('baseline_gap')
            r_gap = group_removal_info.get('removed_gap')
            diff = group_removal_info.get('difference')

            b_acc_str = f"{(b_acc*100):.1f}%" if b_acc is not None else "N/A"
            r_acc_str = f"{(r_acc*100):.1f}%" if r_acc is not None else "N/A"
            b_gap_str = f"{b_gap:+.1f} pp" if b_gap is not None else "N/A"
            r_gap_str = f"{r_gap:+.1f} pp" if r_gap is not None else "N/A"
            diff_str = f"{diff:+.1f} pp" if diff is not None else "N/A"

            gr_data = [
                [Paragraph("Selected Group / Feature", styles['TableCellBold']), Paragraph(f"{sel_grp} ({desc})", styles['TableCellNormal'])],
                [Paragraph("Model A (With Group)", styles['TableCellBold']), Paragraph(f"Accuracy: {b_acc_str} | Model Gap: {b_gap_str}", styles['TableCellNormal'])],
                [Paragraph("Model B (Without Group)", styles['TableCellBold']), Paragraph(f"Accuracy: {r_acc_str} | Model Gap: {r_gap_str}", styles['TableCellNormal'])],
                [Paragraph("Fairness Gap Difference", styles['TableCellBold']), Paragraph(diff_str, styles['TableCellBold'])],
            ]
            t_gr = Table(gr_data, colWidths=[150, 354])
            t_gr.setStyle(TableStyle([
                ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8FAFC")),
                ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
                ('TOPPADDING', (0,0), (-1,-1), 4),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LEFTPADDING', (0,0), (-1,-1), 8),
                ('RIGHTPADDING', (0,0), (-1,-1), 8),
            ]))
            elements.append(t_gr)
            elements.append(Spacer(1, 4))
            elements.append(Paragraph(f"<b>Interpretation:</b> {interp}", styles['BodyTextCustom']))
        else:
            if group_removal_info.get('available') and not group_removal_info.get('applicable'):
                reason = saxutils.escape(str(group_removal_info.get('reason') or "The selected group was not used as a model input, so a group-removal comparison was not applicable."))
                elements.append(Paragraph(f"Group removal experiment was not applicable: {reason}", styles['BodyTextCustom']))
            else:
                elements.append(Paragraph("Group removal experiment has not been executed.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 10. Explainability (SHAP / LIME)
        # ----------------------------------------------------
        elements.append(Paragraph("10. Explainability & Decision Drivers (SHAP / LIME)", styles['SectionHeader']))
        elements.append(Paragraph(
            "<i>SHAP shows which features contributed most to individual or overall model predictions. LIME explains individual predictions locally. SHAP/LIME explain model behavior but do not prove fairness or discrimination.</i>",
            styles['BodyTextCustom']
        ))

        if shap_res and (shap_res.get('available') or shap_res.get('global_importance')):
            global_imp = shap_res.get('global_importance', [])
            if global_imp:
                chart_shap = cls._create_shap_chart(global_imp)
                if chart_shap:
                    elements.append(Image(chart_shap, width=420, height=140))
                    elements.append(Spacer(1, 5))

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
            elements.append(Paragraph("Explainability metrics have not been generated for this audit.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 11. Key Insights & Actionable Recommendations
        # ----------------------------------------------------
        elements.append(Paragraph("11. Key Insights & Governance Recommendations", styles['SectionHeader']))
        raw_insights = synthesized_insights.get('insights', [])
        if raw_insights:
            for ins in raw_insights[:4]:
                cat = saxutils.escape(str(ins.get('category', 'Audit')))
                title = saxutils.escape(str(ins.get('title', 'Recommendation')))
                desc = saxutils.escape(str(ins.get('description', '')))
                rec = saxutils.escape(str(ins.get('recommendation', '')))
                elements.append(Paragraph(f"• <b>[{cat}] {title}:</b> {desc}", styles['BodyTextCustom']))
                if rec:
                    elements.append(Paragraph(f"&nbsp;&nbsp;&nbsp;&nbsp;<i>Action: {rec}</i>", styles['BodyTextCustom']))
        else:
            elements.append(Paragraph("• Review historical selection decisions for candidates in under-represented groups with similar qualifications.", styles['BodyTextCustom']))
            elements.append(Paragraph("• Verify that top decision factors represent legitimate, job-relevant criteria.", styles['BodyTextCustom']))
            elements.append(Paragraph("• Maintain human oversight on automated predictions before decisions are finalized.", styles['BodyTextCustom']))
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 12. Audit Limitations & Safety Disclaimer
        # ----------------------------------------------------
        elements.append(Paragraph("12. Audit Limitations & Safety Notice", styles['SectionHeader']))
        if isinstance(limitations_info, dict):
            limit_items = limitations_info.get('items', [])
            legal_notice = limitations_info.get('legal_disclaimer')
        elif isinstance(limitations_info, list):
            limit_items = [str(x) for x in limitations_info if not str(x).startswith("Xplain identifies statistical patterns")]
            legal_notice = "Xplain identifies statistical patterns and potential disparities. It does not establish intent, causation, or legal discrimination."
        else:
            limit_items = []
            legal_notice = None

        if not limit_items:
            limit_items = [
                "Results depend on the quality and completeness of the uploaded dataset.",
                "Small groups or small held-out test slices may not provide enough evidence.",
                "Statistical differences do not establish causation or intent.",
                "Historical selection differences may have explanations not captured by the available comparison factors.",
                "Model fairness is evaluated on the held-out test set.",
                "SHAP/LIME explain model behavior but do not prove fairness or discrimination.",
                "Multiple pools were tested separately; isolated findings should be reviewed carefully."
            ]

        for item in limit_items:
            elements.append(Paragraph(f"• {saxutils.escape(str(item))}", styles['BodyTextCustom']))

        if not legal_notice:
            legal_notice = (
                "Xplain identifies statistical patterns and potential disparities. "
                "It does not establish intent, causation, or legal discrimination."
            )
        elements.append(Spacer(1, 4))
        legal_box = Table([[Paragraph(f"<b>FINAL LEGAL & SAFETY STATEMENT:</b><br/>{saxutils.escape(legal_notice)}", styles['LegalNotice'])]], colWidths=[504])
        legal_box.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#FEF2F2")),
            ('BOX', (0,0), (-1,-1), 0.75, colors.HexColor("#FCA5A5")),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        elements.append(legal_box)
        elements.append(Spacer(1, 10))

        # ----------------------------------------------------
        # 13. Technical Evidence / Diagnostics Catalog
        # ----------------------------------------------------
        elements.append(Paragraph("13. Technical Evidence & Diagnostic Log", styles['SectionHeader']))
        elements.append(Paragraph(
            "<i>Technical evidence, metric outputs, and automated pipeline diagnostic logs.</i>",
            styles['BodyTextCustom']
        ))

        counts_data = synthesized_insights.get('counts', {})
        t_counts = [
            [Paragraph("Total Diagnostics", styles['TableCellBold']), Paragraph(str(counts_data.get('total', len(raw_insights))), styles['TableCellNormal'])],
            [Paragraph("High Severity", styles['TableCellBold']), Paragraph(str(counts_data.get('high', 0)), styles['TableCellNormal'])],
            [Paragraph("Review Required", styles['TableCellBold']), Paragraph(str(counts_data.get('review', 0)), styles['TableCellNormal'])],
            [Paragraph("Informational", styles['TableCellBold']), Paragraph(str(counts_data.get('info', 0)), styles['TableCellNormal'])],
        ]
        t_diag_summary = Table(t_counts, colWidths=[130, 374])
        t_diag_summary.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#F8FAFC")),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#CBD5E1")),
            ('TOPPADDING', (0,0), (-1,-1), 3.5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 3.5),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        elements.append(t_diag_summary)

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
