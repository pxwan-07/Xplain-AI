import os

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'dev-key-explain-ai'
    UPLOAD_FOLDER = os.path.join('storage', 'uploads')
    PROCESSED_FOLDER = os.path.join('storage', 'processed')
    MODELS_FOLDER = os.path.join('storage', 'models')
    REPORTS_FOLDER = os.path.join('storage', 'reports')
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024 # 16 MB max upload size
