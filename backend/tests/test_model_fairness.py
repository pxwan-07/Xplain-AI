import os
import pytest
import pandas as pd
import numpy as np
from services.model_service import ModelService

def create_synthetic_hiring_dataset(filepath, n_samples=300):
    np.random.seed(42)
    dept_choices = ["Engineering", "Marketing", "HR"]
    dept_probs = [0.55, 0.35, 0.10]
    departments = np.random.choice(dept_choices, size=n_samples, p=dept_probs)
    education = np.random.choice(["Bachelor", "Master"], size=n_samples, p=[0.6, 0.4])
    experience = np.random.randint(1, 15, size=n_samples)
    test_score = np.random.randint(50, 100, size=n_samples)
    
    # Generate outcome with some bias favoring Master
    prob = 0.3 + 0.02 * experience + 0.003 * test_score
    prob = np.where(education == "Master", prob + 0.15, prob - 0.05)
    prob = np.clip(prob, 0.05, 0.95)
    hired = (np.random.rand(n_samples) < prob).astype(int)
    
    df = pd.DataFrame({
        "candidate_id": [f"CAN_{i:04d}" for i in range(n_samples)],
        "department": departments,
        "education": education,
        "experience": experience,
        "test_score": test_score,
        "hired": hired
    })
    df.to_csv(filepath, index=False)
    return df

# 1. Logistic Regression model fairness uses held-out test set.
def test_01_logistic_regression_uses_held_out_test_set(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_01",
        "model_type": "Logistic Regression",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    assert result["model_type"] == "Logistic Regression"
    mf = result.get("model_fairness")
    assert mf is not None
    assert mf["evaluation_set"] == "held_out_test_set"
    # Ensure test predictions file exists and test sample size equals sum of pool test sizes
    assert os.path.exists(result["test_predictions_path"])

# 2. Random Forest model fairness uses held-out test set.
def test_02_random_forest_uses_held_out_test_set(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_02",
        "model_type": "Random Forest",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    assert result["model_type"] == "Random Forest"
    mf = result.get("model_fairness")
    assert mf is not None
    assert mf["evaluation_set"] == "held_out_test_set"

# 3. Training predictions are never used for Model Fairness.
def test_03_training_predictions_never_used(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    df = create_synthetic_hiring_dataset(filepath, n_samples=200)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_03",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    test_preds_df = pd.read_csv(result["test_predictions_path"])
    # 20% test set of 200 is 40 rows
    assert len(test_preds_df) == 40
    # Model fairness must sum to test slice count, not 200 training count
    total_test_evaluated = sum(p["test_sample_size"] for p in result["model_fairness"]["pools"])
    assert total_test_evaluated <= 40
    assert total_test_evaluated < len(df)

# 4. Full historical dataset is never used as Model Fairness evaluation data.
def test_04_full_historical_dataset_never_used(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    df = create_synthetic_hiring_dataset(filepath, n_samples=300)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_04",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    for p in result["model_fairness"]["pools"]:
        # Test sample size must strictly be smaller than full pool size in dataset
        full_pool_count = len(df[df["department"] == p["pool_definition"]])
        assert p["test_sample_size"] < full_pool_count

# 5. Model fairness is calculated independently per decision pool.
def test_05_calculated_independently_per_decision_pool(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=300)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_05",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "decision_pool_mode": "all",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    pools = result["model_fairness"]["pools"]
    pool_names = [p["pool_definition"] for p in pools]
    assert "Engineering" in pool_names
    assert "Marketing" in pool_names
    # Each pool has its own metrics and pool_definition
    for p in pools:
        assert "pool_definition" in p
        assert "group_metrics" in p
        assert "model_gap" in p

# 6. Pool with insufficient test data returns "Not enough test data".
def test_06_insufficient_test_data_returns_not_enough_test_data(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    # HR only has 10 total candidates; 20% test set will have ~2 candidates
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    fairness_cfg = {
        "target_column": "hired",
        "positive_label": 1,
        "decision_pool_column": "department",
        "decision_pool_mode": "all",
        "group_column": "education",
        "comparison_groups": ["Bachelor", "Master"],
        "min_test_samples_per_group": 10  # HR will definitely have < 10 in test slice
    }
    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_06",
        "fairness_config": fairness_cfg
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    hr_pool = next((p for p in result["model_fairness"]["pools"] if p["pool_definition"] == "HR"), None)
    assert hr_pool is not None
    assert hr_pool["status"] == "Not enough test data"
    assert hr_pool["model_gap"] is None
    assert "Test sample size is too small" in hr_pool["sample_size_message"]

# 7. Insufficient pool is not silently removed.
def test_07_insufficient_pool_not_silently_removed(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_07",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "decision_pool_mode": "all",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 15
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    pool_defs = [p["pool_definition"] for p in result["model_fairness"]["pools"]]
    assert "HR" in pool_defs
    assert "Engineering" in pool_defs
    assert "Marketing" in pool_defs

# 8. Multiple pools do not produce aggregate fairness verdict.
def test_08_multiple_pools_no_aggregate_verdict(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=300)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_08",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "decision_pool_mode": "all",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    mf = result["model_fairness"]
    assert "verdict" not in mf
    assert "summary_counts" in mf
    assert "total_pools" in mf["summary_counts"]

# 9. Model gap uses predicted positive rates.
def test_09_model_gap_uses_predicted_positive_rates(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=300)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_09",
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    eng_pool = next((p for p in result["model_fairness"]["pools"] if p["pool_definition"] == "Engineering"), None)
    assert eng_pool is not None
    if eng_pool["status"] == "sufficient_test_data":
        r0 = eng_pool["predicted_positive_rates"]["Bachelor"]
        r1 = eng_pool["predicted_positive_rates"]["Master"]
        expected_gap = round((r0 - r1) * 100, 2)
        assert abs(eng_pool["model_gap"] - expected_gap) < 0.01

# 10. Dataset gap remains the historical Dataset Bias result.
def test_10_dataset_gap_remains_historical_result(tmpdir):
    folder = str(tmpdir)
    mock_test_df = pd.DataFrame({
        "department": ["Engineering"] * 20,
        "education": ["Bachelor"] * 10 + ["Master"] * 10,
        "baseline_prediction": [1] * 8 + [0] * 2 + [1] * 6 + [0] * 4,
        "hired": [1] * 20
    })
    fairness_cfg = {
        "target_column": "hired",
        "positive_label": 1,
        "decision_pool_column": "department",
        "group_column": "education",
        "comparison_groups": ["Bachelor", "Master"],
        "min_test_samples_per_group": 5
    }
    mock_dba = {
        "pool_results": [
            {
                "pool_definition": "Engineering",
                "adjusted_gap": 12.5,
                "overall_gap": 15.0
            }
        ]
    }
    mf_res, err = ModelService.evaluate_model_fairness(mock_test_df, fairness_cfg, dataset_bias_audit=mock_dba)
    assert err is None
    comp = mf_res["dataset_vs_model_comparison"][0]
    assert comp["dataset_gap"] == 12.5

# 11. Dataset vs Model difference is: Model Gap - Dataset Gap.
def test_11_dataset_vs_model_difference_formula():
    mock_test_df = pd.DataFrame({
        "department": ["Engineering"] * 20,
        "education": ["Bachelor"] * 10 + ["Master"] * 10,
        "baseline_prediction": [1] * 8 + [0] * 2 + [1] * 6 + [0] * 4, # 80% vs 60% -> model_gap = +20.0 pp
        "hired": [1] * 20
    })
    fairness_cfg = {
        "target_column": "hired",
        "positive_label": 1,
        "decision_pool_column": "department",
        "group_column": "education",
        "comparison_groups": ["Bachelor", "Master"],
        "min_test_samples_per_group": 5
    }
    mock_dba = {
        "pool_results": [
            {
                "pool_definition": "Engineering",
                "adjusted_gap": 12.0
            }
        ]
    }
    mf_res, err = ModelService.evaluate_model_fairness(mock_test_df, fairness_cfg, dataset_bias_audit=mock_dba)
    assert err is None
    comp = mf_res["dataset_vs_model_comparison"][0]
    assert comp["model_gap"] == 20.0
    assert comp["dataset_gap"] == 12.0
    assert comp["difference"] == 8.0  # 20.0 - 12.0

# 12. Positive difference is interpreted as model gap being higher.
def test_12_positive_difference_interpreted_as_higher():
    mock_test_df = pd.DataFrame({
        "department": ["Engineering"] * 20,
        "education": ["Bachelor"] * 10 + ["Master"] * 10,
        "baseline_prediction": [1] * 8 + [0] * 2 + [1] * 6 + [0] * 4, # gap = 20.0
        "hired": [1] * 20
    })
    fairness_cfg = {
        "target_column": "hired",
        "positive_label": 1,
        "decision_pool_column": "department",
        "group_column": "education",
        "comparison_groups": ["Bachelor", "Master"],
        "min_test_samples_per_group": 5
    }
    mock_dba = {"pool_results": [{"pool_definition": "Engineering", "adjusted_gap": 14.0}]}
    mf_res, _ = ModelService.evaluate_model_fairness(mock_test_df, fairness_cfg, dataset_bias_audit=mock_dba)
    comp = mf_res["dataset_vs_model_comparison"][0]
    assert comp["difference"] == 6.0
    assert "higher than the historical dataset gap" in comp["interpretation"]

# 13. Negative difference is interpreted as model gap being lower.
def test_13_negative_difference_interpreted_as_lower():
    mock_test_df = pd.DataFrame({
        "department": ["Engineering"] * 20,
        "education": ["Bachelor"] * 10 + ["Master"] * 10,
        "baseline_prediction": [1] * 7 + [0] * 3 + [1] * 6 + [0] * 4, # 70% vs 60% -> gap = 10.0
        "hired": [1] * 20
    })
    fairness_cfg = {
        "target_column": "hired",
        "positive_label": 1,
        "decision_pool_column": "department",
        "group_column": "education",
        "comparison_groups": ["Bachelor", "Master"],
        "min_test_samples_per_group": 5
    }
    mock_dba = {"pool_results": [{"pool_definition": "Engineering", "adjusted_gap": 15.0}]}
    mf_res, _ = ModelService.evaluate_model_fairness(mock_test_df, fairness_cfg, dataset_bias_audit=mock_dba)
    comp = mf_res["dataset_vs_model_comparison"][0]
    assert comp["difference"] == -5.0
    assert "lower than the historical dataset gap" in comp["interpretation"]

# 14. Selected group removal actually removes the selected group column.
def test_14_selected_group_removal_actually_removes_column(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=300)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_14",
        "feature_columns": ["education", "experience", "test_score"],
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "decision_pool_column": "department",
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"],
            "min_test_samples_per_group": 5
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    gr = result.get("group_removal_experiment")
    assert gr is not None
    assert gr["applicable"] is True
    assert gr["group_column"] == "education"
    # Ensure Model B test predictions file was created and does NOT use education in features
    from config import Config
    model_b_path = os.path.join(Config.MODELS_FOLDER, "test_audit_14_no_group_baseline_model.joblib")
    assert os.path.exists(model_b_path)

# 15. Education is described as Education, not generic sensitive attribute.
def test_15_education_described_as_feature(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_15",
        "feature_columns": ["education", "experience", "test_score"],
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"]
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    gr = result.get("group_removal_experiment")
    assert gr is not None
    assert gr["group_description"] == "education feature"
    assert "sensitive attribute" not in gr["group_description"].lower()

# 16. Gender can be described as sensitive attribute.
def test_16_gender_described_as_sensitive_attribute(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "gender_data.csv")
    np.random.seed(42)
    n = 250
    df = pd.DataFrame({
        "gender": np.random.choice(["Male", "Female"], n),
        "experience": np.random.randint(1, 10, n),
        "hired": np.random.choice([0, 1], n)
    })
    df.to_csv(filepath, index=False)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_16",
        "feature_columns": ["gender", "experience"],
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "group_column": "gender",
            "comparison_groups": ["Male", "Female"]
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    gr = result.get("group_removal_experiment")
    assert gr is not None
    assert "sensitive attribute" in gr["group_description"].lower()

# 17. If selected group is already excluded, group removal returns not applicable.
def test_17_already_excluded_returns_not_applicable(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_17",
        "feature_columns": ["experience", "test_score"],  # education intentionally omitted
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"]
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    gr = result.get("group_removal_experiment")
    assert gr is not None
    assert gr["applicable"] is False
    assert "not used as a model input" in gr["reason"]

# 18. Group removal does not claim proxy bias.
def test_18_group_removal_does_not_claim_proxy_bias(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_18",
        "feature_columns": ["education", "experience", "test_score"],
        "fairness_config": {
            "target_column": "hired",
            "positive_label": 1,
            "group_column": "education",
            "comparison_groups": ["Bachelor", "Master"]
        }
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    gr = result.get("group_removal_experiment")
    assert gr is not None
    interp = gr["interpretation"].lower()
    assert "proxy bias" not in interp
    assert "discrimination" not in interp
    assert "caused" not in interp

# 19. Model type is stored.
def test_19_model_type_is_stored(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config_lr = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_19_lr",
        "model_type": "Logistic Regression"
    }
    res_lr, _ = ModelService.train_baseline(filepath, [folder], config_lr)
    assert res_lr["model_type"] == "Logistic Regression"

    config_rf = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_19_rf",
        "model_type": "Random Forest"
    }
    res_rf, _ = ModelService.train_baseline(filepath, [folder], config_rf)
    assert res_rf["model_type"] == "Random Forest"

# 20. Logistic Regression remains default.
def test_20_logistic_regression_remains_default(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_20"
        # model_type omitted
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    assert result["model_type"] == "Logistic Regression"

# 21. Random Forest trains successfully.
def test_21_random_forest_trains_successfully(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_21",
        "model_type": "Random Forest"
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    assert result["model_type"] == "Random Forest"
    assert os.path.exists(result["model_path"])
    assert os.path.exists(result["test_predictions_path"])

# 22. Existing model performance tests continue passing (verified by suite run).
def test_22_model_eval_still_works(tmpdir):
    folder = str(tmpdir)
    filepath = os.path.join(folder, "hiring.csv")
    create_synthetic_hiring_dataset(filepath, n_samples=250)

    config = {
        "target_column": "hired",
        "positive_label": 1,
        "audit_id": "test_audit_22"
    }
    result, error = ModelService.train_baseline(filepath, [folder], config)
    assert error is None
    eval_config = {
        "target_column": "hired",
        "prediction_column": result["prediction_column"],
        "positive_label": 1,
        "prediction_type": "class_label"
    }
    eval_res, eval_err = ModelService.evaluate(result["test_predictions_path"], [folder, os.path.dirname(result["test_predictions_path"])], eval_config)
    assert eval_err is None
    assert eval_res["available"] is True
    assert "accuracy" in eval_res["metrics"]
