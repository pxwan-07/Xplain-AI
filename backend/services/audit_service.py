from models import db
from models.audit import Audit
import uuid
from datetime import datetime, timezone

class AuditService:
    VALID_STATUSES = ['draft', 'in_progress', 'completed']

    @classmethod
    def _validate_uuid(cls, val):
        try:
            uuid_obj = uuid.UUID(val)
            return str(uuid_obj) == val
        except ValueError:
            return False

    @classmethod
    def create_audit(cls, state):
        if not state or not isinstance(state, dict):
            return None, "Invalid audit state"

        audit_id = state.get("auditId")
        if not audit_id or not cls._validate_uuid(audit_id):
            return None, "Invalid or missing auditId"

        name = state.get("name", "Untitled Audit")
        if isinstance(name, str):
            name = name.strip()
            name = name[:100] if name else "Untitled Audit"
        else:
            name = "Untitled Audit"
        status = state.get("status", "draft")
        
        if status not in cls.VALID_STATUSES:
            return None, f"Invalid status: {status}"

        # Clean up some keys that we shouldn't persist if we don't want them overriding root
        # Actually, the user says "audit_state stores the complete JSON-serializable analysis state"
        # Let's persist the full state
        
        now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        created_at = state.get("createdAt", now)
        updated_at = now

        audit = Audit(
            audit_id=audit_id,
            name=name,
            status=status,
            created_at=created_at,
            updated_at=updated_at,
            audit_state=state
        )

        try:
            db.session.add(audit)
            db.session.commit()
            return audit.to_dict(), None
        except Exception as e:
            db.session.rollback()
            return None, f"Database error: {str(e)}"

    @classmethod
    def get_audit(cls, audit_id):
        if not cls._validate_uuid(audit_id):
            return None, "Invalid auditId format"

        audit = Audit.query.filter_by(audit_id=audit_id).first()
        if not audit:
            return None, "Audit not found"

        return audit.to_dict(), None

    @classmethod
    def list_audits(cls):
        audits = Audit.query.order_by(Audit.created_at.desc()).all()
        result = []
        for a in audits:
            result.append({
                "auditId": a.audit_id,
                "name": a.name,
                "status": a.status,
                "createdAt": a.created_at,
                "updatedAt": a.updated_at
            })
        return result, None

    @classmethod
    def update_audit(cls, audit_id, state):
        if not cls._validate_uuid(audit_id):
            return None, "Invalid auditId format"

        if not state or not isinstance(state, dict):
            return None, "Invalid audit state"

        # Do not allow overriding auditId
        if state.get("auditId") and state.get("auditId") != audit_id:
            return None, "Audit ID in payload does not match URL"

        audit = Audit.query.filter_by(audit_id=audit_id).first()
        if not audit:
            return None, "Audit not found"

        status = state.get("status", audit.status)
        if status not in cls.VALID_STATUSES:
            return None, f"Invalid status: {status}"

        # Clean/trim name if provided
        if "name" in state:
            raw_name = state.get("name")
            if isinstance(raw_name, str):
                trimmed = raw_name.strip()
                if trimmed:
                    audit.name = trimmed[:100]
            elif raw_name is not None:
                audit.name = str(raw_name).strip()[:100]

        audit.status = status

        # Merge state into existing audit_state to preserve all previous analysis,
        # dataset info, model artifacts, verdicts, etc.
        if isinstance(audit.audit_state, dict):
            updated_state = dict(audit.audit_state)
            updated_state.update(state)
            updated_state["name"] = audit.name
            updated_state["status"] = audit.status
            audit.audit_state = updated_state
        else:
            audit.audit_state = state

        audit.updated_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

        try:
            db.session.commit()
            return audit.to_dict(), None
        except Exception as e:
            db.session.rollback()
            return None, f"Database error: {str(e)}"

    @classmethod
    def delete_audit(cls, audit_id):
        if not cls._validate_uuid(audit_id):
            return False, "Invalid auditId format"

        audit = Audit.query.filter_by(audit_id=audit_id).first()
        if not audit:
            return False, "Audit not found"

        try:
            db.session.delete(audit)
            db.session.commit()
            from services.artifact_service import ArtifactService
            ArtifactService.delete_audit_artifacts(audit_id)
            return True, None
        except Exception as e:
            db.session.rollback()
            return False, f"Database error: {str(e)}"
