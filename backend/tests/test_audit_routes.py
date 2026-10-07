import pytest
from app import create_app
from models import db
from services.audit_service import AuditService

@pytest.fixture
def app():
    app = create_app()
    app.config.update({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:"
    })
    with app.app_context():
        db.create_all()
        yield app
        db.session.remove()
        db.drop_all()

@pytest.fixture
def client(app):
    return app.test_client()

def test_create_audit_route(client):
    data = {
        "auditId": "123e4567-e89b-12d3-a456-426614174000",
        "name": "API Test",
        "status": "draft"
    }
    response = client.post('/api/audits/', json=data)
    assert response.status_code == 201
    json_data = response.get_json()
    assert json_data['status'] == 'success'
    assert json_data['data']['audit']['auditId'] == data['auditId']

def test_get_audit_route(client, app):
    uuid_str = "523e4567-e89b-12d3-a456-426614174000"
    with app.app_context():
        AuditService.create_audit({"auditId": uuid_str, "status": "draft"})
    
    response = client.get(f'/api/audits/{uuid_str}')
    assert response.status_code == 200
    json_data = response.get_json()
    assert json_data['data']['audit']['auditId'] == uuid_str

def test_update_audit_route(client, app):
    uuid_str = "623e4567-e89b-12d3-a456-426614174000"
    with app.app_context():
        AuditService.create_audit({"auditId": uuid_str, "status": "draft"})
        
    update_data = {"auditId": uuid_str, "status": "in_progress", "quality": {"score": 90}}
    response = client.put(f'/api/audits/{uuid_str}', json=update_data)
    
    assert response.status_code == 200
    json_data = response.get_json()
    assert json_data['data']['audit']['status'] == "in_progress"

def test_delete_audit_route(client, app):
    uuid_str = "723e4567-e89b-12d3-a456-426614174000"
    with app.app_context():
        AuditService.create_audit({"auditId": uuid_str, "status": "draft"})
        
    response = client.delete(f'/api/audits/{uuid_str}')
    assert response.status_code == 200
    
    response2 = client.get(f'/api/audits/{uuid_str}')
    assert response2.status_code == 404
