import os
import io
import json
import pytest
import pandas as pd
from app import create_app
from config import Config

class SecurityTestConfig(Config):
    TESTING = True
    AUTH_ENABLED = False
    API_KEY = "super-secret-production-key-12345"
    CORS_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
    UPLOAD_FOLDER = os.path.join(Config.UPLOAD_FOLDER, "test_security_uploads")

@pytest.fixture
def app():
    os.makedirs(SecurityTestConfig.UPLOAD_FOLDER, exist_ok=True)
    app = create_app(SecurityTestConfig)
    return app

@pytest.fixture
def client(app):
    with app.test_client() as client:
        yield client

@pytest.fixture
def sample_csv():
    df = pd.DataFrame({"age": [25, 30, 45], "income": [50000, 60000, 80000], "approved": [1, 0, 1]})
    return io.BytesIO(df.to_csv(index=False).encode("utf-8"))

@pytest.fixture
def sample_excel():
    df = pd.DataFrame({"age": [25, 30], "income": [50000, 60000], "approved": [1, 0]})
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        df.to_excel(writer, index=False)
    output.seek(0)
    return output


# ==============================================================================
# A. CORS HARDENING TESTS
# ==============================================================================

def test_cors_allowed_origin(client):
    """Allowed origin receives Access-Control-Allow-Origin header."""
    res = client.get(
        "/api/health",
        headers={"Origin": "http://localhost:5173"}
    )
    assert res.status_code == 200
    assert res.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"

def test_cors_disallowed_origin(client):
    """Disallowed origin does NOT receive Access-Control-Allow-Origin header."""
    res = client.get(
        "/api/health",
        headers={"Origin": "http://evil-attacker.example.com"}
    )
    assert res.status_code == 200
    assert res.headers.get("Access-Control-Allow-Origin") is None

def test_cors_no_wildcard(client):
    """CORS response must not contain unrestricted wildcard in production/configured origins."""
    res = client.get(
        "/api/health",
        headers={"Origin": "http://localhost:5173"}
    )
    assert res.headers.get("Access-Control-Allow-Origin") != "*"

def test_cors_preflight_restricted_headers(client):
    """Preflight OPTIONS request permits required headers: X-API-Key, Authorization, Content-Type."""
    res = client.open(
        "/api/health",
        method="OPTIONS",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "X-API-Key, Content-Type, Authorization"
        }
    )
    assert res.status_code == 200
    allowed_headers = res.headers.get("Access-Control-Allow-Headers", "")
    assert "X-API-Key" in allowed_headers or "x-api-key" in allowed_headers.lower()
    assert "Content-Type" in allowed_headers or "content-type" in allowed_headers.lower()
    assert "Authorization" in allowed_headers or "authorization" in allowed_headers.lower()


# ==============================================================================
# B. REQUEST SIZE / PAYLOAD ENFORCEMENT (HTTP 413)
# ==============================================================================

def test_request_size_oversized_payload_returns_413():
    """An oversized request exceeding MAX_CONTENT_LENGTH produces structured 413 JSON."""
    class SmallLimitConfig(SecurityTestConfig):
        MAX_CONTENT_LENGTH = 500  # 500 bytes limit

    small_app = create_app(SmallLimitConfig)
    with small_app.test_client() as small_client:
        oversized_data = b"X" * 2048  # 2KB > 500 bytes
        res = small_client.post(
            "/api/dataset/upload",
            data={"file": (io.BytesIO(oversized_data), "big.csv")},
            content_type="multipart/form-data"
        )
        assert res.status_code == 413
        assert res.is_json
        body = res.get_json()
        assert body["status"] == "error"
        assert "Request payload is too large" in body["message"]
        # Ensure no traceback is leaked
        assert "traceback" not in str(res.data).lower()


# ==============================================================================
# C. AUTHENTICATION TESTS (FAIL-CLOSED)
# ==============================================================================

def test_auth_disabled_allowed(client):
    """When AUTH_ENABLED=False, requests without API key proceed normally."""
    res = client.get("/api/audits/")
    assert res.status_code != 401

def test_auth_enabled_missing_key(app):
    """When AUTH_ENABLED=True, requests without credentials return 401."""
    app.config["AUTH_ENABLED"] = True
    app.config["API_KEY"] = "super-secret-key"
    with app.test_client() as auth_client:
        res = auth_client.get("/api/audits/")
        assert res.status_code == 401
        body = res.get_json()
        assert body["status"] == "error"
        assert "missing API key" in body["message"]

def test_auth_enabled_invalid_key(app):
    """When AUTH_ENABLED=True, invalid credentials return 401."""
    app.config["AUTH_ENABLED"] = True
    app.config["API_KEY"] = "super-secret-key"
    with app.test_client() as auth_client:
        res = auth_client.get(
            "/api/audits/",
            headers={"X-API-Key": "wrong-secret-key"}
        )
        assert res.status_code == 401
        body = res.get_json()
        assert body["status"] == "error"
        assert "Invalid API key" in body["message"]

def test_auth_enabled_valid_key_x_api_key(app):
    """When AUTH_ENABLED=True, valid X-API-Key header is accepted."""
    app.config["AUTH_ENABLED"] = True
    app.config["API_KEY"] = "super-secret-key"
    with app.test_client() as auth_client:
        res = auth_client.get(
            "/api/audits/",
            headers={"X-API-Key": "super-secret-key"}
        )
        assert res.status_code == 200

def test_auth_enabled_valid_key_bearer_auth(app):
    """When AUTH_ENABLED=True, valid Authorization: Bearer header is accepted."""
    app.config["AUTH_ENABLED"] = True
    app.config["API_KEY"] = "super-secret-key"
    with app.test_client() as auth_client:
        res = auth_client.get(
            "/api/audits/",
            headers={"Authorization": "Bearer super-secret-key"}
        )
        assert res.status_code == 200

def test_auth_enabled_missing_server_secret_fails_closed(app):
    """When AUTH_ENABLED=True but server API_KEY is empty/missing, fail closed with 500 error."""
    app.config["AUTH_ENABLED"] = True
    app.config["API_KEY"] = ""  # Missing/empty secret
    with app.test_client() as auth_client:
        res = auth_client.get(
            "/api/audits/",
            headers={"X-API-Key": "attempted-key"}
        )
        assert res.status_code == 500
        body = res.get_json()
        assert body["status"] == "error"
        assert "Authentication configuration error" in body["message"]

def test_auth_health_endpoint_bypasses_auth(app):
    """Health endpoint /api/health remains accessible for container probes even when auth is enabled."""
    app.config["AUTH_ENABLED"] = True
    app.config["API_KEY"] = "super-secret-key"
    with app.test_client() as auth_client:
        res = auth_client.get("/api/health")
        assert res.status_code == 200
        assert res.get_json()["status"] == "ok"


# ==============================================================================
# D. FILE UPLOAD HARDENING TESTS
# ==============================================================================

def test_upload_empty_filename_rejected(client):
    """Reject uploads with empty filename."""
    res = client.post(
        "/api/dataset/upload",
        data={"file": (io.BytesIO(b"data"), "")},
        content_type="multipart/form-data"
    )
    assert res.status_code == 400
    assert any(term in res.get_json()["message"].lower() for term in ["file", "filename", "empty"])

def test_upload_unsupported_extensions_rejected(client):
    """Executable and arbitrary script extensions are rejected for dataset upload."""
    for bad_ext in ["payload.sh", "malware.exe", "script.py", "archive.zip"]:
        res = client.post(
            "/api/dataset/upload",
            data={"file": (io.BytesIO(b"echo evil"), bad_ext)},
            content_type="multipart/form-data"
        )
        assert res.status_code == 400
        assert "unsupported" in res.get_json()["message"].lower()

def test_shap_model_upload_unsupported_extension_rejected(client):
    """SHAP model upload rejects non-model files like .py, .sh, .exe."""
    for bad_ext in ["script.py", "run.sh", "payload.exe"]:
        res = client.post(
            "/api/shap/upload-model",
            data={"file": (io.BytesIO(b"import os"), bad_ext)},
            content_type="multipart/form-data"
        )
        assert res.status_code == 400
        assert "unsupported" in res.get_json()["message"].lower()

def test_upload_valid_csv_accepted(client, sample_csv):
    """Valid CSV dataset upload is accepted and preserved."""
    res = client.post(
        "/api/dataset/upload",
        data={"file": (sample_csv, "clean_dataset.csv")},
        content_type="multipart/form-data"
    )
    assert res.status_code == 200
    assert res.get_json()["status"] == "success"

def test_upload_valid_excel_accepted(client, sample_excel):
    """Valid Excel dataset upload is accepted and preserved."""
    res = client.post(
        "/api/dataset/upload",
        data={"file": (sample_excel, "clean_dataset.xlsx")},
        content_type="multipart/form-data"
    )
    assert res.status_code == 200
    assert res.get_json()["status"] == "success"


# ==============================================================================
# E. PATH TRAVERSAL TESTS
# ==============================================================================

def test_path_traversal_relative_parent_rejected(client):
    """Parent traversal paths with ../ are rejected."""
    traversal_paths = [
        "../storage/uploads/evil.csv",
        "../../etc/passwd",
        "....//....//etc/passwd",
        "..\\..\\windows\\win.ini"
    ]
    for bad_path in traversal_paths:
        res = client.post(
            "/api/quality/analyze",
            data=json.dumps({"filepath": bad_path}),
            content_type="application/json"
        )
        assert res.status_code in [400, 404]

def test_path_traversal_absolute_path_outside_storage_rejected(client):
    """Absolute paths outside approved directories are rejected."""
    bad_absolute = "/etc/passwd"
    res = client.get(f"/api/preprocessing/analyze?filepath={bad_absolute}")
    assert res.status_code in [400, 404]
    assert any(term in res.get_json()["message"].lower() for term in ["invalid", "not found", "traversal"])

def test_report_download_path_traversal_rejected(client):
    """Report download rejects path traversal IDs."""
    bad_ids = ["../../etc/passwd", "..%2F..%2Fpasswd", "subdir/../../secret"]
    for bad_id in bad_ids:
        res = client.get(f"/api/report/{bad_id}/download")
        assert res.status_code in [400, 404]


# ==============================================================================
# F. ERROR LEAKAGE & SENSITIVE INFORMATION TESTS
# ==============================================================================

def test_error_responses_do_not_leak_secrets_or_tracebacks(app):
    """Security failures do not expose tracebacks, API keys, or stack information."""
    secret_key = "very-confidential-secret-key-999"
    app.config["AUTH_ENABLED"] = True
    app.config["API_KEY"] = secret_key

    with app.test_client() as auth_client:
        # Invalid auth request
        res = auth_client.get(
            "/api/audits/",
            headers={"X-API-Key": "wrong-key"}
        )
        assert res.status_code == 401
        data_str = res.get_data(as_text=True)
        assert secret_key not in data_str
        assert "Traceback" not in data_str
        assert "Traceback (most recent call last)" not in data_str

def test_500_handler_does_not_leak_traceback():
    """Internal server error handler returns clean JSON without traceback."""
    class ProdErrorConfig(SecurityTestConfig):
        TESTING = False
        PROPAGATE_EXCEPTIONS = False

    prod_app = create_app(ProdErrorConfig)
    @prod_app.route("/api/test-trigger-500")
    def trigger_error():
        raise RuntimeError("Confidential database connection failed at /var/secrets")

    with prod_app.test_client() as test_client:
        res = test_client.get("/api/test-trigger-500")
        assert res.status_code == 500
        data_str = res.get_data(as_text=True)
        assert "RuntimeError" not in data_str
        assert "Confidential database connection failed" not in data_str
        assert "Traceback" not in data_str
        body = res.get_json()
        assert body["status"] == "error"
        assert body["message"] == "Internal server error."
