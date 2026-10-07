from flask import Blueprint, request, send_file
from services.report_service import ReportService
from utils.response_utils import success_response, error_response

report_bp = Blueprint('report', __name__)

@report_bp.route('/generate', methods=['POST'])
def generate_report():
    audit_state = request.get_json()
    if not audit_state or not isinstance(audit_state, dict):
        return error_response("Invalid JSON data. Expected audit state object.", 400)

    result, status_code = ReportService.generate_report(audit_state)

    if status_code != 200:
        return error_response(result.get("error", "Failed to generate report"), status_code)

    return success_response(result)

@report_bp.route('/<report_id>/download', methods=['GET'])
def download_report(report_id):
    filepath, error = ReportService.get_report_path(report_id)

    if error:
        return error_response(error, 404 if error == "Report not found" else 400)

    return send_file(
        filepath,
        mimetype='application/pdf',
        as_attachment=True,
        download_name=f'xplain_audit_report_{report_id}.pdf'
    )
