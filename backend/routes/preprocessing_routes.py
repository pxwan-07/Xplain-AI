from flask import Blueprint, jsonify

preprocessing_bp = Blueprint('preprocessing', __name__)

@preprocessing_bp.route('/', methods=['GET'])
def index():
    return jsonify({"message": "Preprocessing routes placeholder"})
