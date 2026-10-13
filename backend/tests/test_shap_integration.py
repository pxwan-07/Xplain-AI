import os
import pytest
import pandas as pd
import numpy as np
import joblib
import sklearn.pipeline
from services.model_service import ModelService
from services.shap_service import ShapService

@pytest.fixture
def sample_dataset(tmpdir):
    """Generate an arbitrary dataset with numerical/categorical features."""
    np.random.seed(42)
    n = 100
    df = pd.DataFrame({
        'age': np.random.randint(20, 60, size=n),
        'income': np.random.normal(50000, 15000, size=n),
        'experience': np.random.randint(1, 20, size=n),
        'gender': np.random.choice(['Male', 'Female', 'Other'], size=n),
        'education': np.random.choice(['HighSchool', 'Bachelors', 'Masters'], size=n),
        'approved': np.random.choice(['Yes', 'No'], size=n)
    })
    # Add a few missing values to test robustness
    df.loc[10, 'income'] = np.nan
    df.loc[20, 'gender'] = np.nan

    filepath = os.path.join(tmpdir, "test_dataset.csv")
    df.to_csv(filepath, index=False)
    
    from config import Config
    Config.UPLOAD_FOLDER = str(tmpdir)
    Config.MODELS_FOLDER = str(tmpdir)
    Config.PROCESSED_FOLDER = str(tmpdir)
    
    return filepath, str(tmpdir)

def test_shap_baseline_integration(sample_dataset):
    filepath, upload_folder = sample_dataset
    
    # 1. Train the baseline model
    config = {
        "target_column": "approved",
        "positive_label": "Yes",
        "drop_columns": [],
        "audit_id": "test-shap-audit-1"
    }
    result, err = ModelService.train_baseline(filepath, [upload_folder], config)
    assert err is None
    assert result is not None
    
    model_path = result["model_path"]
    test_preds_path = result["test_predictions_path"]
    feature_columns = result["features"]
    
    assert os.path.exists(model_path)
    assert os.path.exists(test_preds_path)
    
    # 2. Verify model Pipeline
    model = joblib.load(model_path)
    assert isinstance(model, sklearn.pipeline.Pipeline)
    preprocessor = model[:-1]
    
    # 3. Real SHAP Execution Test
    shap_result, shap_err = ShapService.run_shap_analysis(
        model_id="baseline",
        dataset_path=test_preds_path,
        feature_columns=feature_columns,
        max_display=20,
        model_path=model_path
    )
    
    assert shap_err is None
    assert shap_result is not None
    assert shap_result["available"] is True
    
    # 4. Verify Transformed Feature Names & Categorical
    summary = shap_result["summary"]
    global_importance = shap_result["global_importance"]
    
    # Should contain transformed features like gender_... and income
    feature_names = [x["feature"] for x in global_importance]
    assert any("age" in f for f in feature_names)
    assert any("income" in f for f in feature_names)
    assert any("gender_" in f for f in feature_names)
    assert any("education_" in f for f in feature_names)
    
    # Check transformed dimensionality matches
    if hasattr(preprocessor, 'get_feature_names_out'):
        expected_features = len(preprocessor.get_feature_names_out())
        assert summary["n_features"] == expected_features

def test_shap_priority_model_path(sample_dataset):
    filepath, upload_folder = sample_dataset
    
    config = {
        "target_column": "approved",
        "positive_label": "Yes",
        "drop_columns": [],
        "audit_id": "test-shap-audit-2"
    }
    result, _ = ModelService.train_baseline(filepath, [upload_folder], config)
    
    # model_id is invalid, but model_path is provided natively
    shap_result, shap_err = ShapService.run_shap_analysis(
        model_id="invalid_legacy_id",
        dataset_path=result["test_predictions_path"],
        feature_columns=result["features"],
        model_path=result["model_path"]
    )
    
    assert shap_err is None
    assert shap_result is not None
    assert shap_result["available"] is True

def test_shap_missing_path_fails(sample_dataset):
    filepath, upload_folder = sample_dataset
    
    # Provide no valid model_id or model_path
    shap_result, shap_err = ShapService.run_shap_analysis(
        model_id="invalid_id",
        dataset_path=filepath,
        feature_columns=["age", "income"],
        model_path=None
    )
    
    assert shap_err is not None
    assert shap_result is None

def test_shap_invalid_feature_columns(sample_dataset):
    filepath, upload_folder = sample_dataset
    config = {
        "target_column": "approved",
        "positive_label": "Yes",
        "drop_columns": [],
        "audit_id": "test-shap-audit-3"
    }
    result, _ = ModelService.train_baseline(filepath, [upload_folder], config)
    
    shap_result, shap_err = ShapService.run_shap_analysis(
        model_id="baseline",
        dataset_path=result["test_predictions_path"],
        feature_columns=["invalid_column_name"],
        model_path=result["model_path"]
    )
    
    assert shap_err is not None
    assert shap_result is None
    assert "not found in dataset" in shap_err
