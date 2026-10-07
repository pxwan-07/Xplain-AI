import os

pages = [
    "Landing", "Upload", "DatasetOverview", "DataHealth", "Preprocessing", 
    "FairnessConfig", "FairnessAudit", "ModelPerformance", "SHAPAnalysis", 
    "LIMEAnalysis", "Insights", "Report"
]

base_dir = "/Users/pawan/Desktop/Xplain /frontend/src/pages"
os.makedirs(base_dir, exist_ok=True)

template = """import React from 'react';

const {name} = () => {{
  return (
    <div className="container">
      <h1>{name} Page</h1>
      <p>Placeholder for {name} functionality.</p>
    </div>
  );
}};

export default {name};
"""

for page in pages:
    with open(os.path.join(base_dir, f"{page}.jsx"), "w") as f:
        f.write(template.format(name=page))

print("Created all pages.")
