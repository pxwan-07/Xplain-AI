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

def test_download_report_valid_pdf_contract(client):
    """
    Verify complete PDF response contract:
    1. HTTP status is 200
    2. Content-Type is application/pdf
    3. Content-Disposition contains attachment and filename ending in .pdf
    4. First bytes start with %PDF- magic bytes
    5. Body is non-empty
    """
    data = {
        "auditId": "audit-contract-test-123",
        "dataset": {"filename": "test.csv", "rows": 100, "columns": 5}
    }
    gen_res = client.post('/api/report/generate', json=data)
    assert gen_res.status_code == 200
    report_id = gen_res.get_json()['data']['report_id']

    # Download report
    dl_res = client.get(f'/api/report/{report_id}/download?audit_id=audit-contract-test-123')
    assert dl_res.status_code == 200
    assert dl_res.mimetype == 'application/pdf'
    assert 'attachment' in dl_res.headers.get('Content-Disposition', '')
    assert 'xplain_ai_audit_audit-contract-test-123.pdf' in dl_res.headers.get('Content-Disposition', '')
    assert dl_res.data.startswith(b'%PDF-')
    assert len(dl_res.data) > 1000
