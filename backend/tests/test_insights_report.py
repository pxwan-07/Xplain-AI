import os
import pytest
from services.insights_service import InsightsService
from services.report_service import ReportService
import tempfile
from config import Config

def test_insights_without_model():
    audit_state = {
        "modelState": {"status": "none"},
        "quality": {"summary": {"missing_percentage": 10}}
    }
    insights_res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert "quality" in insights_res["sources_available"]
    assert "performance" not in insights_res["sources_available"]
    assert "fairness" not in insights_res["sources_available"]
    assert "shap" not in insights_res["sources_available"]

def test_insights_with_model():
    audit_state = {
        "modelState": {"status": "baseline"},
        "modelResults": {"metrics": {"Accuracy": 0.5}},
        "fairnessResults": {"disparities": [{"metric": "test", "disparate_impact": {"value": 0.5}}]}
    }
    insights_res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert "performance" in insights_res["sources_available"]
    assert "fairness" in insights_res["sources_available"]

def test_report_without_model(tmpdir):
    Config.REPORTS_FOLDER = str(tmpdir)
    audit_state = {
        "modelState": {"status": "none"},
        "dataset": {"filename": "test.csv"}
    }
    res, status = ReportService.generate_report(audit_state)
    assert status == 200
    # Just asserting it didn't crash.

def test_report_with_model(tmpdir):
    Config.REPORTS_FOLDER = str(tmpdir)
    audit_state = {
        "modelState": {
            "status": "baseline",
            "data": {
                "model_name": "TestModel",
                "model_type": "Logistic",
                "target_column": "t",
                "positive_label": 1
            }
        },
        "dataset": {"filename": "test.csv"},
        "modelResults": {"metrics": {"Accuracy": 0.9}},
        "fairnessResults": {"disparities": [{"metric": "test", "disparate_impact": {"value": 0.9}, "demographic_parity_difference": {"value": 0.1}}]},
        "shapResults": {"available": True, "global_importance": [{"feature": "f1", "mean_abs_shap": 0.5}]}
    }
    res, status = ReportService.generate_report(audit_state)
    assert status == 200
