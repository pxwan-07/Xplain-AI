"""
SHAP Service — Phase 7
Responsibility: Model upload validation and SHAP explainability computation.

Core principle: Explain AI explains an EXISTING trained model.
               It never trains a model automatically.
"""
import os
import uuid
import pickle
import numpy as np
import pandas as pd
import joblib
from werkzeug.utils import secure_filename
from config import Config
from services.model_service import ServiceError

# Maximum number of rows to run SHAP over (avoid runaway computation)
MAX_SHAP_ROWS = 100
# Maximum number of local explanation samples to return
MAX_LOCAL_SAMPLES = 20

ALLOWED_MODEL_EXTENSIONS = {'pkl', 'joblib'}
MAX_MODEL_SIZE_BYTES = 100 * 1024 * 1024  # 100 MB


class ShapService:
    @staticmethod
    def _is_safe_path(base_dirs, path):
        """Return True only if path is strictly inside one of base_dirs."""
        abs_path = os.path.abspath(path)
        for base_dir in base_dirs:
            abs_base = os.path.abspath(base_dir)
            try:
                if os.path.commonpath([abs_path, abs_base]) == abs_base:
                    return True
            except ValueError:
                pass
        return False

    # ------------------------------------------------------------------
    # File-level validation (before deserialisation)
    # ------------------------------------------------------------------
    @classmethod
    def validate_model_file(cls, file):
        """
        Validate the uploaded file object before touching the filesystem.
        Returns (ok: bool, error: str | None)
        """
        if not file or not file.filename:
            return False, "No file provided."

        safe_name = secure_filename(file.filename)
        if not safe_name:
            return False, "Invalid or empty filename."

        ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
        if ext not in ALLOWED_MODEL_EXTENSIONS:
            return False, (
                f"Unsupported file type '.{ext}'. "
                f"Only .pkl and .joblib files are accepted."
            )

        # Seek to end to measure size without fully reading into memory
        file.seek(0, 2)
        size = file.tell()
        file.seek(0)

        if size > MAX_MODEL_SIZE_BYTES:
            mb = size / (1024 * 1024)
            return False, f"Model file is too large ({mb:.1f} MB). Maximum allowed is 100 MB."

        if size == 0:
            return False, "Model file is empty."

        return True, None

    # ------------------------------------------------------------------
    # Save model to disk
    # ------------------------------------------------------------------
    @classmethod
    def save_model_file(cls, file):
        """
        Save the uploaded model file to Config.MODELS_FOLDER with a
        UUID-prefixed filename to prevent collisions and path traversal.
        Returns (model_id, saved_path, error)
        """
        safe_name = secure_filename(file.filename)
        model_id = str(uuid.uuid4())
        unique_filename = f"{model_id}_{safe_name}"

        os.makedirs(Config.MODELS_FOLDER, exist_ok=True)
        saved_path = os.path.join(Config.MODELS_FOLDER, unique_filename)

        # Verify the resolved path is inside MODELS_FOLDER
        if not cls._is_safe_path([Config.MODELS_FOLDER], saved_path):
            return None, None, "Path traversal detected. Upload rejected."

        try:
            file.save(saved_path)
        except Exception as e:
            return None, None, f"Failed to save model file: {str(e)}"

        return model_id, saved_path, None

    # ------------------------------------------------------------------
    # Deserialise and validate the model object
    # ------------------------------------------------------------------
    @classmethod
    def load_model(cls, saved_path):
        """
        Load the model from disk using joblib (preferred) then pickle.
        Returns (model_object, error)
        """
        if not os.path.exists(saved_path):
            return None, "Model file not found on server."

        safe_folders = [Config.MODELS_FOLDER, Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER]
        # In test environments, the tempdir is sometimes used directly. We can append it if necessary, but `upload_folder` in tests is set to `UPLOAD_FOLDER` usually.
        # Actually `Config.UPLOAD_FOLDER` in pytest is set to the tempdir! So adding Config.UPLOAD_FOLDER and Config.PROCESSED_FOLDER is correct.
        if not cls._is_safe_path(safe_folders, saved_path):
            return None, "Forbidden model path."

        # Try joblib first (recommended for sklearn), fall back to pickle
        for loader_name, loader_fn in [("joblib", joblib.load), ("pickle", cls._pickle_load)]:
            try:
                model = loader_fn(saved_path)
                return model, None
            except Exception:
                continue

        return None, "Could not deserialise the model file. Ensure it was saved with joblib or pickle."

    @staticmethod
    def _pickle_load(path):
        with open(path, 'rb') as f:
            return pickle.load(f)

    # ------------------------------------------------------------------
    # Inspect and validate model capabilities
    # ------------------------------------------------------------------
    @classmethod
    def inspect_model(cls, model):
        """
        Extract metadata about the loaded model object.
        Returns a dict with model capabilities.
        """
        has_predict = callable(getattr(model, 'predict', None))
        has_predict_proba = callable(getattr(model, 'predict_proba', None))

        model_type = type(model).__name__

        # Feature names if the model was fitted with a DataFrame (sklearn ≥1.0)
        feature_names = None
        if hasattr(model, 'feature_names_in_'):
            feature_names = list(model.feature_names_in_)
        n_features = None
        if hasattr(model, 'n_features_in_'):
            n_features = int(model.n_features_in_)

        return {
            "model_type": model_type,
            "has_predict": has_predict,
            "has_predict_proba": has_predict_proba,
            "feature_names": feature_names,
            "n_features": n_features,
        }

    # ------------------------------------------------------------------
    # Validate model is actually callable against real sample input
    # ------------------------------------------------------------------
    @classmethod
    def validate_model_against_dataset(cls, model, df_sample):
        """
        Attempt to call model.predict() on a small DataFrame sample.
        Returns (ok: bool, error: str | None)
        """
        if not callable(getattr(model, 'predict', None)):
            return False, "The uploaded object does not have a callable predict() method."

        try:
            model.predict(df_sample)
            return True, None
        except Exception as e:
            return False, f"predict() failed on sample input: {str(e)}"

    # ------------------------------------------------------------------
    # Model upload — full pipeline
    # ------------------------------------------------------------------
    @classmethod
    def process_model_upload(cls, file):
        """
        Complete model upload flow:
          1. Validate file format & size
          2. Save to disk
          3. Load model object
          4. Inspect capabilities
          5. Return metadata (never expose filesystem path to caller)
        Returns (metadata_dict, model_id, error)
        """
        ok, err = cls.validate_model_file(file)
        if not ok:
            return None, None, err

        model_id, saved_path, err = cls.save_model_file(file)
        if err:
            return None, None, err

        model, err = cls.load_model(saved_path)
        if err:
            # Clean up saved file if we can't load it
            if os.path.exists(saved_path):
                os.remove(saved_path)
            return None, None, err

        info = cls.inspect_model(model)

        if not info["has_predict"]:
            if os.path.exists(saved_path):
                os.remove(saved_path)
            return None, None, (
                "The uploaded file deserialised successfully, but the object "
                "does not expose a predict() method. Only trained sklearn-compatible "
                "estimators are supported."
            )

        metadata = {
            "model_id": model_id,
            "filename": secure_filename(file.filename) if file.filename else "unknown",
            "model_type": info["model_type"],
            "n_features": info["n_features"],
            "feature_names": info["feature_names"],
            "has_predict": info["has_predict"],
            "has_predict_proba": info["has_predict_proba"],
        }
        return metadata, model_id, None

    # ------------------------------------------------------------------
    # Resolve model_id → saved path (never trust a path from the client)
    # ------------------------------------------------------------------
    @classmethod
    def resolve_model_path(cls, model_id):
        """
        Find the saved model file by scanning MODELS_FOLDER for a file
        whose name starts with the given model_id UUID.
        Returns (path, error)
        """
        if not model_id or '/' in model_id or '\\' in model_id or '..' in model_id:
            return None, "Invalid model_id."

        models_dir = os.path.abspath(Config.MODELS_FOLDER)
        try:
            for fname in os.listdir(models_dir):
                if fname.startswith(model_id + '_'):
                    candidate = os.path.join(models_dir, fname)
                    if cls._is_safe_path([Config.MODELS_FOLDER], candidate):
                        return candidate, None
            if model_id == "baseline":
                for fname in os.listdir(models_dir):
                    if fname.endswith("_baseline_model.joblib") or fname == "baseline_model.joblib":
                        candidate = os.path.join(models_dir, fname)
                        if cls._is_safe_path([Config.MODELS_FOLDER], candidate):
                            return candidate, None
                for legacy_folder in [Config.MODELS_FOLDER, Config.UPLOAD_FOLDER]:
                    legacy_candidate = os.path.join(os.path.abspath(legacy_folder), "baseline_model.joblib")
                    if os.path.exists(legacy_candidate) and cls._is_safe_path([legacy_folder], legacy_candidate):
                        return legacy_candidate, None
        except FileNotFoundError:
            pass
        return None, f"Model '{model_id}' not found. Please upload the model again."

    # ------------------------------------------------------------------
    # Load dataset for SHAP
    # ------------------------------------------------------------------
    @staticmethod
    def load_dataset(dataset_path, allowed_folders):
        """Load dataset CSV/Excel. Returns (df, error)."""
        if not dataset_path:
            return None, "No dataset path provided."

        abs_path = os.path.abspath(dataset_path)
        safe = False
        for folder in allowed_folders:
            abs_base = os.path.abspath(folder)
            try:
                if os.path.commonpath([abs_path, abs_base]) == abs_base:
                    safe = True
                    break
            except ValueError:
                pass

        if not safe:
            return None, "Dataset path is not in an allowed location."

        if not os.path.exists(abs_path):
            return None, "Dataset file not found."

        try:
            ext = abs_path.rsplit('.', 1)[-1].lower()
            if ext == 'csv':
                df = pd.read_csv(abs_path)
            elif ext in ('xls', 'xlsx'):
                df = pd.read_excel(abs_path)
            else:
                return None, f"Unsupported dataset format: .{ext}"
            return df, None
        except Exception as e:
            return None, f"Failed to read dataset: {str(e)}"

    # ------------------------------------------------------------------
    # Choose SHAP explainer
    # ------------------------------------------------------------------
    @staticmethod
    def _choose_explainer(model, X_sample):
        """
        Pick the most appropriate SHAP explainer for the given model.
        Returns (explainer_object, explainer_name, error).
        """
        import shap

        model_type = type(model).__name__

        # Tree-based models
        tree_types = {
            'RandomForestClassifier', 'RandomForestRegressor',
            'GradientBoostingClassifier', 'GradientBoostingRegressor',
            'ExtraTreesClassifier', 'ExtraTreesRegressor',
            'DecisionTreeClassifier', 'DecisionTreeRegressor',
            'XGBClassifier', 'XGBRegressor',
            'LGBMClassifier', 'LGBMRegressor',
            'CatBoostClassifier', 'CatBoostRegressor',
            'HistGradientBoostingClassifier', 'HistGradientBoostingRegressor',
            'AdaBoostClassifier', 'AdaBoostRegressor',
        }

        # Linear models
        linear_types = {
            'LogisticRegression', 'LinearRegression', 'Ridge', 'Lasso',
            'ElasticNet', 'SGDClassifier', 'SGDRegressor',
            'LinearSVC', 'LinearSVR',
        }

        try:
            if model_type in tree_types:
                explainer = shap.TreeExplainer(model)
                return explainer, "TreeExplainer", None
        except Exception as e:
            pass  # fall through to linear

        try:
            if model_type in linear_types:
                explainer = shap.LinearExplainer(model, X_sample)
                return explainer, "LinearExplainer", None
        except Exception as e:
            pass  # fall through to kernel

        # Last resort: KernelExplainer (model-agnostic but slow)
        try:
            # Use a bounded background sample for KernelExplainer
            bg_limit = getattr(Config, 'MAX_SHAP_BACKGROUND_ROWS', 50)
            bg = shap.sample(X_sample, min(bg_limit, len(X_sample)), random_state=42)
            explainer = shap.KernelExplainer(model.predict, bg)
            return explainer, "KernelExplainer", None
        except Exception as e:
            return None, None, f"No compatible SHAP explainer found for {model_type}: {str(e)}"

    @staticmethod
    def format_feature_display_name(feature_raw, original_columns=None):
        """
        Creates a clean display label for one-hot encoded or scaled features:
        e.g., 'cat__education_MBA' -> 'Education = MBA'
              'num__experience_years' -> 'Experience Years'
        Preserves original transformed name if mapping cannot be cleanly established.
        """
        feat = str(feature_raw)
        for prefix in ['cat__', 'num__', 'remainder__']:
            if feat.startswith(prefix):
                feat = feat[len(prefix):]
                break

        if original_columns:
            for orig in original_columns:
                prefix = f"{orig}_"
                if feat.startswith(prefix):
                    val = feat[len(prefix):]
                    orig_label = orig.replace('_', ' ').title()
                    return f"{orig_label} = {val}"

        if '_' in feat:
            parts = feat.split('_', 1)
            if len(parts) == 2 and parts[0].islower() and (parts[1].isupper() or parts[1].istitle() or len(parts[1]) <= 4):
                return f"{parts[0].replace('_', ' ').title()} = {parts[1]}"
            return feat.replace('_', ' ').title()

        return feat

    # ------------------------------------------------------------------
    # Core SHAP analysis
    # ------------------------------------------------------------------
    @classmethod
    def run_shap_analysis(cls, model_id, dataset_path, feature_columns, max_display=20, model_path=None):
        """
        Full SHAP analysis pipeline.
        Returns (result_dict, error)
        """
        import shap

        # 1. Resolve model
        if model_path is None or not os.path.exists(model_path):
            model_path, err = cls.resolve_model_path(model_id)
            if err:
                return None, err

        model, err = cls.load_model(model_path)
        if err:
            return None, err

        # 2. Validate feature columns input
        if not feature_columns or len(feature_columns) == 0:
            return None, "No feature columns specified."

        # 3. Load dataset
        allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER, Config.MODELS_FOLDER]
        df, err = cls.load_dataset(dataset_path, allowed_folders)
        if err:
            return None, err

        # 4. Validate feature columns exist in dataset
        missing = [c for c in feature_columns if c not in df.columns]
        if missing:
            return None, f"Feature columns not found in dataset: {missing}"

        # 5. Validate feature count matches model (if model exposes n_features_in_)
        if hasattr(model, 'n_features_in_') and model.n_features_in_ != len(feature_columns):
            return None, (
                f"Feature count mismatch: model expects {model.n_features_in_} features, "
                f"but {len(feature_columns)} were selected."
            )

        # 6. Build feature matrix — drop rows with any NaN in selected columns
        X_full = df[feature_columns].dropna()
        if len(X_full) == 0:
            return None, ServiceError("SHAP_RESOURCE_LIMIT", "No valid rows remain after dropping NaN values in selected feature columns.")

        # 7. Validate model can actually predict on this data
        ok, err = cls.validate_model_against_dataset(model, X_full.head(1))
        if not ok:
            return None, ServiceError("SHAP_UNSUPPORTED_MODEL", err, {"model_type": type(model).__name__})

        # 8. Deterministic sampling via configurable MAX_SHAP_ROWS
        max_shap_rows = getattr(Config, 'MAX_SHAP_ROWS', 100)
        original_rows = len(X_full)
        if original_rows > max_shap_rows:
            X_sample = X_full.sample(n=max_shap_rows, random_state=42).reset_index(drop=True)
            sampled = True
        else:
            X_sample = X_full.reset_index(drop=True)
            sampled = False
        explained_rows = len(X_sample)

        # 9. Handle Pipeline objects and choose explainer
        import sklearn.pipeline
        is_pipeline = isinstance(model, sklearn.pipeline.Pipeline)

        if is_pipeline:
            try:
                final_estimator = model[-1]
                preprocessor = model[:-1]

                # Transform the input sample
                X_sample_transformed_array = preprocessor.transform(X_sample)

                # Get transformed feature names if available, else generic
                if hasattr(preprocessor, 'get_feature_names_out'):
                    shap_features = list(preprocessor.get_feature_names_out())
                else:
                    shap_features = [f"feature_{i}" for i in range(X_sample_transformed_array.shape[1])]

                # Create a DataFrame for SHAP
                if hasattr(X_sample_transformed_array, "toarray"):
                    X_sample_transformed_array = X_sample_transformed_array.toarray()
                shap_X = pd.DataFrame(X_sample_transformed_array, columns=shap_features)
                shap_model = final_estimator
            except Exception as e:
                return None, ServiceError("SHAP_EXECUTION_FAILED", f"Failed to process sklearn Pipeline: {str(e)}")
        else:
            shap_model = model
            shap_X = X_sample
            shap_features = feature_columns

        # Choose and build explainer
        explainer, explainer_name, err = cls._choose_explainer(shap_model, shap_X)
        if err:
            return None, ServiceError("SHAP_UNSUPPORTED_MODEL", f"Unsupported model for SHAP: {err}", {"model_type": type(shap_model).__name__})

        # 10. Compute SHAP values
        try:
            shap_values_raw = explainer.shap_values(shap_X)
        except Exception as e:
            return None, ServiceError("SHAP_EXECUTION_FAILED", f"SHAP computation failed: {str(e)}", {"reason": str(e)})

        # 11. Normalise shap_values to 2D array (handle multi-class → take class 1)
        shap_vals = cls._normalise_shap_values(shap_values_raw)
        if shap_vals is None:
            return None, ServiceError("SHAP_EXECUTION_FAILED", "Could not interpret SHAP output shape for this model.")

        # 12. Global importance: mean |SHAP| per feature, sorted descending
        mean_abs = np.abs(shap_vals).mean(axis=0)
        importance_pairs = sorted(
            zip(shap_features, mean_abs.tolist()),
            key=lambda x: x[1],
            reverse=True
        )
        total_importance = float(sum(mean_abs)) if len(mean_abs) > 0 else 1.0
        global_importance = []
        for feat, val in importance_pairs[:max_display]:
            idx = shap_features.index(feat)
            mean_sign = float(shap_vals[:, idx].mean())
            direction = "positive" if mean_sign >= 0 else "negative"
            global_importance.append({
                "feature": feat,
                "display_name": cls.format_feature_display_name(feat, feature_columns),
                "mean_abs_shap": round(val, 4),
                "relative_pct": round((val / total_importance * 100), 1) if total_importance > 0 else 0.0,
                "direction": direction,
                "mean_direction_val": round(mean_sign, 4)
            })

        # 13. Local explanations — held-out test samples
        local_samples = []
        max_samples = min(MAX_LOCAL_SAMPLES, explained_rows)
        for i in range(max_samples):
            row_explanations = []
            for j, feat in enumerate(shap_features):
                val = shap_X.iloc[i][feat]
                contrib = round(float(shap_vals[i, j]), 4)
                row_explanations.append({
                    "feature": feat,
                    "display_name": cls.format_feature_display_name(feat, feature_columns),
                    "value": cls._json_safe(val),
                    "shap_contribution": contrib,
                })
            # Sort by |SHAP| descending for readability
            row_explanations.sort(key=lambda x: abs(x["shap_contribution"]), reverse=True)

            pos_contribs = [item for item in row_explanations if item["shap_contribution"] > 0]
            pos_contribs.sort(key=lambda x: x["shap_contribution"], reverse=True)

            neg_contribs = [item for item in row_explanations if item["shap_contribution"] < 0]
            neg_contribs.sort(key=lambda x: x["shap_contribution"])

            # Model prediction and probability on this sample
            pred_label = None
            pred_proba = None
            if 'baseline_prediction_label' in df.columns and i < len(df):
                pred_label = df.iloc[i]['baseline_prediction_label']
            elif hasattr(model, 'predict'):
                try:
                    pred_label = model.predict(X_sample.iloc[[i]])[0]
                except Exception:
                    pass

            if 'baseline_prediction_proba' in df.columns and i < len(df):
                pred_proba = float(df.iloc[i]['baseline_prediction_proba'])
            elif hasattr(model, 'predict_proba'):
                try:
                    proba_arr = model.predict_proba(X_sample.iloc[[i]])
                    pos_idx = 1 if proba_arr.shape[1] > 1 else 0
                    pred_proba = float(proba_arr[0, pos_idx])
                except Exception:
                    pass

            # Raw unencoded candidate features from dataset for easy context
            raw_features = {}
            for col in feature_columns:
                if col in df.columns and i < len(df):
                    raw_features[col] = cls._json_safe(df.iloc[i][col])

            local_samples.append({
                "row_index": i,
                "candidate_id": f"Candidate #{i + 1} (Test Set)",
                "prediction": cls._json_safe(pred_label),
                "probability": round(pred_proba, 4) if pred_proba is not None else None,
                "top_positive": pos_contribs[:5],
                "top_negative": neg_contribs[:5],
                "explanations": row_explanations,
                "candidate_features": raw_features
            })

        model_info = cls.inspect_model(model)

        return {
            "available": True,
            "explainer_type": explainer_name,
            "summary": {
                "model_type": model_info["model_type"],
                "n_features": len(feature_columns),
                "original_feature_count": len(feature_columns),
                "transformed_feature_count": len(shap_features),
                "requested_rows": original_rows,
                "original_rows": original_rows,
                "explained_rows": explained_rows,
                "sampled": sampled,
                "configured_max_rows": max_shap_rows,
                "configured_max_background_rows": getattr(Config, 'MAX_SHAP_BACKGROUND_ROWS', 50),
                "background_rows": min(getattr(Config, 'MAX_SHAP_BACKGROUND_ROWS', 50), len(shap_X)) if explainer_name == "KernelExplainer" else len(shap_X),
                "max_display": max_display,
                "model_path": model_path
            },
            "global_importance": global_importance,
            "local_samples": local_samples,
        }, None

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------
    @staticmethod
    def _normalise_shap_values(shap_values_raw):
        """
        SHAP returns different shapes depending on the explainer and model.
        - Binary classification TreeExplainer (older SHAP): list of two 2D arrays
        - Binary classification TreeExplainer (newer SHAP): 3D array (n_samples, n_features, n_classes)
        - Regression / LinearExplainer: 2D array directly
        Normalise everything to a single 2D float array.
        """
        if isinstance(shap_values_raw, list):
            # Multi-output: take class 1 for classification
            if len(shap_values_raw) >= 2:
                arr = np.array(shap_values_raw[1])
            else:
                arr = np.array(shap_values_raw[0])
        else:
            arr = np.array(shap_values_raw)

        if arr.ndim == 3:
            # (n_samples, n_features, n_classes)
            if arr.shape[2] >= 2:
                arr = arr[:, :, 1]
            else:
                arr = arr[:, :, 0]

        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        if arr.ndim != 2:
            return None
        return arr

    @staticmethod
    def _json_safe(val):
        """Convert numpy scalar / NaN to a JSON-serialisable type."""
        if isinstance(val, float) and np.isnan(val):
            return None
        if isinstance(val, (np.integer,)):
            return int(val)
        if isinstance(val, (np.floating,)):
            return float(val)
        return val
