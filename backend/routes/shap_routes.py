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
        return error_response(error, 400)
        
    return success_response(metadata, "Model uploaded and validated successfully.")

@shap_bp.route('/explain', methods=['POST'])
def explain_model():
    """Run SHAP explainability analysis."""
    data = request.json
    if not data:
        return error_response("No request body provided.", 400)
        
    model_id = data.get("model_id")
    dataset_path = data.get("dataset_path")
    feature_columns = data.get("feature_columns")
    max_display = data.get("max_display", 20)
    
    if not model_id:
        return error_response("model_id is required.", 400)
    if not dataset_path:
        return error_response("dataset_path is required.", 400)
    if not feature_columns or not isinstance(feature_columns, list):
        return error_response("feature_columns must be a non-empty list.", 400)
        
    result, error = ShapService.run_shap_analysis(model_id, dataset_path, feature_columns, max_display)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "SHAP analysis completed successfully.")
