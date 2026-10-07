import os
import pytest
import pandas as pd
import numpy as np
import pickle
import io
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from services.lime_service import LimeService
from services.shap_service import ShapService
from config import Config
from werkzeug.datastructures import FileStorage

# We need a reusable trained model for testing
def create_test_model_and_data(tmpdir):
    df = pd.DataFrame({
        "age": [25, 30, 45, 50, 35, 40, 28, 55, 60, 22],
        "income": [50000, 60000, 80000, 100000, 75000, 90000, 55000, 110000, 120000, 40000],
        "category": ["A", "B", "A", "C", "B", "C", "A", "B", "C", "A"],
        "target": [0, 0, 1, 1, 0, 1, 0, 1, 1, 0]
    })
    
    uploads_dir = tmpdir.mkdir("uploads")
    csv_path = str(uploads_dir.join("test_data.csv"))
    df.to_csv(csv_path, index=False)
    
    X = df[["age", "income", "category"]]
    y = df["target"]
    
    numeric_transformer = StandardScaler()
    categorical_transformer = OneHotEncoder(handle_unknown='ignore', sparse_output=False)
    
    preprocessor = ColumnTransformer(
        transformers=[
            ('num', numeric_transformer, ["age", "income"]),
            ('cat', categorical_transformer, ["category"])
        ]
    )
    
    clf = RandomForestClassifier(n_estimators=10, random_state=42)
    
    pipeline = Pipeline(steps=[
        ('preprocessor', preprocessor),
        ('classifier', clf)
    ])
    
    pipeline.fit(X, y)
    
    model_bytes = io.BytesIO()
    pickle.dump(pipeline, model_bytes)
    model_bytes.seek(0)
    
    return csv_path, model_bytes

@pytest.fixture
def setup_lime(tmpdir):
    Config.MODELS_FOLDER = str(tmpdir.mkdir("models"))
    
    csv_path, model_bytes = create_test_model_and_data(tmpdir)
    Config.UPLOAD_FOLDER = os.path.dirname(csv_path)
    Config.PROCESSED_FOLDER = str(tmpdir.mkdir("processed"))
    
    file = FileStorage(
        stream=model_bytes,
        filename="test_model.pkl",
        content_type="application/octet-stream"
    )
    metadata, model_id, err = ShapService.process_model_upload(file)
    
    return {
        "model_id": model_id,
        "dataset_path": csv_path,
        "feature_columns": ["age", "income", "category"]
    }

def test_run_lime_analysis_success(setup_lime):
    result, err = LimeService.run_lime_analysis(
        setup_lime["model_id"],
        setup_lime["dataset_path"],
        setup_lime["feature_columns"],
        row_index=0,
        num_features=3
    )
    
    assert err is None
    assert result["available"] is True
    assert "prediction" in result
    assert "class" in result["prediction"]
    assert "probability" in result["prediction"]
    assert "local_explanation" in result
    
    # Check explanation structure
    expl = result["local_explanation"]
    assert len(expl) <= 3
    for e in expl:
        assert "feature" in e
        assert "value" in e
        assert "contribution" in e
        assert "direction" in e
        assert e["direction"] in ["positive", "negative", "neutral"]

def test_run_lime_analysis_invalid_row(setup_lime):
    result, err = LimeService.run_lime_analysis(
        setup_lime["model_id"],
        setup_lime["dataset_path"],
        setup_lime["feature_columns"],
        row_index=999, # Out of bounds
        num_features=5
    )
    
    assert result is None
    assert "out of bounds" in err

def test_run_lime_analysis_invalid_model(setup_lime):
    result, err = LimeService.run_lime_analysis(
        "invalid_model_id",
        setup_lime["dataset_path"],
        setup_lime["feature_columns"],
        row_index=0,
        num_features=5
    )
    
    assert result is None
    assert "Invalid model_id" in err or "not found" in err
