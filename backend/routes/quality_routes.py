from flask import Blueprint, request
from services.quality_service import QualityService
from utils.response_utils import success_response, error_response
from config import Config
import os

quality_bp = Blueprint('quality', __name__)

@quality_bp.route('/', methods=['GET'])
def index():
    return success_response({"message": "Quality routes placeholder"})

@quality_bp.route('/health', methods=['GET'])
def quality_health():
    filepath = request.args.get('filepath')
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
    
    upload_folder = Config.UPLOAD_FOLDER
    # Resolve relative path if given, else assume it's absolute but check against upload folder.
    # The client might send relative path like 'storage/uploads/xyz_test.csv'
    # We resolve it relative to the app's working directory or CWD.
    abs_filepath = os.path.abspath(filepath)

    result, error = QualityService.analyze_dataset(abs_filepath, upload_folder)
    if error:
        return error_response(error, 400)

    return success_response(result, "Dataset quality analysis successful.")
