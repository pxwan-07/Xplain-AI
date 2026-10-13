from flask import Blueprint, request
from services.fairness_service import FairnessService
from utils.response_utils import success_response, error_response
from config import Config
import os

fairness_bp = Blueprint('fairness', __name__)

@fairness_bp.route('/config-options', methods=['GET'])
def get_config_options():
    filepath = request.args.get('filepath')
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
        
    abs_filepath = os.path.abspath(filepath)
    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER]
    
    result, error = FairnessService.get_config_options(abs_filepath, allowed_folders)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "Fairness configuration options fetched successfully.")

@fairness_bp.route('/audit', methods=['POST'])
def run_audit():
    data = request.json
    filepath = data.get('filepath')
    
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
        
    abs_filepath = os.path.abspath(filepath)
    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER, Config.MODELS_FOLDER]
    
    import time
    from flask import current_app
    from utils.logging_utils import log_event
    import logging

    start_t = time.time()
    result, error = FairnessService.audit(abs_filepath, allowed_folders, data)
    duration_ms = round((time.time() - start_t) * 1000, 2)
    if error:
        log_event(
            current_app.logger, logging.ERROR, "fairness_audit_failed",
            audit_id=data.get("audit_id") or data.get("auditId"),
            sensitive_column=data.get("sensitive_column"),
            duration_ms=duration_ms,
            status="failed"
        )
        return error_response(error, 400)

    log_event(
        current_app.logger, logging.INFO, "fairness_audit_completed",
        audit_id=data.get("audit_id") or data.get("auditId"),
        sensitive_column=data.get("sensitive_column"),
        duration_ms=duration_ms,
        status="success"
    )
        
    return success_response(result, "Fairness audit completed successfully.")
