from flask import Blueprint, request, jsonify
from services.model_service import ModelService
from utils.response_utils import success_response, error_response
from config import Config
import os

model_bp = Blueprint('model', __name__)

@model_bp.route('/config-options', methods=['GET'])
def get_config_options():
    filepath = request.args.get('filepath')
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
        
    abs_filepath = os.path.abspath(filepath)
    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER]
    
    result, error = ModelService.get_config_options(abs_filepath, allowed_folders)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "Model configuration options fetched successfully.")


@model_bp.route('/train-baseline', methods=['POST'])
def train_baseline_route():
    data = request.json
    if not data:
        return error_response("Request body is required.", 400, code="INVALID_REQUEST_BODY")
        
    filepath = data.get('filepath')
    if not filepath:
        return error_response("Filepath is required.", 400, code="FILEPATH_REQUIRED")
        
    audit_id = data.get("audit_id") or data.get("auditId")
    if not audit_id or not str(audit_id).strip():
        return error_response(
            "audit_id is required for model artifact ownership.",
            400,
            code="AUDIT_ID_REQUIRED",
            details={}
        )

    config = {
        "target_column": data.get("target_column"),
        "positive_label": data.get("positive_label"),
        "feature_columns": data.get("feature_columns"),
        "audit_id": str(audit_id).strip()
    }
    
    import time
    from flask import current_app
    from utils.logging_utils import log_event
    import logging

    allowed_folders = [
        current_app.config.get('UPLOAD_FOLDER', Config.UPLOAD_FOLDER),
        current_app.config.get('PROCESSED_FOLDER', Config.PROCESSED_FOLDER)
    ]

    start_t = time.time()
    result, error = ModelService.train_baseline(filepath, allowed_folders, config)
    duration_ms = round((time.time() - start_t) * 1000, 2)
    
    if error:
        err_code = error.get("code", "MODEL_TRAINING_ERROR") if isinstance(error, dict) else "MODEL_TRAINING_ERROR"
        log_event(
            current_app.logger, logging.ERROR, "model_training_failed",
            audit_id=config.get("audit_id"),
            target_column=config.get("target_column"),
            duration_ms=duration_ms,
            error_code=err_code,
            status="failed"
        )
        if isinstance(error, dict):
            return error_response(
                message=error.get("message", "Model training failed."),
                status_code=400,
                code=err_code,
                details=error.get("details", {})
            )
        return error_response(error, 400, code=err_code)

    log_event(
        current_app.logger, logging.INFO, "model_training_completed",
        audit_id=config.get("audit_id"),
        target_column=config.get("target_column"),
        duration_ms=duration_ms,
        train_rows=result.get("train_samples"),
        test_rows=result.get("test_samples"),
        status="success"
    )
        
    # Also evaluate the model immediately to get metrics
    eval_config = {
        "target_column": data.get("target_column"),
        "prediction_column": result.get("prediction_column"),
        "positive_label": data.get("positive_label"),
        "prediction_type": "class_label"
    }
    
    eval_folders = [
        current_app.config.get('UPLOAD_FOLDER', Config.UPLOAD_FOLDER),
        current_app.config.get('PROCESSED_FOLDER', Config.PROCESSED_FOLDER),
        current_app.config.get('MODELS_FOLDER', Config.MODELS_FOLDER)
    ]
    metrics_result, metrics_error = ModelService.evaluate(result["test_predictions_path"], eval_folders, eval_config)
    
    if not metrics_error:
        result["metrics"] = metrics_result
        
    return jsonify({
        "status": "success", 
        "data": result,
        "model_status": "baseline"
    }), 200

@model_bp.route('/evaluate', methods=['POST'])
def evaluate_model():
    data = request.json
    if not data:
        return error_response("Request body is required.", 400)
        
    filepath = data.get('filepath')
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
        
    abs_filepath = os.path.abspath(filepath)
    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER, Config.MODELS_FOLDER]
    
    result, error = ModelService.evaluate(abs_filepath, allowed_folders, data)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "Model performance evaluated successfully.")
