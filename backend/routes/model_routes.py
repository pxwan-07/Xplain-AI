from flask import Blueprint, request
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

@model_bp.route('/evaluate', methods=['POST'])
def evaluate_model():
    data = request.json
    filepath = data.get('filepath')
    
    if not filepath:
        return error_response("Dataset filepath is required.", 400)
        
    abs_filepath = os.path.abspath(filepath)
    allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER]
    
    result, error = ModelService.evaluate(abs_filepath, allowed_folders, data)
    if error:
        return error_response(error, 400)
        
    return success_response(result, "Model performance evaluated successfully.")
