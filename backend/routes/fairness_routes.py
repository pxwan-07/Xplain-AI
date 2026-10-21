from flask import Blueprint, request, current_app
from services.fairness_service import FairnessService
from utils.response_utils import success_response, error_response
from config import Config
import os
import time
import logging
from utils.logging_utils import log_event

fairness_bp = Blueprint('fairness', __name__)

def _get_allowed_folders(include_models=False):
    folders = [
        current_app.config.get('UPLOAD_FOLDER', Config.UPLOAD_FOLDER),
        current_app.config.get('PROCESSED_FOLDER', Config.PROCESSED_FOLDER),
        Config.UPLOAD_FOLDER,
        Config.PROCESSED_FOLDER,
        os.path.join(os.getcwd(), 'storage', 'uploads'),
        os.path.join(os.getcwd(), 'storage', 'processed'),
        os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'storage', 'uploads'),
        os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'storage', 'processed'),
    ]
    if include_models:
        folders.extend([
            current_app.config.get('MODELS_FOLDER', Config.MODELS_FOLDER),
            Config.MODELS_FOLDER
        ])
    return [os.path.abspath(f) for f in folders if f]

@fairness_bp.route('/config-options', methods=['GET'])
def get_config_options():
    filepath = request.args.get('filepath')
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
        
    abs_filepath = os.path.abspath(filepath)
    allowed_folders = _get_allowed_folders()
    
    try:
        result, error = FairnessService.get_config_options(abs_filepath, allowed_folders)
        if error:
            return error_response(error, 400)
            
        return success_response(result, "Fairness configuration options fetched successfully.")
    except Exception as e:
        return error_response(f"Failed to fetch fairness configuration options: {str(e)}", 400)

@fairness_bp.route('/role-group-values', methods=['GET'])
def get_role_group_values():
    filepath = request.args.get('filepath')
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
    role_column = request.args.get('role_column')
    role_value = request.args.get('role_value')
    group_column = request.args.get('group_column')
    target_column = request.args.get('target_column')

    abs_filepath = os.path.abspath(filepath)
    allowed_folders = _get_allowed_folders()
    try:
        result, error = FairnessService.get_role_group_values(
            abs_filepath, allowed_folders, role_column, role_value, group_column, target_column
        )
        if error:
            return error_response(error, 400)
        return success_response(result, "Role group values fetched successfully.")
    except Exception as e:
        return error_response(f"Failed to fetch role group values: {str(e)}", 400)

@fairness_bp.route('/audit', methods=['POST'])
def run_audit():
    data = request.json or {}
    filepath = data.get('filepath')
    
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
        
    abs_filepath = os.path.abspath(filepath)
    allowed_folders = _get_allowed_folders(include_models=True)
    
    start_t = time.time()
    try:
        result, error = FairnessService.audit(abs_filepath, allowed_folders, data)
        duration_ms = round((time.time() - start_t) * 1000, 2)
        if error:
            log_event(
                current_app.logger, logging.ERROR, "fairness_audit_failed",
                audit_id=data.get("audit_id") or data.get("auditId"),
                sensitive_column=data.get("sensitive_column") or data.get("group_column"),
                duration_ms=duration_ms,
                status="failed"
            )
            return error_response(error, 400)

        log_event(
            current_app.logger, logging.INFO, "fairness_audit_completed",
            audit_id=data.get("audit_id") or data.get("auditId"),
            sensitive_column=data.get("sensitive_column") or data.get("group_column"),
            duration_ms=duration_ms,
            status="success"
        )
            
        return success_response(result, "Fairness audit completed successfully.")
    except Exception as e:
        duration_ms = round((time.time() - start_t) * 1000, 2)
        log_event(
            current_app.logger, logging.ERROR, "fairness_audit_exception",
            error=str(e),
            duration_ms=duration_ms,
            status="exception"
        )
        return error_response(f"Audit failed: {str(e)}", 400)

