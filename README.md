# Explain AI

Explain AI is an AI auditing platform for dataset quality, fairness analysis, model performance, and explainability.

## Architecture

The project follows a decoupled architecture with a React frontend and a Flask backend.
- `frontend/`: React + Vite application
- `backend/`: Python Flask REST API
- `data/`: Placeholder for datasets
- `reports/`: Placeholder for generated audit reports
- `docs/`: Documentation folder
- `tests/`: End-to-end and integration tests

## Current Phase

**Phase 1: Project Skeleton Only**
- Basic folder structure
- Empty service modules with responsibilities defined
- Placeholder API routes configured
- React routing with placeholder pages
- Backend health endpoint

## Planned Pipeline

1. **Dataset Upload & Quality Check:** Data ingestion, outlier detection, missing value handling.
2. **Preprocessing:** Encoding, scaling, and feature engineering.
3. **Fairness Audit:** Fairness metrics calculation and bias mitigation.
4. **Model Training & Performance:** Core ML models evaluation.
5. **Explainability:** SHAP and LIME global/local analysis.
6. **Reporting:** PDF and Excel report generation.

## Model Explainability (SHAP & LIME)

Explain AI audits **existing** models; it never automatically trains models on the user's behalf.

**SHAP Workflow (Global/Local):**
1. Upload a trained model (scikit-learn compatible, saved via `joblib` or `pickle`).
2. Map the features the model expects to the columns in the active dataset.
3. The system computes SHAP values (up to a 100-row sample limit for performance).
4. View Global Feature Importance and Local Explanations for individual predictions.

**LIME Workflow (Local):**
1. Uses the same externally uploaded model.
2. Select an individual data row to explain.
3. View the LIME tabular explanation displaying positive and negative feature contributions.
*Note: LIME explains local model behavior and should not be interpreted as causal evidence.*

Supported extensions: `.pkl`, `.joblib`.
Note: TensorFlow, PyTorch, and Keras models are not supported.

## Audit Interpretation (Insights)

The Insights Engine combines evidence from all available audit modules (Data Health, Fairness, Performance, Explainability) to generate decision-support findings.
- Findings are entirely **evidence-based** and traceable to actual computed results.
- **Cross-analysis** highlights relationships between modules (e.g., Data Quality issues linked to highly influential SHAP features).
- The system generates **recommendations** for human review based on documented rule severity thresholds.
- Insights identify potential concerns but do not establish causality or automatically modify models.

## Getting Started

### Backend
1. Create a virtual environment: `python3 -m venv .venv`
2. Activate the virtual environment: `source .venv/bin/activate`
3. Install dependencies: `pip install -r backend/requirements.txt`
4. Run the server: `python backend/app.py`

### Frontend
1. Navigate to the frontend directory: `cd frontend`
2. Install dependencies: `npm install`
3. Run the development server: `npm run dev`

## Audit Report Generation

The Report Engine consumes the analysis results already available from the audit state and aggregates them into a professional downloadable PDF.
- Explanatory notes clarify that SHAP/LIME are explanatory, not causal.
- Uncalculated sections are gracefully marked as unavailable without breaking the build or inventing values.
- The report generation provides an aggregate artifact for human audit review.

## Audit Lifecycle

Xplain AI models analysis workflows as a coherent "Audit" entity.
- **Audit ID & Status:** Each audit receives a unique ID. Status progresses from `draft` (initial), to `in_progress` (when analysis starts), and finally `completed` (when a final report is generated).
- **Progress Tracking:** The system dynamically tracks progress and supports partial audits without requiring unrelated modules to complete.
- **Current Limitation:** The audit state is currently held in application memory (frontend `AuditContext`) and is not yet persisted to a database.
