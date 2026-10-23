import os
import re
import time
import uuid
import hmac
import logging
from flask import Flask, jsonify, request, g
from flask_cors import CORS
from werkzeug.exceptions import RequestEntityTooLarge
from config import Config
from version import __version__, APP_NAME
from utils.response_utils import error_response
from utils.logging_utils import setup_logging, log_event

from routes.dataset_routes import dataset_bp
from routes.quality_routes import quality_bp
from routes.preprocessing_routes import preprocessing_bp
from routes.fairness_routes import fairness_bp
from routes.model_routes import model_bp
from routes.shap_routes import shap_bp
from routes.lime_routes import lime_bp
from routes.insights_routes import insights_bp
from routes.report_routes import report_bp

import math
import numpy as np
from flask.json.provider import DefaultJSONProvider

class SafeJSONProvider(DefaultJSONProvider):
    def default(self, obj):
        if isinstance(obj, (np.bool_,)):
            return bool(obj)
        if isinstance(obj, (np.integer,)):
            return int(obj)
        if isinstance(obj, (np.floating,)):
            if math.isnan(obj) or math.isinf(obj):
                return None
            return float(obj)
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        return super().default(obj)

    def dumps(self, obj, **kwargs):
        kwargs.setdefault("allow_nan", False)
        try:
            return super().dumps(obj, **kwargs)
        except (ValueError, TypeError):
            def clean(x):
                if isinstance(x, (np.bool_,)):
                    return bool(x)
                if isinstance(x, (np.integer,)):
                    return int(x)
                if isinstance(x, (np.floating, float)):
                    if math.isnan(x) or math.isinf(x):
                        return None
                    return float(x)
                if isinstance(x, np.ndarray):
                    return [clean(v) for v in x.tolist()]
                if isinstance(x, dict):
                    return {str(k): clean(v) for k, v in x.items()}
                if isinstance(x, list):
                    return [clean(v) for v in x]
                return x
            return super().dumps(clean(obj), **kwargs)

def create_app(config_class=Config):
    app = Flask(__name__)
    app.json = SafeJSONProvider(app)
    app.config.from_object(config_class)

    # Initialize structured logging
    setup_logging(app)

    # Validate configuration at startup
    is_valid, cfg_err = config_class.validate() if hasattr(config_class, 'validate') else (True, None)
    if not is_valid:
        log_event(app.logger, logging.WARNING, "config_validation_warning", error=cfg_err)
        app.config["CONFIG_VALID"] = False
        app.config["CONFIG_ERROR"] = cfg_err
    else:
        app.config["CONFIG_VALID"] = True
        app.config["CONFIG_ERROR"] = None

    log_event(app.logger, logging.INFO, "app_startup", version=__version__, service=APP_NAME)

    # Restrict CORS to explicitly configured origins, methods, and headers
    cors_origins = app.config.get('CORS_ORIGINS', [])
    CORS(
        app,
        resources={r"/api/*": {"origins": cors_origins}},
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "X-API-Key", "X-Request-ID"],
        expose_headers=["X-Request-ID", "Content-Disposition"],
        supports_credentials=False
    )

    # Request Correlation ID & Performance Timing Middleware
    @app.before_request
    def handle_request_start():
        raw_req_id = request.headers.get('X-Request-ID')
        if raw_req_id and isinstance(raw_req_id, str) and re.match(r'^[a-zA-Z0-9_-]{1,100}$', raw_req_id.strip()):
            g.request_id = raw_req_id.strip()
        else:
            g.request_id = str(uuid.uuid4())

        g.start_time = time.time()

    @app.after_request
    def handle_request_completion(response):
        req_id = getattr(g, 'request_id', None)
        if req_id:
            response.headers['X-Request-ID'] = req_id

        start_time = getattr(g, 'start_time', None)
        duration_ms = round((time.time() - start_time) * 1000, 2) if start_time else 0.0

        if request.path not in ('/api/health',):
            log_event(
                app.logger,
                logging.INFO,
                "request_completed",
                method=request.method,
                path=request.path,
                status=response.status_code,
                duration_ms=duration_ms
            )

        return response

    # Error handler for oversized payloads
    @app.errorhandler(RequestEntityTooLarge)
    @app.errorhandler(413)
    def handle_request_entity_too_large(e):
        return error_response("Request payload is too large.", 413, code="PAYLOAD_TOO_LARGE")

    @app.errorhandler(500)
    @app.errorhandler(Exception)
    def handle_internal_server_error(e):
        if isinstance(e, RequestEntityTooLarge):
            return handle_request_entity_too_large(e)
        from werkzeug.exceptions import HTTPException
        if isinstance(e, HTTPException) and e.code != 500:
            return error_response(e.description, e.code, code=f"HTTP_{e.code}")

        req_id = getattr(g, 'request_id', None)
        log_event(
            app.logger,
            logging.ERROR,
            "unhandled_server_exception",
            error=str(e),
            request_id=req_id
        )
        return error_response("Internal server error.", 500, code="INTERNAL_SERVER_ERROR")

    # Configurable authentication middleware (Fail-Closed)
    @app.before_request
    def authenticate_request():
        if request.method == 'OPTIONS':
            return None

        if request.path in ('/api/health', '/api/ready'):
            return None

        if not request.path.startswith('/api/'):
            return None

        auth_enabled = app.config.get('AUTH_ENABLED', False)
        if not auth_enabled:
            return None

        server_key = app.config.get('API_KEY')
        if not server_key or not isinstance(server_key, str) or not server_key.strip():
            return error_response("Authentication configuration error: server API_KEY is not configured.", 500)

        client_key = request.headers.get('X-API-Key')
        if not client_key:
            auth_header = request.headers.get('Authorization', '')
            if auth_header.startswith('Bearer '):
                client_key = auth_header[7:].strip()

        if not client_key:
            return error_response("Authentication required: missing API key.", 401)

        if not hmac.compare_digest(client_key.encode('utf-8'), server_key.strip().encode('utf-8')):
            return error_response("Invalid API key.", 401)

        return None

    instance_path = os.path.join(app.root_path, 'instance')
    os.makedirs(instance_path, exist_ok=True)

    app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get('DATABASE_URL') or f"sqlite:///{os.path.join(instance_path, 'xplain.db')}"
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

    from models import db
    db.init_app(app)

    with app.app_context():
        db.create_all()

    @app.route('/api/health')
    def health():
        req_id = getattr(g, 'request_id', None)
        return jsonify({
            "status": "ok",
            "service": APP_NAME,
            "version": __version__,
            "request_id": req_id
        }), 200

    @app.route('/api/ready')
    def readiness():
        req_id = getattr(g, 'request_id', None)

        # 1. Verify storage directory writability
        storage_dirs = [
            app.config.get('UPLOAD_FOLDER', os.path.join('storage', 'uploads')),
            app.config.get('PROCESSED_FOLDER', os.path.join('storage', 'processed')),
            app.config.get('MODELS_FOLDER', os.path.join('storage', 'models')),
            app.config.get('REPORTS_FOLDER', os.path.join('storage', 'reports'))
        ]
        for sdir in storage_dirs:
            try:
                os.makedirs(sdir, exist_ok=True)
                test_file = os.path.join(sdir, f".write_test_{req_id or 'probe'}")
                with open(test_file, 'w') as f:
                    f.write('ok')
                if os.path.exists(test_file):
                    os.remove(test_file)
            except Exception as e:
                log_event(app.logger, logging.ERROR, "readiness_check_failed", reason="storage_unwritable", error=str(e))
                return jsonify({
                    "status": "not_ready",
                    "service": APP_NAME,
                    "version": __version__,
                    "error": "Storage directory is not writable.",
                    "request_id": req_id
                }), 503

        # 2. Verify Database connectivity
        try:
            from sqlalchemy import text
            db.session.execute(text("SELECT 1"))
        except Exception as e:
            log_event(app.logger, logging.ERROR, "readiness_check_failed", reason="database_inaccessible", error=str(e))
            return jsonify({
                "status": "not_ready",
                "service": APP_NAME,
                "version": __version__,
                "error": "Database is not accessible.",
                "request_id": req_id
            }), 503

        # 3. Verify Configuration validity
        if app.config.get("CONFIG_VALID") is False:
            return jsonify({
                "status": "not_ready",
                "service": APP_NAME,
                "version": __version__,
                "error": "Configuration is invalid.",
                "request_id": req_id
            }), 503

        return jsonify({
            "status": "ready",
            "service": APP_NAME,
            "version": __version__,
            "request_id": req_id
        }), 200

    from routes.audit_routes import audit_bp
    app.register_blueprint(audit_bp, url_prefix='/api/audits')
    app.register_blueprint(dataset_bp, url_prefix='/api/dataset')
    app.register_blueprint(quality_bp, url_prefix='/api/quality')
    app.register_blueprint(preprocessing_bp, url_prefix='/api/preprocessing')
    app.register_blueprint(fairness_bp, url_prefix='/api/fairness')
    app.register_blueprint(model_bp, url_prefix='/api/model')
    app.register_blueprint(shap_bp, url_prefix='/api/shap')
    app.register_blueprint(lime_bp, url_prefix='/api/lime')
    app.register_blueprint(insights_bp, url_prefix='/api/insights')
    app.register_blueprint(report_bp, url_prefix='/api/report')

    from routes.text_audit_routes import text_audit_bp
    app.register_blueprint(text_audit_bp, url_prefix='/api/text-audit')

    return app

if __name__ == '__main__':
    app = create_app()
    app.run(debug=True, port=5000)
