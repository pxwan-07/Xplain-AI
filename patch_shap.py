import re

with open("frontend/src/pages/SHAPAnalysis.jsx", "r") as f:
    content = f.read()

# Replace loading state and no model handling
new_no_model = """
  if (!activeDataset) return null;

  if (loading) {
    return (
      <div className="glass p-12 text-center max-w-lg mx-auto mt-12">
        <Brain className="mx-auto mb-4 text-[var(--accent)] animate-pulse" size={48} />
        <h2 className="text-xl font-bold mb-2">Generating SHAP Explanations...</h2>
        <p className="text-text-muted">This involves complex calculations and may take up to a minute.</p>
      </div>
    );
  }
  
  if (!modelState || modelState.status === 'none') {
    return (
      <div className="glass p-12 text-center max-w-2xl mx-auto mt-12 border-t-4 border-[var(--accent)]">
        <Lightbulb className="mx-auto mb-6 text-[var(--accent)]" size={48} />
        <h1 className="text-3xl font-bold mb-4">SHAP Explainability</h1>
        <p className="text-text-muted mb-8">
          SHAP analysis requires a trained model to explain how features influence predictions. Your dataset is loaded, but no model has been evaluated yet.
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/model-performance')}>
          Train Xplain Baseline Model
        </button>
      </div>
    );
  }
"""

if "if (!modelState || modelState.status === 'none')" not in content:
    content = content.replace(
        "if (!activeDataset) return null;",
        "if (!activeDataset) return null;\n  const modelState = auditState?.modelState;"
    )
    
    # We find the existing loading block
    old_loading_start = "if (loading) {"
    old_loading_end = "    );\n  }"
    
    start_idx = content.find(old_loading_start)
    end_idx = content.find(old_loading_end) + len(old_loading_end)
    
    if start_idx != -1 and end_idx != -1:
        content = content[:start_idx] + new_no_model[new_no_model.find("if (loading)"):] + content[end_idx:]

with open("frontend/src/pages/SHAPAnalysis.jsx", "w") as f:
    f.write(content)
