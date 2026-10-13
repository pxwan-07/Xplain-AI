import re

with open("backend/routes/model_routes.py", "r") as f:
    content = f.read()

train_baseline_endpoint = """
@model_bp.route('/train-baseline', methods=['POST'])
def train_baseline_route():
    data = request.json
    filepath = data.get('filepath')
    
    if not filepath:
        return jsonify({"status": "error", "message": "Filepath is required."}), 400
        
    config = {
        "target_column": data.get("target_column"),
        "positive_label": data.get("positive_label")
    }
    
    app_config = current_app.config
    allowed_folders = app_config.get('ALLOWED_FOLDERS', [])
    
    result, error = ModelService.train_baseline(filepath, allowed_folders, config)
    
    if error:
        return jsonify({"status": "error", "message": error, "model_status": "error"}), 400
        
    # Also evaluate the model immediately to get metrics
    eval_config = {
        "target_column": data.get("target_column"),
        "prediction_column": result.get("prediction_column"),
        "positive_label": data.get("positive_label"),
        "prediction_type": "class_label"
    }
    
    # Actually wait, test_predictions_path is saved. We should evaluate using that file.
    metrics_result, metrics_error = ModelService.evaluate(result["test_predictions_path"], allowed_folders, eval_config)
    
    if metrics_error:
        # Ignore evaluate error if it fails for some reason and just return the model
        pass
    else:
        result["metrics"] = metrics_result
        
    return jsonify({
        "status": "success", 
        "data": result,
        "model_status": "baseline"
    })
"""

if "/train-baseline" not in content:
    content = content.replace("@model_bp.route('/evaluate', methods=['POST'])", train_baseline_endpoint + "\n@model_bp.route('/evaluate', methods=['POST'])")

with open("backend/routes/model_routes.py", "w") as f:
    f.write(content)

