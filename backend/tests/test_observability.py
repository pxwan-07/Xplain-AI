import os
import io
import re
import json
import logging
import pytest
import pandas as pd
from app import create_app
from config import Config
from version import __version__, APP_NAME
from utils.logging_utils import scrub_sensitive_data, log_event

class LogCaptureHandler(logging.Handler):
    """Custom handler that records log records in memory for assertions."""
    def __init__(self):
        super().__init__()
        self.records = []

    def emit(self, record):
        self.records.append(record)

@pytest.fixture
def log_capture():
    handler = LogCaptureHandler()
    logger = logging.getLogger()
    logger.addHandler(handler)
    yield handler
    logger.removeHandler(handler)

@pytest.fixture
def test_setup(tmpdir):
    uploads_dir = str(tmpdir.mkdir("uploads"))
    processed_dir = str(tmpdir.mkdir("processed"))
    models_dir = str(tmpdir.mkdir("models"))
    reports_dir = str(tmpdir.mkdir("reports"))

    orig_up = Config.UPLOAD_FOLDER
    orig_proc = Config.PROCESSED_FOLDER
    orig_mod = Config.MODELS_FOLDER
    orig_rep = Config.REPORTS_FOLDER

    Config.UPLOAD_FOLDER = uploads_dir
    Config.PROCESSED_FOLDER = processed_dir
    Config.MODELS_FOLDER = models_dir
    Config.REPORTS_FOLDER = reports_dir

    class TestConfig(Config):
        TESTING = True
        UPLOAD_FOLDER = uploads_dir
        PROCESSED_FOLDER = processed_dir
        MODELS_FOLDER = models_dir
        REPORTS_FOLDER = reports_dir
        AUTH_ENABLED = False
        API_KEY = "test-api-key-12345"

    app = create_app(TestConfig)
    client = app.test_client()

    yield {
        "app": app,
        "client": client,
        "uploads_dir": uploads_dir,
        "models_dir": models_dir,
        "config_class": TestConfig
    }

    Config.UPLOAD_FOLDER = orig_up
    Config.PROCESSED_FOLDER = orig_proc
    Config.MODELS_FOLDER = orig_mod
    Config.REPORTS_FOLDER = orig_rep


# ==============================================================================
# A. REQUEST CORRELATION ID TESTS
# ==============================================================================

def test_request_id_generated_when_missing(test_setup):
    """When X-Request-ID is omitted, backend generates a UUID4 and returns it in headers."""
    client = test_setup["client"]
    res = client.get("/api/health")
    assert res.status_code == 200
    req_id = res.headers.get("X-Request-ID")
    assert req_id is not None
    # Validate UUID format
    assert re.match(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', req_id)

def test_request_id_preserved_when_valid(test_setup):
    """When a valid X-Request-ID header is provided, backend preserves and reflects it."""
    client = test_setup["client"]
    custom_id = "req-audit-trace-999"
    res = client.get("/api/health", headers={"X-Request-ID": custom_id})
    assert res.status_code == 200
    assert res.headers.get("X-Request-ID") == custom_id
    body = res.get_json()
    assert body.get("request_id") == custom_id

def test_request_id_sanitized_when_malformed(test_setup):
    """Oversized or malformed request IDs with special characters are replaced with a safe UUID."""
    client = test_setup["client"]
    malformed_id = "bad/id;drop table users;--" + ("x" * 200)
    res = client.get("/api/health", headers={"X-Request-ID": malformed_id})
    assert res.status_code == 200
    returned_id = res.headers.get("X-Request-ID")
    assert returned_id != malformed_id
    assert re.match(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', returned_id)

def test_request_id_in_structured_error(test_setup):
    """Handled error responses include request_id and error_code in response body."""
    client = test_setup["client"]
    res = client.post("/api/model/train-baseline", json={
        "filepath": "/nonexistent/test.csv",
        "target_column": "t",
        "positive_label": 1,
        "audit_id": "test-audit"
    }, headers={"X-Request-ID": "trace-err-123"})
    assert res.status_code == 400
    body = res.get_json()
    assert body["success"] is False
    assert body["request_id"] == "trace-err-123"
    assert "error_code" in body
    assert body["error"]["request_id"] == "trace-err-123"


# ==============================================================================
# B. LOGGING & SENSITIVE DATA SCRUBBING TESTS
# ==============================================================================

def test_scrub_sensitive_data():
    """Secrets, API keys, passwords, and tokens are scrubbed from operational dictionaries."""
    data = {
        "user_id": 42,
        "api_key": "super-secret-key-to-hide",
        "nested": {
            "password": "secret_password",
            "safe_param": "visible"
        },
        "token": "bearer-jwt-token"
    }
    scrubbed = scrub_sensitive_data(data)
    assert scrubbed["user_id"] == 42
    assert scrubbed["api_key"] == "[REDACTED]"
    assert scrubbed["nested"]["password"] == "[REDACTED]"
    assert scrubbed["nested"]["safe_param"] == "visible"
    assert scrubbed["token"] == "[REDACTED]"

def test_request_completion_logged_with_timing(test_setup):
    """Requests log completion event containing method, path, status, and duration_ms."""
    app = test_setup["app"]
    client = test_setup["client"]

    handler = LogCaptureHandler()
    app.logger.addHandler(handler)

    try:
        res = client.get("/api/ready", headers={"X-Request-ID": "req-timing-test"})
        assert res.status_code == 200

        # Find the request_completed log event
        events = [getattr(r, 'event', None) for r in handler.records]
        assert "request_completed" in events

        record = next(r for r in handler.records if getattr(r, 'event', None) == "request_completed")
        assert record.extra_data["path"] == "/api/ready"
        assert record.extra_data["status"] == 200
        assert "duration_ms" in record.extra_data
        assert record.extra_data["duration_ms"] >= 0
    finally:
        app.logger.removeHandler(handler)


# ==============================================================================
# C. HEALTH ENDPOINT TESTS
# ==============================================================================

def test_health_endpoint_response_shape(test_setup):
    """GET /api/health returns status ok, service, version, and request_id."""
    client = test_setup["client"]
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.get_json()
    assert body["status"] == "ok"
    assert body["service"] == APP_NAME
    assert body["version"] == __version__
    assert "request_id" in body
    assert res.headers.get("X-Request-ID") == body["request_id"]


# ==============================================================================
# D. READINESS ENDPOINT TESTS
# ==============================================================================

def test_readiness_endpoint_ready(test_setup):
    """GET /api/ready returns 200 with ready status when storage and database are healthy."""
    client = test_setup["client"]
    res = client.get("/api/ready")
    assert res.status_code == 200
    body = res.get_json()
    assert body["status"] == "ready"
    assert body["service"] == APP_NAME
    assert body["version"] == __version__
    assert "request_id" in body

def test_readiness_endpoint_not_ready_when_storage_unwritable(test_setup):
    """GET /api/ready returns 503 if storage folder is invalid or unwritable."""
    app = test_setup["app"]
    client = test_setup["client"]

    # Point uploads to an impossible path
    orig_folder = app.config["UPLOAD_FOLDER"]
    app.config["UPLOAD_FOLDER"] = "/nonexistent_root_dir/cannot_create/uploads"

    try:
        res = client.get("/api/ready")
        assert res.status_code == 503
        body = res.get_json()
        assert body["status"] == "not_ready"
        assert "Storage directory is not writable" in body["error"]
    finally:
        app.config["UPLOAD_FOLDER"] = orig_folder


# ==============================================================================
# E. CONFIGURATION VALIDATION TESTS
# ==============================================================================

def test_config_validation_valid():
    """Default valid configuration passes validation."""
    valid, err = Config.validate()
    assert valid is True
    assert err is None

def test_config_validation_invalid_numeric_limits():
    """Non-positive limits fail validation cleanly without exposing secrets."""
    class BadConfig(Config):
        MAX_SHAP_ROWS = -10

    valid, err = BadConfig.validate()
    assert valid is False
    assert "MAX_SHAP_ROWS must be a positive integer" in err

    class BadCardConfig(Config):
        MAX_CATEGORICAL_CARDINALITY = 0

    valid2, err2 = BadCardConfig.validate()
    assert valid2 is False
    assert "MAX_CATEGORICAL_CARDINALITY must be a positive integer" in err2

def test_config_validation_auth_enabled_missing_key():
    """AUTH_ENABLED=true without API_KEY fails validation."""
    class BadAuthConfig(Config):
        AUTH_ENABLED = True
        API_KEY = ""

    valid, err = BadAuthConfig.validate()
    assert valid is False
    assert "AUTH_ENABLED=true requires a non-empty API_KEY" in err


# ==============================================================================
# F. ERROR OBSERVABILITY & TRACEBACK PROTECTION
# ==============================================================================

def test_unexpected_exception_traceback_hidden_from_client(test_setup):
    """HTTP 500 does not leak Python traceback to client response while preserving request_id."""
    app = test_setup["app"]
    app.testing = False
    app.config['PROPAGATE_EXCEPTIONS'] = False
    client = app.test_client()

    # Register a temporary crashing route for test
    @app.route('/api/test-crash')
    def crash_route():
        raise RuntimeError("Secret internal database connection failed: sensitive_db_token_xyz")

    res = client.get('/api/test-crash', headers={"X-Request-ID": "crash-trace-456"})
    assert res.status_code == 500
    body = res.get_json()
    assert body["success"] is False
    assert body["error_code"] == "INTERNAL_SERVER_ERROR"
    assert body["request_id"] == "crash-trace-456"

    # Verify no raw traceback or secrets in response text
    raw_text = res.get_data(as_text=True)
    assert "Traceback" not in raw_text
    assert "RuntimeError" not in raw_text
    assert "sensitive_db_token_xyz" not in raw_text


# ==============================================================================
# G. EXPENSIVE OPERATION OBSERVABILITY TESTS
# ==============================================================================

def test_model_training_emits_operational_metadata(test_setup):
    """Baseline training emits model_training_completed with row counts and duration."""
    app = test_setup["app"]
    client = test_setup["client"]
    uploads_dir = test_setup["uploads_dir"]

    handler = LogCaptureHandler()
    app.logger.addHandler(handler)

    try:
        df = pd.DataFrame({"feat1": list(range(10)), "target": [1, 0] * 5})
        path = os.path.join(uploads_dir, "train_obs.csv")
        df.to_csv(path, index=False)

        res = client.post("/api/model/train-baseline", json={
            "filepath": path,
            "target_column": "target",
            "positive_label": 1,
            "audit_id": "audit-obs-model"
        }, headers={"X-Request-ID": "req-model-obs"})
        assert res.status_code == 200

        # Verify operational log event
        events = [getattr(r, 'event', None) for r in handler.records]
        assert "model_training_completed" in events
        record = next(r for r in handler.records if getattr(r, 'event', None) == "model_training_completed")
        assert record.extra_data["audit_id"] == "audit-obs-model"
        assert record.extra_data["status"] == "success"
        assert "duration_ms" in record.extra_data
        assert record.extra_data["duration_ms"] >= 0
    finally:
        app.logger.removeHandler(handler)

def test_shap_analysis_emits_operational_metadata(test_setup):
    """SHAP analysis emits shap_analysis_completed with rows analyzed and limits."""
    app = test_setup["app"]
    client = test_setup["client"]
    uploads_dir = test_setup["uploads_dir"]

    handler = LogCaptureHandler()
    app.logger.addHandler(handler)

    try:
        df = pd.DataFrame({"feat1": list(range(10)), "target": [1, 0] * 5})
        path = os.path.join(uploads_dir, "shap_obs.csv")
        df.to_csv(path, index=False)

        # Train baseline model first
        train_res = client.post("/api/model/train-baseline", json={
            "filepath": path,
            "target_column": "target",
            "positive_label": 1,
            "audit_id": "audit-obs-shap"
        })
        train_data = train_res.get_json()["data"]

        # Run SHAP
        shap_res = client.post("/api/shap/explain", json={
            "model_id": "baseline",
            "model_path": train_data["model_path"],
            "dataset_path": train_data["test_predictions_path"],
            "feature_columns": ["feat1"]
        }, headers={"X-Request-ID": "req-shap-obs"})
        assert shap_res.status_code == 200

        events = [getattr(r, 'event', None) for r in handler.records]
        assert "shap_analysis_completed" in events
        record = next(r for r in handler.records if getattr(r, 'event', None) == "shap_analysis_completed")
        assert record.extra_data["status"] == "success"
        assert "duration_ms" in record.extra_data
        assert "rows_analyzed" in record.extra_data
    finally:
        app.logger.removeHandler(handler)

def test_artifact_cleanup_emits_operational_metadata(test_setup):
    """Artifact cleanup emits artifact_cleanup_completed with scanned count and duration."""
    from services.artifact_service import ArtifactService
    models_dir = test_setup["models_dir"]

    handler = LogCaptureHandler()
    logger = logging.getLogger("xplain.artifacts")
    logger.setLevel(logging.INFO)
    logger.addHandler(handler)

    try:
        res = ArtifactService.cleanup_artifacts(retention_days=30, dry_run=False, models_dir=models_dir)
        assert "duration_ms" in res

        events = [getattr(r, 'event', None) for r in handler.records]
        assert "artifact_cleanup_completed" in events
        record = next(r for r in handler.records if getattr(r, 'event', None) == "artifact_cleanup_completed")
        assert "scanned_files" in record.extra_data
        assert "duration_ms" in record.extra_data
    finally:
        logger.removeHandler(handler)

def test_readiness_endpoint_not_ready_when_config_invalid(test_setup):
    """GET /api/ready returns 503 when app config validation state is invalid."""
    app = test_setup["app"]
    client = test_setup["client"]

    orig_status = app.config.get("CONFIG_VALID")
    app.config["CONFIG_VALID"] = False

    try:
        res = client.get("/api/ready")
        assert res.status_code == 503
        body = res.get_json()
        assert body["status"] == "not_ready"
        assert "Configuration is invalid" in body["error"]
    finally:
        app.config["CONFIG_VALID"] = orig_status
