import pytest
from app import create_app
import json

@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    with app.test_client() as client:
        yield client

def test_generate_report_route(client):
    data = {
        "dataset": {"filename": "test.csv"}
    }
    response = client.post('/api/report/generate', json=data)
    assert response.status_code == 200
    json_data = response.get_json()
    assert json_data['status'] == 'success'
    assert 'report_id' in json_data['data']
    
def test_download_report_invalid_id(client):
    response = client.get('/api/report/invalid-id/download')
    assert response.status_code == 404
