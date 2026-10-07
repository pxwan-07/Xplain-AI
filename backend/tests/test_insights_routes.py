import json
import pytest
from app import create_app

@pytest.fixture
def client():
    app = create_app()
    app.config['TESTING'] = True
    
    with app.test_client() as client:
        yield client

def test_generate_insights_success(client):
    data = {
        "quality": {
            "summary": {
                "missing_percentage": 10.0
            }
        }
    }
    
    response = client.post('/api/insights/generate', json=data)
    assert response.status_code == 200
    
    json_data = response.get_json()
    assert json_data['status'] == 'success'
    assert 'insights' in json_data['data']
    assert len(json_data['data']['insights']) > 0

def test_generate_insights_empty_payload(client):
    response = client.post('/api/insights/generate', json={})
    assert response.status_code == 400
    
    json_data = response.get_json()
    assert json_data['status'] == 'error'
    assert 'Expected audit state' in json_data['message']

def test_generate_insights_invalid_payload(client):
    response = client.post('/api/insights/generate', json=[1, 2, 3])
    assert response.status_code == 400
    
    json_data = response.get_json()
    assert json_data['status'] == 'error'
