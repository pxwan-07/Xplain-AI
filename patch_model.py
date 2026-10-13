import re

with open("backend/services/model_service.py", "r") as f:
    content = f.read()

new_methods = """
    @classmethod
    def train_baseline(cls, filepath, allowed_folders, config):
        if not filepath or not os.path.exists(filepath) or not cls._is_safe_path(allowed_folders, filepath):
            return None, "Invalid or missing file."
            
        target_column = config.get("target_column")
        positive_label_input = config.get("positive_label")
        
        if not target_column or positive_label_input is None:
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
            
        if target_column not in df.columns:
            return None, f"Target column '{target_column}' not found."
            
        target_series = df[target_column]
        target_unique = target_series.unique()
        
        if len(target_unique) != 2:
            return None, "Target column must have exactly two unique classes for binary classification."
            
        positive_label = positive_label_input
        if pd.api.types.is_numeric_dtype(target_series):
            try:
                positive_label = float(positive_label) if '.' in str(positive_label) else int(positive_label)
            except ValueError:
                pass
                
        if positive_label not in target_unique:
            return None, f"Positive label '{positive_label}' not found in target column."
            
        from sklearn.model_selection import train_test_split
        from sklearn.pipeline import Pipeline
        from sklearn.compose import ColumnTransformer
        from sklearn.impute import SimpleImputer
        from sklearn.preprocessing import StandardScaler, OneHotEncoder
        from sklearn.linear_model import LogisticRegression
        import joblib
        
        y_raw = df[target_column]
        y = (y_raw == positive_label).astype(int)
        X = df.drop(columns=[target_column])
        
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
        
        preprocessor = ColumnTransformer(
            transformers=[
                ('num', num_transformer, num_cols),
                ('cat', cat_transformer, cat_cols)
            ]
        )
        
        clf = Pipeline(steps=[
            ('preprocessor', preprocessor),
            ('classifier', LogisticRegression(random_state=42, max_iter=1000))
        ])
        
        X_train, X_test, y_train, y_test, idx_train, idx_test = train_test_split(
            X, y, np.arange(len(X)), test_size=0.2, random_state=42, stratify=y
        )
        
        try:
            clf.fit(X_train, y_train)
        except Exception as e:
            return None, f"Model training failed: {str(e)}"
            
        output_dir = os.path.dirname(filepath)
        model_path = os.path.join(output_dir, "baseline_model.joblib")
        joblib.dump(clf, model_path)
        
        test_df = df.iloc[idx_test].copy()
        test_df['baseline_prediction'] = clf.predict(X_test)
        
        negative_label = [l for l in target_unique if l != positive_label][0]
        test_df['baseline_prediction_label'] = np.where(test_df['baseline_prediction'] == 1, positive_label, negative_label)
        
        test_preds_path = os.path.join(output_dir, "baseline_test_predictions.csv")
        test_df.to_csv(test_preds_path, index=False)
        
        return {
            "model_path": model_path,
            "test_predictions_path": test_preds_path,
            "prediction_column": "baseline_prediction_label",
            "prediction_type": "class_label",
            "model_name": "Xplain Baseline Model",
            "model_type": "Logistic Regression",
            "target_column": target_column,
            "positive_label": positive_label,
            "training_rows": len(X_train),
            "test_rows": len(X_test),
            "features": X.columns.tolist()
        }, None
"""

content = content.replace("    @classmethod\n    def evaluate(cls, filepath, allowed_folders, config):", new_methods + "\n    @classmethod\n    def evaluate(cls, filepath, allowed_folders, config):")

with open("backend/services/model_service.py", "w") as f:
    f.write(content)
