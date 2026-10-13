from flask import Blueprint, request
from services.shap_service import ShapService
from utils.response_utils import success_response, error_response

shap_bp = Blueprint('shap', __name__)

@shap_bp.route('/upload-model', methods=['POST'])
def upload_model():
    """Upload a trained model file (.pkl or .joblib)."""
    if 'file' not in request.files:
        return error_response("No file provided.", 400)
        
    file = request.files['file']
    
    metadata, model_id, error = ShapService.process_model_upload(file)
    if error:
        code = "SHAP_UNSUPPORTED_MODEL" if ("predict()" in str(error) or "Unsupported" in str(error)) else "SHAP_INVALID_INPUT"
        return error_response(error, 400, code=code)
        
    return success_response(metadata, "Model uploaded and validated successfully.")

@shap_bp.route('/explain', methods=['POST'])
def explain_model():
    """Run SHAP explainability analysis."""
    data = request.json
    if not data:
        return error_response("No request body provided.", 400, code="SHAP_INVALID_INPUT")
        
    model_id = data.get("model_id") or ("baseline" if data.get("model_path") else None)
    model_path = data.get("model_path")
    dataset_path = data.get("dataset_path") or data.get("filepath")
    feature_columns = data.get("feature_columns")
    max_display = data.get("max_display", 20)
    
    if not model_id:
        return error_response("model_id is required.", 400, code="SHAP_INVALID_INPUT")
    if not dataset_path:
        return error_response("dataset_path is required.", 400, code="SHAP_INVALID_INPUT")
    if not feature_columns or not isinstance(feature_columns, list) or len(feature_columns) == 0:
        return error_response("feature_columns must be a non-empty list.", 400, code="SHAP_INVALID_INPUT")
        
    import time
    from flask import current_app
    from utils.logging_utils import log_event
    import logging

    start_t = time.time()
    result, error = ShapService.run_shap_analysis(model_id, dataset_path, feature_columns, max_display, model_path=model_path)
    duration_ms = round((time.time() - start_t) * 1000, 2)

    if error:
        err_code = error.get("code", "SHAP_EXECUTION_FAILED") if isinstance(error, dict) else "SHAP_EXECUTION_FAILED"
        log_event(
            current_app.logger, logging.ERROR, "shap_analysis_failed",
            model_id=model_id,
            duration_ms=duration_ms,
            error_code=err_code,
            status="failed"
        )
        if isinstance(error, dict):
            return error_response(
                message=error.get("message", "SHAP analysis failed."),
                status_code=400,
                code=err_code,
                details=error.get("details", {})
            )
        return error_response(error, 400, code=err_code)

    summary = result.get("summary", {}) if isinstance(result, dict) else {}
    log_event(
        current_app.logger, logging.INFO, "shap_analysis_completed",
        model_id=model_id,
        duration_ms=duration_ms,
        rows_analyzed=summary.get("explained_rows"),
        configured_max_rows=summary.get("configured_max_rows"),
        configured_max_background_rows=summary.get("configured_max_background_rows"),
        status="success"
    )
        
    return success_response(result, "SHAP analysis completed successfully.")
