from flask import Blueprint, jsonify

model_bp = Blueprint('model', __name__)

@model_bp.route('/', methods=['GET'])
def index():
    return jsonify({"message": "Model routes placeholder"})
