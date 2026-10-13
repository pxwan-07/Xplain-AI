import os

with open("backend/services/insights_service.py", "r") as f:
    content = f.read()

# Make it aware of modelState
content = content.replace(
    "quality = audit_state.get('quality')",
    "model_state = audit_state.get('modelState', {})\n        has_model = model_state.get('status') == 'baseline' or model_state.get('status') == 'external'\n\n        quality = audit_state.get('quality')"
)

# Only generate fairness if has_model
content = content.replace(
    "if fairness:",
    "if fairness and has_model:"
)

# Only generate performance if has_model
content = content.replace(
    "if performance:",
    "if performance and has_model:"
)

# Only generate shap if has_model
content = content.replace(
    "if shap_res and shap_res.get('available'):",
    "if shap_res and shap_res.get('available') and has_model:"
)

# Only generate lime if has_model
content = content.replace(
    "if lime_res and lime_res.get('available'):",
    "if lime_res and lime_res.get('available') and has_model:"
)

with open("backend/services/insights_service.py", "w") as f:
    f.write(content)
