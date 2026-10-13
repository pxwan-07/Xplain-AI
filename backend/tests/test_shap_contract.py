import os
import json
import pytest
import pandas as pd
from app import create_app
from config import Config
from services.model_service import ModelService
from services.shap_service import ShapService

@pytest.fixture
def contract_setup(tmpdir):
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

    app = create_app(TestConfig)
    client = app.test_client()

    # Create standard binary classification test dataset
    df = pd.DataFrame({
        "age": [25, 30, 45, 50, 35, 40, 28, 52, 38, 42],
        "income": [50000, 60000, 80000, 100000, 75000, 90000, 52000, 110000, 78000, 85000],
        "experience": [2, 5, 10, 15, 8, 12, 3, 16, 9, 11],
        "approved": [0, 0, 1, 1, 0, 1, 0, 1, 0, 1]
    })
    data_path = os.path.join(uploads_dir, "contract_data.csv")
    df.to_csv(data_path, index=False)

    yield {
        "app": app,
        "client": client,
        "uploads_dir": uploads_dir,
        "models_dir": models_dir,
        "data_path": data_path,
        "df": df
    }

    Config.UPLOAD_FOLDER = orig_up
    Config.PROCESSED_FOLDER = orig_proc
    Config.MODELS_FOLDER = orig_mod
    Config.REPORTS_FOLDER = orig_rep


# ==============================================================================
# TEST A: Baseline training returns canonical feature_columns metadata
# ==============================================================================

def test_baseline_training_returns_canonical_feature_columns(contract_setup):
    """
    TEST A: Train baseline on arbitrary binary dataset.
    Asserts result contains canonical feature_columns as a non-empty list.
    Also preserves model_path, test_predictions_path, negative_label, probability_column.
    """
    data_path = contract_setup["data_path"]
    uploads_dir = contract_setup["uploads_dir"]

    config = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-contract-a"
    }

    result, err = ModelService.train_baseline(data_path, [uploads_dir], config)
    assert err is None
    assert result is not None

    # Canonical feature_columns contract
    assert "feature_columns" in result
    assert isinstance(result["feature_columns"], list)
    assert len(result["feature_columns"]) == 3
    assert result["feature_columns"] == ["age", "income", "experience"]

    # Backwards-compatible alias
    assert "features" in result
    assert result["features"] == result["feature_columns"]

    # Preserved required fields
    assert "model_path" in result
    assert "test_predictions_path" in result
    assert "target_column" in result
    assert "positive_label" in result
    assert "negative_label" in result
    assert result["negative_label"] == 0
    assert "prediction_column" in result
    assert "model_name" in result
    assert "model_type" in result
    assert "training_rows" in result
    assert "test_rows" in result


# ==============================================================================
# TEST B: Baseline response -> modelState -> SHAP payload contract
# ==============================================================================

def test_model_state_feature_columns_propagates_to_shap_payload(contract_setup):
    """
    TEST B: Verify modelState-compatible data transfers feature_columns to SHAP payload.
    Simulates ModelPerformance.jsx storing response -> SHAPAnalysis.jsx building request.
    """
    client = contract_setup["client"]
    data_path = contract_setup["data_path"]

    # 1. Train baseline via API endpoint
    train_res = client.post("/api/model/train-baseline", json={
        "filepath": data_path,
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-contract-b"
    })
    assert train_res.status_code == 200
    train_body = train_res.get_json()
    model_data = train_body["data"]

    # Verify API returned feature_columns
    assert "feature_columns" in model_data
    assert model_data["feature_columns"] == ["age", "income", "experience"]

    # 2. Simulate frontend state transition:
    # ModelPerformance.jsx: modelState = { status: 'baseline', data: model_data }
    model_state = {
        "status": "baseline",
        "data": model_data
    }

    # SHAPAnalysis.jsx: derives featureColumns from modelState.data.feature_columns
    feature_columns = model_state["data"]["feature_columns"]
    assert isinstance(feature_columns, list)
    assert len(feature_columns) > 0

    # Constructs SHAP request payload
    shap_payload = {
        "model_id": "baseline",
        "model_path": model_state["data"]["model_path"],
        "dataset_path": data_path,
        "filepath": data_path,
        "feature_columns": feature_columns,
        "audit_id": "audit-contract-b"
    }

    assert shap_payload["feature_columns"] == ["age", "income", "experience"]


# ==============================================================================
# TEST C: SHAP request with feature_columns=[] returns 400 SHAP_INVALID_INPUT
# ==============================================================================

def test_shap_request_empty_feature_columns_returns_400_invalid_input(contract_setup):
    """
    TEST C: SHAP request with feature_columns=[] is strictly rejected with
    HTTP 400 and error code SHAP_INVALID_INPUT.
    """
    client = contract_setup["client"]
    data_path = contract_setup["data_path"]

    train_res = client.post("/api/model/train-baseline", json={
        "filepath": data_path,
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-contract-c"
    })
    model_data = train_res.get_json()["data"]

    # Send empty feature_columns list
    resp = client.post("/api/shap/explain", json={
        "model_id": "baseline",
        "model_path": model_data["model_path"],
        "dataset_path": data_path,
        "filepath": data_path,
        "feature_columns": [],
        "audit_id": "audit-contract-c"
    })
    assert resp.status_code == 400
    body = resp.get_json()
    assert body["success"] is False
    assert body["error_code"] == "SHAP_INVALID_INPUT"
    assert body["error"]["code"] == "SHAP_INVALID_INPUT"
    assert "feature_columns must be a non-empty list" in body["error"]["message"]


# ==============================================================================
# TEST D: Full baseline -> SHAP integration succeeds using canonical features
# ==============================================================================

def test_full_baseline_to_shap_integration_succeeds(contract_setup):
    """
    TEST D: Full end-to-end integration:
    Train baseline model -> use returned feature_columns -> run SHAP analysis -> 200 OK.
    """
    client = contract_setup["client"]
    data_path = contract_setup["data_path"]

    # 1. Train baseline
    train_res = client.post("/api/model/train-baseline", json={
        "filepath": data_path,
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-contract-d"
    })
    assert train_res.status_code == 200
    model_data = train_res.get_json()["data"]

    # 2. Call SHAP explain with canonical feature_columns
    shap_res = client.post("/api/shap/explain", json={
        "model_id": "baseline",
        "model_path": model_data["model_path"],
        "dataset_path": model_data["test_predictions_path"],
        "filepath": model_data["test_predictions_path"],
        "feature_columns": model_data["feature_columns"],
        "audit_id": "audit-contract-d"
    })
    assert shap_res.status_code == 200
    shap_body = shap_res.get_json()
    assert shap_body["status"] == "success"
    assert shap_body["data"]["available"] is True
    assert "global_importance" in shap_body["data"]
    assert len(shap_body["data"]["global_importance"]) == 3
