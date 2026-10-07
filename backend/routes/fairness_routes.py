from flask import Blueprint, jsonify

fairness_bp = Blueprint('fairness', __name__)

@fairness_bp.route('/', methods=['GET'])
def index():
    return jsonify({"message": "Fairness routes placeholder"})
