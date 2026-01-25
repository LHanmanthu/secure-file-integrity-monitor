import os
from flask import request, jsonify, Blueprint
from app.services.mailer import send_email
from dotenv import load_dotenv

load_dotenv()
API_KEY = os.getenv("API_KEY")
print(f"[Server] Loaded API_KEY from .env: '{API_KEY}'")  # 👈 DEBUG print

campaign_bp = Blueprint('campaign', __name__)

@campaign_bp.route('/api/campaign', methods=['POST'])
def create_campaign():
    client_key = request.headers.get("X-API-KEY")
    print(f"[Request] Received X-API-KEY: '{client_key}'")  # 👈 DEBUG print

    if client_key != API_KEY:
        return jsonify({"status": "unauthorized", "message": "Invalid API Key"}), 401

    data = request.json
    try:
        send_email(data)
        return jsonify({"status": "success", "message": "Email sent"}), 200
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500
