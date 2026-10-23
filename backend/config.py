import os

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'dev-key-explain-ai'
    UPLOAD_FOLDER = os.environ.get('UPLOAD_FOLDER') or os.path.join('storage', 'uploads')
    PROCESSED_FOLDER = os.environ.get('PROCESSED_FOLDER') or os.path.join('storage', 'processed')
    MODELS_FOLDER = os.environ.get('MODELS_FOLDER') or os.path.join('storage', 'models')
    REPORTS_FOLDER = os.environ.get('REPORTS_FOLDER') or os.path.join('storage', 'reports')
    MAX_CONTENT_LENGTH = int(os.environ.get('MAX_CONTENT_LENGTH', 16 * 1024 * 1024)) # 16 MB max upload size

    # CORS Configuration
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.environ.get(
            'CORS_ORIGINS',
            'http://localhost:5173,http://localhost:5174,http://localhost:5175,http://127.0.0.1:5173,http://127.0.0.1:5174,http://127.0.0.1:5175'
        ).split(',')
        if origin.strip()
    ]

    # Authentication Configuration
    AUTH_ENABLED = os.environ.get('AUTH_ENABLED', 'false').lower() in ('true', '1', 'yes')
    API_KEY = os.environ.get('API_KEY', '')

    # Reliability & Resource Guardrails (Phase 4.4)
    MAX_SHAP_ROWS = int(os.environ.get('MAX_SHAP_ROWS', 100))
    MAX_SHAP_BACKGROUND_ROWS = int(os.environ.get('MAX_SHAP_BACKGROUND_ROWS', 50))
    MAX_CATEGORICAL_CARDINALITY = int(os.environ.get('MAX_CATEGORICAL_CARDINALITY', 50))
    ARTIFACT_RETENTION_DAYS = int(os.environ.get('ARTIFACT_RETENTION_DAYS', 30))

    # Text Bias Audit - Local Ollama Summarization (Phase T2)
    OLLAMA_BASE_URL = os.environ.get('OLLAMA_BASE_URL', 'http://localhost:11434').rstrip('/')
    OLLAMA_MODEL = os.environ.get('OLLAMA_MODEL', 'llama3.2:latest').strip()

    @classmethod
    def validate(cls):
        """
        Validate critical configuration settings at application startup.
        Returns (is_valid: bool, error_message: str | None).
        Never exposes secrets in error messages.
        """
        # Validate MAX_CONTENT_LENGTH
        if not isinstance(cls.MAX_CONTENT_LENGTH, int) or cls.MAX_CONTENT_LENGTH <= 0:
            return False, "MAX_CONTENT_LENGTH must be a positive integer."

        # Validate MAX_SHAP_ROWS
        if not isinstance(cls.MAX_SHAP_ROWS, int) or cls.MAX_SHAP_ROWS <= 0:
            return False, "MAX_SHAP_ROWS must be a positive integer."

        # Validate MAX_SHAP_BACKGROUND_ROWS
        if not isinstance(cls.MAX_SHAP_BACKGROUND_ROWS, int) or cls.MAX_SHAP_BACKGROUND_ROWS <= 0:
            return False, "MAX_SHAP_BACKGROUND_ROWS must be a positive integer."

        # Validate MAX_CATEGORICAL_CARDINALITY
        if not isinstance(cls.MAX_CATEGORICAL_CARDINALITY, int) or cls.MAX_CATEGORICAL_CARDINALITY <= 0:
            return False, "MAX_CATEGORICAL_CARDINALITY must be a positive integer."

        # Validate ARTIFACT_RETENTION_DAYS
        if not isinstance(cls.ARTIFACT_RETENTION_DAYS, int) or cls.ARTIFACT_RETENTION_DAYS < 0:
            return False, "ARTIFACT_RETENTION_DAYS must be a non-negative integer."

        # Validate AUTH_ENABLED and API_KEY
        if cls.AUTH_ENABLED:
            if not cls.API_KEY or not isinstance(cls.API_KEY, str) or not cls.API_KEY.strip():
                return False, "Configuration error: AUTH_ENABLED=true requires a non-empty API_KEY."

        # Validate CORS_ORIGINS
        if not cls.CORS_ORIGINS or not isinstance(cls.CORS_ORIGINS, list) or len(cls.CORS_ORIGINS) == 0:
            return False, "CORS_ORIGINS must contain at least one valid origin."

        for origin in cls.CORS_ORIGINS:
            if not isinstance(origin, str) or not origin.strip():
                return False, "CORS_ORIGINS contains an invalid empty origin."

        return True, None
