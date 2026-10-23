from flask import Blueprint, request
from services.audit_service import AuditService
from utils.response_utils import success_response, error_response

audit_bp = Blueprint('audit', __name__)

@audit_bp.route('/', methods=['POST'])
def create_audit():
    data = request.get_json()
    if not data:
        return error_response("Missing JSON payload", 400)
    
    audit_dict, err = AuditService.create_audit(data)
    if err:
        return error_response(err, 400)
        
    return success_response({"audit": audit_dict}, status_code=201)

@audit_bp.route('/', methods=['GET'])
def list_audits():
    audits, err = AuditService.list_audits()
    if err:
        return error_response(err, 500)
    return success_response({"audits": audits}, 200)

@audit_bp.route('/<audit_id>', methods=['GET'])
def get_audit(audit_id):
    audit_dict, err = AuditService.get_audit(audit_id)
    if err:
        if err == "Audit not found":
            return error_response(err, 404)
        return error_response(err, 400)
    return success_response({"audit": audit_dict}, 200)

@audit_bp.route('/<audit_id>', methods=['PUT'])
def update_audit(audit_id):
    data = request.get_json()
    if not data:
        return error_response("Missing JSON payload", 400)
        
    audit_dict, err = AuditService.update_audit(audit_id, data)
    if err:
        if err == "Audit not found":
            return error_response(err, 404)
        return error_response(err, 400)
    return success_response({"audit": audit_dict}, 200)

@audit_bp.route('/<audit_id>', methods=['DELETE'])
def delete_audit(audit_id):
    success, err = AuditService.delete_audit(audit_id)
    if not success:
        if err == "Audit not found":
            # Idempotent DELETE: resource is already deleted / not present
            return success_response({"message": "Audit already deleted"}, 200)
        return error_response(err, 400)
    return success_response({"message": "Audit deleted successfully"}, 200)
