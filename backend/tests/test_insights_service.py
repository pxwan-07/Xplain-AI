import pytest
from services.insights_service import InsightsService

def test_generate_insights_empty():
    res, status = InsightsService.generate_insights({})
    assert status == 400
    assert "error" in res

def test_generate_quality_insights():
    audit_state = {
        "quality": {
            "summary": {
                "missing_percentage": 6.5,
                "duplicate_percentage": 2.0
            },
            "issues": [
                {"type": "identifier", "column": "user_id"}
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert "quality" in res["sources_available"]
    insights = res["insights"]
    assert len(insights) == 3
    categories = [i["category"] for i in insights]
    assert all(c == "Data Quality" for c in categories)

def test_generate_fairness_insights():
    audit_state = {
        "modelState": {"status": "baseline"},
            "fairnessResults": {
            "disparities": [
                {
                    "metric": "Positive Rate",
                    "disparate_impact": {"value": 0.6},
                    "demographic_parity_difference": {"value": 0.2}
                }
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert "fairness" in res["sources_available"]
    insights = res["insights"]
    assert len(insights) == 2
    titles = [i["title"] for i in insights]
    assert "Disparate Impact in Positive Rate" in titles
    assert "Demographic Parity Difference in Positive Rate" in titles

def test_generate_fairness_with_dataset_bias_audit():
    audit_state = {
        "modelState": {"status": "baseline"},
        "fairnessResults": {
            "sensitive_column": "department",
            "dataset_bias_audit": {
                "available": True,
                "verdict": "potential_bias",
                "verdict_label": "Potential Selection Bias Detected",
                "verdict_summary": "CSE candidates were selected more often than MCA candidates.",
                "reference_group": "CSE",
                "comparison_group": "MCA",
                "adjusted_difference": -0.18,
                "evidence_strength": "Moderate"
            },
            "disparities": [
                {
                    "group": "MCA",
                    "disparate_impact": {"value": 0.55},
                    "demographic_parity_difference": {"value": -0.22}
                }
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    insights = res["insights"]
    titles = [i["title"] for i in insights]
    # Check that 'Unknown' is NOT generated in any title
    assert all("Unknown" not in t for t in titles)
    assert "Potential Selection Bias Detected" in titles
    assert "Disparate Impact in MCA" in titles
    assert "Demographic Parity Difference in MCA" in titles

def test_generate_performance_insights():
    audit_state = {
        "modelState": {"status": "baseline"},
            "modelResults": {
            "metrics": {
                "Accuracy": 0.6,
                "Recall": 0.8
            },
            "confusion_matrix": {
                "false_negatives": 40,
                "true_positives": 60
            }
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert "performance" in res["sources_available"]
    insights = res["insights"]
    titles = [i["title"] for i in insights]
    assert "Low Accuracy" in titles
    assert "High False Negative Rate" in titles

def test_generate_shap_and_lime_insights():
    audit_state = {
        "modelState": {"status": "baseline"},
            "shapResults": {
            "available": True,
            "global_importance": [
                {"feature": "age", "mean_abs_shap": 0.5},
                {"feature": "gender", "mean_abs_shap": 0.4}
            ]
        },
        "limeResults": {
            "available": True,
            "local_explanation": [
                {"feature": "income > 50k", "contribution": 0.8}
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert "shap" in res["sources_available"]
    assert "lime" in res["sources_available"]
    
    insights = res["insights"]
    titles = [i["title"] for i in insights]
    assert "Top Global Feature" in titles
    assert "Sensitive Feature Influence" in titles
    assert "Strong Local Contribution" in titles

def test_cross_analysis_fairness_shap():
    audit_state = {
        "modelState": {"status": "baseline"},
            "fairnessResults": {
            "sensitive_column": "gender",
            "disparities": [
                {
                    "metric": "Positive Rate",
                    "disparate_impact": {"value": 0.6}
                }
            ]
        },
        "modelState": {"status": "baseline"},
            "shapResults": {
            "available": True,
            "global_importance": [
                {"feature": "gender_female", "mean_abs_shap": 0.5}
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    insights = res["insights"]
    cross = [i for i in insights if i["category"] == "Fairness + Explainability"]
    assert len(cross) == 1
    assert cross[0]["severity"] == "high"

def test_cross_analysis_quality_shap():
    audit_state = {
        "quality": {
            "issues": [
                {"type": "identifier", "column": "id"}
            ]
        },
        "modelState": {"status": "baseline"},
            "shapResults": {
            "available": True,
            "global_importance": [
                {"feature": "id", "mean_abs_shap": 0.9}
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    insights = res["insights"]
    cross = [i for i in insights if i["category"] == "Data Quality + Explainability"]
    assert len(cross) == 1
    assert cross[0]["severity"] == "high"
