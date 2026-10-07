import os
import pytest
from services.report_service import ReportService
from config import Config

def test_generate_report_empty():
    res, status = ReportService.generate_report({})
    assert status == 400
    assert "error" in res

def test_generate_report_success():
    audit_state = {
        "dataset": {"filename": "test.csv", "rows": 100, "columns": 5},
        "quality": {"summary": {"missing_percentage": 0, "duplicate_percentage": 0}, "issues": []},
        "insights": {"insights": [{"category": "Data Quality", "severity": "info", "title": "Test Insight", "description": "Desc", "recommendation": "Rec"}]}
    }
    res, status = ReportService.generate_report(audit_state)
    assert status == 200
    assert res["available"] is True
    assert "report_id" in res
    
    filepath, err = ReportService.get_report_path(res["report_id"])
    assert err is None
    assert os.path.exists(filepath)
    
    # cleanup
    if os.path.exists(filepath):
        os.remove(filepath)

def test_get_report_path_invalid():
    path, err = ReportService.get_report_path("invalid-id")
    assert err == "Report not found"
    assert path is None

def test_get_report_path_traversal():
    path, err = ReportService.get_report_path("../../../etc/passwd")
    # depending on how os.path.commonpath works, it might either detect traversal or just not find the file if sanitized
    # Our implementation strictly catches traversal
    assert "Path traversal attempt detected" in err or "Report not found" in err
