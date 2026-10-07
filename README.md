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
