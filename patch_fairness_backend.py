import re

with open("backend/services/fairness_service.py", "r") as f:
    content = f.read()

# Make it use test predictions if test_predictions_path is present in config
if "test_predictions_path" not in content:
    content = content.replace("df = pd.read_csv(filepath)", """
        if 'test_predictions_path' in config and config['test_predictions_path'] and os.path.exists(config['test_predictions_path']):
            filepath = config['test_predictions_path']
            
        ext = filepath.rsplit('.', 1)[-1].lower()
        if ext == 'csv':
            df = pd.read_csv(filepath)
""")

with open("backend/services/fairness_service.py", "w") as f:
    f.write(content)
