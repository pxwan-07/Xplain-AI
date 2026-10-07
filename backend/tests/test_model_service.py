import os
import pytest
import pandas as pd
from services.model_service import ModelService

def create_model_dataset(filepath):
    df = pd.DataFrame({
        "target": [1, 1, 0, 0, 1, 0, 1, 0],
        "pred_binary": [1, 0, 0, 0, 1, 1, 1, 0],
        "pred_prob": [0.9, 0.4, 0.2, 0.1, 0.8, 0.6, 0.95, 0.3],
        "multiclass": [1, 2, 3, 1, 2, 3, 1, 2]
    })
    df.to_csv(filepath, index=False)

def create_model_dataset_nan(filepath):
    df = pd.DataFrame({
        "target": [1, None, 0, 0],
        "pred": [1, 1, None, 0]
    })
    df.to_csv(filepath, index=False)

def test_config_options(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_model.csv")
    create_model_dataset(file_path)

    options, error = ModelService.get_config_options(file_path, [upload_folder])
    assert error is None
    assert "target" in options["target_candidates"]
    assert "pred_binary" in options["target_candidates"]
    assert "pred_prob" in options["prediction_candidates"]

def test_evaluate_binary_hard_labels(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_model.csv")
    create_model_dataset(file_path)

    config = {
        "target_column": "target",
        "prediction_column": "pred_binary",
        "prediction_type": "class_label",
        "positive_label": 1
    }

    result, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert error is None
    assert result["data"]["evaluated_rows"] == 8
    
    # target: [1, 1, 0, 0, 1, 0, 1, 0]
    # pred:   [1, 0, 0, 0, 1, 1, 1, 0]
    # TP = 3 (idx 0, 4, 6)
    # TN = 3 (idx 2, 3, 7)
    # FP = 1 (idx 5)
    # FN = 1 (idx 1)
    # Accuracy = 6/8 = 0.75
    # Precision = TP / (TP+FP) = 3 / 4 = 0.75
    # Recall = TP / (TP+FN) = 3 / 4 = 0.75
    # F1 = 0.75
    
    assert result["metrics"]["accuracy"] == 0.75
    assert result["metrics"]["precision"] == 0.75
    assert result["metrics"]["recall"] == 0.75
    assert result["metrics"]["f1"] == 0.75
    
    cm = result["confusion_matrix"]
    assert cm["true_positive"] == 3
    assert cm["true_negative"] == 3
    assert cm["false_positive"] == 1
    assert cm["false_negative"] == 1

def test_evaluate_prob_scores(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_model.csv")
    create_model_dataset(file_path)

    config = {
        "target_column": "target",
        "prediction_column": "pred_prob",
        "prediction_type": "probability",
        "positive_label": 1
    }

    result, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert error is None
    assert result["metrics"]["roc_auc"] is not None
    assert result["roc_curve"]["available"] is True
    assert len(result["roc_curve"]["fpr"]) > 0

def test_evaluate_missing_data(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_nan.csv")
    create_model_dataset_nan(file_path)

    config = {
        "target_column": "target",
        "prediction_column": "pred",
        "prediction_type": "class_label",
        "positive_label": 1
    }

    result, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert error is None
    assert result["data"]["original_rows"] == 4
    assert result["data"]["evaluated_rows"] == 2
    assert result["data"]["excluded_rows"] == 2

def test_evaluate_same_columns(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_model.csv")
    create_model_dataset(file_path)

    config = {
        "target_column": "target",
        "prediction_column": "target",
        "prediction_type": "class_label",
        "positive_label": 1
    }

    _, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert error == "Target and prediction columns must be different."

def test_evaluate_multiclass(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_model.csv")
    create_model_dataset(file_path)

    config = {
        "target_column": "multiclass",
        "prediction_column": "pred_binary",
        "prediction_type": "class_label",
        "positive_label": 1
    }

    _, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert "supports binary classification only" in error

def test_invalid_path(tmpdir):
    upload_folder = str(tmpdir)
    config = {
        "target_column": "target",
        "prediction_column": "pred_binary",
        "prediction_type": "class_label",
        "positive_label": 1
    }
    _, error = ModelService.evaluate("/etc/passwd", [upload_folder], config)
    assert error == "Invalid or missing file."

def test_invalid_path_sibling_prefix(tmpdir):
    upload_folder = str(tmpdir.join("uploads"))
    sibling_folder = str(tmpdir.join("uploads_evil"))
    os.makedirs(upload_folder, exist_ok=True)
    os.makedirs(sibling_folder, exist_ok=True)
    
    file_path = os.path.join(sibling_folder, "test_model.csv")
    create_model_dataset(file_path)

    config = {
        "target_column": "target",
        "prediction_column": "pred_binary",
        "prediction_type": "class_label",
        "positive_label": 1
    }
    _, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert error == "Invalid or missing file."

def test_roc_auc_unavailable_for_class_label(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_model.csv")
    create_model_dataset(file_path)

    config = {
        "target_column": "target",
        "prediction_column": "pred_binary",
        "prediction_type": "class_label",
        "positive_label": 1
    }

    result, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert error is None
    assert result["metrics"]["roc_auc"] is None
    assert result["roc_curve"]["available"] is False
    assert "require prediction scores/probabilities" in result["roc_curve"]["reason"]

def test_prediction_type_required(tmpdir):
    upload_folder = str(tmpdir)
    file_path = os.path.join(upload_folder, "test_model.csv")
    create_model_dataset(file_path)

    config = {
        "target_column": "target",
        "prediction_column": "pred_binary",
        "positive_label": 1
    }

    _, error = ModelService.evaluate(file_path, [upload_folder], config)
    assert "prediction type are required" in error

