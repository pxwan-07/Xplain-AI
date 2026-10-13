"""
LIME Service
Responsibility: Generate LIME explanations.
Phase 1: Skeleton only.
"""

import os
import numpy as np
import pandas as pd
from lime.lime_tabular import LimeTabularExplainer
from services.shap_service import ShapService
from config import Config

class LimeService:
    @classmethod
    def run_lime_analysis(cls, model_id, dataset_path, feature_columns, row_index, num_features=10, model_path=None):
        """
        Run LIME explanation for a single row.
        Returns (result_dict, error)
        """
        if row_index is None or not isinstance(row_index, int) or row_index < 0:
            return None, "Invalid row index."

        # 1. Resolve and load model
        if model_path is None or not os.path.exists(model_path):
            model_path, err = ShapService.resolve_model_path(model_id)
            if err:
                return None, err

        model, err = ShapService.load_model(model_path)
        if err:
            return None, err

        # 2. Validate feature columns input
        if not feature_columns or len(feature_columns) == 0:
            return None, "No feature columns specified."

        # 3. Load dataset
        allowed_folders = [Config.UPLOAD_FOLDER, Config.PROCESSED_FOLDER, Config.MODELS_FOLDER]
        df, err = ShapService.load_dataset(dataset_path, allowed_folders)
        if err:
            return None, err

        # 4. Validate dataset against selected features
        missing = [c for c in feature_columns if c not in df.columns]
        if missing:
            return None, f"Feature columns not found in dataset: {missing}"

        # 5. Extract the feature matrix
        X_full = df[feature_columns].dropna()
        if len(X_full) == 0:
            return None, "No valid rows remain after dropping NaN values in selected feature columns."

        if row_index >= len(X_full):
            return None, f"Row index {row_index} is out of bounds for the dataset (max {len(X_full) - 1})."

        # The row to explain
        row_series = X_full.iloc[row_index]

        # 6. Handle Pipeline if needed
        import sklearn.pipeline
        is_pipeline = isinstance(model, sklearn.pipeline.Pipeline)

        if is_pipeline:
            final_estimator = model[-1]
            preprocessor = model[:-1]

            try:
                # Transform the background data for LIME
                X_background_transformed_array = preprocessor.transform(X_full)

                if hasattr(preprocessor, 'get_feature_names_out'):
                    lime_features = list(preprocessor.get_feature_names_out())
                else:
                    lime_features = [f"feature_{i}" for i in range(X_background_transformed_array.shape[1])]

                if hasattr(X_background_transformed_array, "toarray"):
                    X_background_transformed_array = X_background_transformed_array.toarray()

                # Transform the single row
                row_array = preprocessor.transform(pd.DataFrame([row_series]))
                if hasattr(row_array, "toarray"):
                    row_array = row_array.toarray()
                row_to_explain = row_array[0]

                lime_model = final_estimator
                X_background = X_background_transformed_array
            except Exception as e:
                return None, f"Failed to process sklearn Pipeline for LIME: {str(e)}"
        else:
            lime_features = feature_columns
            X_background = X_full.values
            row_to_explain = row_series.values
            lime_model = model

        # 7. Check model capabilities
        if not hasattr(lime_model, "predict_proba"):
            return None, "LIME explanation requires a model with predict_proba() for classification."

        predict_fn = lime_model.predict_proba

        # Make prediction for the selected row
        try:
            proba = predict_fn(row_to_explain.reshape(1, -1))[0]
            predicted_class_idx = int(np.argmax(proba))
            prediction_probability = float(proba[predicted_class_idx])

            # get prediction class from model if available
            if hasattr(lime_model, "classes_"):
                predicted_class = lime_model.classes_[predicted_class_idx]
            else:
                predicted_class = predicted_class_idx

        except Exception as e:
            return None, f"Failed to predict using the model: {str(e)}"

        # 8. Run LIME Tabular Explainer
        try:
            # We use the background data to fit the explainer (LIME learns statistics from it)
            # Limit background to a reasonable sample size if very large
            bg_size = min(500, len(X_background))
            # use a deterministic sample
            np.random.seed(42)
            bg_indices = np.random.choice(len(X_background), bg_size, replace=False)
            bg_sample = X_background[bg_indices]

            class_names = [str(c) for c in lime_model.classes_] if hasattr(lime_model, "classes_") else None

            explainer = LimeTabularExplainer(
                training_data=bg_sample,
                feature_names=lime_features,
                class_names=class_names,
                mode='classification',
                random_state=42
            )

            exp = explainer.explain_instance(
                data_row=row_to_explain,
                predict_fn=predict_fn,
                labels=(predicted_class_idx,),
                num_features=min(num_features, len(lime_features))
            )

            lime_contributions = exp.as_list(label=predicted_class_idx)

        except Exception as e:
            return None, f"LIME explanation failed: {str(e)}"

        # 9. Format output
        local_explanation = []
        for feature_desc, contribution in lime_contributions:
            direction = "positive" if contribution > 0 else ("negative" if contribution < 0 else "neutral")

            # Extract actual feature name to grab the raw value (best effort)
            original_feature = None
            for lf in lime_features:
                if lf in feature_desc:
                    # simplistic check, might have edge cases with similar names, but LIME puts spaces around conditions
                    if original_feature is None or len(lf) > len(original_feature):
                        original_feature = lf

            val = None
            if original_feature:
                try:
                    f_idx = lime_features.index(original_feature)
                    val = row_to_explain[f_idx]
                except ValueError:
                    pass

            clean_desc = feature_desc.replace("num__", "").replace("cat__", "")
            local_explanation.append({
                "feature": clean_desc,
                "raw_feature": feature_desc,
                "value": ShapService._json_safe(val) if val is not None else None,
                "contribution": round(float(contribution), 6),
                "direction": direction
            })

        model_info = ShapService.inspect_model(model)

        result = {
            "available": True,
            "prediction": {
                "class": str(predicted_class),
                "probability": round(prediction_probability, 4)
            },
            "local_explanation": local_explanation,
            "metadata": {
                "model_type": model_info["model_type"],
                "selected_row": row_index,
                "total_rows": len(X_full),
                "num_features": len(local_explanation)
            }
        }

        return result, None
