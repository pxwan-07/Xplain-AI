import os
import uuid
import datetime
import io
import re
import xml.sax.saxutils as saxutils
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image, HRFlowable, KeepTogether
)
from reportlab.pdfgen import canvas
from config import Config

class NumberedCanvas(canvas.Canvas):
    """
    Two-pass canvas to dynamically compute and stamp total page count,
    running headers, and running footers on every page.
    """
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 7.5)
        self.setFillColor(colors.HexColor("#64748B"))

        # Running header on pages 2+
        if self._pageNumber > 1:
            self.drawString(54, 841.89 - 36, "XPLAIN AI — TEXT BIAS & TOXICITY AUDIT REPORT")
            self.setStrokeColor(colors.HexColor("#E2E8F0"))
            self.setLineWidth(0.5)
            self.line(54, 841.89 - 42, 595.27 - 54, 841.89 - 42)

        # Running footer on all pages
        footer_text = "CONFIDENTIAL / AI-ASSISTED AUDIT — REQUIRES HUMAN INTERPRETATION"
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawString(54, 30, footer_text)
        self.drawRightString(595.27 - 54, 30, page_str)
        self.setStrokeColor(colors.HexColor("#E2E8F0"))
        self.setLineWidth(0.5)
        self.line(54, 40, 595.27 - 54, 40)
        self.restoreState()


class TextAuditReportService:
    PAGE_WIDTH = 595.27
    PAGE_HEIGHT = 841.89
    MARGIN = 54
    USABLE_WIDTH = PAGE_WIDTH - (2 * MARGIN) # 487.27 points

    @classmethod
    def _create_category_chart(cls, category_chart_data):
        """Generates a horizontal bar chart buffer of findings by category."""
        if not category_chart_data or not isinstance(category_chart_data, list):
            return None

        # Filter out 0 count items if any
        items = [item for item in category_chart_data if item.get('count', 0) > 0]
        if not items:
            return None

        try:
            # Sort ascending so largest bar is at top of horizontal chart
            items_sorted = sorted(items, key=lambda x: x.get('count', 0))
            labels = [str(x.get('category', ''))[:30] for x in items_sorted]
            counts = [int(x.get('count', 0)) for x in items_sorted]

            chart_height = max(1.8, min(4.0, len(items_sorted) * 0.32 + 0.8))
            fig, ax = plt.subplots(figsize=(6.2, chart_height), dpi=160)
            fig.patch.set_facecolor('#FFFFFF')
            ax.set_facecolor('#F8FAFC')

            bar_color = '#6366F1'
            bars = ax.barh(labels, counts, color=bar_color, height=0.55, edgecolor='#4F46E5', linewidth=0.6)

            ax.set_xlabel('Distinct Findings Count', fontsize=8, color='#475569', fontweight='bold')
            ax.set_title('Finding Counts by Category', fontsize=9.5, color='#0F172A', fontweight='bold', pad=8)
            max_c = max(counts) if counts else 5
            ax.set_xlim(0, max_c + max(1, int(max_c * 0.2)))
            ax.grid(axis='x', linestyle='--', alpha=0.5, color='#E2E8F0')
            ax.tick_params(axis='y', labelsize=8, colors='#1E293B')
            ax.tick_params(axis='x', labelsize=7.5, colors='#64748B')
            for spine in ax.spines.values():
                spine.set_color('#E2E8F0')

            for bar in bars:
                w = bar.get_width()
                ax.annotate(f'{w}',
                            xy=(w, bar.get_y() + bar.get_height() / 2),
                            xytext=(5, 0),
                            textcoords="offset points",
                            ha='left', va='center', fontsize=7.5, fontweight='bold', color='#1E293B')

            plt.tight_layout()
            buf = io.BytesIO()
            plt.savefig(buf, format='png', dpi=160, bbox_inches='tight')
            buf.seek(0)
            plt.close(fig)
            return buf
        except Exception:
            return None

    @classmethod
    def _create_classification_chart(cls, classification_counts):
        """Generates a bar chart buffer of explicit vs implicit vs ambiguous findings."""
        if not classification_counts or not isinstance(classification_counts, dict):
            return None

        labels = ['Explicit', 'Implicit', 'Ambiguous', 'N/A']
        keys = ['explicit', 'implicit', 'ambiguous', 'not_applicable']
        counts = [classification_counts.get(k, 0) for k in keys]

        if sum(counts) == 0:
            return None

        try:
            fig, ax = plt.subplots(figsize=(3.0, 2.0), dpi=160)
            fig.patch.set_facecolor('#FFFFFF')
            ax.set_facecolor('#F8FAFC')

            colors_list = ['#EF4444', '#F59E0B', '#64748B', '#94A3B8']
            bars = ax.bar(labels, counts, color=colors_list, width=0.5, edgecolor='#CBD5E1', linewidth=0.6)

            ax.set_ylabel('Findings', fontsize=7.5, color='#475569', fontweight='bold')
            ax.set_title('Framing Classification', fontsize=8.5, color='#0F172A', fontweight='bold', pad=6)
            max_c = max(counts) if counts else 4
            ax.set_ylim(0, max_c + max(1, int(max_c * 0.25)))
            ax.grid(axis='y', linestyle='--', alpha=0.5, color='#E2E8F0')
            ax.tick_params(axis='x', labelsize=7.5, colors='#1E293B')
            ax.tick_params(axis='y', labelsize=7, colors='#64748B')
            for spine in ax.spines.values():
                spine.set_color('#E2E8F0')

            for bar in bars:
                h = bar.get_height()
                if h > 0:
                    ax.annotate(f'{h}',
                                xy=(bar.get_x() + bar.get_width() / 2, h),
                                xytext=(0, 2),
                                textcoords="offset points",
                                ha='center', va='bottom', fontsize=7, fontweight='bold', color='#1E293B')

            plt.tight_layout()
            buf = io.BytesIO()
            plt.savefig(buf, format='png', dpi=160, bbox_inches='tight')
            buf.seek(0)
            plt.close(fig)
            return buf
        except Exception:
            return None

    @classmethod
    def _create_dimension_chart(cls, dimension_counts):
        """Generates a bar chart buffer comparing bias, toxicity, and overlapping concerns."""
        if not dimension_counts or not isinstance(dimension_counts, dict):
            return None

        bias_val = dimension_counts.get('bias', 0) + dimension_counts.get('both', 0)
        tox_val = dimension_counts.get('toxicity', 0) + dimension_counts.get('both', 0)
        overlap_val = dimension_counts.get('both', 0)

        if bias_val == 0 and tox_val == 0 and overlap_val == 0:
            return None

        labels = ['Bias', 'Toxicity', 'Both']
        counts = [bias_val, tox_val, overlap_val]

        try:
            fig, ax = plt.subplots(figsize=(3.0, 2.0), dpi=160)
            fig.patch.set_facecolor('#FFFFFF')
            ax.set_facecolor('#F8FAFC')

            colors_list = ['#6366F1', '#E11D48', '#9333EA']
            bars = ax.bar(labels, counts, color=colors_list, width=0.5, edgecolor='#CBD5E1', linewidth=0.6)

            ax.set_ylabel('Findings', fontsize=7.5, color='#475569', fontweight='bold')
            ax.set_title('Analytical Dimensions', fontsize=8.5, color='#0F172A', fontweight='bold', pad=6)
            max_c = max(counts) if counts else 4
            ax.set_ylim(0, max_c + max(1, int(max_c * 0.25)))
            ax.grid(axis='y', linestyle='--', alpha=0.5, color='#E2E8F0')
            ax.tick_params(axis='x', labelsize=7.5, colors='#1E293B')
            ax.tick_params(axis='y', labelsize=7, colors='#64748B')
            for spine in ax.spines.values():
                spine.set_color('#E2E8F0')

            for bar in bars:
                h = bar.get_height()
                if h > 0:
                    ax.annotate(f'{h}',
                                xy=(bar.get_x() + bar.get_width() / 2, h),
                                xytext=(0, 2),
                                textcoords="offset points",
                                ha='center', va='bottom', fontsize=7, fontweight='bold', color='#1E293B')

            plt.tight_layout()
            buf = io.BytesIO()
            plt.savefig(buf, format='png', dpi=160, bbox_inches='tight')
            buf.seek(0)
            plt.close(fig)
            return buf
        except Exception:
            return None

    @classmethod
    def generate_report(cls, payload):
        """
        Builds the complete Text Bias & Toxicity Audit PDF and structured report metadata.
        """
        if not payload or not isinstance(payload, dict):
            return None, "No report payload provided.", 400

        analysis_data = payload.get('analysis_data')
        if not analysis_data or not isinstance(analysis_data, dict):
            return None, "Missing required Phase T3 analysis data to generate report.", 400

        prepared_data = payload.get('prepared_data') or {}
        summary_data = payload.get('summary_data')
        audit_title = str(payload.get('title') or '').strip() or "Text Bias & Toxicity Audit"

        now = datetime.datetime.now(datetime.timezone.utc)
        report_id = str(uuid.uuid4())
        date_str = now.strftime("%Y-%m-%d")
        timestamp_str = now.strftime("%B %d, %Y at %H:%M UTC")
        filename = f"text_audit_report_{report_id}.pdf"
        download_filename = f"xplain-text-bias-audit-{date_str}.pdf"

        reports_dir = os.path.abspath(Config.REPORTS_FOLDER)
        os.makedirs(reports_dir, exist_ok=True)
        filepath = os.path.join(reports_dir, filename)

        # Initialize Document
        doc = SimpleDocTemplate(
            filepath,
            pagesize=A4,
            leftMargin=cls.MARGIN,
            rightMargin=cls.MARGIN,
            topMargin=cls.MARGIN,
            bottomMargin=48
        )

        styles = getSampleStyleSheet()
        styles.add(ParagraphStyle(
            name='ReportMainTitle',
            fontName='Helvetica-Bold',
            fontSize=20,
            leading=24,
            textColor=colors.HexColor('#0F172A'),
            spaceAfter=3
        ))
        styles.add(ParagraphStyle(
            name='ReportSubtitle',
            fontName='Helvetica-Bold',
            fontSize=11,
            leading=15,
            textColor=colors.HexColor('#4F46E5'),
            spaceAfter=14
        ))
        styles.add(ParagraphStyle(
            name='SectionHeading',
            fontName='Helvetica-Bold',
            fontSize=12,
            leading=16,
            textColor=colors.HexColor('#0F172A'),
            spaceBefore=12,
            spaceAfter=6
        ))
        styles.add(ParagraphStyle(
            name='SubSectionHeading',
            fontName='Helvetica-Bold',
            fontSize=9.5,
            leading=13,
            textColor=colors.HexColor('#1E293B'),
            spaceBefore=6,
            spaceAfter=4
        ))
        styles.add(ParagraphStyle(
            name='Body',
            fontName='Helvetica',
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor('#334155'),
            spaceAfter=4
        ))
        styles.add(ParagraphStyle(
            name='QuoteText',
            fontName='Helvetica-Oblique',
            fontSize=8.5,
            leading=12.5,
            textColor=colors.HexColor('#0F172A')
        ))
        styles.add(ParagraphStyle(
            name='RewriteText',
            fontName='Helvetica',
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor('#065F46')
        ))
        styles.add(ParagraphStyle(
            name='MetaLabel',
            fontName='Helvetica-Bold',
            fontSize=7.5,
            leading=10,
            textColor=colors.HexColor('#64748B')
        ))
        styles.add(ParagraphStyle(
            name='MetaVal',
            fontName='Helvetica',
            fontSize=7.5,
            leading=10,
            textColor=colors.HexColor('#0F172A')
        ))
        styles.add(ParagraphStyle(
            name='DisclaimerText',
            fontName='Helvetica',
            fontSize=7.5,
            leading=11,
            textColor=colors.HexColor('#64748B')
        ))

        elements = []

        # =========================================================================
        # SECTION A: COVER AND AUDIT METADATA
        # =========================================================================
        elements.append(Paragraph("XPLAIN AI — AUDIT REPORT", styles['ReportSubtitle']))
        elements.append(Paragraph(saxutils.escape(audit_title), styles['ReportMainTitle']))
        elements.append(Spacer(1, 4))

        meta_rows = [
            [
                Paragraph("<b>Report Generated:</b>", styles['MetaLabel']),
                Paragraph(saxutils.escape(timestamp_str), styles['MetaVal']),
                Paragraph("<b>Audit Status:</b>", styles['MetaLabel']),
                Paragraph("Completed (AI-assisted)", styles['MetaVal'])
            ],
            [
                Paragraph("<b>Source Document:</b>", styles['MetaLabel']),
                Paragraph(saxutils.escape(prepared_data.get('filename') or 'Direct Pasted Text'), styles['MetaVal']),
                Paragraph("<b>Input Type:</b>", styles['MetaLabel']),
                Paragraph(saxutils.escape(str(prepared_data.get('input_type') or 'Text Input').capitalize()), styles['MetaVal'])
            ],
            [
                Paragraph("<b>Analyzed Length:</b>", styles['MetaLabel']),
                Paragraph(f"{prepared_data.get('character_count', analysis_data.get('metadata', {}).get('character_count', 0)):,} characters", styles['MetaVal']),
                Paragraph("<b>Analysis Model:</b>", styles['MetaLabel']),
                Paragraph(saxutils.escape(f"{analysis_data.get('metadata', {}).get('model_used', 'llama3.2')} ({analysis_data.get('metadata', {}).get('provider', 'Local Ollama')})"), styles['MetaVal'])
            ]
        ]
        meta_table = Table(meta_rows, colWidths=[105, 138, 95, 149])
        meta_table.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0')),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ('LEFTPADDING', (0,0), (-1,-1), 6),
            ('RIGHTPADDING', (0,0), (-1,-1), 6),
        ]))
        elements.append(meta_table)
        elements.append(Spacer(1, 10))

        # =========================================================================
        # SECTION B: EXECUTIVE SUMMARY
        # =========================================================================
        elements.append(Paragraph("1. Executive Summary", styles['SectionHeading']))

        assessment = analysis_data.get('assessment', 'No clear concerns identified in the analyzed text')
        explanation = analysis_data.get('assessment_explanation', 'No clear potential bias or harmful language concerns identified.')

        if assessment == "Potential concerns identified":
            badge_bg = colors.HexColor("#FEF3C7")
            badge_text_color = colors.HexColor("#B45309")
            badge_border = colors.HexColor("#F59E0B")
        elif assessment == "No clear concerns identified in the analyzed text":
            badge_bg = colors.HexColor("#D1FAE5")
            badge_text_color = colors.HexColor("#065F46")
            badge_border = colors.HexColor("#10B981")
        else:
            badge_bg = colors.HexColor("#EEF2FF")
            badge_text_color = colors.HexColor("#3730A3")
            badge_border = colors.HexColor("#6366F1")

        assessment_card = [
            [
                Paragraph(f"<b>OVERALL ANALYTICAL ASSESSMENT:</b> <font color='{badge_text_color.hexval()}'>{saxutils.escape(assessment.upper())}</font>", styles['SubSectionHeading'])
            ],
            [
                Paragraph(saxutils.escape(explanation), styles['Body'])
            ],
            [
                Paragraph("<b>Auditing Scope & Boundary:</b> AI identifies and explains potential language concerns. It does not establish author intent, prove legal discrimination, or make consequential decisions. A clean result means no clear concerns were identified in the submitted text, not that the text is guaranteed bias-free.", styles['DisclaimerText'])
            ]
        ]
        t_assessment = Table(assessment_card, colWidths=[cls.USABLE_WIDTH])
        t_assessment.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), badge_bg),
            ('BOX', (0,0), (-1,-1), 1, badge_border),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ('LEFTPADDING', (0,0), (-1,-1), 10),
            ('RIGHTPADDING', (0,0), (-1,-1), 10),
            ('LINEBELOW', (0,0), (0,0), 0.5, colors.HexColor('#CBD5E1')),
            ('LINEBELOW', (0,1), (0,1), 0.5, colors.HexColor('#CBD5E1')),
        ]))
        elements.append(t_assessment)
        elements.append(Spacer(1, 8))

        # Metrics Summary Row Table
        total_f = analysis_data.get('total_findings', 0)
        dim_counts = analysis_data.get('dimension_counts', {})
        cls_counts = analysis_data.get('classification_counts', {})
        bias_f = dim_counts.get('bias', 0) + dim_counts.get('both', 0)
        tox_f = dim_counts.get('toxicity', 0) + dim_counts.get('both', 0)
        explicit_f = cls_counts.get('explicit', 0)
        implicit_f = cls_counts.get('implicit', 0)
        ambig_f = cls_counts.get('ambiguous', 0)

        metrics_data = [
            [
                Paragraph("<b>Total Findings</b>", styles['MetaLabel']),
                Paragraph("<b>Bias Concerns</b>", styles['MetaLabel']),
                Paragraph("<b>Toxicity Concerns</b>", styles['MetaLabel']),
                Paragraph("<b>Explicit</b>", styles['MetaLabel']),
                Paragraph("<b>Implicit</b>", styles['MetaLabel']),
                Paragraph("<b>Ambiguous</b>", styles['MetaLabel']),
            ],
            [
                Paragraph(f"<b>{total_f}</b>", styles['SubSectionHeading']),
                Paragraph(f"<b>{bias_f}</b>", styles['SubSectionHeading']),
                Paragraph(f"<b>{tox_f}</b>", styles['SubSectionHeading']),
                Paragraph(f"<b>{explicit_f}</b>", styles['SubSectionHeading']),
                Paragraph(f"<b>{implicit_f}</b>", styles['SubSectionHeading']),
                Paragraph(f"<b>{ambig_f}</b>", styles['SubSectionHeading']),
            ]
        ]
        t_metrics = Table(metrics_data, colWidths=[81, 81, 81, 81, 81, 82])
        t_metrics.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0')),
            ('ALIGN', (0,0), (-1,-1), 'CENTER'),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ]))
        elements.append(t_metrics)
        elements.append(Spacer(1, 10))

        # =========================================================================
        # SECTION C: DOCUMENT SUMMARY (IF AVAILABLE)
        # =========================================================================
        elements.append(Paragraph("2. Document Summary & Context", styles['SectionHeading']))
        if summary_data and isinstance(summary_data, dict) and summary_data.get('overall_summary'):
            elements.append(Paragraph("<b>Central Message:</b>", styles['SubSectionHeading']))
            elements.append(Paragraph(saxutils.escape(summary_data.get('overall_summary', '')), styles['Body']))
            elements.append(Spacer(1, 4))

            topics = summary_data.get('main_topics', [])
            if topics:
                topics_str = " &bull; ".join([saxutils.escape(t) for t in topics])
                elements.append(Paragraph(f"<b>Main Topics:</b> {topics_str}", styles['Body']))
                elements.append(Spacer(1, 4))

            key_points = summary_data.get('key_points', [])
            if key_points:
                elements.append(Paragraph("<b>Key Grounded Points:</b>", styles['SubSectionHeading']))
                for idx, kp in enumerate(key_points):
                    elements.append(Paragraph(f"<b>{idx+1}.</b> {saxutils.escape(kp)}", styles['Body']))
                elements.append(Spacer(1, 4))

            sec_summaries = summary_data.get('section_summaries', [])
            if sec_summaries:
                elements.append(Paragraph(f"<b>Section Summaries ({len(sec_summaries)} sections):</b>", styles['SubSectionHeading']))
                for sec in sec_summaries:
                    sec_title = sec.get('section_title') or 'Section'
                    sec_text = sec.get('summary') or ''
                    elements.append(Paragraph(f"<b>&bull; {saxutils.escape(sec_title)}:</b> {saxutils.escape(sec_text)}", styles['Body']))
        else:
            elements.append(Paragraph("<i>A separate AI document summary was not generated for this session. Bias and toxicity auditing was performed directly on the prepared source text.</i>", styles['Body']))
        elements.append(Spacer(1, 10))

        # =========================================================================
        # SECTION D: VISUAL ANALYTICAL BREAKDOWNS
        # =========================================================================
        elements.append(Paragraph("3. Visual Analytical Breakdowns", styles['SectionHeading']))
        elements.append(Paragraph("Visualizations are generated directly from identified model findings. They reflect the count and distribution of potential concerns, not calibrated probabilities or legal guilt.", styles['DisclaimerText']))
        elements.append(Spacer(1, 4))

        cat_chart_buf = cls._create_category_chart(analysis_data.get('category_chart_data', []))
        cls_chart_buf = cls._create_classification_chart(cls_counts)
        dim_chart_buf = cls._create_dimension_chart(dim_counts)

        if cat_chart_buf:
            elements.append(Image(cat_chart_buf, width=480, height=160))
            elements.append(Spacer(1, 6))

        if cls_chart_buf and dim_chart_buf:
            t_charts = Table([
                [
                    Image(cls_chart_buf, width=235, height=135),
                    Image(dim_chart_buf, width=235, height=135)
                ]
            ], colWidths=[243, 244])
            t_charts.setStyle(TableStyle([
                ('ALIGN', (0,0), (-1,-1), 'CENTER'),
                ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
                ('LEFTPADDING', (0,0), (-1,-1), 0),
                ('RIGHTPADDING', (0,0), (-1,-1), 0),
                ('TOPPADDING', (0,0), (-1,-1), 0),
                ('BOTTOMPADDING', (0,0), (-1,-1), 0),
            ]))
            elements.append(t_charts)
        elif cls_chart_buf:
            elements.append(Image(cls_chart_buf, width=240, height=140))
        elif dim_chart_buf:
            elements.append(Image(dim_chart_buf, width=240, height=140))

        if not cat_chart_buf and not cls_chart_buf and not dim_chart_buf:
            elements.append(Paragraph("<i>No visual charts to display because zero potential bias or toxicity findings were detected in the source text.</i>", styles['Body']))

        elements.append(Spacer(1, 12))

        # =========================================================================
        # SECTION E: DETAILED EVIDENCE AND FINDINGS
        # =========================================================================
        elements.append(PageBreak())
        elements.append(Paragraph("4. Detailed Evidence and Findings", styles['SectionHeading']))
        elements.append(Paragraph("Each finding below is grounded in an exact verbatim excerpt extracted from the source document. Wording has not been altered or fabricated.", styles['DisclaimerText']))
        elements.append(Spacer(1, 8))

        findings = analysis_data.get('findings', [])
        if findings:
            for idx, f in enumerate(findings):
                finding_num = idx + 1
                cat = f.get('category', 'General Concern')
                concern = f.get('concern_type', cat)
                dim = str(f.get('dimension', 'bias')).capitalize()
                classification = str(f.get('classification', 'implicit')).capitalize()
                confidence = f.get('confidence', 'Medium')
                loc = f.get('source_location') or 'Document Text'
                quote = f.get('quote', '')
                explanation = f.get('explanation', '')
                context = f.get('context_and_uncertainty', '')
                reason = f.get('classification_reason', '')
                rewrite = f.get('neutral_rewrite')

                # Header table for finding
                f_head_table = Table([
                    [
                        Paragraph(f"<b>Finding #{finding_num}: {saxutils.escape(cat)}</b> — {saxutils.escape(concern)}", styles['SubSectionHeading']),
                        Paragraph(f"<b>{loc}</b>", styles['MetaLabel'])
                    ],
                    [
                        Paragraph(f"<b>Dimension:</b> {dim} &nbsp;|&nbsp; <b>Framing:</b> {classification} &nbsp;|&nbsp; <b>Confidence:</b> {confidence}", styles['MetaLabel']),
                        Paragraph("", styles['MetaLabel'])
                    ]
                ], colWidths=[387, 100])
                f_head_table.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F1F5F9')),
                    ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
                    ('ALIGN', (1,0), (1,-1), 'RIGHT'),
                    ('TOPPADDING', (0,0), (-1,-1), 3),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 3),
                    ('LEFTPADDING', (0,0), (-1,-1), 6),
                    ('RIGHTPADDING', (0,0), (-1,-1), 6),
                ]))

                # Quote table
                quote_table = Table([
                    [Paragraph(f'&ldquo;{saxutils.escape(quote)}&rdquo;', styles['QuoteText'])]
                ], colWidths=[cls.USABLE_WIDTH])
                quote_table.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
                    ('LINELEFT', (0,0), (0,-1), 3, colors.HexColor('#4F46E5')),
                    ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#E2E8F0')),
                    ('TOPPADDING', (0,0), (-1,-1), 4),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                    ('LEFTPADDING', (0,0), (-1,-1), 8),
                    ('RIGHTPADDING', (0,0), (-1,-1), 8),
                ]))

                card_flowables = [
                    f_head_table,
                    Spacer(1, 3),
                    quote_table,
                    Spacer(1, 4),
                    Paragraph(f"<b>Potential Concern:</b> {saxutils.escape(explanation)}", styles['Body']),
                ]

                if context:
                    card_flowables.append(Paragraph(f"<b>Context & Alternative Interpretations:</b> {saxutils.escape(context)}", styles['DisclaimerText']))

                if reason:
                    card_flowables.append(Paragraph(f"<b>Classification Basis ({classification}):</b> {saxutils.escape(reason)}", styles['DisclaimerText']))

                if rewrite:
                    rewrite_table = Table([
                        [Paragraph(f"<b>Constructive Suggestion:</b> &ldquo;{saxutils.escape(rewrite)}&rdquo; <i>(Source preserved unaltered)</i>", styles['RewriteText'])]
                    ], colWidths=[cls.USABLE_WIDTH])
                    rewrite_table.setStyle(TableStyle([
                        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#ECFDF5')),
                        ('LINELEFT', (0,0), (0,-1), 2.5, colors.HexColor('#10B981')),
                        ('BOX', (0,0), (-1,-1), 0.5, colors.HexColor('#A7F3D0')),
                        ('TOPPADDING', (0,0), (-1,-1), 3),
                        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
                        ('LEFTPADDING', (0,0), (-1,-1), 8),
                        ('RIGHTPADDING', (0,0), (-1,-1), 8),
                    ]))
                    card_flowables.append(Spacer(1, 2))
                    card_flowables.append(rewrite_table)

                card_flowables.append(Spacer(1, 8))
                elements.append(KeepTogether(card_flowables))
        else:
            elements.append(Paragraph("<i>No specific bias, stereotyping, or toxicity findings were detected in the source text.</i>", styles['Body']))
            elements.append(Spacer(1, 8))

        # =========================================================================
        # SECTION F: LIMITATIONS AND ANALYTICAL INTERPRETATION
        # =========================================================================
        elements.append(Spacer(1, 6))
        elements.append(Paragraph("5. Limitations & Analytical Interpretation", styles['SectionHeading']))

        limitations = [
            "<b>AI-Assisted Evaluation:</b> This audit was executed using local Ollama (llama3.2). The model highlights potential linguistic concerns for human review and is not an accredited legal classification authority.",
            "<b>No Evidence of Intent:</b> The identification of potential stereotyping or biased framing does not establish author intent, malice, or verified unlawful discrimination.",
            "<b>Absence of Findings is Not a Guarantee:</b> A clean audit finding indicates no clear concerns were flagged by the model in the submitted text; it does not guarantee that the document is entirely free of subtle, domain-specific, or systemic bias.",
            "<b>Qualitative Confidence:</b> Confidence labels (High, Medium, Low) reflect qualitative model certainty based on textual evidence, not calibrated statistical probabilities.",
            "<b>Contextual Dependency:</b> The analysis is strictly confined to the provided text. External institutional norms, verbal context, or multi-party interactions not contained in the text were not available to the model."
        ]
        for lim in limitations:
            elements.append(Paragraph(f"&bull; {lim}", styles['Body']))
            elements.append(Spacer(1, 2))

        # =========================================================================
        # SECTION G: AUDIT SUMMARY & RECOMMENDED CONSIDERATIONS
        # =========================================================================
        elements.append(Spacer(1, 6))
        elements.append(Paragraph("6. Audit Summary & Review Considerations", styles['SectionHeading']))

        recs = [
            "Conduct human review of highlighted verbatim excerpts with domain stakeholders before making consequential decisions.",
            "Consider adopting the optional neutral rewrites to mitigate potential perception of exclusionary or stereotypical phrasing.",
            "Review surrounding document context to ensure quotes were not taken out of educational, critical, or reporting context.",
            "Retain this audit report as part of routine algorithmic transparency documentation."
        ]
        for rec in recs:
            elements.append(Paragraph(f"<b>&bull;</b> {rec}", styles['Body']))
            elements.append(Spacer(1, 2))

        elements.append(Spacer(1, 10))
        elements.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor('#CBD5E1'), spaceAfter=8))
        elements.append(Paragraph("<b>Xplain AI Local Privacy Guarantee:</b> All summarization, bias detection, and report generation processes executed strictly on local infrastructure with zero cloud data transmission. Documents and findings are not stored in external repositories.", styles['DisclaimerText']))

        # Build Document using NumberedCanvas
        doc.build(elements, canvasmaker=NumberedCanvas)

        report_summary_obj = {
            "report_id": report_id,
            "title": audit_title,
            "filename": filename,
            "download_filename": download_filename,
            "generated_at": timestamp_str,
            "assessment": assessment,
            "assessment_explanation": explanation,
            "total_findings": total_f,
            "bias_findings": bias_f,
            "toxicity_findings": tox_f,
            "explicit_findings": explicit_f,
            "implicit_findings": implicit_f,
            "ambiguous_findings": ambig_f,
            "has_summary": bool(summary_data and summary_data.get('overall_summary')),
            "metadata": {
                "character_count": prepared_data.get('character_count', analysis_data.get('metadata', {}).get('character_count', 0)),
                "source_filename": prepared_data.get('filename') or 'Direct Pasted Text',
                "input_type": prepared_data.get('input_type') or 'Text Input',
                "model_used": analysis_data.get('metadata', {}).get('model_used', 'llama3.2:latest'),
                "provider": "Ollama (Local)"
            }
        }

        return report_summary_obj, None, 200

    @classmethod
    def get_report_path(cls, report_id):
        if not report_id or not isinstance(report_id, str):
            return None, "Invalid report ID"

        # Sanitize report_id to prevent path traversal
        if not re.match(r'^[a-zA-Z0-9_-]{1,100}$', report_id):
            return None, "Invalid report ID format"

        reports_dir = os.path.abspath(Config.REPORTS_FOLDER)
        filename = f"text_audit_report_{report_id}.pdf"
        filepath = os.path.abspath(os.path.join(reports_dir, filename))

        # Security check: ensure file is inside the reports directory
        try:
            if os.path.commonpath([reports_dir, filepath]) != reports_dir:
                return None, "Path traversal attempt detected"
        except ValueError:
            return None, "Path traversal attempt detected"

        if not os.path.exists(filepath):
            return None, "Report file not found"

        return filepath, None
