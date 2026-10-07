import json
import pytest
import os
from app import create_app
from config import Config
from tests.test_lime_service import create_test_model_and_data
from services.shap_service import ShapService
from werkzeug.datastructures import FileStorage
import io

@pytest.fixture
def client(tmpdir):
    Config.MODELS_FOLDER = str(tmpdir.mkdir("models"))
    Config.PROCESSED_FOLDER = str(tmpdir.mkdir("processed"))
    
    app = create_app()
    app.config['TESTING'] = True
    
    with app.test_client() as client:
        yield client

@pytest.fixture
def setup_lime(tmpdir):
    csv_path, model_bytes = create_test_model_and_data(tmpdir)
    Config.UPLOAD_FOLDER = os.path.dirname(csv_path)
    
    file = FileStorage(
        stream=io.BytesIO(model_bytes.read()),
        filename="test_model.pkl",
        content_type="application/octet-stream"
    )
    metadata, model_id, err = ShapService.process_model_upload(file)
    
    return {
        "model_id": model_id,
        "dataset_path": csv_path,
        "feature_columns": ["age", "income", "category"]
    }

def test_explain_model_success(client, setup_lime):
    data = {
        "model_id": setup_lime["model_id"],
        "dataset_path": setup_lime["dataset_path"],
        "feature_columns": setup_lime["feature_columns"],
        "row_index": 0,
        "num_features": 5
    }
    
    response = client.post('/api/lime/explain', json=data)
    assert response.status_code == 200
    
    json_data = response.get_json()
    assert json_data['status'] == 'success'
    assert json_data['data']['available'] is True
    assert 'local_explanation' in json_data['data']

def test_explain_model_missing_model_id(client, setup_lime):
    data = {
        "dataset_path": setup_lime["dataset_path"],
        "feature_columns": setup_lime["feature_columns"],
        "row_index": 0
    }
    
    response = client.post('/api/lime/explain', json=data)
    assert response.status_code == 400
    
    json_data = response.get_json()
    assert json_data['status'] == 'error'
    assert 'model_id is required' in json_data['message']

def test_explain_model_invalid_row(client, setup_lime):
    data = {
        "model_id": setup_lime["model_id"],
        "dataset_path": setup_lime["dataset_path"],
        "feature_columns": setup_lime["feature_columns"],
        "row_index": "not_an_int"
    }
    
    response = client.post('/api/lime/explain', json=data)
    assert response.status_code == 400
    
    json_data = response.get_json()
    assert json_data['status'] == 'error'
    assert 'row_index must be an integer' in json_data['message']
