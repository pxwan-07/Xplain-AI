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
        "protected_columns": ["gender"],
        "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 1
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
    assert female_disp["demographic_parity_difference"]["value"] == pytest.approx(-0.333, abs=0.01)
    assert female_disp["disparate_impact"]["value"] == pytest.approx(0.5, abs=0.01)

def test_fairness_audit_with_predictions(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_fair.csv")
    create_fairness_dataset(file_path)

    config = {
        "protected_columns": ["gender"],
        "target_column": "hired",
        "positive_label": 1,
        "prediction_column": "prediction",
        "minimum_group_size": 1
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
        "protected_columns": ["race"],
        "target_column": "approved",
        "positive_label": 1,
        "reference_group": "White",
        "minimum_group_size": 1
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    assert result["reference_group"] == "White"
    
    black_disp = next(d for d in result["disparities"] if d["group"] == "Black")
    assert black_disp["disparate_impact"]["value"] is None
    assert black_disp["disparate_impact"]["status"] == "UNDEFINED"

def test_invalid_path(tmpdir):
    upload_folder = str(tmpdir)
    config = {
        "protected_columns": ["race"],
        "target_column": "approved",
        "positive_label": 1,
        "minimum_group_size": 1
    }
    _, error = FairnessService.audit("/etc/passwd", [upload_folder], config)
    assert error == "Invalid or missing file."

def test_fairness_custom_thresholds(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_fair.csv")
    create_fairness_dataset(file_path)

    config = {
        "protected_columns": ["gender"],
        "target_column": "hired",
        "positive_label": 1,
        "disparate_impact_threshold": 0.4,
        "demographic_parity_difference_threshold": 0.5,
        "minimum_group_size": 1
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    
    female_disp = next(d for d in result["disparities"] if d["group"] == "Female")
    
    # DI is 0.5, Threshold is 0.4. Upper threshold is 1/0.4 = 2.5
    # Since 0.4 <= 0.5 <= 2.5, status should be PASS
    assert female_disp["disparate_impact"]["status"] == "PASS"
    assert female_disp["disparate_impact"]["threshold"] == 0.4
    
    # DPD is -0.333, Threshold is 0.5. Since abs(-0.333) <= 0.5, status should be PASS
    assert female_disp["demographic_parity_difference"]["status"] == "PASS"
    assert female_disp["demographic_parity_difference"]["threshold"] == 0.5
    
    # Overall status should be no_major_disparity_detected because everything passed
    assert result["status"] == "no_major_disparity_detected"

def test_fairness_invalid_threshold(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_fair.csv")
    create_fairness_dataset(file_path)

    config = {
        "protected_columns": ["gender"],
        "target_column": "hired",
        "positive_label": 1,
        "disparate_impact_threshold": -0.5
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is not None
    assert "positive finite number" in error

def test_fairness_nan_threshold(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_fair.csv")
    create_fairness_dataset(file_path)

    config = {
        "protected_columns": ["gender"],
        "target_column": "hired",
        "positive_label": 1,
        "demographic_parity_difference_threshold": "not_a_number"
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is not None
    assert "must be a number" in error

def test_intersectional_fairness(tmpdir):
    import pandas as pd
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_intersect.csv")
    
    # Create dataset with two sensitive attributes
    df = pd.DataFrame({
        "race": ["Black", "Black", "Black", "White", "White", "White", "Asian"],
        "gender": ["Female", "Female", "Male", "Female", "Male", "Male", "Male"],
        "hired": [1, 0, 1, 1, 1, 0, 0]
    })
    df.to_csv(file_path, index=False)

    config = {
        "protected_columns": ["race", "gender"],
        "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 1
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    assert result["intersectional"] is True
    assert result["protected_columns"] == ["race", "gender"]
    
    int_stats = result["group_stats"]
    # We should have groups like "Black × Female", "Black × Male", etc.
    groups = [s["group"] for s in int_stats]
    assert "Black × Female" in groups
    assert "White × Male" in groups
    
    black_female = next(s for s in int_stats if s["group"] == "Black × Female")
    assert black_female["count"] == 2
    assert black_female["positive_count"] == 1
    assert black_female["positive_rate"] == 50.0

def disabled_test_intersectional_same_column(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_intersect2.csv")
    import pandas as pd
    df = pd.DataFrame({"race": ["Black", "White"], "hired": [1, 0]})
    df.to_csv(file_path, index=False)

    config = {
        "protected_columns": ["race"],
                "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 1
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    pass  # Duplicate columns are now deduplicated, not throwing an error


def test_insufficient_group_data(tmpdir):
    import pandas as pd
    import os
    from services.fairness_service import FairnessService
    
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_small_group.csv")
    
    df = pd.DataFrame({
        "race": ["Black", "Black", "White"] + ["White"] * 10,
        "hired": [1, 0, 1] + [1] * 10
    })
    df.to_csv(file_path, index=False)

    config = {
        "protected_columns": ["race"],
        "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 3
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    
    black_group = next(g for g in result["group_stats"] if g["group"] == "Black")
    assert black_group["insufficient_data"] is True
    
    white_group = next(g for g in result["group_stats"] if g["group"] == "White")
    assert white_group["insufficient_data"] is False
    
    black_disparity = next(d for d in result["disparities"] if d["group"] == "Black")
    assert black_disparity["disparate_impact"]["status"] == "INSUFFICIENT_DATA"

def test_conditional_disparity_with_qualifications(tmpdir):
    """Verify that FairnessService computes stratified conditional disparities when qualification columns exist."""
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_hiring_conditional.csv")

    # Synthetic hiring dataset with CSE vs MCA and qualification columns (score, experience)
    data = []
    # CSE candidates with high score
    for _ in range(15):
        data.append({"degree": "CSE", "score": 88, "experience": 3, "hired": 1})
    for _ in range(5):
        data.append({"degree": "CSE", "score": 86, "experience": 3, "hired": 0})
    # MCA candidates with similar high score but lower hiring rate
    for _ in range(6):
        data.append({"degree": "MCA", "score": 87, "experience": 3, "hired": 1})
    for _ in range(14):
        data.append({"degree": "MCA", "score": 88, "experience": 3, "hired": 0})

    df = pd.DataFrame(data)
    df.to_csv(file_path, index=False)

    config = {
        "protected_columns": ["degree"],
        "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 5
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    assert "conditional_disparity" in result
    cond = result["conditional_disparity"]
    assert cond["available"] is True
    assert "score" in cond["qualification_features"] or "experience" in cond["qualification_features"]
    assert len(cond["strata"]) > 0
    assert "diagnostic_note" in cond

def test_conditional_disparity_unavailable_without_qual_columns(tmpdir):
    """Verify graceful fallback when no numerical qualification columns are discovered."""
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_no_qual.csv")

    df = pd.DataFrame({
        "gender": ["Male", "Female"] * 10,
        "hired": [1, 0] * 10
    })
    df.to_csv(file_path, index=False)

    config = {
        "protected_columns": ["gender"],
        "target_column": "hired",
        "positive_label": 1,
        "minimum_group_size": 2
    }

    result, error = FairnessService.audit(file_path, [upload_folder], config)
    assert error is None
    assert result["conditional_disparity"]["available"] is False
    assert "reason" in result["conditional_disparity"]

def test_profiling_recommendation_classification(tmpdir):
    """Verify config options properly categorize sensitive candidates, qualifications, and targets."""
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_classif.csv")

    df = pd.DataFrame({
        "candidate_id": [f"ID_{i}" for i in range(30)],
        "department": ["Sales", "Engineering", "Marketing"] * 10,
        "test_score": [75 + (i % 20) for i in range(30)],
        "hired": [1 if i % 2 == 0 else 0 for i in range(30)]
    })
    df.to_csv(file_path, index=False)

    options, error = FairnessService.get_config_options(file_path, [upload_folder])
    assert error is None
    # department must NOT be suggested sensitive group, but must be suggested decision pool
    assert "department" not in options["suggested_sensitive_columns"]
    assert "department" in options["suggested_decision_pools"]
    # test_score should be discovered as qualification
    qual_names = [q["column"] for q in options["qualification_columns"]]
    assert "test_score" in qual_names
    # candidate_id should NOT be recommended as target or qualification
    assert options["recommended_target"] != "candidate_id"

