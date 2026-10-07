import os
import pytest
import pandas as pd
from services.fairness_service import FairnessService

def create_fairness_dataset(filepath):
    df = pd.DataFrame({
        "gender": ["Male", "Male", "Female", "Female", "Female", "Male"],
        "hired": [1, 1, 1, 0, 0, 0],
        "prediction": [1, 0, 1, 1, 0, 0],
        "age": [25, 30, 22, 35, 40, 28]
    })
    df.to_csv(filepath, index=False)

def create_fairness_dataset_zero_ref(filepath):
    df = pd.DataFrame({
        "race": ["White", "White", "Black", "Black"],
        "approved": [0, 0, 1, 1]
    })
    df.to_csv(filepath, index=False)

def test_config_options(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_fair.csv")
    create_fairness_dataset(file_path)

    options, error = FairnessService.get_config_options(file_path, [upload_folder])
    assert error is None
    assert "gender" in options["suggested_sensitive_columns"]
    assert "hired" in options["suggested_target_columns"]

def test_fairness_audit_basic(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_fair.csv")
    create_fairness_dataset(file_path)

    config = {
        "sensitive_column": "gender",
        "target_column": "hired",
        "positive_label": 1
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    assert result["status"] in ["no_major_disparity_detected", "review_required"]
    assert not result["prediction_metrics"]["available"]
    
    # Male: 2 positive out of 3 = 66.6%
    # Female: 1 positive out of 3 = 33.3%
    # Reference group should default to Male (highest rate)
    assert result["reference_group"] == "Male"
    
    male_stat = next(g for g in result["group_stats"] if g["group"] == "Male")
    female_stat = next(g for g in result["group_stats"] if g["group"] == "Female")
    assert male_stat["positive_rate"] == pytest.approx(66.666, abs=0.1)
    assert female_stat["positive_rate"] == pytest.approx(33.333, abs=0.1)
    
    female_disp = next(d for d in result["disparities"] if d["group"] == "Female")
    assert female_disp["demographic_parity_difference"] == pytest.approx(-0.333, abs=0.01)
    assert female_disp["disparate_impact"]["value"] == pytest.approx(0.5, abs=0.01)

def test_fairness_audit_with_predictions(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_fair.csv")
    create_fairness_dataset(file_path)

    config = {
        "sensitive_column": "gender",
        "target_column": "hired",
        "positive_label": 1,
        "prediction_column": "prediction"
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    assert result["prediction_metrics"]["available"]
    
    female_stat = next(g for g in result["group_stats"] if g["group"] == "Female")
    
    # Female data:
    # 1: hired=1, pred=1 (TP=1)
    # 2: hired=0, pred=1 (FP=1)
    # 3: hired=0, pred=0 (TN=1)
    # FN=0
    assert female_stat["predictions"]["tp"] == 1
    assert female_stat["predictions"]["fp"] == 1
    assert female_stat["predictions"]["tn"] == 1
    assert female_stat["predictions"]["fn"] == 0
    assert female_stat["predictions"]["tpr"] == 1.0 # 1/(1+0)
    assert female_stat["predictions"]["fpr"] == 0.5 # 1/(1+1)
    assert female_stat["predictions"]["precision"] == 0.5 # 1/(1+1)

def test_fairness_audit_zero_reference_rate(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_zero.csv")
    create_fairness_dataset_zero_ref(file_path)

    config = {
        "sensitive_column": "race",
        "target_column": "approved",
        "positive_label": 1,
        "reference_group": "White"
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    assert result["reference_group"] == "White"
    
    black_disp = next(d for d in result["disparities"] if d["group"] == "Black")
    assert black_disp["disparate_impact"]["value"] is None
    assert black_disp["disparate_impact"]["status"] == "undefined"

def test_invalid_path(tmpdir):
    upload_folder = str(tmpdir)
    config = {
        "sensitive_column": "race",
        "target_column": "approved",
        "positive_label": 1
    }
    _, error = FairnessService.audit("/etc/passwd", [upload_folder], config)
    assert error == "Invalid or missing file."
