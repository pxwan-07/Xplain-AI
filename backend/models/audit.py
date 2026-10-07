from datetime import datetime
from models import db
from sqlalchemy.dialects.sqlite import JSON
from sqlalchemy.types import TypeDecorator, TEXT
import json

class JSONType(TypeDecorator):
    """
    Custom JSON type decorator to handle SQLite which doesn't have native JSON
    in older versions or if dialect isn't cleanly mapping it. 
    SQLAlchemy 2.0+ handles JSON but this is a safe fallback to TEXT for SQLite.
    """
    impl = TEXT
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is not None:
            return json.dumps(value)
        return value

    def process_result_value(self, value, dialect):
        if value is not None:
            return json.loads(value)
        return value

class Audit(db.Model):
    __tablename__ = 'audits'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    audit_id = db.Column(db.String(36), unique=True, nullable=False, index=True)
    name = db.Column(db.String(255), nullable=False, default="Untitled Audit")
    status = db.Column(db.String(50), nullable=False, default="draft")
    
    # Store complete audit state as JSON
    # We use a TypeDecorator to be dialect-agnostic (works for SQLite and Postgres)
    # SQLAlchemy's native db.JSON is also fine but TypeDecorator gives us absolute control
    audit_state = db.Column(JSONType, nullable=False)

    created_at = db.Column(db.String(50), nullable=False)
    updated_at = db.Column(db.String(50), nullable=False)

    def to_dict(self):
        return {
            "auditId": self.audit_id,
            "name": self.name,
            "status": self.status,
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
            "audit_state": self.audit_state
        }
