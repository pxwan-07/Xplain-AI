import pytest
from app import create_app
from models import db
from services.audit_service import AuditService
from models.audit import Audit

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

def test_create_audit(app):
    state = {
        "auditId": "123e4567-e89b-12d3-a456-426614174000",
        "name": "Test Audit",
        "status": "draft"
    }
    audit_dict, err = AuditService.create_audit(state)
    assert err is None
    assert audit_dict["auditId"] == state["auditId"]
    assert audit_dict["name"] == state["name"]
    assert audit_dict["status"] == state["status"]

def test_create_audit_invalid_uuid(app):
    state = {
        "auditId": "invalid-uuid",
        "name": "Test",
        "status": "draft"
    }
    audit_dict, err = AuditService.create_audit(state)
    assert audit_dict is None
    assert "Invalid or missing auditId" in err

def test_get_audit(app):
    uuid_str = "223e4567-e89b-12d3-a456-426614174000"
    state = {"auditId": uuid_str, "status": "draft"}
    AuditService.create_audit(state)
    
    audit_dict, err = AuditService.get_audit(uuid_str)
    assert err is None
    assert audit_dict["auditId"] == uuid_str

def test_update_audit(app):
    uuid_str = "323e4567-e89b-12d3-a456-426614174000"
    state = {"auditId": uuid_str, "status": "draft", "dataset": None}
    AuditService.create_audit(state)
    
    new_state = {"auditId": uuid_str, "status": "in_progress", "dataset": {"rows": 100}}
    audit_dict, err = AuditService.update_audit(uuid_str, new_state)
    
    assert err is None
    assert audit_dict["status"] == "in_progress"
    assert audit_dict["audit_state"]["dataset"]["rows"] == 100
    
def test_delete_audit(app):
    uuid_str = "423e4567-e89b-12d3-a456-426614174000"
    state = {"auditId": uuid_str, "status": "draft"}
    AuditService.create_audit(state)
    
    success, err = AuditService.delete_audit(uuid_str)
    assert success is True
    
    audit_dict, err = AuditService.get_audit(uuid_str)
    assert audit_dict is None
    assert "Audit not found" in err
