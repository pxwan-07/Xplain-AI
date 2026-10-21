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
        "audit_id": str(audit_id).strip(),
        "model_type": data.get("model_type", "Logistic Regression"),
        "fairness_config": data.get("fairness_config"),
        "dataset_bias_audit": data.get("dataset_bias_audit"),
        "min_test_samples_per_group": data.get("min_test_samples_per_group")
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


@model_bp.route('/fairness', methods=['POST'])
def evaluate_fairness_route():
    data = request.json
    if not data:
        return error_response("Request body is required.", 400)

    test_preds_path = data.get('test_predictions_path') or data.get('filepath')
    if not test_preds_path:
        return error_response("test_predictions_path is required.", 400)

    fairness_config = data.get('fairness_config')
    if not fairness_config:
        return error_response("fairness_config is required.", 400)

    dataset_bias_audit = data.get('dataset_bias_audit')
    model_type = data.get('model_type', 'Logistic Regression')

    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER, Config.MODELS_FOLDER]
    result, error = ModelService.evaluate_model_fairness(
        test_preds_path,
        fairness_config,
        dataset_bias_audit=dataset_bias_audit,
        model_type=model_type,
        allowed_folders=allowed_folders
    )
    if error:
        return error_response(error, 400)

    return success_response(result, "Model fairness evaluated successfully.")


@model_bp.route('/reweigh', methods=['POST'])
def reweigh_route():
    data = request.json
    if not data:
        return error_response("Request body is required.", 400, code="INVALID_REQUEST_BODY")

    audit_id = data.get('audit_id') or data.get('auditId')
    if not audit_id or not str(audit_id).strip():
        return error_response("audit_id is required for reweighing mitigation.", 400, code="AUDIT_ID_REQUIRED")

    fairness_config = data.get('fairness_config')
    if not fairness_config or not isinstance(fairness_config, dict):
        return error_response("fairness_config is required.", 400, code="FAIRNESS_CONFIG_REQUIRED")

    role_val = fairness_config.get("role_value") or fairness_config.get("selected_decision_pool") or fairness_config.get("selected_pool") or fairness_config.get("pool_value")
    if not role_val:
        return error_response("selected role is required in fairness_config.", 400, code="ROLE_REQUIRED")

    group_col = fairness_config.get("group_column") or fairness_config.get("sensitive_column")
    if not group_col:
        return error_response("selected group column is required in fairness_config.", 400, code="GROUP_COLUMN_REQUIRED")

    selected_groups = fairness_config.get("comparison_groups") or fairness_config.get("selected_groups") or []
    if not selected_groups or len(selected_groups) < 2:
        if fairness_config.get("reference_group") and fairness_config.get("comparison_group"):
            selected_groups = [fairness_config.get("reference_group"), fairness_config.get("comparison_group")]

    if len(selected_groups) != 2:
        return error_response("Exactly two comparison groups must be selected.", 400, code="INVALID_GROUP_COUNT")

    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER, Config.MODELS_FOLDER]
    filepath = data.get('filepath') or ""

    result, error = ModelService.run_reweighing(
        filepath=filepath,
        allowed_folders=allowed_folders,
        config=data,
        audit_id=str(audit_id).strip()
    )

    if error:
        if isinstance(error, dict):
            return error_response(
                message=error.get("message", "Reweighing mitigation failed."),
                status_code=400,
                code=error.get("code", "REWEIGHING_ERROR"),
                details=error.get("details", {})
            )
        return error_response(str(error), 400, code="REWEIGHING_ERROR")

    return success_response(result, "Reweighing mitigation completed successfully.")


@model_bp.route('/group-removal', methods=['POST'])
def group_removal_route():
    data = request.json
    if not data:
        return error_response("Request body is required.", 400)

    filepath = data.get('filepath')
    if not filepath:
        return error_response("filepath is required.", 400)

    audit_id = data.get('audit_id') or data.get('auditId')
    if not audit_id:
        return error_response("audit_id is required.", 400)

    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER, Config.MODELS_FOLDER]

    # Load base test dataframe if available
    base_test_path = data.get('test_predictions_path')
    base_test_df = None
    if base_test_path and os.path.exists(base_test_path):
        import pandas as pd
        base_test_df = pd.read_csv(base_test_path)

    base_features = data.get('feature_columns') or data.get('features') or []
    model_type = data.get('model_type', 'Logistic Regression')

    result, error = ModelService.run_group_removal_experiment(
        filepath=filepath,
        allowed_folders=allowed_folders,
        config=data,
        base_features=base_features,
        base_test_df=base_test_df,
        model_type=model_type,
        audit_id_str=str(audit_id).strip()
    )
    if error:
        return error_response(error, 400)

    return success_response(result, "Group removal experiment completed.")
