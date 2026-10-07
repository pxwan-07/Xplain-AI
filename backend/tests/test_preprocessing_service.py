import os
import pytest
import pandas as pd
import numpy as np
from services.preprocessing_service import PreprocessingService

def create_test_dataset(filepath):
    df = pd.DataFrame({
        "id": [1, 2, 3, 4, 5, 6],
        "age": [25, np.nan, 22, 25, 100, 25],
        "gender": ["Male", "Female", "Male", "Female", "Female", "Male"],
        "race": [" White ", "Black", "Asian", "White", "Hispanic", "White"],
        "constant_col": [1, 1, 1, 1, 1, 1],
        "income": [50000, 60000, 50000, 70000, 50000, 50000],
        "city": ["ny", "NY", "la", "LA", "ny", "ny"]
    })
    # Add a duplicate row
    df = pd.concat([df, df.iloc[[0]]])
    df.to_csv(filepath, index=False)

def test_analyze_dataset(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_pre.csv")
    create_test_dataset(file_path)
    
    result, error = PreprocessingService.analyze_dataset(file_path, upload_folder)
    assert error is None
    issues = result["issues"]
    
    types = [i["type"] for i in issues]
    assert "duplicate_rows" in types
    assert "missing_values" in types
    assert "constant_column" in types
    assert "identifier_column" in types
    assert "whitespace" in types
    assert "numerical_outliers" in types
    assert "categorical_consistency" in types

def test_preview_and_apply(tmpdir):
    upload_folder = str(tmpdir)
    processed_folder = os.path.join(upload_folder, "processed")
    file_path = os.path.join(upload_folder, "test_pre2.csv")
    create_test_dataset(file_path)

    operations = [
        {"type": "remove_duplicates"},
        {"type": "missing_values", "column": "age", "strategy": "median"},
        {"type": "trim_whitespace", "column": "race"},
        {"type": "remove_constant_column", "column": "constant_col"},
        {"type": "exclude_from_model_features", "column": "id"}
    ]

    preview, error = PreprocessingService.preview(file_path, upload_folder, operations)
    assert error is None
    assert preview["duplicates_before"] == 1
    assert preview["duplicates_after"] == 0  # no new duplicates created
    assert preview["rows_after"] == preview["rows_before"] - 1
    assert preview["missing_before"]["age"] == 1
    assert preview["missing_after"]["age"] == 0
    assert len(preview["columns_after"]) == len(preview["columns_before"]) - 1 # constant_col removed, id kept
    assert "constant_col" not in preview["columns_after"]
    assert "id" in preview["columns_after"]

    # Verify original file is unchanged by preview
    df_original = pd.read_csv(file_path)
    assert len(df_original) == 7
    assert "constant_col" in df_original.columns

    # Apply
    applied, error = PreprocessingService.apply(file_path, upload_folder, processed_folder, operations)
    assert error is None
    assert applied["num_rows"] == 6
    assert applied["num_columns"] == len(df_original.columns) - 1

    # Verify original file is unchanged by apply
    df_original_after = pd.read_csv(file_path)
    assert df_original.equals(df_original_after)
    
    # Verify processed file exists
    processed_path = os.path.join(processed_folder, applied["filename"])
    assert os.path.exists(processed_path)
    df_processed = pd.read_csv(processed_path)
    assert len(df_processed) == 6
    assert "constant_col" not in df_processed.columns
    assert "id" in df_processed.columns

def test_invalid_path(tmpdir):
    upload_folder = str(tmpdir)
    operations = []
    _, error = PreprocessingService.analyze_dataset("/etc/passwd", upload_folder)
    assert error == "Invalid file path."
    _, error = PreprocessingService.preview("/etc/passwd", upload_folder, operations)
    assert error == "Invalid or missing file."
    _, error = PreprocessingService.apply("/etc/passwd", upload_folder, "/tmp", operations)
    assert error == "Invalid or missing file."
