import re

with open("backend/routes/shap_routes.py", "r") as f:
    content = f.read()

content = content.replace('model_id = data.get("model_id")', 'model_id = data.get("model_id")\n    model_path = data.get("model_path")')

content = content.replace(
    'result, error = ShapService.run_shap_analysis(model_id, dataset_path, feature_columns, max_display)',
    'result, error = ShapService.run_shap_analysis(model_id, dataset_path, feature_columns, max_display, model_path=model_path)'
)

with open("backend/routes/shap_routes.py", "w") as f:
    f.write(content)

with open("backend/services/shap_service.py", "r") as f:
    content = f.read()

content = content.replace(
    'def run_shap_analysis(cls, model_id, dataset_path, feature_columns, max_display=20):',
    'def run_shap_analysis(cls, model_id, dataset_path, feature_columns, max_display=20, model_path=None):'
)

content = content.replace(
    '        model_path, err = cls.resolve_model_path(model_id)\n        if err:\n            return None, err',
    '''        if model_path is None or not os.path.exists(model_path):
            model_path, err = cls.resolve_model_path(model_id)
            if err:
                return None, err'''
)

with open("backend/services/shap_service.py", "w") as f:
    f.write(content)
