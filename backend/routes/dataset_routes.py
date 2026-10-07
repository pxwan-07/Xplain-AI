from flask import Blueprint, request
from services.dataset_service import DatasetService
from utils.response_utils import success_response, error_response

dataset_bp = Blueprint('dataset', __name__)

@dataset_bp.route('/', methods=['GET'])
def index():
    return success_response({"message": "Dataset routes placeholder"})

@dataset_bp.route('/upload', methods=['POST'])
def upload_dataset():
    if 'file' not in request.files:
        return error_response("No file provided.", 400)
        
    file = request.files['file']
    
    metadata, error = DatasetService.process_upload(file)
    if error:
        return error_response(error, 400)
        
    return success_response(metadata, "Dataset uploaded successfully.")
