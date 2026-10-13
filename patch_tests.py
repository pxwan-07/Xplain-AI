import os

with open("backend/tests/test_insights_service.py", "r") as f:
    content = f.read()

# Add modelState to test_generate_fairness_insights
content = content.replace(
    '"fairnessResults"',
    '"modelState": {"status": "baseline"},\n            "fairnessResults"'
)

# Add modelState to test_generate_performance_insights
content = content.replace(
    '"modelResults"',
    '"modelState": {"status": "baseline"},\n            "modelResults"'
)

# Add modelState to test_generate_shap_and_lime_insights
content = content.replace(
    '"shapResults"',
    '"modelState": {"status": "baseline"},\n            "shapResults"'
)

with open("backend/tests/test_insights_service.py", "w") as f:
    f.write(content)
