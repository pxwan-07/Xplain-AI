import argparse
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
import joblib
import os

def main():
    parser = argparse.ArgumentParser(description="Generate sample dataset with predictions and train a model.")
    parser.add_argument('--dataset', type=str, default='biased_hiring_dataset.csv', help="Input dataset path")
    parser.add_argument('--target', type=str, default='hired', help="Target column name")
    parser.add_argument('--output-dataset', type=str, default='sample_dataset_with_predictions.csv', help="Output dataset path")
    parser.add_argument('--output-model', type=str, default='sample_model.pkl', help="Output model path")
    args = parser.parse_args()

    try:
        print(f"Loading dataset: {args.dataset}")
        df = pd.read_csv(args.dataset)
        
        X = df.copy()
        y = X.pop(args.target) if args.target in X.columns else np.random.randint(0, 2, len(df))
        
        if 'id' in X.columns:
            X = X.drop('id', axis=1)
        if 'name' in X.columns:
            X = X.drop('name', axis=1)
            
        # Keep track of categorical columns to encode
        categorical_cols = X.select_dtypes(include=['object']).columns.tolist()
        
        X_train = X.copy()
        for col in categorical_cols:
            le = LabelEncoder()
            # Handle NaNs
            X_train[col] = X_train[col].fillna('Unknown')
            X_train[col] = le.fit_transform(X_train[col].astype(str))
            
        print("Training model...")
        model = RandomForestClassifier(n_estimators=100, random_state=42)
        model.fit(X_train, y)
        
        print("Generating predictions...")
        y_pred = model.predict(X_train)
        y_prob = model.predict_proba(X_train)[:, 1]

        df_output = df.copy()
        if args.target not in df_output.columns:
            df_output[args.target] = y
        
        pred_col = f'predicted_{args.target}'
        prob_col = f'{args.target}_probability'
        
        df_output[pred_col] = y_pred
        df_output[prob_col] = np.round(y_prob, 3)
        
        df_output.to_csv(args.output_dataset, index=False)
        print(f"Saved {args.output_dataset}")
        
        # We need a model that can predict on raw text data if SHAP will run on it
        # Since SHAP requires the raw input (or pipeline input), let's create a pipeline
        # Actually for simplicity, we'll just save the raw model but the user has to handle encoding
        # Wait, if we use a pipeline, SHAP service handles pipelines better.
        from sklearn.preprocessing import OrdinalEncoder
        from sklearn.impute import SimpleImputer
        
        numeric_cols = X.select_dtypes(exclude=['object']).columns.tolist()
        
        numeric_transformer = SimpleImputer(strategy='median')
        categorical_transformer = Pipeline(steps=[
            ('imputer', SimpleImputer(strategy='constant', fill_value='Unknown')),
            ('encoder', OrdinalEncoder(handle_unknown='use_encoded_value', unknown_value=-1))
        ])
        
        preprocessor = ColumnTransformer(
            transformers=[
                ('num', numeric_transformer, numeric_cols),
                ('cat', categorical_transformer, categorical_cols)
            ])
            
        pipeline = Pipeline(steps=[('preprocessor', preprocessor),
                                   ('classifier', RandomForestClassifier(n_estimators=100, random_state=42))])
        
        pipeline.fit(X, y)
        joblib.dump(pipeline, args.output_model)
        print(f"Saved {args.output_model} (as sklearn Pipeline)")
        
        print("\nSUCCESS! You now have:")
        print(f"1. {args.output_dataset} (Use this in the Upload tab)")
        print(f"2. {args.output_model} (Use this in the SHAP/LIME tabs)")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
