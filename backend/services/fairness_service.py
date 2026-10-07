import os
import pandas as pd
import numpy as np

class FairnessService:
    @staticmethod
    def _is_safe_path(base_dirs, path):
        abs_path = os.path.abspath(path)
        for base_dir in base_dirs:
            if abs_path.startswith(os.path.abspath(base_dir)):
                return True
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
        
        # Heuristics for suggestions (UI only)
        suggested_sensitive = []
        for col in columns:
            name = col["name"].lower()
            if col["unique_count"] >= 2 and col["unique_count"] <= 20:
                if any(k in name for k in ['gender', 'race', 'age', 'ethnicity', 'religion', 'department', 'sex']):
                    suggested_sensitive.append(col["name"])

        suggested_target = []
        for col in columns:
            if col["unique_count"] == 2:
                suggested_target.append(col["name"])

        return {
            "filename": os.path.basename(filepath),
            "columns": columns,
            "suggested_sensitive_columns": suggested_sensitive,
            "suggested_target_columns": suggested_target
        }, None

    @classmethod
    def audit(cls, filepath, allowed_folders, config):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(allowed_folders, filepath):
            return None, "Invalid or missing file."
            
        sensitive_column = config.get("sensitive_column")
        target_column = config.get("target_column")
        positive_label = config.get("positive_label")
        prediction_column = config.get("prediction_column")
        reference_group = config.get("reference_group")

        if not sensitive_column or not target_column or positive_label is None:
            return None, "Sensitive column, target column, and positive label are required."
            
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
            
        if sensitive_column not in df.columns:
            return None, f"Sensitive column '{sensitive_column}' not found."
        if target_column not in df.columns:
            return None, f"Target column '{target_column}' not found."
            
        # Check valid groups
        groups = df[sensitive_column].dropna().unique()
        if len(groups) < 2:
            return None, "Sensitive column must have at least two unique groups."
            
        # Convert positive_label to its appropriate type if needed
        # In pandas, if df[target] is int, and positive_label is passed as string '1', it might not match
        # Let's try to match types if possible, or just use df equality.
        target_series = df[target_column]
        if pd.api.types.is_numeric_dtype(target_series):
            try:
                positive_label = float(positive_label) if '.' in str(positive_label) else int(positive_label)
            except ValueError:
                pass

        total_records = len(df)
        
        # Calculate Group-level outcome analysis
        group_stats = []
        for g in groups:
            group_df = df[df[sensitive_column] == g]
            count = len(group_df)
            pos_count = len(group_df[group_df[target_column] == positive_label])
            pos_rate = pos_count / count if count > 0 else 0
            
            stats = {
                "group": str(g),
                "count": count,
                "percentage": (count / total_records) * 100,
                "positive_count": pos_count,
                "positive_rate": pos_rate * 100
            }
            
            # If prediction exists, add prediction metrics
            if prediction_column and prediction_column in df.columns:
                tp = len(group_df[(group_df[target_column] == positive_label) & (group_df[prediction_column] == positive_label)])
                tn = len(group_df[(group_df[target_column] != positive_label) & (group_df[prediction_column] != positive_label)])
                fp = len(group_df[(group_df[target_column] != positive_label) & (group_df[prediction_column] == positive_label)])
                fn = len(group_df[(group_df[target_column] == positive_label) & (group_df[prediction_column] != positive_label)])
                
                tpr = tp / (tp + fn) if (tp + fn) > 0 else None
                fpr = fp / (fp + tn) if (fp + tn) > 0 else None
                precision = tp / (tp + fp) if (tp + fp) > 0 else None
                
                f1 = None
                if precision is not None and tpr is not None and (precision + tpr) > 0:
                    f1 = 2 * precision * tpr / (precision + tpr)
                    
                stats["predictions"] = {
                    "tp": tp, "tn": tn, "fp": fp, "fn": fn,
                    "tpr": tpr, "fpr": fpr, "precision": precision, "f1": f1
                }
            
            group_stats.append(stats)
            
        # Determine Reference Group
        if not reference_group or not any(str(g) == str(reference_group) for g in groups):
            # Default to the group with highest positive rate
            reference_group_stats = max(group_stats, key=lambda x: x["positive_rate"])
            reference_group = reference_group_stats["group"]
        else:
            reference_group_stats = next(g for g in group_stats if g["group"] == str(reference_group))
            
        ref_rate = reference_group_stats["positive_rate"] / 100.0
        
        # Calculate DPD and DI
        disparities = []
        for g_stat in group_stats:
            g_name = g_stat["group"]
            if g_name == reference_group:
                continue
                
            g_rate = g_stat["positive_rate"] / 100.0
            
            dpd = g_rate - ref_rate
            
            if ref_rate > 0:
                di = g_rate / ref_rate
                di_status = "ok"
                reason = "Calculated successfully."
            else:
                di = None
                di_status = "undefined"
                reason = "Reference group has zero positive outcomes."
                
            disparities.append({
                "group": g_name,
                "demographic_parity_difference": dpd,
                "disparate_impact": {
                    "value": di,
                    "status": di_status,
                    "reason": reason
                }
            })
            
        # Prediction status
        prediction_metrics = {"available": False, "reason": "Prediction data is not available yet."}
        if prediction_column:
            if prediction_column in df.columns:
                prediction_metrics = {"available": True, "reason": "Calculated successfully from prediction column."}
            else:
                prediction_metrics = {"available": False, "reason": f"Prediction column '{prediction_column}' not found in dataset."}

        # Status heuristic
        audit_status = "no_major_disparity_detected"
        for d in disparities:
            di = d["disparate_impact"].get("value")
            if di is not None:
                if di < 0.8 or di > 1.25:
                    audit_status = "review_required"
                    break

        return {
            "sensitive_column": sensitive_column,
            "target_column": target_column,
            "positive_label": positive_label,
            "reference_group": reference_group,
            "group_stats": group_stats,
            "disparities": disparities,
            "prediction_metrics": prediction_metrics,
            "status": audit_status
        }, None
