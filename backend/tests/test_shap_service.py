import os
import pytest
import pandas as pd
import numpy as np
import joblib
import pickle
from sklearn.ensemble import RandomForestClassifier
from services.shap_service import ShapService
from config import Config

def create_dummy_dataset(filepath):
    df = pd.DataFrame({
        "age": [25, 30, 45, 50, 35, 40],
        "income": [50000, 60000, 80000, 100000, 75000, 90000],
        "experience": [2, 5, 10, 15, 8, 12],
        "target": [0, 0, 1, 1, 0, 1]
    })
    df.to_csv(filepath, index=False)
    return df

def create_dummy_model(model_path, df):
    X = df[["age", "income", "experience"]]
    y = df["target"]
    clf = RandomForestClassifier(n_estimators=10, random_state=42)
    clf.fit(X, y)
    
    # Save with joblib
    joblib.dump(clf, model_path)
    return clf

class DummyFile:
    def __init__(self, filename, content=b"dummy"):
        self.filename = filename
        self.content = content
        self._pos = 0
        
    def read(self):
        return self.content
        
    def seek(self, offset, whence=0):
        if whence == 2:
            self._pos = len(self.content)
        else:
            self._pos = offset
            
    def tell(self):
        return self._pos
        
    def save(self, path):
        with open(path, 'wb') as f:
            f.write(self.content)

def test_validate_model_file():
    # Valid
    ok, err = ShapService.validate_model_file(DummyFile("model.pkl"))
    assert ok is True
    ok, err = ShapService.validate_model_file(DummyFile("model.joblib"))
    assert ok is True
    
    # Invalid extension
    ok, err = ShapService.validate_model_file(DummyFile("model.h5"))
    assert ok is False
    assert "Unsupported file type" in err
    
    # Empty
    ok, err = ShapService.validate_model_file(DummyFile("model.pkl", content=b""))
    assert ok is False
    assert "empty" in err

def test_load_and_inspect_model(tmpdir):
    Config.MODELS_FOLDER = str(tmpdir)
    df = create_dummy_dataset(os.path.join(tmpdir, "data.csv"))
    model_path = os.path.join(tmpdir, "test_model.joblib")
    create_dummy_model(model_path, df)
    
    model, err = ShapService.load_model(model_path)
    assert err is None
    assert model is not None
    
    info = ShapService.inspect_model(model)
    assert info["model_type"] == "RandomForestClassifier"
    assert info["has_predict"] is True
    assert info["has_predict_proba"] is True
    assert info["n_features"] == 3
    assert info["feature_names"] == ["age", "income", "experience"]

def test_run_shap_analysis(tmpdir):
    Config.MODELS_FOLDER = str(tmpdir)
    Config.UPLOAD_FOLDER = str(tmpdir)
    Config.PROCESSED_FOLDER = str(tmpdir)
    
    dataset_path = os.path.join(tmpdir, "data.csv")
    df = create_dummy_dataset(dataset_path)
    
    # Create and save a real model
    model_path = os.path.join(tmpdir, "test_model.joblib")
    create_dummy_model(model_path, df)
    
    # We must simulate process_model_upload properly, but we can bypass it by 
    # saving directly with a UUID prefix as expected by resolve_model_path.
    model_id = "1234-abcd"
    saved_name = f"{model_id}_model.joblib"
    saved_path = os.path.join(tmpdir, saved_name)
    os.rename(model_path, saved_path)
    
    # Run analysis
    result, err = ShapService.run_shap_analysis(
        model_id=model_id,
        dataset_path=dataset_path,
        feature_columns=["age", "income", "experience"],
        max_display=20
    )
    
    if err: print(err)
    if result and not result.get("available"): print(result.get("reason"))
    assert err is None
    assert result["available"] is True
    assert result["explainer_type"] == "TreeExplainer"
    
    # Global importance checks
    assert "global_importance" in result
    assert len(result["global_importance"]) == 3
    
    # Local samples checks
    assert "local_samples" in result
    assert len(result["local_samples"]) == 5  # MAX_LOCAL_SAMPLES
    
class DummyModel:
    def predict(self, X):
        return np.zeros(len(X))

def test_unsupported_explainer_fallback(tmpdir):
    # If we pass a custom object that has predict but fails Tree and Linear, it should fallback to Kernel
    Config.MODELS_FOLDER = str(tmpdir)
    Config.UPLOAD_FOLDER = str(tmpdir)
    
    model = DummyModel()
    model_id = "5678-efgh"
    saved_path = os.path.join(tmpdir, f"{model_id}_model.pkl")
    with open(saved_path, 'wb') as f:
        pickle.dump(model, f)
        
    dataset_path = os.path.join(tmpdir, "data.csv")
    create_dummy_dataset(dataset_path)
    
    result, err = ShapService.run_shap_analysis(
        model_id=model_id,
        dataset_path=dataset_path,
        feature_columns=["age", "income", "experience"],
        max_display=20
    )
    
    assert err is None
    assert result["explainer_type"] == "KernelExplainer"
