from flask import Flask, jsonify
from flask_cors import CORS
from routes.dataset_routes import dataset_bp
from routes.quality_routes import quality_bp
from routes.preprocessing_routes import preprocessing_bp
from routes.fairness_routes import fairness_bp
from routes.model_routes import model_bp
from routes.shap_routes import shap_bp
from routes.lime_routes import lime_bp
from routes.insights_routes import insights_bp
from routes.report_routes import report_bp

def create_app():
    app = Flask(__name__)
    CORS(app)

    import os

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
        return jsonify({
            "status": "ok",
            "service": "Explain AI API"
        })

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

    return app

if __name__ == '__main__':
    app = create_app()
    app.run(debug=True, port=5000)
