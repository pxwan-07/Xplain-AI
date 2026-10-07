from flask import Blueprint, jsonify

explainability_bp = Blueprint('explainability', __name__)

@explainability_bp.route('/', methods=['GET'])
def index():
    return jsonify({"message": "Explainability routes placeholder"})
