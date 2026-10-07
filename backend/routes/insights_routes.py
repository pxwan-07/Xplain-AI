from flask import Blueprint, request
from services.insights_service import InsightsService
from utils.response_utils import success_response, error_response

insights_bp = Blueprint('insights', __name__)

@insights_bp.route('/generate', methods=['POST'])
def generate_insights():
    """
    Generate evidence-based insights based on available audit state results.
    Accepts partial or complete audit state JSON.
    """
    audit_state = request.get_json()
    if not audit_state or not isinstance(audit_state, dict):
        return error_response("Invalid JSON data. Expected audit state object.", 400)

    result, status_code = InsightsService.generate_insights(audit_state)

    if status_code != 200:
        return error_response(result.get("error", "Failed to generate insights"), status_code)

    return success_response(result)
