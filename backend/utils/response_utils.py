from flask import jsonify, g, has_request_context

def success_response(data, message="Success", status_code=200, request_id=None):
    req_id = request_id
    if req_id is None and has_request_context():
        req_id = getattr(g, 'request_id', None)

    response = {
        "status": "success",
        "message": message,
        "data": data,
        "request_id": req_id
    }
    return jsonify(response), status_code

def error_response(message="An error occurred", status_code=400, code=None, details=None, request_id=None):
    req_id = request_id
    if req_id is None and has_request_context():
        req_id = getattr(g, 'request_id', None)

    error_code = code or "ERROR"
    response = {
        "status": "error",
        "message": message,
        "success": False,
        "error_code": error_code,
        "request_id": req_id,
        "error": {
            "code": error_code,
            "message": message,
            "details": details or {},
            "request_id": req_id
        }
    }
    return jsonify(response), status_code

