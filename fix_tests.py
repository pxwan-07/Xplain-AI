import re

with open("backend/tests/test_fairness_service.py", "r") as f:
    content = f.read()

# Add minimum_group_size: 1 to existing test configs
content = content.replace('"positive_label": 1\n    }', '"positive_label": 1,\n        "minimum_group_size": 1\n    }')
content = content.replace('"prediction_column": "prediction"\n    }', '"prediction_column": "prediction",\n        "minimum_group_size": 1\n    }')
content = content.replace('"reference_group": "White"\n    }', '"reference_group": "White",\n        "minimum_group_size": 1\n    }')
content = content.replace('"demographic_parity_difference_threshold": 0.5\n    }', '"demographic_parity_difference_threshold": 0.5,\n        "minimum_group_size": 1\n    }')

# Fix one test that I botched: test_intersectional_fairness
# It currently has:
#        config = {
#            "protected_columns": ["race"],
#                    "target_column": "hired",
#            "positive_label": 1
#        }
# We need race and gender.
content = content.replace('"protected_columns": ["race"],\n                    "target_column": "hired",\n            "positive_label": 1,\n        "minimum_group_size": 1', '"protected_columns": ["race", "gender"],\n        "target_column": "hired",\n        "positive_label": 1,\n        "minimum_group_size": 1')

with open("backend/tests/test_fairness_service.py", "w") as f:
    f.write(content)
