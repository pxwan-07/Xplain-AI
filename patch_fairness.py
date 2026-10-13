import re
import os

with open("backend/services/fairness_service.py", "r") as f:
    content = f.read()

# Replace _compute_group_metrics and audit entirely to be cleaner
new_methods = """    @classmethod
    def _compute_group_metrics(cls, df, target_column, positive_label, prediction_column, groups_series, reference_group, di_threshold, dpd_threshold, minimum_group_size):
        groups = groups_series.dropna().unique()
        if len(groups) < 2:
            return None, "Not enough unique groups."
            
        total_records = len(df)
        group_stats = []
        for g in groups:
            group_df = df[groups_series == g]
            count = len(group_df)
            pos_count = len(group_df[group_df[target_column] == positive_label])
            pos_rate = pos_count / count if count > 0 else 0
            
            stats = {
                "group": str(g),
                "count": count,
                "percentage": (count / total_records) * 100,
                "positive_count": pos_count,
                "positive_rate": pos_rate * 100,
                "insufficient_data": count < minimum_group_size
            }
            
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
            
        valid_groups = [g for g in group_stats if not g["insufficient_data"]]
        if not valid_groups:
            return None, "All groups have insufficient data (less than minimum group size)."
            
        if not reference_group or not any(str(g["group"]) == str(reference_group) and not g["insufficient_data"] for g in valid_groups):
            reference_group_stats = max(valid_groups, key=lambda x: x["positive_rate"])
            reference_group = reference_group_stats["group"]
        else:
            reference_group_stats = next(g for g in valid_groups if g["group"] == str(reference_group))
            
        ref_rate = reference_group_stats["positive_rate"] / 100.0
        
        disparities = []
        for g_stat in group_stats:
            g_name = g_stat["group"]
            if g_name == reference_group:
                continue
                
            if g_stat["insufficient_data"]:
                dpd_obj = {
                    "value": None, "threshold": dpd_threshold, "status": "INSUFFICIENT_DATA", "interpretation": "Sample size too small."
                }
                di_obj = {
                    "value": None, "threshold": di_threshold, "status": "INSUFFICIENT_DATA", "interpretation": "Sample size too small.", "reason": "Sample size too small."
                }
            else:
                g_rate = g_stat["positive_rate"] / 100.0
                dpd = g_rate - ref_rate
                
                dpd_status = "PASS" if abs(dpd) <= dpd_threshold else "WARNING"
                dpd_interp = f"Potential disparity detected (Difference exceeds {dpd_threshold})." if dpd_status == "WARNING" else f"Within configured threshold ({dpd_threshold})."
                    
                dpd_obj = {
                    "value": dpd, "threshold": dpd_threshold, "status": dpd_status, "interpretation": dpd_interp
                }
                
                if ref_rate > 0:
                    di = g_rate / ref_rate
                    upper_threshold = 1.0 / di_threshold if di_threshold > 0 else float('inf')
                    
                    if di < di_threshold or di > upper_threshold:
                        di_status = "WARNING"
                        di_interp = f"Potential disparity detected (Ratio outside [{di_threshold}, {upper_threshold:.3f}])."
                    else:
                        di_status = "PASS"
                        di_interp = f"Within configured threshold ({di_threshold})."
                    reason = "Calculated successfully."
                else:
                    di = None
                    di_status = "UNDEFINED"
                    di_interp = "Reference group has zero positive outcomes."
                    reason = di_interp
                    
                di_obj = {
                    "value": di, "threshold": di_threshold, "status": di_status, "interpretation": di_interp, "reason": reason
                }
            
            disparities.append({
                "group": g_name,
                "demographic_parity_difference": dpd_obj,
                "disparate_impact": di_obj
            })
            
        return group_stats, disparities, reference_group

    @classmethod
    def audit(cls, filepath, allowed_folders, config):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(allowed_folders, filepath):
            return None, "Invalid or missing file."
            
        target_column = config.get("target_column")
        positive_label = config.get("positive_label")
        prediction_column = config.get("prediction_column")
        reference_group = config.get("reference_group")
        
        # Backward compatibility for single sensitive column
        protected_columns = config.get("protected_columns")
        if not protected_columns and config.get("sensitive_column"):
            protected_columns = [config.get("sensitive_column")]
        
        if not protected_columns or not isinstance(protected_columns, list) or len(protected_columns) == 0:
            return None, "At least one protected column is required."
            
        # Deduplicate while preserving order
        seen = set()
        protected_columns = [x for x in protected_columns if not (x in seen or seen.add(x))]

        di_threshold_raw = config.get("disparate_impact_threshold")
        if di_threshold_raw is not None:
            try:
                di_threshold = float(di_threshold_raw)
                if pd.isna(di_threshold) or np.isinf(di_threshold) or di_threshold <= 0:
                    return None, "Disparate impact threshold must be a positive finite number."
            except (ValueError, TypeError):
                return None, "Disparate impact threshold must be a number."
        else:
            di_threshold = 0.80

        dpd_threshold_raw = config.get("demographic_parity_difference_threshold")
        if dpd_threshold_raw is not None:
            try:
                dpd_threshold = float(dpd_threshold_raw)
                if pd.isna(dpd_threshold) or np.isinf(dpd_threshold) or dpd_threshold < 0:
                    return None, "Demographic parity difference threshold must be a non-negative finite number."
            except (ValueError, TypeError):
                return None, "Demographic parity difference threshold must be a number."
        else:
            dpd_threshold = 0.20
            
        min_group_size_raw = config.get("minimum_group_size")
        if min_group_size_raw is not None:
            try:
                min_group_size = int(min_group_size_raw)
                if min_group_size < 0:
                    return None, "Minimum group size must be non-negative."
            except (ValueError, TypeError):
                return None, "Minimum group size must be an integer."
        else:
            min_group_size = 10

        if not target_column or positive_label is None:
            return None, "Target column and positive label are required."
            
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
            
        for col in protected_columns:
            if col not in df.columns:
                return None, f"Protected column '{col}' not found."
            if col == target_column or col == prediction_column:
                return None, f"Protected column '{col}' cannot be the target or prediction column."
        if target_column not in df.columns:
            return None, f"Target column '{target_column}' not found."
                
        # Convert positive_label to its appropriate type if needed
        target_series = df[target_column]
        if pd.api.types.is_numeric_dtype(target_series):
            try:
                positive_label = float(positive_label) if '.' in str(positive_label) else int(positive_label)
            except ValueError:
                pass
                
        is_intersectional = len(protected_columns) > 1
        
        # Single column or combined series
        if not is_intersectional:
            groups_series = df[protected_columns[0]]
            primary_sensitive_column = protected_columns[0]
        else:
            groups_series = df[protected_columns[0]].fillna("Missing").astype(str)
            for col in protected_columns[1:]:
                groups_series = groups_series + " × " + df[col].fillna("Missing").astype(str)
            primary_sensitive_column = " × ".join(protected_columns)

        res = cls._compute_group_metrics(df, target_column, positive_label, prediction_column, groups_series, reference_group, di_threshold, dpd_threshold, min_group_size)
        if res[0] is None:
            return None, res[1]
        group_stats, disparities, resolved_reference_group = res
            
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
            if d["disparate_impact"]["status"] == "WARNING" or d["demographic_parity_difference"]["status"] == "WARNING":
                audit_status = "review_required"
                break

        response = {
            "sensitive_column": primary_sensitive_column, # Keep for backward compatibility of UI
            "protected_columns": protected_columns,
            "intersectional": is_intersectional,
            "target_column": target_column,
            "positive_label": positive_label,
            "reference_group": resolved_reference_group,
            "minimum_group_size": min_group_size,
            "group_stats": group_stats,
            "disparities": disparities,
            "prediction_metrics": prediction_metrics,
            "status": audit_status
        }
        
        # Add the legacy `intersectional_analysis` block if UI expects it for backwards compatibility
        if is_intersectional:
            response["intersectional_analysis"] = {
                "enabled": True,
                "columns": protected_columns,
                "reference_group": resolved_reference_group,
                "group_stats": group_stats,
                "disparities": disparities
            }
        else:
            response["intersectional_analysis"] = {"enabled": False}

        return response, None
"""

start_idx = content.find("    @classmethod\n    def _compute_group_metrics")
content = content[:start_idx] + new_methods

with open("backend/services/fairness_service.py", "w") as f:
    f.write(content)
