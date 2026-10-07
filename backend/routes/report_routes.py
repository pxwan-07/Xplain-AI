from flask import Blueprint, jsonify

report_bp = Blueprint('report', __name__)

@report_bp.route('/', methods=['GET'])
def index():
    return jsonify({"message": "Report routes placeholder"})
