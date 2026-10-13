import os
import pandas as pd
import numpy as np

class QualityService:
    @staticmethod
    def _is_safe_path(base_dir, path):
        abs_base = os.path.abspath(base_dir)
        abs_path = os.path.abspath(path)
        try:
            return os.path.commonpath([abs_path, abs_base]) == abs_base
        except ValueError:
            return False

    @classmethod
    def analyze_dataset(cls, filepath, upload_folder):
        if not filepath:
            return None, "No filepath provided."

        if not os.path.exists(filepath):
            return None, "File not found."

        if not cls._is_safe_path(upload_folder, filepath):
            return None, "Invalid file path."

        try:
            ext = filepath.rsplit('.', 1)[-1].lower()
            if ext == 'csv':
                df = pd.read_csv(filepath)
            elif ext in ['xls', 'xlsx']:
                df = pd.read_excel(filepath)
            else:
                return None, "Unsupported file format."
        except Exception as e:
            return None, "Failed to read dataset."

        if df.empty:
            return None, "Dataset is empty."

        issues = []
        total_rows = len(df)
        total_columns = len(df.columns)
        total_cells = total_rows * total_columns

        # Duplicate analysis
        duplicate_rows = int(df.duplicated().sum())
        duplicate_percentage = (duplicate_rows / total_rows * 100) if total_rows > 0 else 0

        if duplicate_rows > 0:
            issues.append({
                "severity": "warning",
                "type": "duplicate_rows",
                "message": f"Dataset contains {duplicate_rows} duplicate rows."
            })

        # Missing values & Profiles
        total_missing_cells = 0
        missing_analysis = []
        column_profiles = []
        constant_columns = []
        low_variation_columns = []

        numerical_analysis = []
        categorical_analysis = []
        consistency_issues = []

        for col in df.columns:
            col_data = df[col]
            missing_count = int(col_data.isnull().sum())
            total_missing_cells += missing_count
            missing_pct = (missing_count / total_rows * 100) if total_rows > 0 else 0
            non_missing_count = total_rows - missing_count
            unique_count = int(col_data.nunique(dropna=True))
            unique_pct = (unique_count / non_missing_count * 100) if non_missing_count > 0 else 0

            # Missing Analysis
            missing_analysis.append({
                "column": col,
                "missing_count": missing_count,
                "missing_percentage": missing_pct,
                "non_missing_count": non_missing_count
            })

            if missing_count > 0:
                issues.append({
                    "severity": "warning",
                    "type": "missing_values",
                    "column": col,
                    "message": f"Column contains {missing_count} missing values."
                })

            # Column Profile
            dtype_str = str(col_data.dtype)
            column_profiles.append({
                "column": col,
                "data_type": dtype_str,
                "non_null_count": non_missing_count,
                "missing_count": missing_count,
                "unique_count": unique_count,
                "unique_percentage": unique_pct
            })

            if non_missing_count > 0:
                # Constant columns
                if unique_count == 1:
                    constant_columns.append(col)
                    issues.append({
                        "severity": "warning",
                        "type": "constant_column",
                        "column": col,
                        "message": "Column contains only one unique value."
                    })

                # Low variation
                if unique_count > 1:
                    val_counts = col_data.value_counts(dropna=True)
                    dom_val = val_counts.index[0]
                    dom_count = int(val_counts.iloc[0])
                    dom_pct = (dom_count / non_missing_count) * 100
                    if dom_pct >= 95:
                        low_variation_columns.append({
                            "column": col,
                            "dominant_value": str(dom_val),
                            "dominant_count": dom_count,
                            "dominant_percentage": dom_pct
                        })
                        issues.append({
                            "severity": "warning",
                            "type": "low_variation",
                            "column": col,
                            "message": f"Low variation — one value dominates this column ({dom_pct:.1f}%)."
                        })

            # Type specific analysis
            if pd.api.types.is_numeric_dtype(col_data):
                # Consistency: Infinities
                inf_count = np.isinf(col_data).sum()
                if inf_count > 0:
                    consistency_issues.append({
                        "type": "infinite_values",
                        "column": col,
                        "message": f"Detected {inf_count} infinite values."
                    })
                    issues.append({
                        "severity": "warning",
                        "type": "infinite_values",
                        "column": col,
                        "message": "Column contains infinite numerical values."
                    })

                if non_missing_count > 0:
                    q1 = col_data.quantile(0.25)
                    q3 = col_data.quantile(0.75)
                    iqr = q3 - q1
                    lower = q1 - 1.5 * iqr
                    upper = q3 + 1.5 * iqr
                    outliers = col_data[(col_data < lower) | (col_data > upper)]
                    outlier_count = int(outliers.count())
                    
                    if outlier_count > 0:
                        issues.append({
                            "severity": "info",
                            "type": "potential_outliers",
                            "column": col,
                            "message": "Potential statistical outliers detected."
                        })

                    numerical_analysis.append({
                        "column": col,
                        "count": non_missing_count,
                        "mean": float(col_data.mean()) if pd.notna(col_data.mean()) else None,
                        "median": float(col_data.median()) if pd.notna(col_data.median()) else None,
                        "std_dev": float(col_data.std()) if pd.notna(col_data.std()) else None,
                        "min": float(col_data.min()) if pd.notna(col_data.min()) else None,
                        "max": float(col_data.max()) if pd.notna(col_data.max()) else None,
                        "q1": float(q1) if pd.notna(q1) else None,
                        "q3": float(q3) if pd.notna(q3) else None,
                        "iqr": float(iqr) if pd.notna(iqr) else None,
                        "lower_bound": float(lower) if pd.notna(lower) else None,
                        "upper_bound": float(upper) if pd.notna(upper) else None,
                        "potential_outlier_count": outlier_count,
                        "potential_outlier_percentage": (outlier_count / non_missing_count * 100) if non_missing_count > 0 else 0
                    })
            else:
                # String / Categorical analysis
                if non_missing_count > 0:
                    val_counts = col_data.value_counts(dropna=True)
                    most_freq = str(val_counts.index[0])
                    most_freq_count = int(val_counts.iloc[0])
                    
                    dist = []
                    for v, c in val_counts.head(20).items():
                        dist.append({
                            "value": str(v),
                            "count": int(c),
                            "percentage": (int(c) / non_missing_count) * 100
                        })
                        
                    categorical_analysis.append({
                        "column": col,
                        "category_count": unique_count,
                        "most_frequent": most_freq,
                        "most_frequent_count": most_freq_count,
                        "most_frequent_percentage": (most_freq_count / non_missing_count) * 100,
                        "distribution": dist
                    })

                    # Consistency: Whitespace
                    if pd.api.types.is_object_dtype(col_data) or pd.api.types.is_string_dtype(col_data):
                        strings = col_data.dropna().astype(str)
                        if strings.str.contains(r'^\s+|\s+$', regex=True).any():
                            consistency_issues.append({
                                "type": "whitespace",
                                "column": col,
                                "message": "Detected leading or trailing whitespace."
                            })
                            issues.append({
                                "severity": "warning",
                                "type": "whitespace",
                                "column": col,
                                "message": "Leading or trailing whitespace detected."
                            })
                        
                        # Casing inconsistency (e.g. Male vs male)
                        lower_counts = strings.str.lower().value_counts()
                        # If the number of unique lowercase values is less than unique exact values, there is casing diff
                        if len(lower_counts) < len(val_counts):
                            consistency_issues.append({
                                "type": "categorical_case_inconsistency",
                                "column": col,
                                "message": "Potentially inconsistent capitalization detected."
                            })
                            issues.append({
                                "severity": "warning",
                                "type": "categorical_case_inconsistency",
                                "column": col,
                                "message": "Potentially inconsistent capitalization detected."
                            })


        total_missing_pct = (total_missing_cells / total_cells * 100) if total_cells > 0 else 0
        
        warning_issues = [i for i in issues if i['severity'] == 'warning']
        if len(warning_issues) > 0:
            status = "Needs Attention"
        else:
            status = "Healthy"

        result = {
            "dataset": {
                "filename": os.path.basename(filepath),
                "rows": total_rows,
                "columns": total_columns
            },
            "summary": {
                "total_cells": total_cells,
                "missing_cells": total_missing_cells,
                "missing_percentage": total_missing_pct,
                "duplicate_rows": duplicate_rows,
                "duplicate_percentage": duplicate_percentage,
                "status": status,
                "total_issues": len(issues),
                "total_warnings": len(warning_issues)
            },
            "column_profiles": column_profiles,
            "missing_analysis": missing_analysis,
            "numerical_analysis": numerical_analysis,
            "categorical_analysis": categorical_analysis,
            "constant_columns": constant_columns,
            "low_variation_columns": low_variation_columns,
            "consistency_issues": consistency_issues,
            "issues": issues
        }

        return result, None

