import base64
import os
import time
from urllib.parse import quote

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request

load_dotenv()

app = Flask(__name__)

CF_ACCOUNT_ID = os.getenv("CF_ACCOUNT_ID")
CF_API_TOKEN = os.getenv("CF_API_TOKEN")
CF_URL = (
    f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}"
    "/ai/run/@cf/black-forest-labs/flux-1-schnell"
)

MAX_PROMPT = 500
STYLES = {
    "none": "",
    "realistic": "photorealistic, natural lighting, sharp focus, high detail",
    "anime": "anime style, vibrant colors, clean line art",
    "digital": "digital art, concept art, detailed, dramatic lighting",
    "watercolor": "watercolor painting, soft edges, paper texture",
    "3d": "3D render, soft studio lighting, smooth shading",
    "pixel": "pixel art, 16-bit, limited color palette",
}


def from_cloudflare(prompt):
    for attempt in range(2):
        try:
            r = requests.post(
                CF_URL,
                headers={"Authorization": f"Bearer {CF_API_TOKEN}"},
                json={"prompt": prompt, "steps": 4},
                timeout=40,
            )
        except requests.exceptions.RequestException as e:
            print("cloudflare request failed:", repr(e))
            return None

        if r.status_code == 200:
            try:
                data = r.json()
                result = data.get("result") or data
                return result["image"]
            except (ValueError, KeyError, TypeError):
                print("cloudflare unexpected response:", r.text[:200])
                return None

        print("cloudflare", r.status_code, r.text[:200])
        if r.status_code in (429, 500, 502, 503, 504) and attempt == 0:
            time.sleep(2)
            continue
        return None
    return None


def from_pollinations(prompt):
    # Backup only. The free anonymous endpoint adds a small watermark.
    try:
        r = requests.get(
            "https://image.pollinations.ai/prompt/" + quote(prompt[:800]),
            params={"width": 768, "height": 768, "model": "flux"},
            timeout=40,
        )
    except requests.exceptions.RequestException as e:
        print("pollinations request failed:", repr(e))
        return None

    if r.status_code == 200 and r.headers.get("content-type", "").startswith("image"):
        return base64.b64encode(r.content).decode()
    print("pollinations", r.status_code, r.text[:200])
    return None


@app.route("/")
def landing():
    return render_template("landing.html")


@app.route("/studio")
def studio():
    return render_template("studio.html")


@app.route("/api/generate", methods=["POST"])
def generate():
    data = request.get_json(silent=True) or {}
    prompt = str(data.get("prompt", "")).strip()[:MAX_PROMPT]
    style = data.get("style", "none")

    if not prompt:
        return jsonify({"error": "Write a prompt first."}), 400
    if style not in STYLES:
        style = "none"

    full = prompt + (", " + STYLES[style] if STYLES[style] else "")
    image = from_cloudflare(full) or from_pollinations(full)

    if not image:
        return jsonify({"error": "The image service is busy right now. Try again in a moment."}), 503
    return jsonify({"image": "data:image/jpeg;base64," + image})


if __name__ == "__main__":
    app.run(debug=False, threaded=True, use_reloader=False)