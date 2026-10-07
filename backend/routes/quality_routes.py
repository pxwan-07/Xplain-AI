from flask import Blueprint, jsonify

quality_bp = Blueprint('quality', __name__)

@quality_bp.route('/', methods=['GET'])
def index():
    return jsonify({"message": "Quality routes placeholder"})
