import os
import json
import pytest
import io
import pickle
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from app import create_app
from config import Config

@pytest.fixture
def client(tmpdir):
    Config.MODELS_FOLDER = str(tmpdir.mkdir("models"))
    Config.UPLOAD_FOLDER = str(tmpdir.mkdir("uploads"))
    app = create_app()
    app.config['TESTING'] = True
    with app.test_client() as client:
        yield client

def create_valid_model_bytes():
    # Simple model
    df = pd.DataFrame({"a": [1,2,3], "b": [4,5,6], "target": [0,1,0]})
    X = df[["a", "b"]]
    y = df["target"]
    clf = RandomForestClassifier(n_estimators=5, random_state=42)
    clf.fit(X, y)
    
    buffer = io.BytesIO()
    pickle.dump(clf, buffer)
    buffer.seek(0)
    return buffer.read()

def test_upload_model_valid(client):
    data = {
        'file': (io.BytesIO(create_valid_model_bytes()), 'model.pkl')
    }
    
    response = client.post('/api/shap/upload-model', data=data, content_type='multipart/form-data')
    assert response.status_code == 200
    
    json_data = response.get_json()
    assert json_data['status'] == 'success'
    assert 'model_id' in json_data['data']
    assert json_data['data']['has_predict'] is True

def test_upload_model_invalid_extension(client):
    data = {
        'file': (io.BytesIO(b"dummy"), 'model.txt')
    }
    response = client.post('/api/shap/upload-model', data=data, content_type='multipart/form-data')
    assert response.status_code == 400
    
    json_data = response.get_json()
    assert json_data['status'] == 'error'
    assert 'Unsupported file type' in json_data['message']

def test_explain_model_missing_params(client):
    # Missing dataset
    data = {
        "model_id": "1234",
        "feature_columns": ["a"]
    }
    response = client.post('/api/shap/explain', json=data)
    assert response.status_code == 400
    assert "dataset_path is required" in response.get_json()['message']
