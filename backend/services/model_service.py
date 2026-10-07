import os
import pandas as pd
import numpy as np
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, confusion_matrix, roc_auc_score, roc_curve

class ModelService:
    @staticmethod
    def _is_safe_path(base_dirs, path):
        abs_path = os.path.abspath(path)
        for base_dir in base_dirs:
            abs_base = os.path.abspath(base_dir)
            try:
                if os.path.commonpath([abs_path, abs_base]) == abs_base:
                    return True
            except ValueError:
                pass
        return False

    @classmethod
    def get_config_options(cls, filepath, allowed_folders):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(allowed_folders, filepath):
            return None, "Invalid or missing file."
            
        try:
            ext = filepath.rsplit('.', 1)[-1].lower()
            if ext == 'csv':
                df = pd.read_csv(filepath)
            elif ext in ['xls', 'xlsx']:
                df = pd.read_excel(filepath)
            else:
                return None, "Unsupported file format."
        except Exception:
            return None, "Failed to read dataset."
            
        if df.empty:
            return None, "Dataset is empty."

        columns = [{"name": str(col), "dtype": str(df[col].dtype), "unique_count": int(df[col].nunique())} for col in df.columns]
        
        target_candidates = []
        prediction_candidates = []
        
        for col in columns:
            if col["unique_count"] == 2:
                target_candidates.append(col["name"])
                prediction_candidates.append(col["name"])
            elif col["dtype"] in ['float64', 'float32'] and col["unique_count"] > 2:
                prediction_candidates.append(col["name"])

        return {
            "filename": os.path.basename(filepath),
            "columns": columns,
            "target_candidates": target_candidates,
            "prediction_candidates": prediction_candidates
        }, None

    @classmethod
    def evaluate(cls, filepath, allowed_folders, config):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(allowed_folders, filepath):
            return None, "Invalid or missing file."
            
        target_column = config.get("target_column")
        prediction_column = config.get("prediction_column")
        positive_label_input = config.get("positive_label")
        prediction_type = config.get("prediction_type")

        if not target_column or not prediction_column or positive_label_input is None or not prediction_type:
            return None, "Target column, prediction column, positive label, and prediction type are required."
            
        if prediction_type not in ["class_label", "probability"]:
            return None, "Prediction type must be 'class_label' or 'probability'."
            
        if target_column == prediction_column:
            return None, "Target and prediction columns must be different."

        try:
            ext = filepath.rsplit('.', 1)[-1].lower()
            if ext == 'csv':
                df = pd.read_csv(filepath)
            elif ext in ['xls', 'xlsx']:
                df = pd.read_excel(filepath)
            else:
                return None, "Unsupported file format."
        except Exception:
            return None, "Failed to read dataset."
            
        if df.empty:
            return None, "Dataset is empty."
            
        if target_column not in df.columns:
            return None, f"Target column '{target_column}' not found."
        if prediction_column not in df.columns:
            return None, f"Prediction column '{prediction_column}' not found."

        original_rows = len(df)
        df_eval = df[[target_column, prediction_column]].dropna()
        evaluated_rows = len(df_eval)
        excluded_rows = original_rows - evaluated_rows

        if evaluated_rows == 0:
            return None, "No complete target-prediction pairs available for evaluation."

        # Parse positive_label to appropriate type
        target_series = df_eval[target_column]
        positive_label = positive_label_input
        if pd.api.types.is_numeric_dtype(target_series):
            try:
                positive_label = float(positive_label) if '.' in str(positive_label) else int(positive_label)
            except ValueError:
                pass

        target_unique = target_series.unique()
        if len(target_unique) > 2:
            return None, "Phase 6 currently supports binary classification only. Target column has > 2 classes."
        
        if positive_label not in target_unique and len(target_unique) > 0:
            return None, f"Positive label '{positive_label}' not found in target data."
            
        negative_label = None
        for val in target_unique:
            if val != positive_label:
                negative_label = val
                break
                
        # If target is single-class, there's no negative label in the actual data, but we can proceed with limitations.
        if len(target_unique) == 1:
            if positive_label in target_unique:
                negative_label = "N/A"
            else:
                return None, "Target data has only one class, and it is not the selected positive label."

        y_true_binary = (df_eval[target_column] == positive_label).astype(int)
        
        y_pred = df_eval[prediction_column]

        if prediction_type == "probability":
            if not pd.api.types.is_numeric_dtype(y_pred):
                return None, "Prediction column contains non-numeric values, but prediction_type is 'probability'."
            
            y_pred_binary = (y_pred >= 0.5).astype(int)
            y_pred_scores = y_pred
        else:
            # class_label
            pred_unique = y_pred.unique()
            if len(pred_unique) > 2:
                return None, "Phase 6 currently supports binary classification only. Prediction column has > 2 classes."
            
            y_pred_binary = (y_pred == positive_label).astype(int)
            y_pred_scores = None

        # Calculate metrics safely
        if prediction_type == "class_label":
            roc_auc_val = None
            roc_curve_data = {"available": False, "reason": "ROC curve and ROC-AUC require prediction scores/probabilities, but class_label was selected."}
        elif len(y_true_binary.unique()) < 2:
            roc_auc_val = None
            roc_curve_data = {"available": False, "reason": "ROC-AUC requires both positive and negative actual classes."}
        else:
            try:
                roc_auc_val = roc_auc_score(y_true_binary, y_pred_scores)
                fpr, tpr, thresholds = roc_curve(y_true_binary, y_pred_scores)
                roc_curve_data = {
                    "available": True,
                    "fpr": fpr.tolist(),
                    "tpr": tpr.tolist(),
                    "thresholds": thresholds.tolist()
                }
            except Exception:
                roc_auc_val = None
                roc_curve_data = {"available": False, "reason": "Failed to calculate ROC curve from probabilities."}
        
        try:
            acc = accuracy_score(y_true_binary, y_pred_binary)
        except Exception:
            acc = None
            
        try:
            prec = precision_score(y_true_binary, y_pred_binary, zero_division=0)
            if y_pred_binary.sum() == 0:
                prec = None
        except Exception:
            prec = None
            
        try:
            rec = recall_score(y_true_binary, y_pred_binary, zero_division=0)
            if y_true_binary.sum() == 0:
                rec = None
        except Exception:
            rec = None
            
        try:
            f1 = f1_score(y_true_binary, y_pred_binary, zero_division=0)
            if prec is None and rec is None:
                f1 = None
        except Exception:
            f1 = None

        try:
            cm = confusion_matrix(y_true_binary, y_pred_binary, labels=[0, 1])
            tn, fp, fn, tp = int(cm[0, 0]), int(cm[0, 1]), int(cm[1, 0]), int(cm[1, 1])
        except Exception:
            tn, fp, fn, tp = None, None, None, None

        return {
            "available": True,
            "configuration": {
                "target_column": target_column,
                "prediction_column": prediction_column,
                "prediction_type": prediction_type,
                "positive_label": str(positive_label),
                "negative_label": str(negative_label) if negative_label is not None else "N/A"
            },
            "data": {
                "original_rows": original_rows,
                "evaluated_rows": evaluated_rows,
                "excluded_rows": excluded_rows
            },
            "metrics": {
                "accuracy": acc,
                "precision": prec,
                "recall": rec,
                "f1": f1,
                "roc_auc": roc_auc_val
            },
            "confusion_matrix": {
                "true_negative": tn,
                "false_positive": fp,
                "false_negative": fn,
                "true_positive": tp
            },
            "roc_curve": roc_curve_data,
            "interpretation": [
                {
                    "metric": "Accuracy",
                    "text": "Percentage of all predictions that were correct."
                },
                {
                    "metric": "Precision",
                    "text": "Among cases predicted as positive, the percentage that were actually positive."
                },
                {
                    "metric": "Recall",
                    "text": "Among actual positive cases, the percentage correctly identified."
                },
                {
                    "metric": "F1 Score",
                    "text": "Balances precision and recall into a single metric."
                },
                {
                    "metric": "ROC-AUC",
                    "text": "Measures how well the model separates the two classes. 0.5 is random guessing, 1.0 is perfect."
                }
            ]
        }, None
