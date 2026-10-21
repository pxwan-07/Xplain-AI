from flask import Blueprint, request, send_file
from services.report_service import ReportService
from utils.response_utils import success_response, error_response
import re

report_bp = Blueprint('report', __name__)

@report_bp.route('/generate', methods=['POST'])
def generate_report():
    audit_state = request.get_json()
    if not audit_state or not isinstance(audit_state, dict):
        return error_response("Invalid JSON data. Expected audit state object.", 400)

    try:
        result, status_code = ReportService.generate_report(audit_state)

        if status_code != 200:
            return error_response(result.get("error", "Failed to generate report"), status_code)

        return success_response(result)
    except Exception as e:
        import traceback
        traceback.print_exc()
        return error_response(f"Report generation error: {str(e)}", 500)

@report_bp.route('/<report_id>/download', methods=['GET'])
def download_report(report_id):
    filepath, error = ReportService.get_report_path(report_id)

    if error:
        return error_response(error, 404 if error == "Report not found" else 400)

    # Verify file exists, is non-empty, and has valid PDF magic bytes
    try:
        with open(filepath, 'rb') as f:
            header = f.read(5)
            if header != b'%PDF-':
                return error_response("Generated report is not a valid PDF document.", 500)
    except Exception:
        return error_response("Could not read report file.", 500)

    # Clean audit_id if provided via query param, otherwise fallback to report_id
    audit_id = request.args.get('audit_id', '').strip()
    inline = request.args.get('inline', '').lower() in ('1', 'true', 'yes')

    if audit_id and re.match(r'^[a-zA-Z0-9_-]{1,100}$', audit_id):
        download_filename = f'xplain_ai_audit_{audit_id}.pdf'
    else:
        download_filename = f'xplain_ai_audit_{report_id}.pdf'

    response = send_file(
        filepath,
        mimetype='application/pdf',
        as_attachment=not inline,
        download_name=download_filename
    )
    # Ensure Content-Disposition header with filename is explicitly set
    disposition_type = 'inline' if inline else 'attachment'
    response.headers['Content-Disposition'] = f'{disposition_type}; filename="{download_filename}"'
    return response
