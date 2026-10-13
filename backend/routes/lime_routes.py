from flask import Blueprint, request
from services.lime_service import LimeService
from utils.response_utils import success_response, error_response

lime_bp = Blueprint('lime', __name__)

@lime_bp.route('/explain', methods=['POST'])
def explain_model():
    """
    Run LIME analysis for a selected model, dataset, and row.
    """
    data = request.get_json()
    if not data:
        return error_response("Invalid JSON data.", 400)

    model_id = data.get('model_id') or ('baseline' if data.get('model_path') else None)
    model_path = data.get('model_path')
    dataset_path = data.get('dataset_path') or data.get('filepath')
    feature_columns = data.get('feature_columns', [])
    row_index = data.get('row_index', 0)
    num_features = data.get('num_features', 10)

    if not model_id and not model_path:
        return error_response("model_id is required.", 400)
    if not dataset_path:
        return error_response("dataset_path is required.", 400)

    try:
        num_features = int(num_features)
        num_features = min(max(1, num_features), 20)
    except (ValueError, TypeError):
        return error_response("num_features must be an integer.", 400)

    try:
        row_index = int(row_index if row_index is not None else 0)
    except (ValueError, TypeError):
        return error_response("row_index must be an integer.", 400)

    result, error = LimeService.run_lime_analysis(
        model_id=model_id,
        dataset_path=dataset_path,
        feature_columns=feature_columns,
        row_index=row_index,
        num_features=num_features,
        model_path=model_path
    )

    if error:
        return error_response(error, 400)

    return success_response(result)
