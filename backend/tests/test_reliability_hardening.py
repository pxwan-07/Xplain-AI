import os
import io
import time
import json
import pytest
import pandas as pd
import numpy as np
from app import create_app
from config import Config
from models import db
from models.audit import Audit
from services.model_service import ModelService
from services.shap_service import ShapService
from services.artifact_service import ArtifactService

@pytest.fixture
def test_setup(tmpdir):
    models_dir = str(tmpdir.mkdir("models"))
    uploads_dir = str(tmpdir.mkdir("uploads"))
    reports_dir = str(tmpdir.mkdir("reports"))

    orig_attrs = {
        "MODELS_FOLDER": Config.MODELS_FOLDER,
        "UPLOAD_FOLDER": Config.UPLOAD_FOLDER,
        "REPORTS_FOLDER": Config.REPORTS_FOLDER,
        "MAX_SHAP_ROWS": Config.MAX_SHAP_ROWS,
        "MAX_SHAP_BACKGROUND_ROWS": Config.MAX_SHAP_BACKGROUND_ROWS,
        "MAX_CATEGORICAL_CARDINALITY": Config.MAX_CATEGORICAL_CARDINALITY,
        "ARTIFACT_RETENTION_DAYS": Config.ARTIFACT_RETENTION_DAYS
    }
    Config.MODELS_FOLDER = models_dir
    Config.UPLOAD_FOLDER = uploads_dir
    Config.REPORTS_FOLDER = reports_dir
    Config.MAX_SHAP_ROWS = 50
    Config.MAX_SHAP_BACKGROUND_ROWS = 20
    Config.MAX_CATEGORICAL_CARDINALITY = 50
    Config.ARTIFACT_RETENTION_DAYS = 30

    class ReliabilityConfig(Config):
        TESTING = True
        AUTH_ENABLED = False
        MODELS_FOLDER = models_dir
        UPLOAD_FOLDER = uploads_dir
        REPORTS_FOLDER = reports_dir
        MAX_CATEGORICAL_CARDINALITY = 50
        MAX_SHAP_ROWS = 50
        MAX_SHAP_BACKGROUND_ROWS = 20
        ARTIFACT_RETENTION_DAYS = 30
        SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"

    app = create_app(ReliabilityConfig)
    with app.app_context():
        db.create_all()
        yield {
            "app": app,
            "client": app.test_client(),
            "models_dir": models_dir,
            "uploads_dir": uploads_dir,
            "reports_dir": reports_dir,
            "config": ReliabilityConfig
        }
        db.session.remove()
        db.drop_all()

    for k, v in orig_attrs.items():
        setattr(Config, k, v)


# ==============================================================================
# 1. MODEL TRAINING EDGE CASE TESTS
# ==============================================================================

def test_single_class_target_fails_cleanly(test_setup):
    """Target column containing only one unique class fails with TARGET_SINGLE_CLASS."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "single_class.csv")
    df = pd.DataFrame({"age": [20, 30, 40], "approved": [1, 1, 1]})
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "audit-test-single-class"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err is not None
    assert err["code"] == "TARGET_SINGLE_CLASS"
    assert "exactly two usable classes" in err["message"]
    assert err["details"]["class_count"] == 1

def test_constant_target_fails_cleanly(test_setup):
    """Target column containing a constant string fails with TARGET_SINGLE_CLASS."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "constant_target.csv")
    df = pd.DataFrame({"val": [1, 2, 3], "target": ["YES", "YES", "YES"]})
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": "YES",
        "audit_id": "audit-test-constant"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err["code"] == "TARGET_SINGLE_CLASS"

def test_dataset_too_small_fails_cleanly(test_setup):
    """Dataset with fewer than 2 samples fails with DATASET_TOO_SMALL."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "tiny.csv")
    df = pd.DataFrame({"feat": [1], "target": [1]})
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-test-tiny"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err["code"] in ["TARGET_SINGLE_CLASS", "DATASET_TOO_SMALL"]

def test_insufficient_class_samples_fails_cleanly(test_setup):
    """Dataset where minority class has only 1 sample fails with INSUFFICIENT_CLASS_SAMPLES."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "insufficient_minority.csv")
    df = pd.DataFrame({
        "feat": [1, 2, 3, 4, 5],
        "target": [1, 1, 1, 1, 0]  # Only one '0'
    })
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-test-strat"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err["code"] == "INSUFFICIENT_CLASS_SAMPLES"
    assert "Minority class has too few samples" in err["message"]

def test_severe_imbalance_warning_diagnostic(test_setup):
    """Extreme class imbalance (< 5% minority) trains but surfaces warning diagnostic."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "imbalanced.csv")
    # 96 class 1, 4 class 0 (4% minority, >= 2 samples so training works)
    targets = [1] * 96 + [0] * 4
    features = list(range(100))
    df = pd.DataFrame({"feature1": features, "target": targets})
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-test-imbalance"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert err is None
    assert result is not None
    assert any("Severe class imbalance" in d for d in result.get("diagnostics", []))

def test_all_null_feature_dropped_with_diagnostic(test_setup):
    """Feature columns containing 100% null values are safely dropped with diagnostic."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "null_feature.csv")
    df = pd.DataFrame({
        "valid_num": [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
        "all_null_col": [None] * 10,
        "target": [1, 0, 1, 0, 1, 0, 1, 0, 1, 0]
    })
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-test-null-feat"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert err is None
    assert result is not None
    assert "all_null_col" not in result["features"]
    assert any("all_null_col" in d for d in result.get("diagnostics", []))

def test_no_valid_features_fails_cleanly(test_setup):
    """When all feature columns are entirely null, training fails with NO_VALID_FEATURES."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "only_null_features.csv")
    df = pd.DataFrame({
        "null1": [None, None, None, None, None, None],
        "null2": [np.nan, np.nan, np.nan, np.nan, np.nan, np.nan],
        "target": [1, 0, 1, 0, 1, 0]
    })
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-test-no-features"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err["code"] == "NO_VALID_FEATURES"

def test_high_cardinality_categorical_fails_cleanly(test_setup):
    """Categorical column exceeding MAX_CATEGORICAL_CARDINALITY fails with HIGH_CARDINALITY_FEATURE."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "high_card.csv")
    # 60 distinct categories (> default 50)
    cats = [f"category_{i}" for i in range(60)]
    df = pd.DataFrame({
        "cat_col": cats,
        "target": ([1, 0] * 30)
    })
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-test-high-card"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err["code"] == "HIGH_CARDINALITY_FEATURE"
    assert err["details"]["max_allowed_cardinality"] == 50

def test_unsupported_feature_type_fails_cleanly(test_setup):
    """Datetime/timestamp columns fail with UNSUPPORTED_FEATURE_TYPE."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "datetime_col.csv")
    df = pd.DataFrame({
        "created_date": pd.date_range("2026-01-01", periods=10),
        "income": [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000],
        "target": [1, 0, 1, 0, 1, 0, 1, 0, 1, 0]
    })
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-test-unsupported-type"
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err["code"] == "UNSUPPORTED_FEATURE_TYPE"
    assert "created_date" in err["details"]["unsupported_columns"]

def test_missing_audit_id_fails_cleanly(test_setup):
    """Calling train_baseline without audit_id fails with AUDIT_ID_REQUIRED."""
    uploads_dir = test_setup["uploads_dir"]
    file_path = os.path.join(uploads_dir, "normal.csv")
    df = pd.DataFrame({"x": [1, 2, 3, 4], "target": [1, 0, 1, 0]})
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": ""  # Missing/empty
    }
    result, err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert result is None
    assert err["code"] == "AUDIT_ID_REQUIRED"


# ==============================================================================
# 2. SHAP RESOURCE GUARDRAIL TESTS
# ==============================================================================

def test_shap_max_rows_enforced_and_sampled(test_setup):
    """Dataset exceeding MAX_SHAP_ROWS is deterministically sampled and exposes metadata."""
    uploads_dir = test_setup["uploads_dir"]
    models_dir = test_setup["models_dir"]

    # 100 rows (> MAX_SHAP_ROWS which is configured to 50 in fixture)
    np.random.seed(42)
    n = 100
    df = pd.DataFrame({
        "age": np.random.randint(20, 60, size=n),
        "income": np.random.randint(30000, 90000, size=n),
        "target": np.random.choice([0, 1], size=n)
    })
    file_path = os.path.join(uploads_dir, "shap_large.csv")
    df.to_csv(file_path, index=False)

    config = {
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "audit-shap-sampling"
    }
    train_res, train_err = ModelService.train_baseline(file_path, [uploads_dir], config)
    assert train_err is None

    shap_res, shap_err = ShapService.run_shap_analysis(
        model_id="baseline",
        dataset_path=train_res["test_predictions_path"],
        feature_columns=["age", "income"],
        model_path=train_res["model_path"]
    )
    assert shap_err is None
    assert shap_res["available"] is True
    summary = shap_res["summary"]
    assert "requested_rows" in summary
    assert summary["configured_max_rows"] == 50
    assert summary["explained_rows"] <= 50

def test_shap_deterministic_sampling(test_setup):
    """Running SHAP twice on the same sampled dataset produces identical results."""
    uploads_dir = test_setup["uploads_dir"]
    np.random.seed(42)
    n = 80
    df = pd.DataFrame({
        "f1": np.random.randn(n),
        "f2": np.random.randn(n),
        "target": np.random.choice([0, 1], size=n)
    })
    file_path = os.path.join(uploads_dir, "shap_det.csv")
    df.to_csv(file_path, index=False)

    config = {"target_column": "target", "positive_label": 1, "audit_id": "audit-shap-det"}
    train_res, _ = ModelService.train_baseline(file_path, [uploads_dir], config)

    res1, _ = ShapService.run_shap_analysis("baseline", train_res["test_predictions_path"], ["f1", "f2"], model_path=train_res["model_path"])
    res2, _ = ShapService.run_shap_analysis("baseline", train_res["test_predictions_path"], ["f1", "f2"], model_path=train_res["model_path"])

    assert res1["global_importance"] == res2["global_importance"]
    assert res1["local_samples"] == res2["local_samples"]

def test_shap_resource_limit_zero_valid_rows(test_setup):
    """Dataset with all NaNs in feature columns returns clean error without traceback."""
    uploads_dir = test_setup["uploads_dir"]
    train_df = pd.DataFrame({"f1": list(range(10)), "target": [1, 0] * 5})
    train_path = os.path.join(uploads_dir, "train_ok.csv")
    train_df.to_csv(train_path, index=False)
    config = {"target_column": "target", "positive_label": 1, "audit_id": "audit-shap-res-limit"}
    train_res, train_err = ModelService.train_baseline(train_path, [uploads_dir], config)
    assert train_err is None

    df = pd.DataFrame({
        "f1": [None, np.nan, None],
        "target": [1, 0, 1]
    })
    file_path = os.path.join(uploads_dir, "shap_nan.csv")
    df.to_csv(file_path, index=False)

    shap_res, shap_err = ShapService.run_shap_analysis(
        "baseline",
        file_path,
        ["f1"],
        model_path=train_res["model_path"]
    )
    assert shap_res is None
    assert shap_err is not None
    assert "No valid rows remain" in str(shap_err)

def test_shap_background_limit_enforced_and_deterministic(test_setup):
    from sklearn.neighbors import KNeighborsClassifier
    uploads_dir = test_setup["uploads_dir"]
    models_dir = test_setup["models_dir"]

    original_bg = getattr(Config, "MAX_SHAP_BACKGROUND_ROWS", 50)
    Config.MAX_SHAP_BACKGROUND_ROWS = 15

    try:
        np.random.seed(42)
        n = 60
        df = pd.DataFrame({
            "feat_a": np.random.randn(n),
            "feat_b": np.random.randn(n),
            "target": np.random.choice([0, 1], size=n)
        })
        data_path = os.path.join(uploads_dir, "shap_bg_test.csv")
        df.to_csv(data_path, index=False)

        # KNeighborsClassifier triggers KernelExplainer
        knn = KNeighborsClassifier(n_neighbors=3)
        knn.fit(df[["feat_a", "feat_b"]], df["target"])

        model_id = "test-bg-knn"
        model_path = os.path.join(models_dir, f"{model_id}_model.joblib")
        import joblib
        joblib.dump(knn, model_path)

        # 1. Direct explainer check: background rows strictly capped at 15
        explainer, explainer_name, exp_err = ShapService._choose_explainer(knn, df[["feat_a", "feat_b"]])
        assert exp_err is None
        assert explainer_name == "KernelExplainer"
        assert explainer.data.data.shape[0] == 15

        # 2. Run analysis twice to prove deterministic sampling
        res1, err1 = ShapService.run_shap_analysis(model_id, data_path, ["feat_a", "feat_b"], model_path=model_path)
        res2, err2 = ShapService.run_shap_analysis(model_id, data_path, ["feat_a", "feat_b"], model_path=model_path)
        assert err1 is None
        assert err2 is None
        assert res1["available"] is True
        assert res1["explainer_type"] == "KernelExplainer"
        assert res1["summary"]["configured_max_background_rows"] == 15
        assert res1["summary"]["background_rows"] == 15
        assert res1["global_importance"] == res2["global_importance"]
    finally:
        Config.MAX_SHAP_BACKGROUND_ROWS = original_bg

def test_shap_unsupported_estimator_fails_cleanly(test_setup):
    """Non-standard or unsupported estimator fails cleanly without traceback and returns machine-readable error code."""
    uploads_dir = test_setup["uploads_dir"]
    models_dir = test_setup["models_dir"]
    client = test_setup["client"]

    df = pd.DataFrame({"f1": [1.0, 2.0, 3.0, 4.0], "target": [0, 1, 0, 1]})
    data_path = os.path.join(uploads_dir, "unsupported_est_data.csv")
    df.to_csv(data_path, index=False)

    # Object without predict() method saved as model
    broken_obj = {"not_a_model": True}
    model_id = "unsupported-model-1"
    model_path = os.path.join(models_dir, f"{model_id}_model.joblib")
    import joblib
    joblib.dump(broken_obj, model_path)

    # Call service directly
    res, err = ShapService.run_shap_analysis(
        model_id=model_id,
        dataset_path=data_path,
        feature_columns=["f1"],
        model_path=model_path
    )
    assert res is None
    assert err is not None
    assert err["code"] == "SHAP_UNSUPPORTED_MODEL"
    assert "predict()" in str(err)

    # Call route /api/shap/explain
    resp = client.post("/api/shap/explain", json={
        "model_id": model_id,
        "model_path": model_path,
        "dataset_path": data_path,
        "feature_columns": ["f1"]
    })
    assert resp.status_code == 400
    body = resp.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "SHAP_UNSUPPORTED_MODEL"
    assert "predict()" in body["error"]["message"]
    # Verify no raw traceback leaked
    raw_text = resp.get_data(as_text=True)
    assert "Traceback" not in raw_text


# ==============================================================================
# 3. STRUCTURED ERROR CONTRACT ROUTE TESTS
# ==============================================================================

def test_structured_error_shape_and_no_traceback(test_setup):
    """Failed route returns structured {success: false, error: {code, message, details}} without traceback."""
    client = test_setup["client"]
    res = client.post("/api/model/train-baseline", json={
        "filepath": "/nonexistent/path.csv",
        "target_column": "target",
        "positive_label": 1,
        "audit_id": "test-audit"
    })
    assert res.status_code == 400
    body = res.get_json()
    assert body["success"] is False
    assert "error" in body
    assert body["error"]["code"] == "FILE_NOT_FOUND"
    assert "Invalid or missing file" in body["error"]["message"]
    # Verify no raw traceback in response text
    data_text = res.get_data(as_text=True)
    assert "Traceback" not in data_text
    assert "Traceback (most recent call last)" not in data_text


# ==============================================================================
# 4. ARTIFACT LIFECYCLE & RETENTION TESTS
# ==============================================================================

def test_artifact_cleanup_removes_orphaned(test_setup):
    """Artifacts belonging to deleted/nonexistent audits are safely cleaned up."""
    models_dir = test_setup["models_dir"]
    orphaned_model = os.path.join(models_dir, "orphan-uuid-123_baseline_model.joblib")
    with open(orphaned_model, "w") as f:
        f.write("mock model")

    # Run cleanup
    res = ArtifactService.cleanup_artifacts(retention_days=30, dry_run=False, models_dir=models_dir)
    assert res["scanned_files"] >= 1
    deleted_names = [d["file"] for d in res["deleted_files"]]
    assert "orphan-uuid-123_baseline_model.joblib" in deleted_names
    assert not os.path.exists(orphaned_model)

def test_artifact_cleanup_preserves_active(test_setup):
    """Artifacts belonging to active audits in database are preserved under retention age."""
    models_dir = test_setup["models_dir"]
    import uuid
    active_audit_id = str(uuid.uuid4())

    # Insert active audit into SQLite DB
    audit = Audit(
        audit_id=active_audit_id,
        name="Active Audit",
        status="completed",
        created_at="2026-10-09T00:00:00Z",
        updated_at="2026-10-09T00:00:00Z",
        audit_state={"auditId": active_audit_id}
    )
    db.session.add(audit)
    db.session.commit()

    # Create model artifact for active audit
    active_model = os.path.join(models_dir, f"{active_audit_id}_baseline_model.joblib")
    with open(active_model, "w") as f:
        f.write("active model data")

    # Run cleanup
    res = ArtifactService.cleanup_artifacts(retention_days=30, dry_run=False, models_dir=models_dir)
    retained_names = [r["file"] for r in res["retained_files"]]
    assert f"{active_audit_id}_baseline_model.joblib" in retained_names
    assert os.path.exists(active_model)

def test_artifact_cleanup_preserves_unrelated_files(test_setup):
    """Unrelated files like .gitkeep or custom text notes are never deleted."""
    models_dir = test_setup["models_dir"]
    gitkeep = os.path.join(models_dir, ".gitkeep")
    notes = os.path.join(models_dir, "readme.txt")
    with open(gitkeep, "w") as f:
        f.write("")
    with open(notes, "w") as f:
        f.write("custom notes")

    res = ArtifactService.cleanup_artifacts(retention_days=30, dry_run=False, models_dir=models_dir)
    assert os.path.exists(gitkeep)
    assert os.path.exists(notes)

def test_artifact_cleanup_idempotent(test_setup):
    """Repeated cleanup runs are completely safe and idempotent."""
    models_dir = test_setup["models_dir"]
    res1 = ArtifactService.cleanup_artifacts(retention_days=30, dry_run=False, models_dir=models_dir)
    res2 = ArtifactService.cleanup_artifacts(retention_days=30, dry_run=False, models_dir=models_dir)
    assert res1["errors"] == []
    assert res2["errors"] == []

def test_delete_audit_cleans_artifacts(test_setup):
    """Deleting an audit via AuditService immediately deletes its associated model artifacts."""
    import uuid
    from services.audit_service import AuditService
    models_dir = test_setup["models_dir"]
    audit_id = str(uuid.uuid4())

    AuditService.create_audit({
        "auditId": audit_id,
        "name": "Audit to delete",
        "status": "draft"
    })

    model_path = os.path.join(models_dir, f"{audit_id}_baseline_model.joblib")
    preds_path = os.path.join(models_dir, f"{audit_id}_baseline_test_predictions.csv")
    with open(model_path, "w") as f:
        f.write("model")
    with open(preds_path, "w") as f:
        f.write("preds")

    assert os.path.exists(model_path)
    assert os.path.exists(preds_path)

    # Delete the audit
    success, err = AuditService.delete_audit(audit_id)
    assert success is True
    assert err is None
    assert not os.path.exists(model_path)
    assert not os.path.exists(preds_path)
