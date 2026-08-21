import requests, json, sys, os
from dotenv import load_dotenv
sys.stdout.reconfigure(encoding='utf-8')
load_dotenv()

BASE_URL = "http://127.0.0.1:5000/api/ai/analyze"

ctx_kochi_water = {
    "location": "Kochi Lake",
    "coordinates": "9.9312, 76.2673",
    "predicted_class_name": "Water",
    "confidence": 0.98,
    "indices": {"ndvi": -0.32, "ndwi": 0.62, "mndwi": 0.68},
    "changes": {"Water Surface Expansion": "+3.1%"},
    "findings": [
        {"id": "f-water", "category": "water", "description": "Persistent open water body covering central basin"}
    ]
}

questions = [
    "How is the vegetation here?",
    "How much water is here?",
    "What is the dominant land cover?",
    "Why?",
    "Can I grow crops?",
    "Can you answer in short?",
    "What is the water level?",
    "Give me the technical details."
]

print("="*80)
print("SIH25170 — GUARDRAILS & INTENT VERIFICATION SUITE")
print("="*80)

conv = []
for i, q in enumerate(questions, 1):
    payload = {
        "analysis_result": {**ctx_kochi_water, "conversation": conv},
        "question": q
    }
    r = requests.post(BASE_URL, json=payload, timeout=25)
    data = r.json()
    sr = data.get("structured_response", {})
    ans = sr.get("answer", "")
    
    # Check for raw artifacts
    has_svg = "svg" in ans.lower() or "<" in ans or ">" in ans
    has_table = "|" in ans
    has_asterisks = "***" in ans
    
    print(f"\n[Q{i}] User: \"{q}\"")
    print(f"     GPT-OSS Answer: {ans}")
    print(f"     Artifact Cleanliness Check: {'CLEAN (No SVG/HTML/Tables)' if not (has_svg or has_table or has_asterisks) else 'FAILED'}")
    
    # Append turn
    conv.append({"role": "user", "text": q})
    conv.append({"role": "assistant", "text": ans})
