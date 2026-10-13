import os
import pytest
import pandas as pd
import numpy as np
import joblib
from services.model_service import ModelService
from services.shap_service import ShapService
from services.fairness_service import FairnessService
from config import Config

@pytest.fixture
def test_environment(tmpdir):
    """Set up isolated directories for test uploads and models."""
    upload_dir = str(tmpdir.mkdir("uploads"))
    models_dir = str(tmpdir.mkdir("models"))
    processed_dir = str(tmpdir.mkdir("processed"))

    Config.UPLOAD_FOLDER = upload_dir
    Config.MODELS_FOLDER = models_dir
    Config.PROCESSED_FOLDER = processed_dir

    # Create a realistic test dataset
    np.random.seed(42)
    n = 100
    df = pd.DataFrame({
        "age": np.random.randint(20, 60, size=n),
        "income": np.random.normal(50000, 15000, size=n),
        "gender": np.random.choice(["Male", "Female"], size=n),
        "education": np.random.choice(["Bachelors", "Masters"], size=n),
        "approved": np.random.choice([0, 1], size=n)
    })
    filepath = os.path.join(upload_dir, "dataset.csv")
    df.to_csv(filepath, index=False)

    return filepath, upload_dir, models_dir


def test_1_single_audit_artifact_creation(test_environment):
    """TEST 1: Train baseline for audit A. Verify model and prediction artifacts exist, are scoped, and readable."""
    filepath, upload_dir, models_dir = test_environment

    config = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-A"
    }

    result, err = ModelService.train_baseline(filepath, [upload_dir], config)
    assert err is None
    assert result is not None

    model_path = result["model_path"]
    test_preds_path = result["test_predictions_path"]

    # Verify paths are scoped to audit A
    assert "audit-A_baseline_model.joblib" in model_path
    assert "audit-A_baseline_test_predictions.csv" in test_preds_path

    # Verify files physically exist
    assert os.path.exists(model_path)
    assert os.path.exists(test_preds_path)

    # Verify model is readable and is a valid estimator
    model = joblib.load(model_path)
    assert hasattr(model, "predict")

    # Verify prediction dataframe is readable
    pred_df = pd.read_csv(test_preds_path)
    assert "baseline_prediction_label" in pred_df.columns
    assert len(pred_df) > 0


def test_2_two_audit_isolation(test_environment):
    """TEST 2: Train baseline for audit-A and audit-B. Verify complete file isolation."""
    filepath, upload_dir, models_dir = test_environment

    # 1. Train Audit A
    config_a = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-A"
    }
    result_a, err_a = ModelService.train_baseline(filepath, [upload_dir], config_a)
    assert err_a is None
    model_path_a = result_a["model_path"]
    preds_path_a = result_a["test_predictions_path"]

    # Read content from Audit A predictions to compare later
    preds_df_a_initial = pd.read_csv(preds_path_a)

    # 2. Train Audit B
    config_b = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-B"
    }
    result_b, err_b = ModelService.train_baseline(filepath, [upload_dir], config_b)
    assert err_b is None
    model_path_b = result_b["model_path"]
    preds_path_b = result_b["test_predictions_path"]

    # Assert paths differ
    assert model_path_a != model_path_b
    assert preds_path_a != preds_path_b

    # Assert audit A model still exists after audit B training
    assert os.path.exists(model_path_a)
    assert os.path.exists(preds_path_a)

    # Assert audit B artifacts exist separately
    assert os.path.exists(model_path_b)
    assert os.path.exists(preds_path_b)

    # Assert Audit A file content was not overwritten by Audit B
    preds_df_a_current = pd.read_csv(preds_path_a)
    pd.testing.assert_frame_equal(preds_df_a_initial, preds_df_a_current)


def test_3_same_audit_retraining(test_environment):
    """TEST 3: Retrain within the SAME audit. Verify valid deterministic replacement without leakage."""
    filepath, upload_dir, models_dir = test_environment

    config_1 = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-A"
    }
    result_1, err_1 = ModelService.train_baseline(filepath, [upload_dir], config_1)
    assert err_1 is None

    path_1_model = result_1["model_path"]
    path_1_preds = result_1["test_predictions_path"]

    # Retrain audit-A
    config_2 = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-A"
    }
    result_2, err_2 = ModelService.train_baseline(filepath, [upload_dir], config_2)
    assert err_2 is None

    path_2_model = result_2["model_path"]
    path_2_preds = result_2["test_predictions_path"]

    # Overwrite in place for the same audit
    assert path_1_model == path_2_model
    assert path_1_preds == path_2_preds
    assert os.path.exists(path_2_model)
    assert os.path.exists(path_2_preds)


def test_4_path_traversal_protection(test_environment):
    """TEST 4: Malicious audit IDs must fail validation safely and never escape storage."""
    filepath, upload_dir, models_dir = test_environment

    malicious_ids = [
        "../evil",
        "../../evil",
        "foo/../../evil",
        "foo/bar",
        "foo\\bar",
        "/absolute/path",
        "evil..name",
        "evil/id",
        ""
    ]

    for bad_id in malicious_ids:
        config = {
            "target_column": "approved",
            "positive_label": 1,
            "audit_id": bad_id
        }
        result, err = ModelService.train_baseline(filepath, [upload_dir], config)
        assert err is not None, f"Expected failure for malicious audit_id: {bad_id}"
        assert result is None
        assert "Invalid audit_id" in err or "path traversal" in err


def test_5_fairness_integration(test_environment):
    """TEST 5: Train audit A & B. Verify fairness consumes audit A's predictions, even after B is trained."""
    filepath, upload_dir, models_dir = test_environment

    # 1. Train Audit A
    config_a = {"target_column": "approved", "positive_label": 1, "audit_id": "audit-A"}
    res_a, err_a = ModelService.train_baseline(filepath, [upload_dir], config_a)
    assert err_a is None

    fairness_config_a = {
        "protected_columns": ["gender"],
        "target_column": "approved",
        "positive_label": 1,
        "prediction_column": res_a["prediction_column"],
        "test_predictions_path": res_a["test_predictions_path"]
    }

    # Run fairness on A
    fair_res_a1, fair_err_a1 = FairnessService.audit(
        filepath, [upload_dir, models_dir], fairness_config_a
    )
    assert fair_err_a1 is None
    assert fair_res_a1["prediction_metrics"]["available"] is True

    # 2. Train Audit B
    config_b = {"target_column": "approved", "positive_label": 1, "audit_id": "audit-B"}
    res_b, err_b = ModelService.train_baseline(filepath, [upload_dir], config_b)
    assert err_b is None

    # 3. Run fairness for A again using A's prediction path
    fair_res_a2, fair_err_a2 = FairnessService.audit(
        filepath, [upload_dir, models_dir], fairness_config_a
    )
    assert fair_err_a2 is None
    assert fair_res_a2["prediction_metrics"]["available"] is True
    assert fair_res_a2["group_stats"] == fair_res_a1["group_stats"]


def test_6_shap_integration(test_environment):
    """TEST 6: Train audit A & B. Verify SHAP consumes audit A's model, even after B is trained."""
    filepath, upload_dir, models_dir = test_environment

    # 1. Train Audit A
    config_a = {"target_column": "approved", "positive_label": 1, "audit_id": "audit-A"}
    res_a, err_a = ModelService.train_baseline(filepath, [upload_dir], config_a)
    assert err_a is None

    # Run SHAP for Audit A
    shap_res_a1, shap_err_a1 = ShapService.run_shap_analysis(
        model_id="audit-A",
        dataset_path=res_a["test_predictions_path"],
        feature_columns=res_a["features"],
        model_path=res_a["model_path"]
    )
    assert shap_err_a1 is None
    assert shap_res_a1["available"] is True

    # 2. Train Audit B
    config_b = {"target_column": "approved", "positive_label": 1, "audit_id": "audit-B"}
    res_b, err_b = ModelService.train_baseline(filepath, [upload_dir], config_b)
    assert err_b is None

    # 3. Run SHAP for Audit A again using audit A's explicit model_path
    shap_res_a2, shap_err_a2 = ShapService.run_shap_analysis(
        model_id="audit-A",
        dataset_path=res_a["test_predictions_path"],
        feature_columns=res_a["features"],
        model_path=res_a["model_path"]
    )
    assert shap_err_a2 is None
    assert shap_res_a2["available"] is True
    assert shap_res_a2["global_importance"] == shap_res_a1["global_importance"]


def test_7_explicit_model_path_priority(test_environment):
    """TEST 7: Preserve priority of explicit model_path over model_id."""
    filepath, upload_dir, models_dir = test_environment

    config = {"target_column": "approved", "positive_label": 1, "audit_id": "audit-A"}
    res, err = ModelService.train_baseline(filepath, [upload_dir], config)
    assert err is None

    # Provide explicit model_path alongside an arbitrary/bogus model_id
    shap_res, shap_err = ShapService.run_shap_analysis(
        model_id="completely_bogus_model_id",
        dataset_path=res["test_predictions_path"],
        feature_columns=res["features"],
        model_path=res["model_path"]
    )
    assert shap_err is None
    assert shap_res is not None
    assert shap_res["available"] is True
