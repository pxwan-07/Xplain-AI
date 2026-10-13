import os
import pandas as pd
import numpy as np

class FairnessService:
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
        
        suggested_sensitive = [c["column"] for c in profile.get("sensitive_column_candidates", [])]
        suggested_target = [c["column"] for c in profile.get("target_candidates", [])]
        recommended_target = profile.get("recommended_target")

        # Fallback if no specific sensitive name matched, but low cardinality categorical exists
        if not suggested_sensitive:
            for col in columns:
                if 2 <= col["unique_count"] <= 10 and col["name"] != recommended_target:
                    suggested_sensitive.append(col["name"])

        return {
            "filename": os.path.basename(filepath),
            "columns": columns,
            "suggested_sensitive_columns": suggested_sensitive,
            "sensitive_candidates": profile.get("sensitive_column_candidates", []),
            "suggested_target_columns": suggested_target,
            "recommended_target": recommended_target,
            "recommended_target_info": profile.get("recommended_target_info"),
            "target_candidates": profile.get("target_candidates", []),
            "qualification_columns": profile.get("qualification_columns", [])
        }, None

    @classmethod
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
    def _compute_conditional_disparity(cls, df, sensitive_col, target_column, positive_label, min_group_size=10):
        """
        Calculates diagnostic conditional/matched disparities controlling for qualification/performance columns.
        E.g., CSE vs MCA among candidates with similar observed skills/experience/test scores.
        Diagnostic only; does NOT claim causality or proven discrimination.
        """
        from services.profiling_service import ProfilingService
        profile = ProfilingService.profile_dataset(df)
        qual_cols_info = profile.get("qualification_columns", [])
        
        if not qual_cols_info:
            return {
                "available": False,
                "reason": "No numerical qualification or performance variables discovered in this dataset for conditional analysis."
            }

        # Select top qualification columns (up to 3)
        qual_cols = [q["column"] for q in qual_cols_info if q["column"] in df.columns and q["column"] != sensitive_col and q["column"] != target_column][:3]
        if not qual_cols:
            return {
                "available": False,
                "reason": "Discovered qualification columns coincide with sensitive or target attributes."
            }

        # Check unique groups in sensitive column
        s_series = df[sensitive_col].dropna()
        unique_groups = s_series.unique()
        if len(unique_groups) < 2:
            return {
                "available": False,
                "reason": "Sensitive attribute has fewer than 2 valid groups."
            }

        # We construct a composite qualification score / bin
        # If single column, use terciles (low, medium, high)
        # If multiple, normalize each to 0-100 and take average, then bin into terciles
        clean_df = df.dropna(subset=[sensitive_col, target_column] + qual_cols).copy()
        if len(clean_df) < (min_group_size * 2):
            return {
                "available": False,
                "reason": f"Insufficient complete records ({len(clean_df)}) across qualification columns for stratified comparison."
            }

        # Composite score calculation
        composite_score = np.zeros(len(clean_df))
        for col in qual_cols:
            col_min = clean_df[col].min()
            col_max = clean_df[col].max()
            if col_max > col_min:
                normalized = (clean_df[col] - col_min) / (col_max - col_min)
            else:
                normalized = np.zeros(len(clean_df))
            composite_score += normalized

        composite_score = composite_score / len(qual_cols)
        clean_df['__qual_score'] = composite_score

        # Bin into tiers: Low, Medium, High
        try:
            clean_df['__qual_tier'] = pd.qcut(clean_df['__qual_score'], q=3, labels=['Low', 'Medium', 'High'], duplicates='drop')
        except Exception:
            try:
                clean_df['__qual_tier'] = pd.cut(clean_df['__qual_score'], bins=3, labels=['Low', 'Medium', 'High'])
            except Exception:
                return {
                    "available": False,
                    "reason": "Could not segment qualification variables into statistical tiers."
                }

        strata_results = []
        persistent_disparity_count = 0
        tested_strata_count = 0

        for tier in ['High', 'Medium', 'Low']:
            tier_df = clean_df[clean_df['__qual_tier'] == tier]
            if len(tier_df) == 0:
                continue

            tier_group_stats = []
            for g in unique_groups:
                g_df = tier_df[tier_df[sensitive_col] == g]
                g_count = len(g_df)
                g_pos = len(g_df[g_df[target_column] == positive_label])
                g_rate = (g_pos / g_count * 100) if g_count > 0 else 0
                tier_group_stats.append({
                    "group": str(g),
                    "count": g_count,
                    "positive_count": g_pos,
                    "positive_rate": round(g_rate, 1)
                })

            valid_tier_groups = [g for g in tier_group_stats if g["count"] >= max(3, min_group_size // 3)]
            if len(valid_tier_groups) >= 2:
                tested_strata_count += 1
                rates = [g["positive_rate"] for g in valid_tier_groups]
                rate_diff = max(rates) - min(rates)
                if rate_diff >= 15.0:
                    persistent_disparity_count += 1

                strata_results.append({
                    "tier": tier,
                    "total_records": len(tier_df),
                    "group_stats": tier_group_stats,
                    "max_disparity_difference": round(rate_diff, 1)
                })

        if not strata_results:
            return {
                "available": False,
                "reason": "Individual qualification strata had insufficient samples per group for meaningful comparison."
            }

        disparity_persists = persistent_disparity_count > 0

        if disparity_persists:
            summary = (
                f"Potential proxy/conditional outcome disparity detected across {sensitive_col} groups. "
                f"Even when controlling for observed indicators ({', '.join(qual_cols)}), "
                f"outcome rates continue to differ substantially between groups in similar qualification tiers."
            )
        else:
            summary = (
                f"When controlling for observed qualification indicators ({', '.join(qual_cols)}), "
                f"outcome disparities between {sensitive_col} groups are substantially reduced or explainable by qualification indicators."
            )

        explanation = (
            "This conditional comparison is an observational diagnostic and does NOT prove causal discrimination. "
            "Unobserved variables, collection biases, or historical disparities may account for observed differences. "
            "Human review and domain context are required."
        )

        return {
            "available": True,
            "qualification_features": qual_cols,
            "disparity_persists_in_strata": disparity_persists,
            "strata": strata_results,
            "summary": summary,
            "diagnostic_note": explanation
        }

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
            
        if 'test_predictions_path' in config and config['test_predictions_path']:
            test_path = config['test_predictions_path']
            from config import Config
            extended_folders = list(allowed_folders)
            if Config.MODELS_FOLDER not in extended_folders:
                extended_folders.append(Config.MODELS_FOLDER)
            if not os.path.exists(test_path) or not cls._is_safe_path(extended_folders, test_path):
                return None, "Invalid or forbidden test predictions path."
            filepath = test_path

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

        # Diagnostic Conditional Disparity Analysis (Pre-model or with dataset)
        conditional_res = cls._compute_conditional_disparity(
            df, primary_sensitive_column if not is_intersectional else protected_columns[0],
            target_column, positive_label, min_group_size
        )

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
            "conditional_disparity": conditional_res,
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
