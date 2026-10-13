import os
import pytest
import pandas as pd
import numpy as np
from services.profiling_service import ProfilingService
from services.model_service import ModelService
from services.fairness_service import FairnessService

def test_profiling_different_datasets_produce_different_targets():
    """Verify different datasets automatically discover their respective targets and features."""
    # Dataset 1: Credit risk
    df_credit = pd.DataFrame({
        "customer_id": [f"CUST_{i}" for i in range(100)],
        "age": np.random.randint(20, 60, size=100),
        "income": np.random.randint(20000, 100000, size=100),
        "credit_score": np.random.randint(300, 850, size=100),
        "default": np.random.choice([0, 1], size=100)
    })
    profile_credit = ProfilingService.profile_dataset(df_credit)
    assert profile_credit["recommended_target"] == "default"
    assert "customer_id" not in profile_credit["feature_columns"]
    assert any(e["column"] == "customer_id" for e in profile_credit["excluded_columns"])

    # Dataset 2: Healthcare diabetes
    df_health = pd.DataFrame({
        "patient_id": [f"PT_{i}" for i in range(100)],
        "gender": np.random.choice(["Male", "Female"], size=100),
        "blood_pressure": np.random.randint(70, 140, size=100),
        "bmi": np.random.uniform(18.0, 35.0, size=100),
        "diabetes": np.random.choice([0, 1], size=100)
    })
    profile_health = ProfilingService.profile_dataset(df_health)
    assert profile_health["recommended_target"] == "diabetes"
    assert "patient_id" not in profile_health["feature_columns"]
    assert any(e["column"] == "patient_id" for e in profile_health["excluded_columns"])
    assert any(s["column"] == "gender" for s in profile_health["sensitive_column_candidates"])

def test_profiling_no_hardcoded_hired():
    """Ensure no hardcoding for 'hired' — works equally with 'churn', 'status', 'promoted'."""
    df_churn = pd.DataFrame({
        "user_uuid": [f"uuid_{i}" for i in range(50)],
        "tenure_months": np.random.randint(1, 48, size=50),
        "monthly_charges": np.random.uniform(20.0, 100.0, size=50),
        "churn": np.random.choice(["Yes", "No"], size=50)
    })
    profile = ProfilingService.profile_dataset(df_churn)
    assert profile["recommended_target"] == "churn"
    assert "churn" in [c["column"] for c in profile["target_candidates"]]
    assert "user_uuid" not in profile["feature_columns"]

def test_profiling_id_and_constant_columns_excluded():
    """Identifier and constant columns must be detected and excluded with explicit reasons."""
    df = pd.DataFrame({
        "candidate_id": [f"ID_{i}" for i in range(40)],
        "company": ["TechCorp"] * 40, # Constant
        "skills_score": np.random.randint(50, 100, size=40),
        "experience": np.random.randint(1, 10, size=40),
        "outcome": np.random.choice([0, 1], size=40)
    })
    profile = ProfilingService.profile_dataset(df)
    excluded_map = {e["column"]: e for e in profile["excluded_columns"]}
    
    assert "candidate_id" in excluded_map
    assert excluded_map["candidate_id"]["type"] == "identifier"
    assert "company" in excluded_map
    assert excluded_map["company"]["type"] == "constant"
    assert "skills_score" in profile["feature_columns"]
    assert "experience" in profile["feature_columns"]

def test_dataset_bias_audit_works_without_model(tmpdir):
    """Dataset Bias Audit operates directly on the dataset without requiring a trained model."""
    upload_dir = str(tmpdir)
    file_path = os.path.join(upload_dir, "campus_hiring.csv")
    
    # Degree (CSE vs MCA) with qualification scores and hiring outcome
    # CSE: 80% hired (8/10), MCA: 20% hired (2/10)
    cse_data = {"degree": ["CSE"] * 10, "skills_score": [85, 88, 90, 82, 80, 85, 87, 89, 92, 86], "hired": [1, 1, 1, 1, 1, 1, 1, 1, 0, 0]}
    mca_data = {"degree": ["MCA"] * 10, "skills_score": [85, 88, 90, 82, 80, 85, 87, 89, 92, 86], "hired": [1, 1, 0, 0, 0, 0, 0, 0, 0, 0]}
    
    df = pd.concat([pd.DataFrame(cse_data), pd.DataFrame(mca_data)], ignore_index=True)
    df.to_csv(file_path, index=False)

    config = {
        "protected_columns": ["degree"],
        "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 5
    }

    result, err = FairnessService.audit(file_path, [upload_dir], config)
    assert err is None
    assert result is not None
    assert result["reference_group"] == "CSE"
    assert not result["prediction_metrics"]["available"]
    
    # Group stats verification
    cse_stat = next(g for g in result["group_stats"] if g["group"] == "CSE")
    mca_stat = next(g for g in result["group_stats"] if g["group"] == "MCA")
    assert cse_stat["positive_rate"] == 80.0
    assert mca_stat["positive_rate"] == 20.0

    # Disparate impact: 20% / 80% = 0.25 (Potential disparity detected)
    mca_disp = next(d for d in result["disparities"] if d["group"] == "MCA")
    assert mca_disp["disparate_impact"]["value"] == pytest.approx(0.25, abs=0.01)
    assert mca_disp["disparate_impact"]["status"] == "WARNING"
    assert result["status"] == "review_required"

def test_conditional_disparity_diagnostic(tmpdir):
    """Verify conditional/matched disparity diagnostic controls for qualification indicators."""
    upload_dir = str(tmpdir)
    file_path = os.path.join(upload_dir, "conditional_cohort.csv")

    # Both groups have identical skills distributions, but disparate outcomes
    n = 30
    skills = [80, 85, 90] * 10
    df = pd.DataFrame({
        "degree": ["CSE"] * n + ["MCA"] * n,
        "skills_score": skills + skills,
        "experience_years": [2, 3, 4] * 20,
        "hired": [1, 1, 1] * 10 + [0, 0, 1] * 10
    })
    df.to_csv(file_path, index=False)

    config = {
        "protected_columns": ["degree"],
        "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 5
    }

    result, err = FairnessService.audit(file_path, [upload_dir], config)
    assert err is None
    assert result["conditional_disparity"]["available"] is True
    assert "skills_score" in result["conditional_disparity"]["qualification_features"]
    assert "observational diagnostic" in result["conditional_disparity"]["diagnostic_note"]
    # Check that summary uses non-causal language
    summary_text = result["conditional_disparity"]["summary"]
    assert "Potential proxy/conditional outcome disparity" in summary_text
    assert "causal discrimination" not in summary_text.lower() or "not" in summary_text.lower()

def test_model_fairness_uses_held_out_test_predictions(tmpdir):
    """When a baseline model is trained, fairness audit uses held-out test predictions."""
    upload_dir = str(tmpdir)
    file_path = os.path.join(upload_dir, "train_and_fairness.csv")

    n = 100
    df = pd.DataFrame({
        "candidate_id": [f"ID_{i}" for i in range(n)],
        "gender": np.random.choice(["Male", "Female"], size=n),
        "score1": np.random.normal(70, 10, size=n),
        "score2": np.random.normal(80, 5, size=n),
        "approved": np.random.choice([0, 1], size=n)
    })
    df.to_csv(file_path, index=False)

    # 1. Train baseline model
    model_config = {
        "target_column": "approved",
        "positive_label": 1,
        "audit_id": "test-audit-workflow"
    }
    train_res, train_err = ModelService.train_baseline(file_path, [upload_dir], model_config)
    assert train_err is None
    assert "candidate_id" not in train_res["features"]
    assert os.path.exists(train_res["test_predictions_path"])

    # 2. Run fairness with test predictions
    fairness_config = {
        "protected_columns": ["gender"],
        "target_column": "approved",
        "positive_label": 1,
        "test_predictions_path": train_res["test_predictions_path"],
        "prediction_column": train_res["prediction_column"],
        "minimum_group_size": 2
    }
    fair_res, fair_err = FairnessService.audit(file_path, [upload_dir], fairness_config)
    assert fair_err is None
    assert fair_res["prediction_metrics"]["available"] is True
    # Test that TPR/FPR are computed
    for g in fair_res["group_stats"]:
        assert "tpr" in g["predictions"]
        assert "fpr" in g["predictions"]


def test_baseline_training_excludes_high_cardinality_and_invalid_columns(tmpdir):
    """
    Regression test:
    Dataset containing high-cardinality identifier (PassengerId > 50 unique),
    target Approved, valid numerical/categorical predictors, constant column,
    all-null column, and email identifier.
    Verifies:
    1. Profiling correctly identifies invalid columns to exclude
    2. ModelService.train_baseline succeeds without 400 error
    3. Excluded columns are NOT in the trained feature list
    4. Required baseline model contract fields are returned
    """
    upload_dir = str(tmpdir)
    file_path = os.path.join(upload_dir, "test_dataset_phase3.csv")

    n = 120
    df = pd.DataFrame({
        "PassengerId": [f"ID_{i:04d}" for i in range(n)], # 120 unique strings (> 50 limit)
        "Email": [f"user_{i}@example.com" for i in range(n)],
        "Age": np.random.randint(20, 65, size=n),
        "Income": np.random.uniform(30000, 100000, size=n),
        "Department": np.random.choice(["HR", "Engineering", "Sales", "Marketing"], size=n),
        "ConstantCol": [1] * n,
        "AllMissingCol": [np.nan] * n,
        "Approved": np.random.choice([0, 1], size=n, p=[0.3, 0.7])
    })
    df.to_csv(file_path, index=False)

    # 1. Profiling
    profile = ProfilingService.profile_dataset(df)
    excluded_names = [e["column"] for e in profile["excluded_columns"]]
    assert "PassengerId" in excluded_names
    assert "Email" in excluded_names
    assert "ConstantCol" in excluded_names
    assert "AllMissingCol" in excluded_names

    # 2. Train baseline model directly (without passing explicit feature_columns)
    config = {
        "target_column": "Approved",
        "positive_label": 1,
        "audit_id": "test-regression-baseline-400"
    }
    train_res, train_err = ModelService.train_baseline(file_path, [upload_dir], config)
    assert train_err is None, f"Expected successful baseline training, got error: {train_err}"

    # 3. Assert excluded columns are NOT in the trained features
    trained_features = train_res["feature_columns"]
    assert "PassengerId" not in trained_features
    assert "Email" not in trained_features
    assert "ConstantCol" not in trained_features
    assert "AllMissingCol" not in trained_features
    assert "Approved" not in trained_features

    # Valid predictors must be retained
    assert "Age" in trained_features
    assert "Income" in trained_features
    assert "Department" in trained_features

    # 4. Assert contract fields
    assert "model_path" in train_res and os.path.exists(train_res["model_path"])
    assert "test_predictions_path" in train_res and os.path.exists(train_res["test_predictions_path"])
    assert train_res["target_column"] == "Approved"
    assert train_res["positive_label"] == 1
    assert train_res["negative_label"] == 0
    assert train_res["prediction_column"] == "baseline_prediction_label"
    assert "probability_column" in train_res
    assert train_res["model_name"] == "Xplain Baseline Model"
    assert train_res["model_type"] == "Logistic Regression"
    assert train_res["training_rows"] > 0
    assert train_res["test_rows"] > 0

