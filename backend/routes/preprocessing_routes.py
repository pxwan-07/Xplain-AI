from flask import Blueprint, request
from services.preprocessing_service import PreprocessingService
from utils.response_utils import success_response, error_response
from config import Config
import os

preprocessing_bp = Blueprint('preprocessing', __name__)

@preprocessing_bp.route('/analyze', methods=['GET'])
def analyze():
    filepath = request.args.get('filepath')
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
    
    upload_folder = Config.UPLOAD_FOLDER
    abs_filepath = os.path.abspath(filepath)

    result, error = PreprocessingService.analyze_dataset(abs_filepath, upload_folder)
    if error:
        return error_response(error, 400)

    return success_response(result, "Preprocessing analysis successful.")

@preprocessing_bp.route('/preview', methods=['POST'])
def preview():
    data = request.json
    filepath = data.get('filepath')
    operations = data.get('operations', [])
    
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
    if not isinstance(operations, list):
        return error_response("Operations must be a list.", 400)
        
    upload_folder = Config.UPLOAD_FOLDER
    abs_filepath = os.path.abspath(filepath)
    
    result, error = PreprocessingService.preview(abs_filepath, upload_folder, operations)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "Preview generated successfully.")

@preprocessing_bp.route('/apply', methods=['POST'])
def apply():
    data = request.json
    filepath = data.get('filepath')
    operations = data.get('operations', [])
    
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
    if not isinstance(operations, list):
        return error_response("Operations must be a list.", 400)
        
    upload_folder = Config.UPLOAD_FOLDER
    processed_folder = Config.PROCESSED_FOLDER
    abs_filepath = os.path.abspath(filepath)
    abs_processed = os.path.abspath(processed_folder)
    
    result, error = PreprocessingService.apply(abs_filepath, upload_folder, abs_processed, operations)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "Preprocessing applied successfully.")
