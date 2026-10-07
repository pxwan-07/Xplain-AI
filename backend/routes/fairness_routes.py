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
    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER]
    
    result, error = FairnessService.audit(abs_filepath, allowed_folders, data)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "Fairness audit completed successfully.")
