import os
import pytest
import pandas as pd
import numpy as np
from services.quality_service import QualityService
from config import Config

def test_analyze_dataset_missing_file():
    result, error = QualityService.analyze_dataset(None, "/fake")
    assert error == "No filepath provided."

def test_analyze_dataset_not_found():
    result, error = QualityService.analyze_dataset("does_not_exist.csv", "/fake")
    assert error == "File not found."

def test_analyze_dataset_invalid_path():
    # Outside upload folder
    upload_folder = "/tmp/uploads"
    file_path = "/tmp/other/file.csv"
    os.makedirs("/tmp/other", exist_ok=True)
    with open(file_path, "w") as f:
        f.write("a,b\n1,2")
    result, error = QualityService.analyze_dataset(file_path, upload_folder)
    assert error == "Invalid file path."
    os.remove(file_path)

def test_analyze_dataset_success(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test.csv")
    df = pd.DataFrame({
        "A": [1, 2, np.nan, 4, 100], # Outlier: 100, Missing: 1
        "B": ["x", "y", "x", "x", "x"], # Dominant "x" (4/5 = 80%, not 95%)
        "C": [1, 1, 1, 1, 1], # Constant
        "D": [" Male ", "male", "Female", "Female", "Male"], # Casing & Whitespace
    })
    # Make one duplicate
    df = pd.concat([df, df.iloc[[0]]])
    df.to_csv(file_path, index=False)
    
    result, error = QualityService.analyze_dataset(file_path, upload_folder)
    assert error is None
    assert result["summary"]["status"] == "Needs Attention"
    assert result["summary"]["duplicate_rows"] == 1
    assert result["summary"]["total_issues"] > 0
    
    # Check constant column
    assert "C" in result["constant_columns"]
    
    # Check categorical analysis
    cat_d = next((x for x in result["categorical_analysis"] if x["column"] == "D"), None)
    assert cat_d is not None
    assert cat_d["category_count"] > 2
    
    # Check consistency issues
    issues = [x["type"] for x in result["consistency_issues"]]
    assert "whitespace" in issues
    assert "categorical_case_inconsistency" in issues

def test_infinite_values(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_inf.csv")
    df = pd.DataFrame({
        "A": [1, 2, np.inf]
    })
    df.to_csv(file_path, index=False)
    result, error = QualityService.analyze_dataset(file_path, upload_folder)
    assert error is None
    issues = [x["type"] for x in result["consistency_issues"]]
    assert "infinite_values" in issues
