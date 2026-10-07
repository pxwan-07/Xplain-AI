import os
import pytest
import io
import pandas as pd
from app import create_app
from config import Config

@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    app.config['UPLOAD_FOLDER'] = os.path.join(Config.UPLOAD_FOLDER, 'test_uploads')
    
    with app.test_client() as client:
        yield client
        
@pytest.fixture
def mock_csv():
    df = pd.DataFrame({
        "A": [1, 2, 3],
        "B": ["x", "y", "z"]
    })
    csv_content = df.to_csv(index=False)
    return io.BytesIO(csv_content.encode('utf-8'))

@pytest.fixture
def mock_excel():
    df = pd.DataFrame({
        "A": [1, 2, 3],
        "B": ["x", "y", "z"]
    })
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False)
    output.seek(0)
    return output

def test_upload_missing_file(client):
    response = client.post('/api/dataset/upload')
    assert response.status_code == 400
    assert response.json['message'] == "No file provided."

def test_upload_unsupported_file(client):
    data = {
        'file': (io.BytesIO(b"some text"), 'test.txt')
    }
    response = client.post('/api/dataset/upload', data=data, content_type='multipart/form-data')
    assert response.status_code == 400
    assert "Unsupported file type" in response.json['message']

def test_upload_valid_csv(client, mock_csv):
    data = {
        'file': (mock_csv, 'test.csv')
    }
    response = client.post('/api/dataset/upload', data=data, content_type='multipart/form-data')
    assert response.status_code == 200
    assert response.json['status'] == 'success'
    assert response.json['data']['filename'] == 'test.csv'
    assert response.json['data']['num_rows'] == 3
    assert response.json['data']['num_columns'] == 2

def test_upload_valid_excel(client, mock_excel):
    data = {
        'file': (mock_excel, 'test.xlsx')
    }
    response = client.post('/api/dataset/upload', data=data, content_type='multipart/form-data')
    assert response.status_code == 200
    assert response.json['status'] == 'success'
    assert response.json['data']['filename'] == 'test.xlsx'
    assert response.json['data']['num_rows'] == 3
    assert response.json['data']['num_columns'] == 2

def test_upload_empty_csv(client):
    data = {
        'file': (io.BytesIO(b""), 'empty.csv')
    }
    response = client.post('/api/dataset/upload', data=data, content_type='multipart/form-data')
    assert response.status_code == 400
    assert "empty" in response.json['message'].lower()
