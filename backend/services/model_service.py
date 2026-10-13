import os
import pandas as pd
import numpy as np
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, confusion_matrix, roc_auc_score, roc_curve

class ServiceError(dict):
    """Structured service error that preserves dictionary semantics while supporting substring in checks."""
    def __init__(self, code, message, details=None):
        super().__init__(code=code, message=message, details=details or {})
    def __str__(self):
        return self.get("message", "")
    def __contains__(self, item):
        return super().__contains__(item) or (item in self.get("message", ""))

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

        from services.profiling_service import ProfilingService
        profile = ProfilingService.profile_dataset(df)

        columns = [{"name": str(col), "dtype": str(df[col].dtype), "unique_count": int(df[col].nunique())} for col in df.columns]
        
        target_candidates = [c["column"] for c in profile.get("target_candidates", [])]
        target_candidate_details = profile.get("target_candidates", [])
        target_classes = {}
        for tc in target_candidate_details:
            target_classes[tc["column"]] = tc["classes"]

        prediction_candidates = list(target_candidates)
        for col in columns:
            if col["dtype"] in ['float64', 'float32'] and col["unique_count"] > 2 and col["name"] not in prediction_candidates:
                prediction_candidates.append(col["name"])

        # Determine feature columns when target is recommended
        recommended_target = profile.get("recommended_target")
        feature_columns = profile.get("feature_columns", [])
        excluded_columns = profile.get("excluded_columns", [])

        return {
            "filename": os.path.basename(filepath),
            "columns": columns,
            "target_candidates": target_candidates,
            "target_candidate_details": target_candidate_details,
            "recommended_target": recommended_target,
            "recommended_target_info": profile.get("recommended_target_info"),
            "target_classes": target_classes,
            "prediction_candidates": prediction_candidates,
            "feature_columns": feature_columns,
            "excluded_columns": excluded_columns,
            "sensitive_column_candidates": profile.get("sensitive_column_candidates", []),
            "qualification_columns": profile.get("qualification_columns", [])
        }, None


    @staticmethod
    def validate_audit_id(audit_id):
        """
        Validate audit_id against malicious characters and path traversal.
        Must be a non-empty string of alphanumeric characters, hyphens, or underscores.
        """
        if not audit_id or not isinstance(audit_id, str):
            return False
        cleaned = audit_id.strip()
        if not cleaned:
            return False
        import re
        if not re.match(r'^[a-zA-Z0-9_-]{1,100}$', cleaned):
            return False
        if '..' in cleaned or '/' in cleaned or '\\' in cleaned:
            return False
        return True

    @staticmethod
    def _json_safe(val):
        """Convert numpy scalar / NaN to a JSON-serialisable type."""
        if val is None or (isinstance(val, float) and np.isnan(val)):
            return None
        if isinstance(val, (np.integer,)):
            return int(val)
        if isinstance(val, (np.floating,)):
            return float(val)
        return val

    @classmethod
    def train_baseline(cls, filepath, allowed_folders, config, audit_id=None):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(allowed_folders, filepath):
            return None, ServiceError("FILE_NOT_FOUND", "Invalid or missing file.", {"filepath": str(filepath)})
            
        target_column = config.get("target_column")
        positive_label_input = config.get("positive_label")
        
        if not target_column or positive_label_input is None:
            return None, ServiceError("TARGET_CONFIG_REQUIRED", "Target column and positive label are required.")

        # Audit ID validation & resolution (Phase 4.2 / 4.4)
        audit_id_raw = audit_id if audit_id is not None else (config.get("audit_id") if "audit_id" in config else config.get("auditId"))
        if not audit_id_raw or not str(audit_id_raw).strip():
            return None, ServiceError(
                "AUDIT_ID_REQUIRED",
                "Invalid audit_id: audit_id is required for model artifact ownership and cannot be empty.",
                {"reason": "audit_id is required"}
            )
        if not cls.validate_audit_id(audit_id_raw):
            return None, ServiceError(
                "INVALID_AUDIT_ID",
                "Invalid audit_id: contains invalid characters or path traversal elements.",
                {"audit_id": str(audit_id_raw)}
            )
        audit_id_str = str(audit_id_raw).strip()
            
        try:
            ext = filepath.rsplit('.', 1)[-1].lower()
            if ext == 'csv':
                df = pd.read_csv(filepath)
            elif ext in ['xls', 'xlsx']:
                df = pd.read_excel(filepath)
            else:
                return None, ServiceError("UNSUPPORTED_FORMAT", "Unsupported file format.", {"extension": ext})
        except Exception:
            return None, ServiceError("READ_DATASET_FAILED", "Failed to read dataset.")
            
        if target_column not in df.columns:
            return None, ServiceError(
                "TARGET_COLUMN_NOT_FOUND",
                f"Target column '{target_column}' not found.",
                {"target_column": target_column, "available_columns": df.columns.tolist()}
            )
            
        # Target validation
        target_series_non_null = df[target_column].dropna()
        if len(target_series_non_null) == 0:
            return None, ServiceError("TARGET_EMPTY", "Target column contains only null values or is empty.", {"target_column": target_column})

        target_unique = target_series_non_null.unique()
        
        if len(target_unique) == 1:
            return None, ServiceError(
                "TARGET_SINGLE_CLASS",
                "The selected target must contain exactly two usable classes.",
                {
                    "target_column": target_column,
                    "class_count": 1,
                    "classes": [cls._json_safe(target_unique[0])]
                }
            )
            
        if len(target_unique) != 2:
            return None, ServiceError(
                "TARGET_MULTICLASS",
                "Target column must have exactly two unique classes for binary classification.",
                {
                    "target_column": target_column,
                    "class_count": len(target_unique),
                    "classes": [cls._json_safe(c) for c in target_unique[:10]]
                }
            )
            
        positive_label = positive_label_input
        if pd.api.types.is_numeric_dtype(df[target_column]):
            try:
                positive_label = float(positive_label) if '.' in str(positive_label) else int(positive_label)
            except ValueError:
                pass
                
        if positive_label not in target_unique:
            return None, ServiceError(
                "POSITIVE_LABEL_NOT_FOUND",
                f"Positive label '{positive_label_input}' not found in target column.",
                {
                    "positive_label": cls._json_safe(positive_label_input),
                    "available_classes": [cls._json_safe(c) for c in target_unique]
                }
            )

        # Filter out rows with null target
        valid_mask = df[target_column].notna()
        df_valid = df[valid_mask].copy()
        
        y_raw = df_valid[target_column]
        y = (y_raw == positive_label).astype(int)
        X = df_valid.drop(columns=[target_column])

        # Dataset size check
        if len(y) < 2:
            return None, ServiceError(
                "DATASET_TOO_SMALL",
                "Dataset has insufficient samples for training (at least 2 samples required).",
                {"sample_count": len(y)}
            )

        # Stratification and class distribution check
        class_counts = y.value_counts()
        min_class_count = int(class_counts.min())
        if min_class_count < 2:
            return None, ServiceError(
                "INSUFFICIENT_CLASS_SAMPLES",
                "Minority class has too few samples for stratified train/test splitting (at least 2 required).",
                {
                    "total_samples": int(len(y)),
                    "class_distribution": {str(k): int(v) for k, v in class_counts.items()}
                }
            )

        # Severe class imbalance diagnostic
        diagnostics = []
        minority_ratio = float(min_class_count / len(y))
        if minority_ratio < 0.05:
            diagnostics.append(
                f"Severe class imbalance detected: minority class represents {minority_ratio * 100:.2f}% of samples."
            )

        # Unsupported feature types check (datetime, complex, timedelta)
        unsupported_cols = []
        for col in X.columns:
            if (pd.api.types.is_datetime64_any_dtype(X[col])
                or pd.api.types.is_timedelta64_dtype(X[col])
                or pd.api.types.is_complex_dtype(X[col])):
                unsupported_cols.append(col)
            elif X[col].dtype == object and len(X[col].dropna()) > 0:
                val_sample = str(X[col].dropna().iloc[0])
                if (col.lower().endswith(('_date', '_time', '_datetime', 'timestamp', 'date', 'time'))
                    or ('-' in val_sample and len(val_sample) >= 10 and val_sample[:4].isdigit() and val_sample[4] == '-')):
                    unsupported_cols.append(col)

        if unsupported_cols:
            return None, ServiceError(
                "UNSUPPORTED_FEATURE_TYPE",
                f"Unsupported feature data type detected in columns: {unsupported_cols}. Datetime and complex types must be preprocessed or excluded.",
                {
                    "unsupported_columns": unsupported_cols,
                    "recommended_action": "Exclude datetime columns or extract numerical features before training."
                }
            )

        from services.profiling_service import ProfilingService
        from config import Config
        max_cardinality = getattr(Config, 'MAX_CATEGORICAL_CARDINALITY', 50)
        
        # If explicit feature_columns were provided in config, use them; otherwise auto-select from ProfilingService
        explicit_features = config.get("feature_columns")
        if explicit_features and isinstance(explicit_features, list) and len(explicit_features) > 0:
            valid_explicit = [c for c in explicit_features if c in X.columns and c != target_column]
            if len(valid_explicit) > 0:
                X = X[valid_explicit]
        else:
            auto_profile = ProfilingService.profile_dataset(df_valid)
            # Separate high-cardinality columns from identifiers/constants/all_null
            non_cardinality_excluded = set([
                item["column"] for item in auto_profile.get("excluded_columns", [])
                if item.get("type") in ["identifier", "constant", "all_null", "unsupported"]
            ])
            high_card_excluded = set([
                item["column"] for item in auto_profile.get("excluded_columns", [])
                if item.get("type") == "high_cardinality"
            ])
            if target_column in non_cardinality_excluded:
                non_cardinality_excluded.remove(target_column)
            if target_column in high_card_excluded:
                high_card_excluded.remove(target_column)

            # Drop identifiers, constants, all-null, unsupported
            cols_to_drop = [c for c in X.columns if c in non_cardinality_excluded]
            if cols_to_drop:
                X = X.drop(columns=cols_to_drop)
                diagnostics.append(f"Automatically excluded {len(cols_to_drop)} non-feature column(s): {cols_to_drop}")

            # If there are other features available besides high-cardinality columns, exclude high-cardinality columns!
            remaining_after_high_card = [c for c in X.columns if c not in high_card_excluded]
            if len(remaining_after_high_card) > 0:
                high_card_to_drop = [c for c in X.columns if c in high_card_excluded]
                if high_card_to_drop:
                    X = X.drop(columns=high_card_to_drop)
                    diagnostics.append(f"Automatically excluded {len(high_card_to_drop)} high-cardinality column(s): {high_card_to_drop}")

        # High-cardinality categorical guardrails on remaining candidate features
        high_card_cols = {}
        for col in X.select_dtypes(include=['object', 'category']).columns:
            n_unique = int(X[col].nunique())
            if n_unique > max_cardinality:
                high_card_cols[col] = n_unique

        if high_card_cols:
            return None, ServiceError(
                "HIGH_CARDINALITY_FEATURE",
                f"High cardinality detected in categorical features: {high_card_cols}. Maximum allowed unique categories is {max_cardinality}.",
                {
                    "high_cardinality_columns": high_card_cols,
                    "max_allowed_cardinality": max_cardinality,
                    "recommended_action": "Bin rare categories or exclude high-cardinality identifier columns before training."
                }
            )

        # All-null feature columns handling
        all_null_cols = [col for col in X.columns if X[col].isna().all()]
        if all_null_cols:
            X = X.drop(columns=all_null_cols)
            diagnostics.append(f"Dropped all-null feature column(s): {all_null_cols}")

        if X.shape[1] == 0:
            return None, ServiceError(
                "NO_VALID_FEATURES",
                "No valid feature columns remain after removing non-feature columns.",
                {"dropped_features": all_null_cols}
            )


        from sklearn.model_selection import train_test_split
        from sklearn.pipeline import Pipeline
        from sklearn.compose import ColumnTransformer
        from sklearn.impute import SimpleImputer
        from sklearn.preprocessing import StandardScaler, OneHotEncoder
        from sklearn.linear_model import LogisticRegression
        import joblib

        num_cols = X.select_dtypes(include=['int64', 'float64', 'int32', 'float32']).columns.tolist()
        cat_cols = X.select_dtypes(include=['object', 'category', 'bool']).columns.tolist()
        
        num_transformer = Pipeline(steps=[
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler())
        ])
        
        cat_transformer = Pipeline(steps=[
            ('imputer', SimpleImputer(strategy='constant', fill_value='missing')),
            ('encoder', OneHotEncoder(handle_unknown='ignore', sparse_output=False))
        ])
        
        transformers = []
        if num_cols:
            transformers.append(('num', num_transformer, num_cols))
        if cat_cols:
            transformers.append(('cat', cat_transformer, cat_cols))

        preprocessor = ColumnTransformer(transformers=transformers)
        
        clf = Pipeline(steps=[
            ('preprocessor', preprocessor),
            ('classifier', LogisticRegression(random_state=42, max_iter=1000))
        ])
        
        try:
            X_train, X_test, y_train, y_test, idx_train, idx_test = train_test_split(
                X, y, np.arange(len(X)), test_size=0.2, random_state=42, stratify=y
            )
        except ValueError as ve:
            return None, ServiceError(
                "STRATIFICATION_FAILED",
                f"Train/test split failed: {str(ve)}",
                {"sample_count": len(y)}
            )
        
        try:
            clf.fit(X_train, y_train)
        except Exception as e:
            return None, ServiceError(
                "MODEL_FIT_FAILED",
                f"Model training fitting failed: {str(e)}",
                {}
            )
            
        models_dir = os.path.abspath(Config.MODELS_FOLDER)
        os.makedirs(models_dir, exist_ok=True)

        model_filename = f"{audit_id_str}_baseline_model.joblib"
        test_preds_filename = f"{audit_id_str}_baseline_test_predictions.csv"

        model_path = os.path.join(models_dir, model_filename)
        test_preds_path = os.path.join(models_dir, test_preds_filename)

        if not cls._is_safe_path([models_dir], model_path) or not cls._is_safe_path([models_dir], test_preds_path):
            return None, ServiceError(
                "PATH_TRAVERSAL_DETECTED",
                "Path traversal detected in model artifact generation."
            )

        joblib.dump(clf, model_path)
        
        test_df = df.iloc[idx_test].copy()
        test_df['baseline_prediction'] = clf.predict(X_test)
        
        negative_label = [l for l in target_unique if l != positive_label][0]
        test_df['baseline_prediction_label'] = np.where(test_df['baseline_prediction'] == 1, positive_label, negative_label)
        
        # Add probability column if available
        has_proba = hasattr(clf, "predict_proba")
        prob_col = None
        if has_proba:
            try:
                y_proba = clf.predict_proba(X_test)
                pos_idx = 1 if y_proba.shape[1] > 1 else 0
                test_df['baseline_prediction_proba'] = y_proba[:, pos_idx]
                prob_col = 'baseline_prediction_proba'
            except Exception:
                pass

        test_df.to_csv(test_preds_path, index=False)
        
        feat_cols = [str(c) for c in X.columns.tolist()]
        return {
            "audit_id": audit_id_str,
            "model_path": model_path,
            "test_predictions_path": test_preds_path,
            "prediction_column": "baseline_prediction_label",
            "probability_column": prob_col,
            "prediction_type": "class_label",
            "model_name": "Xplain Baseline Model",
            "model_type": "Logistic Regression",
            "target_column": target_column,
            "positive_label": cls._json_safe(positive_label),
            "negative_label": cls._json_safe(negative_label),
            "training_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "feature_columns": feat_cols,
            "features": feat_cols,
            "diagnostics": diagnostics,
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
