# This script will hold the training code to patch into model_service.py
import pandas as pd
import numpy as np
import os
import joblib
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.linear_model import LogisticRegression

def train_baseline(df, target_column, positive_label, output_dir):
    # Binary only
    if df[target_column].nunique() != 2:
        return None, "Target must be binary."
        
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
    
    clf.fit(X_train, y_train)
    
    y_pred = clf.predict(X_test)
    y_pred_proba = clf.predict_proba(X_test)[:, 1]
    
    # Save the model
    model_path = os.path.join(output_dir, "baseline_model.joblib")
    joblib.dump(clf, model_path)
    
    # Save the test predictions dataframe for fairness/evaluation
    test_df = df.iloc[idx_test].copy()
    test_df['baseline_prediction'] = clf.predict(X_test)
    # Convert predictions back to original labels
    target_unique = y_raw.unique()
    negative_label = [l for l in target_unique if l != positive_label][0]
    
    test_df['baseline_prediction_label'] = np.where(test_df['baseline_prediction'] == 1, positive_label, negative_label)
    test_df['baseline_prediction_proba'] = y_pred_proba
    
    test_preds_path = os.path.join(output_dir, "baseline_test_predictions.csv")
    test_df.to_csv(test_preds_path, index=False)
    
    feat_cols = [str(c) for c in X.columns.tolist()]
    
    def _json_safe(val):
        if val is None or (isinstance(val, float) and np.isnan(val)):
            return None
        if isinstance(val, (np.integer,)):
            return int(val)
        if isinstance(val, (np.floating,)):
            return float(val)
        return val

    return {
        "model_path": model_path,
        "test_predictions_path": test_preds_path,
        "prediction_column": "baseline_prediction_label",
        "probability_column": "baseline_prediction_proba",
        "positive_label": _json_safe(positive_label),
        "negative_label": _json_safe(negative_label),
        "training_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "feature_columns": feat_cols,
        "features": feat_cols
    }, None
