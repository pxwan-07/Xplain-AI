import os
import pandas as pd
import numpy as np
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, confusion_matrix, roc_auc_score, roc_curve
from config import Config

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
        
        model_type = config.get("model_type", "Logistic Regression")
        if model_type == "Random Forest":
            from sklearn.ensemble import RandomForestClassifier
            classifier = RandomForestClassifier(random_state=42, n_estimators=100)
            model_name = "Random Forest Classifier"
        else:
            from sklearn.linear_model import LogisticRegression
            classifier = LogisticRegression(random_state=42, max_iter=1000)
            model_type = "Logistic Regression"
            model_name = "Xplain Baseline Model"

        clf = Pipeline(steps=[
            ('preprocessor', preprocessor),
            ('classifier', classifier)
        ])
        
        try:
            X_train, X_test, y_train, y_test, idx_train, idx_test = train_test_split(
                X, y, np.arange(len(X)), test_size=0.30, random_state=42, stratify=y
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
        train_split_filename = f"{audit_id_str}_train_split.csv"

        model_path = os.path.join(models_dir, model_filename)
        test_preds_path = os.path.join(models_dir, test_preds_filename)
        train_split_path = os.path.join(models_dir, train_split_filename)

        if not cls._is_safe_path([models_dir], model_path) or not cls._is_safe_path([models_dir], test_preds_path) or not cls._is_safe_path([models_dir], train_split_path):
            return None, ServiceError(
                "PATH_TRAVERSAL_DETECTED",
                "Path traversal detected in model artifact generation."
            )

        joblib.dump(clf, model_path)
        
        # Save training split for exact, reproducible reweighing (test set is never touched)
        train_df = df.iloc[idx_train].copy()
        train_df.to_csv(train_split_path, index=False)

        # Generate predictions on the 30% held-out test data only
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

        # Evaluate Model Fairness on held-out test predictions if fairness_config is provided
        model_fairness = None
        dataset_vs_model = None
        group_removal_res = None
        reweighing_res = None

        if config.get("fairness_config"):
            fairness_cfg = config.get("fairness_config")
            mf_res, mf_err = cls.evaluate_model_fairness(
                test_df,
                fairness_cfg,
                dataset_bias_audit=config.get("dataset_bias_audit"),
                model_type=model_type
            )
            if not mf_err and mf_res:
                model_fairness = mf_res.get("model_fairness")
                dataset_vs_model = mf_res.get("dataset_vs_model_comparison")

            # If user has configured group column and comparison groups, automatically run reweighing mitigation
            group_col = fairness_cfg.get("group_column") or fairness_cfg.get("sensitive_column")
            comparison_groups = fairness_cfg.get("comparison_groups") or fairness_cfg.get("selected_groups") or []
            if group_col and (len(comparison_groups) >= 2 or (fairness_cfg.get("reference_group") and fairness_cfg.get("comparison_group"))):
                rew_res, _ = cls.run_reweighing(
                    filepath=filepath,
                    allowed_folders=allowed_folders,
                    config={
                        **config,
                        "audit_id": audit_id_str,
                        "target_column": target_column,
                        "positive_label": positive_label,
                        "negative_label": negative_label,
                        "model_type": model_type,
                        "feature_columns": feat_cols
                    },
                    audit_id=audit_id_str
                )
                if rew_res:
                    reweighing_res = rew_res
                    if rew_res.get("model_fairness"):
                        model_fairness = rew_res.get("model_fairness")
                    if rew_res.get("dataset_vs_model_comparison"):
                        dataset_vs_model = rew_res.get("dataset_vs_model_comparison")

            if not audit_id_str.endswith("_no_group"):
                gr_res, gr_err = cls.run_group_removal_experiment(
                    filepath=filepath,
                    allowed_folders=allowed_folders,
                    config=config,
                    base_features=feat_cols,
                    base_test_df=test_df,
                    model_type=model_type,
                    audit_id_str=audit_id_str
                )
                if not gr_err:
                    group_removal_res = gr_res

        return {
            "audit_id": audit_id_str,
            "model_path": model_path,
            "test_predictions_path": test_preds_path,
            "train_split_path": train_split_path,
            "prediction_column": "baseline_prediction_label",
            "probability_column": prob_col,
            "prediction_type": "class_label",
            "model_name": model_name,
            "model_type": model_type,
            "target_column": target_column,
            "positive_label": cls._json_safe(positive_label),
            "negative_label": cls._json_safe(negative_label),
            "training_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "feature_columns": feat_cols,
            "features": feat_cols,
            "diagnostics": diagnostics,
            "model_fairness": model_fairness,
            "dataset_vs_model_comparison": dataset_vs_model,
            "reweighing_mitigation": reweighing_res,
            "group_removal_experiment": group_removal_res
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

    @classmethod
    def evaluate_model_fairness(
        cls,
        test_data_or_path,
        fairness_config,
        dataset_bias_audit=None,
        model_type="Logistic Regression",
        allowed_folders=None
    ):
        """
        Model Fairness evaluation on held-out test set predictions.
        Evaluates predictions per decision pool across selected comparison groups.
        Model fairness is completely separate from historical Dataset Bias Audit.
        """
        if test_data_or_path is None:
            return None, "Test data or test predictions path is required."

        if isinstance(test_data_or_path, pd.DataFrame):
            test_df = test_data_or_path.copy()
        elif isinstance(test_data_or_path, str):
            if allowed_folders and not cls._is_safe_path(allowed_folders, test_data_or_path):
                return None, "Access denied to test predictions path."
            if not os.path.exists(test_data_or_path):
                return None, "Test predictions file not found."
            try:
                test_df = pd.read_csv(test_data_or_path)
            except Exception as e:
                return None, f"Failed to read test predictions: {str(e)}"
        else:
            return None, "Invalid test data format."

        if test_df.empty:
            return None, "Test predictions dataset is empty."

        if not fairness_config or not isinstance(fairness_config, dict):
            return None, "Fairness configuration is required."

        group_col = fairness_config.get("group_column") or fairness_config.get("sensitive_column")
        if not group_col:
            return None, "Group column is required for model fairness evaluation."

        if group_col not in test_df.columns:
            return None, f"Group column '{group_col}' not found in held-out test predictions."

        # Target and positive label
        target_col = fairness_config.get("target_column")
        pos_label = fairness_config.get("positive_label")

        # Identify prediction column
        pred_col = None
        for col_candidate in ["baseline_prediction_label", "prediction", "predicted", "pred"]:
            if col_candidate in test_df.columns:
                pred_col = col_candidate
                break

        has_binary_pred = "baseline_prediction" in test_df.columns

        if not pred_col and not has_binary_pred:
            return None, "No model prediction column found in test dataset. Model fairness requires model predictions."

        # Groups to compare
        selected_groups = fairness_config.get("comparison_groups") or fairness_config.get("selected_groups") or fairness_config.get("groups")
        if not selected_groups or len(selected_groups) < 2:
            top_groups = test_df[group_col].dropna().value_counts().index.tolist()
            if len(top_groups) < 2:
                return None, f"Group column '{group_col}' has fewer than 2 distinct values in test data."
            ref_group = str(top_groups[0])
            comp_group = str(top_groups[1])
        else:
            ref_group = str(selected_groups[0])
            comp_group = str(selected_groups[1])

        # Pool settings - check role_column/role_value first for hiring audit
        role_col = fairness_config.get("role_column") or fairness_config.get("decision_pool_column") or fairness_config.get("pool_column")
        role_val = fairness_config.get("role_value") or fairness_config.get("selected_decision_pool") or fairness_config.get("selected_pool") or fairness_config.get("pool_value")
        pool_mode = fairness_config.get("decision_pool_mode", "single" if role_val else "all")

        if role_col and role_col in test_df.columns:
            if role_val and str(role_val).strip() != '':
                pools_to_evaluate = [str(role_val).strip()]
            elif pool_mode == "single" and role_val:
                pools_to_evaluate = [str(role_val).strip()]
            else:
                pools_to_evaluate = sorted([str(p) for p in test_df[role_col].dropna().unique()])
            pool_col = role_col
        else:
            pool_col = None
            pools_to_evaluate = ["Overall Dataset"]

        min_test_threshold = int(fairness_config.get("min_test_samples_per_group") or fairness_config.get("min_test_samples") or 30)

        pool_results = []
        dataset_vs_model_comparison = []

        # Map dataset bias audit pools if available
        dba_pool_map = {}
        if dataset_bias_audit and isinstance(dataset_bias_audit, dict):
            for p in dataset_bias_audit.get("pool_results", []):
                p_def = str(p.get("pool_definition") or p.get("pool_name") or p.get("role"))
                dba_pool_map[p_def] = p
            if not dba_pool_map and (dataset_bias_audit.get("pool_definition") or dataset_bias_audit.get("pool_name")):
                p_def = str(dataset_bias_audit.get("pool_definition") or dataset_bias_audit.get("pool_name"))
                dba_pool_map[p_def] = dataset_bias_audit

        has_mitigated = "mitigated_prediction" in test_df.columns

        for pool_name in pools_to_evaluate:
            if pool_col:
                pool_df = test_df[test_df[pool_col].astype(str).str.strip().str.lower() == pool_name.lower()]
            else:
                pool_df = test_df

            pool_size = len(pool_df)
            ref_df = pool_df[pool_df[group_col].astype(str).str.strip() == ref_group]
            comp_df = pool_df[pool_df[group_col].astype(str).str.strip() == comp_group]

            n_ref = len(ref_df)
            n_comp = len(comp_df)
            test_slice_size = n_ref + n_comp

            # Check test sample size threshold (minimum 30 held-out test rows per group)
            if n_ref < min_test_threshold or n_comp < min_test_threshold:
                status = "Not enough test data"
                verdict = "Not enough test data to say"
                canonical_verdict = "Not enough test data to say"
                model_gap = None
                rate_ref = None
                rate_comp = None
                pred_rates = {ref_group: None, comp_group: None}
                group_metrics = {
                    ref_group: {
                        "test_sample_size": n_ref,
                        "predicted_positive_count": None,
                        "predicted_positive_rate": None
                    },
                    comp_group: {
                        "test_sample_size": n_comp,
                        "predicted_positive_count": None,
                        "predicted_positive_rate": None
                    }
                }
                sample_size_message = (
                    f"One of the selected groups has fewer than {min_test_threshold} candidates in the held-out test set "
                    f"({ref_group}: {n_ref}, {comp_group}: {n_comp})."
                )
                interpretation = (
                    f"Not enough test data to reliably evaluate model selection rates for "
                    f"{ref_group} vs {comp_group} in {pool_name} (fewer than {min_test_threshold} candidates per group in test data)."
                )
                mitigated_pool_metrics = None
                reweighing_pool_comp = None
            else:
                status = "sufficient_test_data"
                if has_binary_pred:
                    pos_ref = int((ref_df["baseline_prediction"] == 1).sum())
                    pos_comp = int((comp_df["baseline_prediction"] == 1).sum())
                else:
                    pos_ref = int((ref_df[pred_col].astype(str) == str(pos_label)).sum())
                    pos_comp = int((comp_df[pred_col].astype(str) == str(pos_label)).sum())

                rate_ref = round(pos_ref / n_ref, 4) if n_ref > 0 else 0.0
                rate_comp = round(pos_comp / n_comp, 4) if n_comp > 0 else 0.0
                model_gap = round((rate_ref - rate_comp) * 100, 1)

                if abs(model_gap) < 5.0:
                    canonical_verdict = "No clear selection difference"
                else:
                    canonical_verdict = "Potential selection bias detected"
                verdict = canonical_verdict

                pred_rates = {ref_group: rate_ref, comp_group: rate_comp}
                group_metrics = {
                    ref_group: {
                        "test_sample_size": n_ref,
                        "predicted_positive_count": pos_ref,
                        "predicted_positive_rate": rate_ref
                    },
                    comp_group: {
                        "test_sample_size": n_comp,
                        "predicted_positive_count": pos_comp,
                        "predicted_positive_rate": rate_comp
                    }
                }
                sample_size_message = f"{n_ref} {ref_group} and {n_comp} {comp_group} candidates evaluated in held-out test set."

                if abs(model_gap) < 5.0:
                    interpretation = (
                        f"The model predicted approximately equal selection rates "
                        f"({rate_ref*100:.1f}% for {ref_group} vs {rate_comp*100:.1f}% for {comp_group}) "
                        f"on the held-out test data."
                    )
                else:
                    interpretation = (
                        f"The model predicted a selection rate of {rate_ref*100:.1f}% for {ref_group} "
                        f"and {rate_comp*100:.1f}% for {comp_group}, resulting in an observed "
                        f"model selection gap of {abs(model_gap):.1f} percentage points."
                    )

                mitigated_pool_metrics = None
                reweighing_pool_comp = None

                if has_mitigated:
                    pos_ref_mit = int((ref_df["mitigated_prediction"] == 1).sum())
                    pos_comp_mit = int((comp_df["mitigated_prediction"] == 1).sum())
                    rate_ref_mit = round(pos_ref_mit / n_ref, 4) if n_ref > 0 else 0.0
                    rate_comp_mit = round(pos_comp_mit / n_comp, 4) if n_comp > 0 else 0.0
                    model_gap_mit = round((rate_ref_mit - rate_comp_mit) * 100, 1)

                    if abs(model_gap_mit) < 5.0:
                        verdict_mit = "No clear selection difference"
                    else:
                        verdict_mit = "Potential selection bias detected"

                    gap_reduction = round(abs(model_gap) - abs(model_gap_mit), 1)
                    if abs(model_gap_mit) < abs(model_gap):
                        mit_interp = "After reweighing, the observed selection difference became smaller."
                    elif abs(model_gap_mit) == abs(model_gap):
                        mit_interp = "After reweighing, the observed selection difference remained unchanged."
                    else:
                        mit_interp = "After reweighing, the observed selection difference did not decrease."

                    mitigated_pool_metrics = {
                        "ref_rate": round(rate_ref_mit * 100, 1),
                        "comp_rate": round(rate_comp_mit * 100, 1),
                        "ref_pos": pos_ref_mit,
                        "comp_pos": pos_comp_mit,
                        "gap": model_gap_mit,
                        "verdict": verdict_mit,
                        "canonical_verdict": verdict_mit,
                        "reduction_pp": gap_reduction,
                        "interpretation": mit_interp
                    }

                    reweighing_pool_comp = {
                        "role": pool_name,
                        "group_column": group_col,
                        "groups": [ref_group, comp_group],
                        "ref_test_count": n_ref,
                        "comp_test_count": n_comp,
                        "before_gap": model_gap,
                        "after_gap": model_gap_mit,
                        "reduction_pp": gap_reduction,
                        "interpretation": mit_interp,
                        "before": {
                            "ref_rate": round(rate_ref * 100, 1),
                            "comp_rate": round(rate_comp * 100, 1),
                            "gap": model_gap,
                            "verdict": canonical_verdict
                        },
                        "after": {
                            "ref_rate": round(rate_ref_mit * 100, 1),
                            "comp_rate": round(rate_comp_mit * 100, 1),
                            "gap": model_gap_mit,
                            "verdict": verdict_mit
                        }
                    }

            pool_entry = {
                "pool_definition": pool_name,
                "role": pool_name,
                "pool_size": pool_size,
                "test_sample_size": test_slice_size,
                "group_column": group_col,
                "groups": [ref_group, comp_group],
                "group_metrics": group_metrics,
                "predicted_positive_rates": pred_rates,
                "model_gap": model_gap,
                "status": status,
                "verdict": verdict,
                "canonical_verdict": canonical_verdict,
                "sample_size_message": sample_size_message,
                "interpretation": interpretation,
                "mitigated_model": mitigated_pool_metrics,
                "reweighing_comparison": reweighing_pool_comp
            }
            pool_results.append(pool_entry)

            # Dataset vs Model Comparison row
            dba_match = dba_pool_map.get(pool_name)
            dataset_gap = None
            if dba_match:
                if dba_match.get("adjusted_gap") is not None:
                    dataset_gap = dba_match.get("adjusted_gap")
                elif dba_match.get("adjusted_difference_pp") is not None:
                    dataset_gap = dba_match.get("adjusted_difference_pp")
                elif dba_match.get("overall_selection_difference") is not None:
                    dataset_gap = dba_match.get("overall_selection_difference")
                elif dba_match.get("raw_difference_pp") is not None:
                    dataset_gap = dba_match.get("raw_difference_pp")
                elif dba_match.get("overall_gap") is not None:
                    dataset_gap = dba_match.get("overall_gap")
                elif dba_match.get("raw_gap") is not None:
                    dataset_gap = dba_match.get("raw_gap")
            elif dataset_bias_audit and not dba_pool_map:
                if dataset_bias_audit.get("adjusted_difference_pp") is not None:
                    dataset_gap = dataset_bias_audit.get("adjusted_difference_pp")
                elif dataset_bias_audit.get("overall_selection_difference") is not None:
                    dataset_gap = dataset_bias_audit.get("overall_selection_difference")
                elif dataset_bias_audit.get("raw_difference_pp") is not None:
                    dataset_gap = dataset_bias_audit.get("raw_difference_pp")

            mitigated_gap_val = mitigated_pool_metrics.get("gap") if mitigated_pool_metrics else None

            if model_gap is not None and dataset_gap is not None:
                diff = round(model_gap - dataset_gap, 2)
                if diff > 0.05:
                    comp_interp = f"The original model's observed gap was {abs(diff):.1f} percentage points higher than the historical dataset gap."
                elif diff < -0.05:
                    comp_interp = f"The original model's observed gap was {abs(diff):.1f} percentage points lower than the historical dataset gap."
                else:
                    comp_interp = "The original model's observed gap was approximately equal to the historical dataset gap."
                if mitigated_gap_val is not None:
                    if abs(mitigated_gap_val) < abs(model_gap):
                        comp_interp += " The mitigated model's observed gap was smaller than the original model's gap."
            elif status == "Not enough test data":
                diff = None
                comp_interp = "Comparison unavailable due to insufficient test data in this pool."
            else:
                diff = None
                comp_interp = "Historical dataset gap not available for comparison."

            dataset_vs_model_comparison.append({
                "pool": pool_name,
                "role": pool_name,
                "groups": f"{ref_group} vs {comp_group}",
                "dataset_gap": dataset_gap,
                "historical_gap": dataset_gap,
                "model_gap": model_gap,
                "original_model_gap": model_gap,
                "mitigated_model_gap": mitigated_gap_val,
                "difference": diff,
                "interpretation": comp_interp
            })

        summary_counts = {
            "total_pools": len(pools_to_evaluate),
            "sufficient_test_data": sum(1 for p in pool_results if p["status"] == "sufficient_test_data"),
            "not_enough_test_data": sum(1 for p in pool_results if p["status"] == "Not enough test data")
        }

        primary_pool = pool_results[0] if pool_results else {}

        model_fairness = {
            "model_type": model_type,
            "evaluation_set": "held_out_test_set",
            "min_test_samples_per_group": min_test_threshold,
            "role": primary_pool.get("role", "Overall Candidates"),
            "group_column": group_col,
            "reference_group": ref_group,
            "comparison_group": comp_group,
            "has_sufficient_test_data": primary_pool.get("status") == "sufficient_test_data",
            "status": primary_pool.get("status"),
            "verdict": primary_pool.get("canonical_verdict"),
            "canonical_verdict": primary_pool.get("canonical_verdict"),
            "ref_test_count": primary_pool.get("group_metrics", {}).get(ref_group, {}).get("test_sample_size", 0),
            "comp_test_count": primary_pool.get("group_metrics", {}).get(comp_group, {}).get("test_sample_size", 0),
            "sample_size_message": primary_pool.get("sample_size_message", ""),
            "original_model": {
                "ref_rate": round(primary_pool.get("predicted_positive_rates", {}).get(ref_group, 0.0) * 100, 1) if primary_pool.get("predicted_positive_rates", {}).get(ref_group) is not None else None,
                "comp_rate": round(primary_pool.get("predicted_positive_rates", {}).get(comp_group, 0.0) * 100, 1) if primary_pool.get("predicted_positive_rates", {}).get(comp_group) is not None else None,
                "gap": primary_pool.get("model_gap"),
                "verdict": primary_pool.get("canonical_verdict")
            },
            "mitigated_model": primary_pool.get("mitigated_model"),
            "reweighing_comparison": primary_pool.get("reweighing_comparison"),
            "pools": pool_results,
            "summary_counts": summary_counts
        }

        return {
            "model_fairness": model_fairness,
            "dataset_vs_model_comparison": dataset_vs_model_comparison,
            "reweighing_comparison": primary_pool.get("reweighing_comparison")
        }, None

    @classmethod
    def compute_reweighing_weights(cls, train_df, y_train, fairness_config):
        """
        Calculates instance-level sample weights for training data using Kamiran & Calders (2012) Reweighing.
        Learns weights exclusively from the 70% training split.
        NEVER touches held-out test data.

        Weights are computed for the selected role + selected group column + selected two groups:
            W(group=g, outcome=y) = [ P_expected(g, y) ] / [ P_observed(g, y) ]
                                  = [ N(g) * N(y) ] / [ N_slice * N(g, y) ]

        Instances outside the selected role and group comparison retain normal contribution (weight = 1.0).
        """
        n_train = len(train_df)
        sample_weights = np.ones(n_train, dtype=float)

        role_col = fairness_config.get("role_column") or fairness_config.get("decision_pool_column") or fairness_config.get("pool_column")
        role_val = fairness_config.get("role_value") or fairness_config.get("selected_decision_pool") or fairness_config.get("selected_pool") or fairness_config.get("pool_value")
        group_col = fairness_config.get("group_column") or fairness_config.get("sensitive_column")

        selected_groups = fairness_config.get("comparison_groups") or fairness_config.get("selected_groups") or []
        if not selected_groups or len(selected_groups) < 2:
            if fairness_config.get("reference_group") and fairness_config.get("comparison_group"):
                selected_groups = [fairness_config.get("reference_group"), fairness_config.get("comparison_group")]

        if not group_col or group_col not in train_df.columns or len(selected_groups) < 2:
            return sample_weights, {"status": "skipped", "reason": "No group column or groups configured"}

        ref_group = str(selected_groups[0]).strip()
        comp_group = str(selected_groups[1]).strip()

        # Build role mask
        if role_col and role_col in train_df.columns and role_val is not None and str(role_val).strip() != '':
            mask_role = (train_df[role_col].astype(str).str.strip().str.lower() == str(role_val).strip().lower())
        else:
            mask_role = pd.Series(True, index=train_df.index)

        # Build group masks
        group_series = train_df[group_col].astype(str).str.strip()
        mask_ref = mask_role & (group_series == ref_group)
        mask_comp = mask_role & (group_series == comp_group)
        mask_slice = mask_ref | mask_comp

        n_slice = int(mask_slice.sum())
        if n_slice == 0:
            return sample_weights, {"status": "skipped", "reason": "No training samples found in comparison slice"}

        # Binary labels array
        if isinstance(y_train, pd.Series):
            y_arr = y_train.values
        else:
            y_arr = np.array(y_train)

        n_pos = int(((y_arr == 1) & mask_slice.values).sum())
        n_neg = int(((y_arr == 0) & mask_slice.values).sum())
        n_ref_tot = int(mask_ref.sum())
        n_comp_tot = int(mask_comp.sum())

        if n_pos == 0 or n_neg == 0 or n_ref_tot == 0 or n_comp_tot == 0:
            return sample_weights, {"status": "skipped", "reason": "Insufficient group or outcome diversity in training slice"}

        weight_map = {}
        for g_name, g_mask, n_g in [(ref_group, mask_ref.values, n_ref_tot), (comp_group, mask_comp.values, n_comp_tot)]:
            for y_val, n_y in [(1, n_pos), (0, n_neg)]:
                cell_mask = g_mask & (y_arr == y_val)
                n_cell = int(cell_mask.sum())
                if n_cell > 0:
                    weight = float((n_g * n_y) / (n_slice * n_cell))
                    weight_map[f"{g_name}_{'pos' if y_val == 1 else 'neg'}"] = round(weight, 4)
                    sample_weights[cell_mask] = weight
                else:
                    weight_map[f"{g_name}_{'pos' if y_val == 1 else 'neg'}"] = 1.0

        return sample_weights, {
            "status": "applied",
            "slice_size": n_slice,
            "weights": weight_map
        }

    @classmethod
    def run_reweighing(cls, filepath, allowed_folders, config, audit_id=None):
        """
        Trains a mitigated model using training sample weights from Kamiran & Calders Reweighing.
        Predicts on the EXACT SAME held-out test rows as the baseline model.
        Returns before/after fairness metrics and dataset-vs-model comparisons.
        """
        audit_id_raw = audit_id if audit_id is not None else (config.get("audit_id") if "audit_id" in config else config.get("auditId"))
        if not audit_id_raw or not cls.validate_audit_id(audit_id_raw):
            return None, ServiceError("INVALID_AUDIT_ID", "Invalid audit_id.")
        audit_id_str = str(audit_id_raw).strip()

        models_dir = os.path.abspath(Config.MODELS_FOLDER)
        test_preds_path = os.path.join(models_dir, f"{audit_id_str}_baseline_test_predictions.csv")
        train_split_path = os.path.join(models_dir, f"{audit_id_str}_train_split.csv")
        base_model_path = os.path.join(models_dir, f"{audit_id_str}_baseline_model.joblib")

        if not os.path.exists(test_preds_path):
            return None, ServiceError("TEST_PREDS_NOT_FOUND", "Baseline test predictions not found for this audit.")

        fairness_config = config.get("fairness_config") or {}
        role_col = fairness_config.get("role_column") or fairness_config.get("decision_pool_column") or fairness_config.get("pool_column")
        role_val = fairness_config.get("role_value") or fairness_config.get("selected_decision_pool") or fairness_config.get("selected_pool") or fairness_config.get("pool_value")
        group_col = fairness_config.get("group_column") or fairness_config.get("sensitive_column")
        selected_groups = fairness_config.get("comparison_groups") or fairness_config.get("selected_groups") or []
        if not selected_groups or len(selected_groups) < 2:
            if fairness_config.get("reference_group") and fairness_config.get("comparison_group"):
                selected_groups = [fairness_config.get("reference_group"), fairness_config.get("comparison_group")]

        if not group_col or len(selected_groups) < 2:
            return None, ServiceError("FAIRNESS_CONFIG_INCOMPLETE", "Selected group column and exactly two group values are required.")

        ref_group = str(selected_groups[0]).strip()
        comp_group = str(selected_groups[1]).strip()

        try:
            test_df = pd.read_csv(test_preds_path)
            if os.path.exists(train_split_path):
                train_df = pd.read_csv(train_split_path)
            else:
                return None, ServiceError("TRAIN_SPLIT_NOT_FOUND", "Training split artifact not found for this audit.")
        except Exception as e:
            return None, ServiceError("READ_SPLIT_FAILED", f"Failed to read split artifacts: {str(e)}")

        target_column = config.get("target_column") or fairness_config.get("target_column")
        positive_label = config.get("positive_label") or fairness_config.get("positive_label")
        if not target_column or target_column not in train_df.columns:
            return None, ServiceError("TARGET_NOT_FOUND", "Target column not found in training split.")

        # Binary labels for training
        if pd.api.types.is_numeric_dtype(train_df[target_column]):
            try:
                pos_cmp = float(positive_label) if '.' in str(positive_label) else int(positive_label)
            except ValueError:
                pos_cmp = positive_label
            y_train = (train_df[target_column] == pos_cmp).astype(int)
        else:
            y_train = (train_df[target_column].astype(str).str.strip().str.lower() == str(positive_label).strip().lower()).astype(int)

        sample_weights, weight_info = cls.compute_reweighing_weights(train_df, y_train, fairness_config)

        # Feature columns
        feature_cols = config.get("feature_columns") or [
            c for c in train_df.columns
            if c not in [target_column, '__y_train', 'baseline_prediction', 'baseline_prediction_label', 'baseline_prediction_proba', 'mitigated_prediction', 'mitigated_prediction_label', 'mitigated_prediction_proba']
        ]
        feature_cols = [c for c in feature_cols if c in train_df.columns and c in test_df.columns]

        X_train = train_df[feature_cols]
        X_test = test_df[feature_cols]

        model_type = config.get("model_type", "Logistic Regression")

        from sklearn.pipeline import Pipeline
        from sklearn.compose import ColumnTransformer
        from sklearn.impute import SimpleImputer
        from sklearn.preprocessing import StandardScaler, OneHotEncoder
        import joblib

        num_cols = X_train.select_dtypes(include=['int64', 'float64', 'int32', 'float32']).columns.tolist()
        cat_cols = X_train.select_dtypes(include=['object', 'category', 'bool']).columns.tolist()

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

        if model_type == "Random Forest":
            from sklearn.ensemble import RandomForestClassifier
            classifier = RandomForestClassifier(random_state=42, n_estimators=100)
            model_name = "Random Forest Classifier (Mitigated)"
        else:
            from sklearn.linear_model import LogisticRegression
            classifier = LogisticRegression(random_state=42, max_iter=1000)
            model_type = "Logistic Regression"
            model_name = "Logistic Regression (Mitigated)"

        clf_mitigated = Pipeline(steps=[
            ('preprocessor', preprocessor),
            ('classifier', classifier)
        ])

        try:
            clf_mitigated.fit(X_train, y_train, classifier__sample_weight=sample_weights)
        except Exception as e:
            return None, ServiceError("MITIGATED_FIT_FAILED", f"Failed to train mitigated model: {str(e)}")

        mitigated_model_path = os.path.join(models_dir, f"{audit_id_str}_mitigated_model.joblib")
        joblib.dump(clf_mitigated, mitigated_model_path)

        # Predict on the EXACT SAME test rows
        test_df['mitigated_prediction'] = clf_mitigated.predict(X_test)
        target_unique = train_df[target_column].dropna().unique()
        negative_label = [l for l in target_unique if str(l).strip() != str(positive_label).strip()]
        neg_val = negative_label[0] if negative_label else "No"
        test_df['mitigated_prediction_label'] = np.where(test_df['mitigated_prediction'] == 1, positive_label, neg_val)

        has_proba = hasattr(clf_mitigated, "predict_proba")
        if has_proba:
            try:
                y_proba_mit = clf_mitigated.predict_proba(X_test)
                pos_idx = 1 if y_proba_mit.shape[1] > 1 else 0
                test_df['mitigated_prediction_proba'] = y_proba_mit[:, pos_idx]
            except Exception:
                pass

        test_df.to_csv(test_preds_path, index=False)

        # Mitigated performance metrics on test set
        if pd.api.types.is_numeric_dtype(test_df[target_column]):
            try:
                pos_cmp_test = float(positive_label) if '.' in str(positive_label) else int(positive_label)
            except ValueError:
                pos_cmp_test = positive_label
            y_test_binary = (test_df[target_column] == pos_cmp_test).astype(int)
        else:
            y_test_binary = (test_df[target_column].astype(str).str.strip().str.lower() == str(positive_label).strip().lower()).astype(int)

        y_pred_mit = test_df['mitigated_prediction']
        from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
        mit_acc = float(accuracy_score(y_test_binary, y_pred_mit))
        mit_prec = float(precision_score(y_test_binary, y_pred_mit, zero_division=0))
        mit_rec = float(recall_score(y_test_binary, y_pred_mit, zero_division=0))
        mit_f1 = float(f1_score(y_test_binary, y_pred_mit, zero_division=0))

        mitigated_metrics = {
            "accuracy": round(mit_acc, 4),
            "precision": round(mit_prec, 4),
            "recall": round(mit_rec, 4),
            "f1": round(mit_f1, 4)
        }

        # Evaluate model fairness on the held-out test predictions
        fairness_eval, _ = cls.evaluate_model_fairness(
            test_df,
            fairness_config,
            dataset_bias_audit=config.get("dataset_bias_audit"),
            model_type=model_type,
            allowed_folders=allowed_folders
        )

        model_fairness = fairness_eval.get("model_fairness") if fairness_eval else {}
        reweighing_comp = fairness_eval.get("reweighing_comparison") if fairness_eval else None
        dataset_vs_model = fairness_eval.get("dataset_vs_model_comparison") if fairness_eval else []

        return {
            "audit_id": audit_id_str,
            "mitigation_method": "Reweighing",
            "model_type": model_type,
            "mitigated_model_path": mitigated_model_path,
            "weight_info": weight_info,
            "mitigated_metrics": mitigated_metrics,
            "model_fairness": model_fairness,
            "reweighing_comparison": reweighing_comp,
            "dataset_vs_model_comparison": dataset_vs_model
        }, None

    @classmethod
    def run_group_removal_experiment(
        cls,
        filepath,
        allowed_folders,
        config,
        base_features,
        base_test_df,
        model_type="Logistic Regression",
        audit_id_str="audit"
    ):
        """
        Runs the Group Removal experiment by training a second model without the selected group column.
        Measures whether removing the attribute from inputs eliminates the model selection gap.
        """
        fairness_config = config.get("fairness_config") or {}
        group_col = fairness_config.get("group_column") or config.get("group_column")
        if not group_col:
            return {
                "applicable": False,
                "reason": "No group column specified for group removal experiment.",
                "interpretation": "A group column is required to test group removal."
            }, None

        is_traditionally_sensitive = str(group_col).lower() in [
            'gender', 'sex', 'race', 'ethnicity', 'religion', 'disability', 'sexual_orientation'
        ]
        group_desc = f"{group_col} sensitive attribute" if is_traditionally_sensitive else f"{group_col} feature"

        if group_col not in base_features:
            return {
                "applicable": False,
                "group_column": group_col,
                "group_description": group_desc,
                "reason": "The selected group was not used as a model input, so a group-removal comparison was not applicable.",
                "interpretation": "The selected group was not used as a model input, so a group-removal comparison was not applicable."
            }, None

        features_without_group = [c for c in base_features if c != group_col]
        if not features_without_group:
            return {
                "applicable": False,
                "group_column": group_col,
                "group_description": group_desc,
                "reason": "No features remain after removing the group column.",
                "interpretation": "Cannot train a model without any remaining features."
            }, None

        # Base model gap on base_test_df
        base_mf, _ = cls.evaluate_model_fairness(
            base_test_df, fairness_config, model_type=model_type
        )
        base_gap = None
        if base_mf and base_mf.get("model_fairness", {}).get("pools"):
            pool0 = base_mf["model_fairness"]["pools"][0]
            base_gap = pool0.get("model_gap")

        # Train Model B without group_col
        config_b = {
            "target_column": config.get("target_column"),
            "positive_label": config.get("positive_label"),
            "feature_columns": features_without_group,
            "audit_id": f"{audit_id_str}_no_group",
            "model_type": model_type
        }
        res_b, err_b = cls.train_baseline(filepath, allowed_folders, config_b)
        if err_b:
            return {
                "applicable": False,
                "group_column": group_col,
                "group_description": group_desc,
                "reason": f"Failed to train model without {group_col}: {str(err_b)}",
                "interpretation": f"Could not retrain model without {group_desc}."
            }, None

        # Read Model B test predictions
        test_preds_path_b = res_b.get("test_predictions_path")
        try:
            test_df_b = pd.read_csv(test_preds_path_b)
        except Exception as e:
            return {
                "applicable": False,
                "group_column": group_col,
                "group_description": group_desc,
                "reason": f"Failed to read Model B test predictions: {str(e)}",
                "interpretation": f"Model B test predictions could not be read."
            }, None

        # Evaluate Model B fairness
        mf_b, _ = cls.evaluate_model_fairness(
            test_df_b, fairness_config, model_type=model_type
        )
        removed_gap = None
        if mf_b and mf_b.get("model_fairness", {}).get("pools"):
            pool0_b = mf_b["model_fairness"]["pools"][0]
            removed_gap = pool0_b.get("model_gap")

        # Accuracies
        target_col = config.get("target_column")
        pos_label = config.get("positive_label")
        y_true_a = (base_test_df[target_col].astype(str) == str(pos_label)).astype(int)
        y_pred_a = (base_test_df["baseline_prediction"] == 1).astype(int) if "baseline_prediction" in base_test_df.columns else y_true_a
        orig_acc = round(float((y_true_a == y_pred_a).mean()), 4) if len(y_true_a) > 0 else None

        y_true_b = (test_df_b[target_col].astype(str) == str(pos_label)).astype(int)
        y_pred_b = (test_df_b["baseline_prediction"] == 1).astype(int) if "baseline_prediction" in test_df_b.columns else y_true_b
        rem_acc = round(float((y_true_b == y_pred_b).mean()), 4) if len(y_true_b) > 0 else None

        if base_gap is not None and removed_gap is not None:
            gap_diff = round(removed_gap - base_gap, 2)
            if abs(removed_gap) >= 0.5 * abs(base_gap) and abs(removed_gap) >= 1.0:
                interpretation = (
                    "The observed difference remained after removing the selected group from the model inputs. "
                    "Other features may contain information correlated with that attribute."
                )
            else:
                interpretation = (
                    f"The observed gap decreased from {abs(base_gap):.1f} pp to {abs(removed_gap):.1f} pp "
                    f"after removing the {group_desc} from the model inputs."
                )
        else:
            gap_diff = None
            interpretation = "Insufficient test data to evaluate group removal difference."

        return {
            "applicable": True,
            "group_column": group_col,
            "group_description": group_desc,
            "original_gap": base_gap,
            "removed_gap": removed_gap,
            "difference": gap_diff,
            "original_accuracy": orig_acc,
            "removed_accuracy": rem_acc,
            "interpretation": interpretation
        }, None

