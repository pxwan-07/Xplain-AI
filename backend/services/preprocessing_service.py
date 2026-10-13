import os
import uuid
import pandas as pd
import numpy as np

class PreprocessingService:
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
        
        # Duplicates
        duplicate_rows = int(df.duplicated().sum())
        if duplicate_rows > 0:
            issues.append({
                "type": "duplicate_rows",
                "duplicate_count": duplicate_rows,
                "duplicate_percentage": (duplicate_rows / total_rows * 100),
                "recommendation": "remove_duplicates"
            })

        for col in df.columns:
            col_data = df[col]
            missing_count = int(col_data.isnull().sum())
            non_missing_count = total_rows - missing_count
            unique_count = int(col_data.nunique(dropna=True))

            # Missing Values
            if missing_count > 0:
                is_numeric = pd.api.types.is_numeric_dtype(col_data)
                strategies = ["median", "mean"] if is_numeric else ["mode"]
                issues.append({
                    "type": "missing_values",
                    "column": col,
                    "data_type": str(col_data.dtype),
                    "missing_count": missing_count,
                    "missing_percentage": (missing_count / total_rows * 100),
                    "recommended_strategies": strategies
                })

            if non_missing_count > 0:
                # Constant columns
                if unique_count == 1:
                    issues.append({
                        "type": "constant_column",
                        "column": col,
                        "unique_value": str(col_data.dropna().iloc[0]),
                        "recommendation": "remove_constant_column"
                    })
                
                # Identifier Columns
                col_lower = col.lower()
                uniqueness = (unique_count / non_missing_count)
                if ("id" in col_lower or uniqueness > 0.95) and col_data.dtype in [np.int64, np.float64, object]:
                    # Exclude constant columns from being identifiers to avoid duplicate logic
                    if unique_count > 1:
                        issues.append({
                            "type": "identifier_column",
                            "column": col,
                            "uniqueness_percentage": uniqueness * 100,
                            "reason": "Column name contains 'id' or has very high uniqueness.",
                            "recommendation": "exclude_from_model_features"
                        })

                # Whitespace & Categorical consistency
                if pd.api.types.is_object_dtype(col_data) or pd.api.types.is_string_dtype(col_data):
                    strings = col_data.dropna().astype(str)
                    if strings.str.contains(r'^\s+|\s+$', regex=True).any():
                        affected_mask = strings.str.contains(r'^\s+|\s+$', regex=True)
                        affected_count = int(affected_mask.sum())
                        issues.append({
                            "type": "whitespace",
                            "column": col,
                            "affected_count": affected_count,
                            "affected_percentage": (affected_count / total_rows * 100),
                            "recommendation": "trim_whitespace"
                        })
                    
                    val_counts = strings.value_counts()
                    lower_counts = strings.str.lower().value_counts()
                    if len(lower_counts) < len(val_counts):
                        issues.append({
                            "type": "categorical_consistency",
                            "column": col,
                            "detected_values": list(val_counts.head(5).index),
                            "message": "Potentially inconsistent capitalization detected.",
                            "recommendation": "review_categorical_consistency"
                        })

                # Numerical Outliers
                if pd.api.types.is_numeric_dtype(col_data):
                    q1 = col_data.quantile(0.25)
                    q3 = col_data.quantile(0.75)
                    iqr = q3 - q1
                    lower = q1 - 1.5 * iqr
                    upper = q3 + 1.5 * iqr
                    outliers = col_data[(col_data < lower) | (col_data > upper)]
                    outlier_count = int(outliers.count())
                    if outlier_count > 0:
                        issues.append({
                            "type": "numerical_outliers",
                            "column": col,
                            "q1": float(q1) if pd.notna(q1) else None,
                            "q3": float(q3) if pd.notna(q3) else None,
                            "iqr": float(iqr) if pd.notna(iqr) else None,
                            "lower_bound": float(lower) if pd.notna(lower) else None,
                            "upper_bound": float(upper) if pd.notna(upper) else None,
                            "potential_outlier_count": outlier_count,
                            "potential_outlier_percentage": (outlier_count / non_missing_count * 100),
                            "recommendation": "review_outliers"
                        })

        return {"issues": issues}, None

    @classmethod
    def apply_operations(cls, df, operations):
        applied = []
        for op in operations:
            op_type = op.get('type')
            col = op.get('column')
            
            if col and col not in df.columns:
                continue

            if op_type == 'remove_duplicates':
                df.drop_duplicates(inplace=True)
                applied.append(op)
            
            elif op_type == 'missing_values':
                strategy = op.get('strategy')
                if strategy == 'mean' and pd.api.types.is_numeric_dtype(df[col]):
                    df[col] = df[col].fillna(df[col].mean())
                    applied.append(op)
                elif strategy == 'median' and pd.api.types.is_numeric_dtype(df[col]):
                    df[col] = df[col].fillna(df[col].median())
                    applied.append(op)
                elif strategy == 'mode':
                    modes = df[col].mode()
                    if not modes.empty:
                        df[col] = df[col].fillna(modes.iloc[0])
                    applied.append(op)
                    
            elif op_type == 'trim_whitespace':
                if pd.api.types.is_object_dtype(df[col]) or pd.api.types.is_string_dtype(df[col]):
                    df[col] = df[col].astype(str).str.strip()
                    applied.append(op)
                    
            elif op_type == 'remove_constant_column':
                df.drop(columns=[col], inplace=True)
                applied.append(op)
                
            elif op_type == 'exclude_from_model_features':
                # Just record it, do not modify DataFrame
                applied.append(op)
                
        return df, applied

    @classmethod
    def preview(cls, filepath, upload_folder, operations):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(upload_folder, filepath):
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

        before_rows = len(df)
        before_duplicates = int(df.duplicated().sum())
        before_missing = {col: int(df[col].isnull().sum()) for col in df.columns}
        
        df_processed, applied = cls.apply_operations(df.copy(), operations)
        
        after_rows = len(df_processed)
        after_duplicates = int(df_processed.duplicated().sum())
        after_missing = {col: int(df_processed[col].isnull().sum()) for col in df_processed.columns}

        return {
            "rows_before": before_rows,
            "rows_after": after_rows,
            "duplicates_before": before_duplicates,
            "duplicates_after": after_duplicates,
            "columns_before": list(df.columns),
            "columns_after": list(df_processed.columns),
            "missing_before": before_missing,
            "missing_after": after_missing,
            "applied_operations": applied
        }, None

    @classmethod
    def apply(cls, filepath, upload_folder, processed_folder, operations):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(upload_folder, filepath):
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

        df_processed, applied = cls.apply_operations(df.copy(), operations)

        if not os.path.exists(processed_folder):
            os.makedirs(processed_folder, exist_ok=True)

        original_filename = os.path.basename(filepath)
        new_filename = f"processed_{uuid.uuid4().hex}_{original_filename}"
        if not new_filename.endswith('.csv'):
            new_filename = new_filename.rsplit('.', 1)[0] + '.csv'
            
        new_filepath = os.path.join(processed_folder, new_filename)
        
        try:
            df_processed.to_csv(new_filepath, index=False)
        except Exception:
            return None, "Failed to save processed dataset."

        return {
            "filename": new_filename,
            "saved_path": os.path.join('storage', 'processed', new_filename),
            "num_rows": len(df_processed),
            "num_columns": len(df_processed.columns),
            "operations_applied": applied
        }, None
