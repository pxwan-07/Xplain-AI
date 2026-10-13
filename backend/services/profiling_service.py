import os
import re
import pandas as pd
import numpy as np

class ProfilingService:
    """
    Automatic Dataset Profiling Service.
    Inspects any arbitrary uploaded dataset and automatically classifies columns:
    1. Target candidates (scored with heuristic ranking, balance, non-ID, reasons)
    2. Usable model features (clean numerics, low-cardinality categoricals, booleans)
    3. Excluded columns (IDs, constants, high-cardinality, datetimes, all-nulls) with reasons
    4. Sensitive / Protected attribute candidates (semantic hints + low-to-medium cardinality)
    5. Discovered qualification / performance columns for conditional disparity diagnostics
    """

    ID_NAME_PATTERNS = [
        r'(?:^|[_\W])id(?:[_\W]|$)',
        r'(?:^|[_\W])uuid(?:[_\W]|$)',
        r'(?:^|[_\W])guid(?:[_\W]|$)',
        r'(?:^|[_\W])key(?:[_\W]|$)',
        r'(?:^|[_\W])ssn(?:[_\W]|$)',
        r'(?:^|[_\W])code(?:[_\W]|$)',
        r'identifier',
        r'employee_no',
        r'candidate_no',
        r'patient_no',
        r'account_no',
        r'customer_no',
        r'roll_no',
        r'name',
        r'full_name',
        r'first_name',
        r'last_name',
        r'email',
        r'phone',
        r'url',
        r'hash'
    ]

    SENSITIVE_NAME_PATTERNS = [
        'gender', 'sex', 'race', 'ethnicity', 'age', 'degree', 'education',
        'caste', 'religion', 'disability', 'handicap', 'location', 'nationality',
        'marital', 'marital_status', 'citizenship', 'department', 'campus'
    ]

    TARGET_NAME_PATTERNS = [
        'target', 'label', 'outcome', 'status', 'approved', 'hired', 'default',
        'churn', 'churned', 'converted', 'attrition', 'result', 'decision',
        'response', 'accepted', 'purchased', 'diabetes', 'fraud', 'fraudulent',
        'loan_status', 'is_promoted', 'survived', 'admitted', 'class'
    ]

    QUALIFICATION_NAME_PATTERNS = [
        'score', 'skill', 'skills', 'experience', 'interview', 'gpa', 'cgpa',
        'exam', 'test', 'rating', 'grade', 'income', 'salary', 'credit_score',
        'performance', 'assessment', 'marks', 'qualification', 'tenure'
    ]

    @classmethod
    def is_id_like(cls, col_name, series, total_rows):
        """Determine if a column is an identifier/surrogate key."""
        name_lower = col_name.lower().strip()
        non_null_s = series.dropna()
        n_unique = non_null_s.nunique()
        n_count = len(non_null_s)

        if n_count == 0:
            return False, ""

        # Pattern match in name
        matched_pattern = any(re.search(pat, name_lower) for pat in cls.ID_NAME_PATTERNS)

        # High uniqueness ratio
        uniqueness_ratio = n_unique / n_count

        # ID classification requires explicit ID pattern match in column name
        if matched_pattern and uniqueness_ratio > 0.3:
            return True, f"Column name matches identifier pattern '{name_lower}' with high uniqueness ({uniqueness_ratio*100:.1f}%)."

        # For non-numeric (string/object) columns, 100% uniqueness with string length or token traits
        if (pd.api.types.is_object_dtype(series) or pd.api.types.is_string_dtype(series)) and matched_pattern:
            return True, f"Column name matches identifier pattern '{name_lower}'."

        # For numeric columns, ONLY flag if column name suggests an ID, index, or key
        if pd.api.types.is_numeric_dtype(series) and matched_pattern:
            return True, f"Numeric column matches identifier pattern '{name_lower}'."

        return False, ""

    @classmethod
    def is_datetime_or_unsupported(cls, col_name, series):
        """Detect datetime, timedelta, complex, or date-formatted string columns."""
        if pd.api.types.is_datetime64_any_dtype(series) or pd.api.types.is_timedelta64_dtype(series) or pd.api.types.is_complex_dtype(series):
            return True, "Datetime / timedelta / complex datatype"

        name_lower = col_name.lower()
        if any(name_lower.endswith(sfx) for sfx in ['_date', '_time', '_datetime', 'timestamp', 'date', 'time']):
            return True, "Temporal / timestamp column"

        # Check sample string for ISO/date pattern
        non_null_s = series.dropna()
        if len(non_null_s) > 0 and (pd.api.types.is_object_dtype(series) or pd.api.types.is_string_dtype(series)):
            val_sample = str(non_null_s.iloc[0])
            if '-' in val_sample and len(val_sample) >= 10 and val_sample[:4].isdigit() and val_sample[4] == '-':
                return True, "ISO-formatted date string"

        return False, ""

    @classmethod
    def profile_dataset(cls, df):
        """
        Inspect all columns of a dataframe and build an automatic profile:
        - Target candidates (ranked by heuristics, with reasons & classes)
        - Recommended target
        - Usable model features
        - Excluded columns & reasons
        - Sensitive attribute candidates
        - Discovered qualification features
        """
        if df is None or df.empty:
            return {
                "error": "Dataset is empty",
                "recommended_target": None,
                "target_candidates": [],
                "feature_columns": [],
                "excluded_columns": [],
                "sensitive_column_candidates": [],
                "qualification_columns": []
            }

        total_rows = len(df)
        columns_info = []
        id_columns = {}
        constant_columns = {}
        unsupported_columns = {}
        high_cardinality_categoricals = {}
        all_null_columns = {}

        for col in df.columns:
            s = df[col]
            non_null_s = s.dropna()
            non_null_count = len(non_null_s)
            unique_count = int(non_null_s.nunique())
            dtype_str = str(s.dtype)

            # Check all-null
            if non_null_count == 0:
                all_null_columns[col] = "Column contains no non-null values."
                continue

            # Check constant
            if unique_count <= 1:
                constant_columns[col] = "Constant column (contains only 1 unique value)."
                continue

            # Check unsupported / datetime
            is_unsupp, unsupp_reason = cls.is_datetime_or_unsupported(col, s)
            if is_unsupp:
                unsupported_columns[col] = unsupp_reason
                continue

            # Check ID
            is_id, id_reason = cls.is_id_like(col, s, total_rows)
            if is_id:
                id_columns[col] = id_reason
                continue

            # Check high cardinality categorical (limit 50)
            if (pd.api.types.is_object_dtype(s) or pd.api.types.is_string_dtype(s)) and unique_count > 50:
                high_cardinality_categoricals[col] = f"Categorical column exceeds maximum cardinality limit (unique values: {unique_count})."
                continue

            columns_info.append({
                "name": str(col),
                "dtype": dtype_str,
                "unique_count": unique_count,
                "non_null_count": non_null_count
            })

        # --- 1. TARGET CANDIDATE RANKING ---
        target_candidates = []
        for col in df.columns:
            s = df[col]
            non_null_s = s.dropna()
            n_unique = non_null_s.nunique()

            # Target must be non-empty and low cardinality (ideally binary 2 classes, or small int/cat <= 4)
            if n_unique < 2 or n_unique > 5:
                continue

            # Exclude if identified as an ID
            if col in id_columns or col in unsupported_columns or col in all_null_columns:
                continue

            name_lower = col.lower().strip()
            score = 0
            reasons = []

            # Binary outcome check
            if n_unique == 2:
                score += 50
                reasons.append("Binary outcome (2 unique classes)")
            else:
                score += 15
                reasons.append(f"Low-cardinality outcome ({n_unique} classes)")

            # Class balance check
            val_counts = non_null_s.value_counts(normalize=True)
            min_class_ratio = float(val_counts.min())
            if min_class_ratio >= 0.20:
                score += 30
                reasons.append(f"Well balanced (minority class {min_class_ratio*100:.1f}%)")
            elif min_class_ratio >= 0.05:
                score += 15
                reasons.append(f"Moderate class distribution (minority class {min_class_ratio*100:.1f}%)")
            else:
                score -= 10
                reasons.append(f"Severe class imbalance (minority class {min_class_ratio*100:.1f}%)")

            # Semantic column name hints
            name_match = any(pat in name_lower for pat in cls.TARGET_NAME_PATTERNS)
            if name_match:
                score += 40
                reasons.append("Column name strongly indicates decision/outcome")

            # Non-null completeness
            completeness = len(non_null_s) / total_rows if total_rows > 0 else 0
            if completeness >= 0.95:
                score += 10
                reasons.append(f"{completeness*100:.0f}% complete")
            elif completeness < 0.8:
                score -= 20
                reasons.append(f"Significant missing values ({completeness*100:.0f}% complete)")

            # Format classes
            classes_list = []
            try:
                for c in non_null_s.unique():
                    if isinstance(c, (np.integer, int)):
                        classes_list.append(int(c))
                    elif isinstance(c, (np.floating, float)):
                        classes_list.append(float(c))
                    else:
                        classes_list.append(str(c))
            except Exception:
                classes_list = [str(c) for c in non_null_s.unique()]

            # Determine likely positive class
            likely_positive = classes_list[0] if len(classes_list) > 0 else None
            # Heuristic for positive class: 1, True, Yes, Hired, Approved, Default
            for c in classes_list:
                c_str = str(c).strip().lower()
                if c_str in ['1', 'true', 'yes', 'y', 'hired', 'approved', 'pass', 'positive', 'default', 'churn', '1.0']:
                    likely_positive = c
                    break

            target_candidates.append({
                "column": col,
                "score": score,
                "unique_count": n_unique,
                "classes": classes_list,
                "likely_positive": likely_positive,
                "reasons": reasons,
                "is_binary": n_unique == 2
            })

        # Sort target candidates by score descending
        target_candidates.sort(key=lambda x: x["score"], reverse=True)

        recommended_target = target_candidates[0]["column"] if len(target_candidates) > 0 else None
        recommended_target_info = target_candidates[0] if len(target_candidates) > 0 else None

        # --- 2. SENSITIVE / PROTECTED ATTRIBUTE CANDIDATES ---
        sensitive_candidates = []
        for col in df.columns:
            if col == recommended_target:
                continue
            name_lower = col.lower().strip()
            s = df[col].dropna()
            n_unique = s.nunique()

            # Sensitive features are typically low-to-medium cardinality (2 to 30 categories)
            if 2 <= n_unique <= 30:
                is_name_match = any(pat in name_lower for pat in cls.SENSITIVE_NAME_PATTERNS)
                if is_name_match:
                    reason = f"Recognized sensitive demographic attribute '{col}' ({n_unique} groups)"
                    sensitive_candidates.append({
                        "column": col,
                        "unique_count": n_unique,
                        "reason": reason,
                        "confidence": "high" if is_name_match else "moderate"
                    })

        # --- 3. QUALIFICATION / PERFORMANCE COLUMNS (For Conditional Analysis) ---
        qualification_cols = []
        for col in df.columns:
            if col == recommended_target:
                continue
            name_lower = col.lower().strip()
            s = df[col].dropna()
            is_num = pd.api.types.is_numeric_dtype(s)
            
            # Numeric columns with performance/score/experience hints or continuous ranges
            if is_num and s.nunique() >= 2:
                is_qual_name = any(pat in name_lower for pat in cls.QUALIFICATION_NAME_PATTERNS)
                if is_qual_name:
                    qualification_cols.append({
                        "column": col,
                        "type": "numeric_performance",
                        "min": float(s.min()) if not s.empty else 0,
                        "max": float(s.max()) if not s.empty else 0,
                        "mean": float(s.mean()) if not s.empty else 0
                    })

        # --- 4. MODEL FEATURE CANDIDATES & EXCLUSIONS ---
        # Excluded columns tracking with human-readable rationale
        excluded_columns = []
        for col, r in id_columns.items():
            excluded_columns.append({"column": col, "reason": "Identifier column — causes data leakage or overfitting", "type": "identifier"})
        for col, r in constant_columns.items():
            excluded_columns.append({"column": col, "reason": "Constant column — carries zero predictive variance", "type": "constant"})
        for col, r in unsupported_columns.items():
            excluded_columns.append({"column": col, "reason": f"Unsupported data type — {r}", "type": "unsupported"})
        for col, r in high_cardinality_categoricals.items():
            excluded_columns.append({"column": col, "reason": f"High cardinality — {r}", "type": "high_cardinality"})
        for col, r in all_null_columns.items():
            excluded_columns.append({"column": col, "reason": "All-null column — contains no usable data", "type": "all_null"})

        excluded_names = set([e["column"] for e in excluded_columns])
        if recommended_target:
            excluded_names.add(recommended_target)

        # Remaining usable columns
        feature_columns = [col for col in df.columns if col not in excluded_names]

        return {
            "total_rows": total_rows,
            "total_columns": len(df.columns),
            "columns": df.columns.tolist(),
            "recommended_target": recommended_target,
            "recommended_target_info": recommended_target_info,
            "target_candidates": target_candidates,
            "feature_columns": feature_columns,
            "excluded_columns": excluded_columns,
            "sensitive_column_candidates": sensitive_candidates,
            "qualification_columns": qualification_cols
        }
