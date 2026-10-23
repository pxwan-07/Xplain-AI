from flask import Blueprint, request
from services.text_document_service import TextDocumentService
from utils.response_utils import success_response, error_response

text_audit_bp = Blueprint('text_audit', __name__)

@text_audit_bp.route('/prepare', methods=['POST'])
def prepare_text():
    """
    Endpoint for preparing text for Text Bias Audit.
    Supports:
    1. Pasted text submitted as JSON: {"text": "..."}
    2. Uploaded document submitted as multipart/form-data with file field 'file'
    """
    # 1. Handle multipart/form-data file upload
    if 'file' in request.files:
        file = request.files['file']
        data, err_msg, status_code = TextDocumentService.process_document_upload(file)
        if err_msg:
            return error_response(err_msg, status_code=status_code, code="EXTRACTION_ERROR")
        return success_response(data, message="Document text extracted successfully.", status_code=status_code)

    # 2. Handle JSON payload
    if request.is_json or request.content_type == 'application/json':
        body = request.get_json(silent=True)
        if body is None or not isinstance(body, dict):
            return error_response("Invalid JSON payload.", status_code=400, code="INVALID_PAYLOAD")

        raw_text = body.get('text')
        data, err_msg, status_code = TextDocumentService.process_pasted_text(raw_text)
        if err_msg:
            return error_response(err_msg, status_code=status_code, code="VALIDATION_ERROR")
        return success_response(data, message="Text prepared successfully.", status_code=status_code)

    # 3. Handle form-encoded text parameter if passed as form field
    if request.form and 'text' in request.form:
        raw_text = request.form.get('text')
        data, err_msg, status_code = TextDocumentService.process_pasted_text(raw_text)
        if err_msg:
            return error_response(err_msg, status_code=status_code, code="VALIDATION_ERROR")
        return success_response(data, message="Text prepared successfully.", status_code=status_code)

    return error_response(
        "No input provided. Please provide JSON with a 'text' field or upload a document with the 'file' field.",
        status_code=400,
        code="MISSING_INPUT"
    )

from services.text_summary_service import TextSummaryService
from services.text_bias_analysis_service import TextBiasAnalysisService

@text_audit_bp.route('/summarize', methods=['POST'])
def summarize_text():
    """
    Endpoint for generating AI document summary (Phase T2).
    Accepts JSON with 'text' and optional 'metadata'.
    """
    if not request.is_json and request.content_type != 'application/json':
        return error_response("Request body must be JSON.", status_code=400, code="INVALID_CONTENT_TYPE")

    body = request.get_json(silent=True)
    if body is None or not isinstance(body, dict):
        return error_response("Invalid JSON payload.", status_code=400, code="INVALID_PAYLOAD")

    raw_text = body.get('text')
    metadata = body.get('metadata', {})
    if not isinstance(metadata, dict):
        metadata = {}

    data, err_msg, status_code = TextSummaryService.generate_summary(raw_text, metadata)
    if err_msg:
        return error_response(err_msg, status_code=status_code, code="SUMMARIZATION_ERROR")

    return success_response(data, message="Document summary generated successfully.", status_code=200)

@text_audit_bp.route('/analyze', methods=['POST'])
def analyze_text():
    """
    Endpoint for advanced text bias and toxicity analysis (Phase T3).
    Accepts JSON with 'text' and optional 'metadata'.
    """
    if not request.is_json and request.content_type != 'application/json':
        return error_response("Request body must be JSON.", status_code=400, code="INVALID_CONTENT_TYPE")

    body = request.get_json(silent=True)
    if body is None or not isinstance(body, dict):
        return error_response("Invalid JSON payload.", status_code=400, code="INVALID_PAYLOAD")

    raw_text = body.get('text')
    metadata = body.get('metadata', {})
    if not isinstance(metadata, dict):
        metadata = {}

    data, err_msg, status_code = TextBiasAnalysisService.analyze_text(raw_text, metadata)
    if err_msg:
        return error_response(err_msg, status_code=status_code, code="ANALYSIS_ERROR")

    return success_response(data, message="Text bias analysis completed successfully.", status_code=200)

from services.text_audit_report_service import TextAuditReportService
from flask import send_file
import datetime

@text_audit_bp.route('/report/generate', methods=['POST'])
def generate_report():
    """
    Endpoint for generating Text Bias Audit Report & PDF (Phase T4).
    Accepts JSON with 'title', 'prepared_data', 'summary_data', and 'analysis_data'.
    """
    if not request.is_json and request.content_type != 'application/json':
        return error_response("Request body must be JSON.", status_code=400, code="INVALID_CONTENT_TYPE")

    body = request.get_json(silent=True)
    if body is None or not isinstance(body, dict):
        return error_response("Invalid JSON payload.", status_code=400, code="INVALID_PAYLOAD")

    data, err_msg, status_code = TextAuditReportService.generate_report(body)
    if err_msg:
        return error_response(err_msg, status_code=status_code, code="REPORT_GENERATION_ERROR")

    return success_response(data, message="Text bias audit report generated successfully.", status_code=200)

@text_audit_bp.route('/report/<report_id>/download', methods=['GET'])
def download_report(report_id):
    """
    Endpoint for downloading genuine generated PDF report (Phase T4).
    """
    filepath, error = TextAuditReportService.get_report_path(report_id)
    if error:
        return error_response(error, 404 if error == "Report file not found" else 400)

    # Validate PDF magic bytes
    try:
        with open(filepath, 'rb') as f:
            header = f.read(5)
            if header != b'%PDF-':
                return error_response("Generated report is not a valid PDF document.", 500)
    except Exception:
        return error_response("Could not read report file.", 500)

    inline = request.args.get('inline', '').lower() in ('1', 'true', 'yes')
    now_date = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    download_filename = f'xplain-text-bias-audit-{now_date}.pdf'

    response = send_file(
        filepath,
        mimetype='application/pdf',
        as_attachment=not inline,
        download_name=download_filename
    )
    disposition_type = 'inline' if inline else 'attachment'
    response.headers['Content-Disposition'] = f'{disposition_type}; filename="{download_filename}"'
    return response
