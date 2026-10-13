import re

with open("backend/services/model_service.py", "r") as f:
    content = f.read()

# Make config_options return unique values for each target candidate
old_target = """        for col in columns:
            if col["unique_count"] == 2:
                target_candidates.append(col["name"])
                prediction_candidates.append(col["name"])"""
                
new_target = """        target_classes = {}
        for col in columns:
            if col["unique_count"] == 2:
                target_candidates.append(col["name"])
                prediction_candidates.append(col["name"])
                try:
                    target_classes[col["name"]] = df[col["name"]].dropna().unique().tolist()
                except:
                    pass"""
content = content.replace(old_target, new_target)
content = content.replace('"target_candidates": target_candidates,', '"target_candidates": target_candidates,\n            "target_classes": target_classes,')

with open("backend/services/model_service.py", "w") as f:
    f.write(content)
