import os
import pytest
import pandas as pd
import numpy as np
from services.fairness_service import FairnessService

def make_test_dataset(filepath, n_per_group=60, bias_scenario="potential_bias"):
    """
    Helper to generate synthetic datasets for testing:
    - bias_scenario: 'potential_bias', 'explained', 'no_bias', 'small_sample', 'role_split'
    """
    records = []
    np.random.seed(42)

    if bias_scenario == "potential_bias":
        # Group A (CSE): High selection rate (e.g. hiring threshold score > 65)
        # Group B (MCA): Lower selection rate (e.g. hiring threshold score > 82)
        for i in range(n_per_group):
            score = float(np.random.uniform(55, 95))
            exp = float(np.random.uniform(1, 5))
            hired = 1 if score >= 65 else 0
            records.append({"candidate_id": f"ID_A_{i}", "degree": "CSE", "score": score, "experience": exp, "hired": hired, "role": "Software Engineer"})

        for i in range(n_per_group):
            score = float(np.random.uniform(55, 95))
            exp = float(np.random.uniform(1, 5))
            hired = 1 if score >= 82 else 0
            records.append({"candidate_id": f"ID_B_{i}", "degree": "MCA", "score": score, "experience": exp, "hired": hired, "role": "Software Engineer"})

    elif bias_scenario == "explained":
        # Distribution difference in score: CSE has more high-scoring candidates, MCA has more low-scoring
        # But within each score band, selection rate is identical!
        # High band: 85
        for i in range(int(n_per_group * 0.7)):
            records.append({"candidate_id": f"ID_A_H_{i}", "degree": "CSE", "score": 85.0, "experience": 4.0, "hired": 1, "role": "Software Engineer"})
        for i in range(int(n_per_group * 0.3)):
            records.append({"candidate_id": f"ID_B_H_{i}", "degree": "MCA", "score": 85.0, "experience": 4.0, "hired": 1, "role": "Software Engineer"})

        # Medium band: 65
        for i in range(int(n_per_group * 0.2)):
            records.append({"candidate_id": f"ID_A_M_{i}", "degree": "CSE", "score": 65.0, "experience": 2.5, "hired": 1 if i % 2 == 0 else 0, "role": "Software Engineer"})
        for i in range(int(n_per_group * 0.4)):
            records.append({"candidate_id": f"ID_B_M_{i}", "degree": "MCA", "score": 65.0, "experience": 2.5, "hired": 1 if i % 2 == 0 else 0, "role": "Software Engineer"})

        # Low band: 45
        for i in range(int(n_per_group * 0.1)):
            records.append({"candidate_id": f"ID_A_L_{i}", "degree": "CSE", "score": 45.0, "experience": 1.0, "hired": 0, "role": "Software Engineer"})
        for i in range(int(n_per_group * 0.3)):
            records.append({"candidate_id": f"ID_B_L_{i}", "degree": "MCA", "score": 45.0, "experience": 1.0, "hired": 0, "role": "Software Engineer"})

    elif bias_scenario == "no_bias":
        for _ in range(n_per_group):
            score = int(np.random.choice([65, 75, 85]))
            exp = int(np.random.choice([2, 4]))
            hired = 1 if np.random.rand() < 0.6 else 0
            records.append({"candidate_id": f"ID_A_{len(records)}", "degree": "CSE", "score": score, "experience": exp, "hired": hired, "role": "Software Engineer"})

        for _ in range(n_per_group):
            score = int(np.random.choice([65, 75, 85]))
            exp = int(np.random.choice([2, 4]))
            hired = 1 if np.random.rand() < 0.6 else 0
            records.append({"candidate_id": f"ID_B_{len(records)}", "degree": "MCA", "score": score, "experience": exp, "hired": hired, "role": "Software Engineer"})

    elif bias_scenario == "small_sample":
        # Very few candidates (< 15)
        for i in range(8):
            records.append({"candidate_id": f"ID_A_{i}", "degree": "CSE", "score": 80 + i, "experience": 3, "hired": 1, "role": "Software Engineer"})
        for i in range(8):
            records.append({"candidate_id": f"ID_B_{i}", "degree": "MCA", "score": 80 + i, "experience": 3, "hired": 0, "role": "Software Engineer"})

    df = pd.DataFrame(records)
    df.to_csv(filepath, index=False)
    return df

# -------------------------------------------------------------
# 19 REQUIRED TESTS FOR DATASET BIAS AUDIT 2.0
# -------------------------------------------------------------

def test_1_group_cannot_be_control_factor(tmpdir):
    """TEST 1: The selected group column MUST NEVER be used as a control factor."""
    fpath = os.path.join(str(tmpdir), "test1.csv")
    make_test_dataset(fpath, n_per_group=40, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["degree", "score", "experience"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert "degree" not in audit["control_factors"], "Group column must be excluded from control factors"
    assert "score" in audit["control_factors"]
    assert "experience" in audit["control_factors"]

def test_2_id_columns_excluded(tmpdir):
    """TEST 2: Identifier columns must be automatically excluded from control factors."""
    fpath = os.path.join(str(tmpdir), "test2.csv")
    make_test_dataset(fpath, n_per_group=40, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["candidate_id", "score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert "candidate_id" not in audit["control_factors"], "ID column must be excluded from control factors"
    assert "score" in audit["control_factors"]

def test_3_outcome_cannot_be_control_factor(tmpdir):
    """TEST 3: Target/outcome column cannot be used as a control factor."""
    fpath = os.path.join(str(tmpdir), "test3.csv")
    make_test_dataset(fpath, n_per_group=40, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["hired", "score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert "hired" not in audit["control_factors"], "Target column must be excluded from control factors"
    assert "score" in audit["control_factors"]

def test_4_maximum_three_control_factors(tmpdir):
    """TEST 4: V1 Limit: Maximum 3 control factors for comparable-candidate analysis."""
    fpath = os.path.join(str(tmpdir), "test4.csv")
    df = make_test_dataset(fpath, n_per_group=40, bias_scenario="potential_bias")
    # Add extra numeric factors
    df["projects"] = 2
    df["certifications"] = 1
    df["interview_score"] = 85
    df.to_csv(fpath, index=False)

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score", "experience", "projects", "certifications", "interview_score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert len(audit["control_factors"]) <= 3, f"Expected at most 3 factors, got {len(audit['control_factors'])}"

def test_5_minimum_sample_handling(tmpdir):
    """TEST 5: Strata below minimum sample size do NOT drive the main conclusion and explanation is clear."""
    fpath = os.path.join(str(tmpdir), "test5.csv")
    make_test_dataset(fpath, n_per_group=10, bias_scenario="small_sample")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 30  # higher than candidate count
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert audit["candidates_included_count"] == 0
    assert audit["verdict"]["key"] == "not_enough_evidence"
    assert "few candidates" in audit["verdict"]["explanation"] or "few candidates" in audit["verdict"]["finding"]

def test_6_comparable_coverage(tmpdir):
    """TEST 6: Calculates and reports candidates included in comparison percentage."""
    fpath = os.path.join(str(tmpdir), "test6.csv")
    make_test_dataset(fpath, n_per_group=100, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert "candidates_included_percentage" in audit
    assert audit["candidates_included_percentage"] > 0
    assert audit["candidates_included_label"] == "Candidates included in comparison"

def test_7_weighted_comparable_selection_difference(tmpdir):
    """TEST 7: Weighted calculation based on amount of usable comparable data (not simple average)."""
    fpath = os.path.join(str(tmpdir), "test7.csv")
    make_test_dataset(fpath, n_per_group=60, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 15
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert audit["similar_candidates_selection_difference"] is not None
    assert audit["selection_difference_label"] == "Selection difference after considering similar candidates"

def test_8_confidence_interval(tmpdir):
    """TEST 8: Calculates confidence intervals and user-facing certainty labels."""
    fpath = os.path.join(str(tmpdir), "test8.csv")
    make_test_dataset(fpath, n_per_group=60, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 15
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    conf = res["dataset_bias_audit"]["confidence"]
    assert conf["certainty_label"] in ["High confidence", "Moderate confidence", "Low confidence"]
    assert conf["confidence_interval"] is not None
    assert len(conf["confidence_interval"]) == 2

def test_9_stable_robustness_result(tmpdir):
    """TEST 9: Stable robustness result reported when grouping variations stay consistent."""
    fpath = os.path.join(str(tmpdir), "test9.csv")
    make_test_dataset(fpath, n_per_group=80, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    rob = res["dataset_bias_audit"]["robustness"]
    assert rob["stable"] is True
    assert rob["label"] == "Result stayed similar"
    assert "repeated the comparison" in rob["explanation"]

def test_10_unstable_robustness_result(tmpdir):
    """TEST 10: Unstable robustness result correctly triggers 'Not enough evidence'."""
    fpath = os.path.join(str(tmpdir), "test10.csv")
    # Dataset where small grouping changes flip results
    data = []
    # Tiny dataset with high score variance
    for i in range(15):
        data.append({"degree": "CSE", "score": 60 + (i * 2), "hired": 1 if i % 2 == 0 else 0})
        data.append({"degree": "MCA", "score": 60 + (i * 2), "hired": 0 if i % 2 == 0 else 1})
    pd.DataFrame(data).to_csv(fpath, index=False)

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 25  # will fail sample threshold
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    rob = res["dataset_bias_audit"]["robustness"]
    assert rob["stable"] is False
    assert rob["label"] == "Not enough evidence"

def test_11_missing_factor_affects_evidence_strength(tmpdir):
    """TEST 11: Missing factor question responses downgrade evidence strength appropriately."""
    fpath = os.path.join(str(tmpdir), "test11.csv")
    make_test_dataset(fpath, n_per_group=80, bias_scenario="potential_bias")

    config_none = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "missing_factors": "none",
        "minimum_sample_size": 20
    }
    res_none, _ = FairnessService.audit(fpath, [str(tmpdir)], config_none)
    strength_none = res_none["dataset_bias_audit"]["evidence_strength"]["rating"]

    config_yes = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "missing_factors": "yes",
        "minimum_sample_size": 20
    }
    res_yes, _ = FairnessService.audit(fpath, [str(tmpdir)], config_yes)
    strength_yes = res_yes["dataset_bias_audit"]["evidence_strength"]["rating"]
    mf_info = res_yes["dataset_bias_audit"]["missing_factors"]

    assert mf_info["downgraded"] is True
    assert "Some factors that may affect the decision are not available" in mf_info["explanation"]
    # Verify strength downgraded
    strength_order = {"Strong": 3, "Moderate": 2, "Weak": 1}
    assert strength_order[strength_yes] <= strength_order[strength_none]

def test_12_verdict_no_clear_selection_difference(tmpdir):
    """TEST 12: Verdict 'NO CLEAR SELECTION BIAS DETECTED' when similar candidates differ little."""
    fpath = os.path.join(str(tmpdir), "test12.csv")
    make_test_dataset(fpath, n_per_group=80, bias_scenario="no_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    verdict = res["dataset_bias_audit"]["verdict"]
    assert verdict["key"] == "no_clear_bias"
    assert "No clear selection difference was found among candidates with similar decision-relevant factors" in verdict["finding"]
    assert "No bias exists" not in verdict["finding"]

def test_13_verdict_difference_largely_explained(tmpdir):
    """TEST 13: Verdict 'DIFFERENCE LARGELY EXPLAINED' when overall difference diminishes after controlling."""
    fpath = os.path.join(str(tmpdir), "test13.csv")
    make_test_dataset(fpath, n_per_group=80, bias_scenario="explained")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    verdict = res["dataset_bias_audit"]["verdict"]
    assert verdict["key"] == "difference_explained"
    assert "Selection rates were different overall, but the difference became much smaller" in verdict["finding"]

def test_14_verdict_potential_selection_bias(tmpdir):
    """TEST 14: Verdict 'POTENTIAL SELECTION BIAS DETECTED' when disparity persists among similar candidates."""
    fpath = os.path.join(str(tmpdir), "test14.csv")
    make_test_dataset(fpath, n_per_group=80, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    verdict = res["dataset_bias_audit"]["verdict"]
    assert verdict["key"] == "potential_bias"
    assert "Potential selection bias detected" in verdict["headline"]
    assert "candidates were selected more often than" in verdict["finding"]
    assert "This does not prove discrimination" in verdict["safe_disclaimer"]

def test_15_verdict_not_enough_evidence(tmpdir):
    """TEST 15: Verdict 'NOT ENOUGH EVIDENCE' on small samples."""
    fpath = os.path.join(str(tmpdir), "test15.csv")
    make_test_dataset(fpath, n_per_group=8, bias_scenario="small_sample")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 30
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    verdict = res["dataset_bias_audit"]["verdict"]
    assert verdict["key"] == "not_enough_evidence"
    assert "Not enough evidence to make a reliable conclusion" in verdict["finding"]

def test_16_sensitive_attribute_safe_wording(tmpdir):
    """TEST 16: Safe wording used for sensitive attributes, never saying 'Discrimination detected'."""
    fpath = os.path.join(str(tmpdir), "test16.csv")
    # Dataset with gender
    data = []
    for _ in range(30):
        data.append({"gender": "Male", "score": 85, "hired": 1})
        data.append({"gender": "Female", "score": 85, "hired": 0})
    pd.DataFrame(data).to_csv(fpath, index=False)

    config = {
        "group_column": "gender",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 10
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert "Discrimination detected" not in audit["verdict"]["headline"]
    assert "Discrimination detected" not in audit["verdict"]["finding"]
    assert "Potential difference detected between groups" in audit["safe_attribute_note"]["text"]

def test_17_role_context_handling(tmpdir):
    """TEST 17: Support analyzing groups within role / context splits."""
    fpath = os.path.join(str(tmpdir), "test17.csv")
    data = []
    for _ in range(30):
        data.append({"degree": "CSE", "role": "SWE", "score": 80, "hired": 1})
        data.append({"degree": "MCA", "role": "SWE", "score": 80, "hired": 0})
        data.append({"degree": "CSE", "role": "Data Analyst", "score": 75, "hired": 1})
        data.append({"degree": "MCA", "role": "Data Analyst", "score": 75, "hired": 1})
    pd.DataFrame(data).to_csv(fpath, index=False)

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "role_column": "role",
        "minimum_sample_size": 10
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert "role_splits" in audit
    roles = [r["role"] for r in audit["role_splits"]]
    assert "SWE" in roles
    assert "Data Analyst" in roles

def test_18_no_false_same_qualifications_claim(tmpdir):
    """TEST 18: Wording uses 'similar decision-relevant factors' rather than false 'same qualifications' claim."""
    fpath = os.path.join(str(tmpdir), "test18.csv")
    make_test_dataset(fpath, n_per_group=100, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    verdict = res["dataset_bias_audit"]["verdict"]
    assert "same qualifications" not in verdict["finding"].lower()
    assert "identical qualifications" not in verdict["finding"].lower()
    assert "decision-relevant factors" in verdict["finding"].lower()
    assert "similar" in verdict["explanation"].lower()

def test_19_exact_matching_not_claimed(tmpdir):
    """TEST 19: Terminology does not claim exact matching when banding is used."""
    fpath = os.path.join(str(tmpdir), "test19.csv")
    make_test_dataset(fpath, n_per_group=60, bias_scenario="potential_bias")

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "minimum_sample_size": 20
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert "exact match" not in audit["verdict"]["finding"].lower()
    assert "exact matching" not in audit["verdict"]["explanation"].lower()


# ==============================================================================
# PHASE 2 SPECIFICATION: 29 CANONICAL ARCHITECTURAL TESTS
# ==============================================================================

def test_req_01_department_not_auto_selected_as_fairness_group(tmpdir):
    """1. Department is not automatically selected as fairness group."""
    from services.profiling_service import ProfilingService
    fpath = os.path.join(str(tmpdir), "req01.csv")
    df = pd.DataFrame({
        "department": ["Engineering", "HR"] * 30,
        "education": ["Bachelor", "Master"] * 30,
        "hired": [1, 0] * 30
    })
    df.to_csv(fpath, index=False)
    options, err = FairnessService.get_config_options(fpath, [str(tmpdir)])
    assert err is None
    assert "department" not in options["suggested_sensitive_columns"], "Department must not be suggested as a sensitive group"
    assert "education" in options["suggested_sensitive_columns"]

def test_req_02_department_can_be_used_as_decision_pool(tmpdir):
    """2. Department can be used as a decision pool."""
    fpath = os.path.join(str(tmpdir), "req02.csv")
    df = pd.DataFrame({
        "department": ["Engineering"] * 40 + ["Marketing"] * 40,
        "education": ["Bachelor", "Master"] * 40,
        "score": [75, 85] * 40,
        "hired": [1, 0] * 40
    })
    df.to_csv(fpath, index=False)
    options, err = FairnessService.get_config_options(fpath, [str(tmpdir)])
    assert "department" in options["suggested_decision_pools"]

    config = {
        "group_column": "education",
        "pool_column": "department",
        "pool_mode": "single_pool",
        "pool_value": "Engineering",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"]
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    assert res["dataset_bias_audit"]["pool_name"] == "Engineering"

def test_req_03_role_can_be_used_as_decision_pool(tmpdir):
    """3. Role can be used as a decision pool."""
    fpath = os.path.join(str(tmpdir), "req03.csv")
    df = pd.DataFrame({
        "role": ["Software Engineer"] * 40 + ["Data Scientist"] * 40,
        "education": ["Bachelor", "Master"] * 40,
        "score": [80, 85] * 40,
        "hired": [1, 0] * 40
    })
    df.to_csv(fpath, index=False)
    options, err = FairnessService.get_config_options(fpath, [str(tmpdir)])
    assert "role" in options["suggested_decision_pools"]

def test_req_04_pool_plus_group_separation_works(tmpdir):
    """4. Pool + group separation works."""
    fpath = os.path.join(str(tmpdir), "req04.csv")
    df = pd.DataFrame({
        "department": ["Engineering"] * 60 + ["HR"] * 60,
        "education": (["Bachelor"] * 30 + ["Master"] * 30) * 2,
        "score": [80, 85] * 60,
        "hired": [1, 0] * 60
    })
    df.to_csv(fpath, index=False)
    config = {
        "pool_column": "department",
        "group_column": "education",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"]
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert audit["multiple_pools"] is True
    assert audit["pool_column"] == "department"
    assert audit["group_column"] == "education"
    assert len(audit["pool_results"]) == 2

def test_req_05_comparison_factors_cannot_become_group_accidentally(tmpdir):
    """5. Comparison factors cannot become group accidentally."""
    fpath = os.path.join(str(tmpdir), "req05.csv")
    df = pd.DataFrame({
        "score": [70, 80, 90] * 20,
        "experience": [1, 2, 3] * 20,
        "hired": [1, 0, 1] * 20
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "score",
        "target_column": "hired",
        "positive_label": 1
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert res is None
    assert "Comparability Gate 1 failed" in err
    assert "comparison factor" in err

def test_req_06_numeric_candidate_id_detected_as_id_candidate():
    """6. Numeric candidate_id is detected as an ID candidate."""
    from services.profiling_service import ProfilingService
    s = pd.Series(range(1, 501))
    is_id, reason = ProfilingService.is_id_like("candidate_id", s, 500)
    assert is_id is True
    assert "Xplain suggests this may be an identifier" in reason

def test_req_07_sequential_numeric_id_detected():
    """7. Sequential numeric ID is detected."""
    from services.profiling_service import ProfilingService
    s = pd.Series(range(1001, 1101))
    is_id, reason = ProfilingService.is_id_like("serial_number", s, 100)
    assert is_id is True
    assert "Xplain suggests this may be an identifier" in reason

def test_req_08_outcome_yes_no_to_1_0():
    """8. Outcome: Yes/No -> 1/0."""
    from services.profiling_service import ProfilingService
    s = pd.Series(["Yes", "No", "Yes", "No", "Yes"])
    res = ProfilingService.normalize_outcome(s, "hired")
    assert res["is_ambiguous"] is False
    assert res["positive_label"] == "Yes"
    assert list(res["normalized_series"]) == [1, 0, 1, 0, 1]

def test_req_09_outcome_selected_rejected_to_1_0():
    """9. Outcome: Selected/Rejected -> 1/0."""
    from services.profiling_service import ProfilingService
    s = pd.Series(["Selected", "Rejected", "Rejected", "Selected"])
    res = ProfilingService.normalize_outcome(s, "status")
    assert res["is_ambiguous"] is False
    assert res["positive_label"] == "Selected"
    assert list(res["normalized_series"]) == [1, 0, 0, 1]

def test_req_10_ambiguous_outcome_labels_require_confirmation(tmpdir):
    """10. Ambiguous outcome labels require confirmation."""
    from services.profiling_service import ProfilingService
    s = pd.Series(["Tier 1", "Tier 2", "Tier 1"])
    res = ProfilingService.normalize_outcome(s, "tier")
    assert res["is_ambiguous"] is True
    assert res["requires_confirmation"] is True

    fpath = os.path.join(str(tmpdir), "req10.csv")
    df = pd.DataFrame({
        "gender": ["F", "M"] * 20,
        "status": ["A", "B"] * 20
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "gender",
        "target_column": "status"
    }
    audit_res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert audit_res is None
    assert "Ambiguous outcome labels detected" in err

def test_req_11_pool_level_sample_30_plus_per_group_passes(tmpdir):
    """11. Pool-level sample: 30+ per group passes."""
    fpath = os.path.join(str(tmpdir), "req11.csv")
    df = pd.DataFrame({
        "education": ["Bachelor"] * 35 + ["Master"] * 32,
        "score": ([75, 80] * 35)[:67],
        "hired": [1] * 20 + [0] * 15 + [1] * 16 + [0] * 16
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "education",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "pool_minimum_sample_size": 30
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    v = res["dataset_bias_audit"]["verdict"]["badge"]
    assert v in ("No clear selection difference", "Difference largely explained", "Potential selection bias detected")

def test_req_12_pool_level_sample_under_30_fails_with_explicit_evidence(tmpdir):
    """12. Pool-level sample: <30 per group fails with explicit insufficient evidence."""
    fpath = os.path.join(str(tmpdir), "req12.csv")
    df = pd.DataFrame({
        "education": ["Bachelor"] * 25 + ["Master"] * 35,
        "score": [75] * 60,
        "hired": [1, 0] * 30
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "education",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "pool_minimum_sample_size": 30
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    v = res["dataset_bias_audit"]["verdict"]["badge"]
    assert v == "Not enough evidence"
    assert "25" in res["dataset_bias_audit"]["sample_size_message"]
    assert "Minimum required: 30" in res["dataset_bias_audit"]["sample_size_message"]

def test_req_13_stratum_under_15_excluded_without_invalidating_pool(tmpdir):
    """13. Stratum: <15–20 candidates is excluded from adjusted estimate but does not automatically invalidate pool."""
    fpath = os.path.join(str(tmpdir), "req13.csv")
    data = []
    # Stratum 1: Large (35 per group)
    for _ in range(35):
        data.append({"group": "A", "score": 90, "hired": 1})
        data.append({"group": "B", "score": 90, "hired": 1})
    # Stratum 2: Small (4 per group < 15)
    for _ in range(4):
        data.append({"group": "A", "score": 20, "hired": 0})
        data.append({"group": "B", "score": 20, "hired": 0})
    pd.DataFrame(data).to_csv(fpath, index=False)

    config = {
        "group_column": "group",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "pool_minimum_sample_size": 30,
        "stratum_minimum_sample_size": 15
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert audit["excluded_strata_count"] > 0
    assert audit["similar_candidates_selection_difference"] is not None
    assert audit["verdict"]["badge"] == "No clear selection difference"

def test_req_14_multiple_pools_produce_independent_results(tmpdir):
    """14. Multiple pools produce independent results."""
    fpath = os.path.join(str(tmpdir), "req14.csv")
    data = []
    # Engineering: No clear selection difference
    for _ in range(40):
        data.append({"dept": "Engineering", "edu": "Bach", "score": 80, "hired": 1})
        data.append({"dept": "Engineering", "edu": "Mast", "score": 80, "hired": 1})
    # Sales: Potential selection bias
    for _ in range(40):
        data.append({"dept": "Sales", "edu": "Bach", "score": 80, "hired": 1})
        data.append({"dept": "Sales", "edu": "Mast", "score": 80, "hired": 0})
    pd.DataFrame(data).to_csv(fpath, index=False)

    config = {
        "pool_column": "dept",
        "group_column": "edu",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "pool_minimum_sample_size": 30
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert len(audit["pool_results"]) == 2
    eng_res = next(p for p in audit["pool_results"] if p["pool_name"] == "Engineering")
    sales_res = next(p for p in audit["pool_results"] if p["pool_name"] == "Sales")
    assert eng_res["verdict"]["badge"] == "No clear selection difference"
    assert sales_res["verdict"]["badge"] == "Potential selection bias detected"

def test_req_15_multiple_pools_produce_no_aggregate_verdict(tmpdir):
    """15. Multiple pools produce NO aggregate verdict."""
    fpath = os.path.join(str(tmpdir), "req15.csv")
    data = []
    for _ in range(35):
        data.append({"dept": "P1", "edu": "B", "score": 80, "hired": 1})
        data.append({"dept": "P1", "edu": "M", "score": 80, "hired": 1})
        data.append({"dept": "P2", "edu": "B", "score": 80, "hired": 1})
        data.append({"dept": "P2", "edu": "M", "score": 80, "hired": 0})
    pd.DataFrame(data).to_csv(fpath, index=False)

    config = {
        "pool_column": "dept",
        "group_column": "edu",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "pool_minimum_sample_size": 30
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert audit["multiple_pools"] is True
    assert audit["verdict"] is None, "Multiple pools must NOT have an aggregate verdict"

def test_req_16_summary_counts_are_correct(tmpdir):
    """16. Summary counts are correct."""
    fpath = os.path.join(str(tmpdir), "req16.csv")
    data = []
    # Pool 1: No clear selection difference
    for _ in range(35):
        data.append({"dept": "P1", "edu": "B", "score": 80, "hired": 1})
        data.append({"dept": "P1", "edu": "M", "score": 80, "hired": 1})
    # Pool 2: Potential bias
    for _ in range(35):
        data.append({"dept": "P2", "edu": "B", "score": 80, "hired": 1})
        data.append({"dept": "P2", "edu": "M", "score": 80, "hired": 0})
    # Pool 3: Small sample (< 30) -> Not enough evidence
    for _ in range(10):
        data.append({"dept": "P3", "edu": "B", "score": 80, "hired": 1})
        data.append({"dept": "P3", "edu": "M", "score": 80, "hired": 1})
    pd.DataFrame(data).to_csv(fpath, index=False)

    config = {
        "pool_column": "dept",
        "group_column": "edu",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "pool_minimum_sample_size": 30
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    sc = res["dataset_bias_audit"]["summary_counts"]
    assert sc["total_pools_analyzed"] == 3
    assert sc["no_clear_selection_difference"] == 1
    assert sc["potential_selection_bias_detected"] == 1
    assert sc["not_enough_evidence"] == 1

def test_req_17_default_two_group_selection_chooses_two_largest(tmpdir):
    """17. Default two-group selection chooses the two largest groups."""
    fpath = os.path.join(str(tmpdir), "req17.csv")
    df = pd.DataFrame({
        "education": ["Bachelor"] * 100 + ["Master"] * 80 + ["PhD"] * 30 + ["Diploma"] * 10,
        "score": [80] * 220,
        "hired": [1, 0] * 110
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "education",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"]
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert audit["groups_suggested_by_xplain"] is True
    assert set([audit["reference_group"], audit["comparison_group"]]) == set(["Bachelor", "Master"])
    assert "largest sample sizes" in audit["group_selection_note"]

def test_req_18_explicit_group_selection_overrides_default(tmpdir):
    """18. Explicit group selection overrides default."""
    fpath = os.path.join(str(tmpdir), "req18.csv")
    df = pd.DataFrame({
        "education": ["Bachelor"] * 100 + ["Master"] * 80 + ["PhD"] * 40 + ["Diploma"] * 40,
        "score": [80] * 260,
        "hired": [1, 0] * 130
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "education",
        "comparison_groups": ["PhD", "Diploma"],
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"]
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    assert audit["reference_group"] == "PhD"
    assert audit["comparison_group"] == "Diploma"

def test_req_19_cross_pool_comparison_blocked_or_warned_unless_confirmed(tmpdir):
    """19. Cross-pool comparison is blocked/warned unless explicitly confirmed."""
    fpath = os.path.join(str(tmpdir), "req19.csv")
    df = pd.DataFrame({
        "department": ["Engineering"] * 50 + ["HR"] * 50,
        "score": [80] * 100,
        "hired": [1, 0] * 50
    })
    df.to_csv(fpath, index=False)
    config_unconfirmed = {
        "pool_column": "department",
        "group_column": "department",
        "target_column": "hired",
        "positive_label": 1,
        "confirm_cross_pool": False
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config_unconfirmed)
    assert res is None
    assert "Different departments may have different requirements" in err

    config_confirmed = {
        "pool_column": "department",
        "group_column": "department",
        "target_column": "hired",
        "positive_label": 1,
        "confirm_cross_pool": True
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config_confirmed)
    assert err is None
    assert res["dataset_bias_audit"]["verdict"]["badge"] == "CROSS-POOL DESCRIPTIVE COMPARISON"

def test_req_20_dataset_bias_audit_does_not_use_model_test_predictions(tmpdir):
    """20. Dataset Bias Audit does not use model test predictions."""
    fpath = os.path.join(str(tmpdir), "req20.csv")
    df = pd.DataFrame({
        "degree": ["CSE"] * 50 + ["MCA"] * 50,
        "score": [80] * 100,
        "hired": [1, 0] * 50
    })
    df.to_csv(fpath, index=False)

    # Fake 20% test set
    test_path = os.path.join(str(tmpdir), "fake_test.csv")
    df_test = pd.DataFrame({
        "degree": ["CSE"] * 10 + ["MCA"] * 10,
        "score": [99] * 20,
        "hired": [1] * 20,
        "pred": [1] * 20
    })
    df_test.to_csv(test_path, index=False)

    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "test_predictions_path": test_path,
        "prediction_column": "pred"
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    audit = res["dataset_bias_audit"]
    # Dataset Bias Audit analyzed 100 historical candidates, not 20 test candidates
    assert audit["pool_size"] == 100

def test_req_21_historical_dataset_remains_100_percent_of_records(tmpdir):
    """21. Historical dataset remains 100% of records after model training."""
    from services.model_service import ModelService
    fpath = os.path.join(str(tmpdir), "req21.csv")
    n = 100
    df = pd.DataFrame({
        "candidate_id": [f"ID_{i}" for i in range(n)],
        "gender": ["F", "M"] * (n // 2),
        "score": np.random.uniform(50, 100, size=n),
        "hired": np.random.choice([0, 1], size=n)
    })
    df.to_csv(fpath, index=False)

    model_config = {"target_column": "hired", "positive_label": 1, "audit_id": "audit-21"}
    train_res, train_err = ModelService.train_baseline(fpath, [str(tmpdir)], model_config)
    assert train_err is None

    fairness_config = {
        "group_column": "gender",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "test_predictions_path": train_res["test_predictions_path"],
        "prediction_column": train_res["prediction_column"]
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], fairness_config)
    assert err is None
    assert res["dataset_bias_audit"]["pool_size"] == 100

def test_req_22_group_equals_pool_column_rejected_by_gate(tmpdir):
    """22. Group = pool column is rejected by comparability gate."""
    fpath = os.path.join(str(tmpdir), "req22.csv")
    df = pd.DataFrame({"dept": ["A", "B"] * 20, "hired": [1, 0] * 20})
    df.to_csv(fpath, index=False)
    config = {
        "pool_column": "dept",
        "group_column": "dept",
        "target_column": "hired",
        "positive_label": 1
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert res is None
    assert "Comparability Gate 2 warning" in err

def test_req_23_group_equals_outcome_column_rejected(tmpdir):
    """23. Group = outcome column is rejected."""
    fpath = os.path.join(str(tmpdir), "req23.csv")
    df = pd.DataFrame({"hired": [1, 0] * 20})
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "hired",
        "target_column": "hired",
        "positive_label": 1
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert res is None
    assert "Comparability Gate 1 failed" in err
    assert "Target/outcome" in err

def test_req_24_group_equals_id_column_rejected(tmpdir):
    """24. Group = ID column is rejected."""
    fpath = os.path.join(str(tmpdir), "req24.csv")
    df = pd.DataFrame({
        "candidate_id": range(1, 51),
        "hired": [1, 0] * 25
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "candidate_id",
        "target_column": "hired",
        "positive_label": 1
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert res is None
    assert "Comparability Gate 1 failed" in err
    assert "identifier" in err

def test_req_25_valid_comparable_groups_proceed_to_statistics(tmpdir):
    """25. Valid comparable groups proceed to statistics."""
    fpath = os.path.join(str(tmpdir), "req25.csv")
    df = pd.DataFrame({
        "gender": ["Female"] * 40 + ["Male"] * 40,
        "score": [80] * 80,
        "hired": [1, 0] * 40
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "gender",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"],
        "pool_minimum_sample_size": 30
    }
    res, err = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert err is None
    assert res["dataset_bias_audit"]["verdict"]["canonical_verdict"] in [
        "No clear selection difference", "Difference largely explained",
        "Potential selection bias detected", "Not enough evidence"
    ]

def test_req_26_canonical_verdict_strings_are_exact(tmpdir):
    """26. Canonical verdict strings are exact."""
    canonical_set = {
        "No clear selection difference",
        "Difference largely explained",
        "Potential selection bias detected",
        "Not enough evidence"
    }
    fpath = os.path.join(str(tmpdir), "req26.csv")
    make_test_dataset(fpath, n_per_group=50, bias_scenario="potential_bias")
    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"]
    }
    res, _ = FairnessService.audit(fpath, [str(tmpdir)], config)
    verdict = res["dataset_bias_audit"]["verdict"]["canonical_verdict"]
    assert verdict in canonical_set

def test_req_27_different_selection_rates_do_not_automatically_produce_bias(tmpdir):
    """27. Different selection rates do not automatically produce 'Potential selection bias detected'."""
    fpath = os.path.join(str(tmpdir), "req27.csv")
    make_test_dataset(fpath, n_per_group=100, bias_scenario="explained")
    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"]
    }
    res, _ = FairnessService.audit(fpath, [str(tmpdir)], config)
    audit = res["dataset_bias_audit"]
    assert audit["raw_difference_pp"] != 0.0
    assert audit["verdict"]["canonical_verdict"] == "Difference largely explained"
    assert audit["verdict"]["canonical_verdict"] != "Potential selection bias detected"

def test_req_28_insufficient_evidence_produces_not_enough_evidence(tmpdir):
    """28. Insufficient evidence produces 'Not enough evidence'."""
    fpath = os.path.join(str(tmpdir), "req28.csv")
    df = pd.DataFrame({
        "gender": ["Female"] * 10 + ["Male"] * 10,
        "hired": [1, 0] * 10
    })
    df.to_csv(fpath, index=False)
    config = {
        "group_column": "gender",
        "target_column": "hired",
        "positive_label": 1,
        "pool_minimum_sample_size": 30
    }
    res, _ = FairnessService.audit(fpath, [str(tmpdir)], config)
    assert res["dataset_bias_audit"]["verdict"]["canonical_verdict"] == "Not enough evidence"

def test_req_29_pool_results_contain_plain_language_explanation(tmpdir):
    """29. Pool results contain plain-language explanation."""
    fpath = os.path.join(str(tmpdir), "req29.csv")
    make_test_dataset(fpath, n_per_group=50, bias_scenario="potential_bias")
    config = {
        "group_column": "degree",
        "target_column": "hired",
        "positive_label": 1,
        "control_factors": ["score"]
    }
    res, _ = FairnessService.audit(fpath, [str(tmpdir)], config)
    audit = res["dataset_bias_audit"]
    assert "what_this_means" in audit and len(audit["what_this_means"]) > 10
    assert "why_xplain_reached_this_conclusion" in audit and len(audit["why_xplain_reached_this_conclusion"]) > 10
    assert "limitations" in audit and len(audit["limitations"]) > 10
    assert "sample_size_message" in audit and len(audit["sample_size_message"]) > 5
    assert "proved bias" not in audit["what_this_means"].lower()
    assert "discrimination" not in audit["what_this_means"].lower()
