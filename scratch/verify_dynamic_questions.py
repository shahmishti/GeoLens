import requests, json, sys, os
from dotenv import load_dotenv
sys.stdout.reconfigure(encoding='utf-8')
load_dotenv()

BASE_URL = "http://127.0.0.1:5000/api/ai/analyze"

ctx_nashik = {
    "location": "Nashik",
    "coordinates": "19.9975, 73.7898",
    "beforeDate": "2022-05",
    "afterDate": "2025-05",
    "predicted_class_name": "Vegetation",
    "confidence": 0.89,
    "indices": {"ndvi": 0.58, "ndwi": 0.12, "ndbi": -0.18, "bsi": -0.22},
    "changes": {"Vegetation Decline": "-14.2%", "Urban Expansion": "+11.5%"},
    "findings": [
        {"id": "f-veg", "category": "vegetation", "description": "Vegetation decreased in the western sub-district"},
        {"id": "f-built", "category": "built-up", "description": "Built-up area expanded along highway corridor"}
    ]
}

ctx_kochi = {
    "location": "Kochi Lake",
    "coordinates": "9.9312, 76.2673",
    "predicted_class_name": "Water",
    "confidence": 0.95,
    "indices": {"ndvi": -0.32, "ndwi": 0.62, "mndwi": 0.68},
    "changes": {"Water Surface Expansion": "+3.1%"}
}

questions_to_test = [
    "What changed here?",
    "Where did vegetation decrease?",
    "Is there water here?",
    "Show me the water level.",
    "Why did vegetation decrease?",
    "Can you answer in short?",
    "Is this area mostly agricultural?",
    "What is the strongest change?",
    "Explain that in simple language.",
    "Give me the technical details."
]

print("="*70)
print("SIH25170 — GPT-OSS DYNAMIC QUESTION-AWARE CHAT VERIFICATION")
print("="*70)

conv = []
for i, q in enumerate(questions_to_test, 1):
    payload = {
        "analysis_result": {**ctx_nashik, "conversation": conv},
        "question": q
    }
    r = requests.post(BASE_URL, json=payload, timeout=25)
    data = r.json()
    ans = data.get("structured_response", {}).get("answer") or data.get("analysis")
    conf = data.get("structured_response", {}).get("confidence", {})
    
    print(f"\n[Q{i}] User: \"{q}\"")
    print(f"     GPT-OSS Answer: {ans}")
    print(f"     Confidence: {conf.get('level', 'N/A').upper()} ({conf.get('value', 'N/A')})")
    
    # Append to conversation thread for multi-turn awareness
    conv.append({"role": "user", "text": q})
    conv.append({"role": "assistant", "text": ans})

# Test changing location to Kochi
print("\n" + "="*70)
print("LOCATION CHANGE TEST -> Kochi Lake")
print("="*70)
for q in ["Is there water here?", "Show me the water level.", "What is the dominant land cover?"]:
    r = requests.post(BASE_URL, json={"analysis_result": ctx_kochi, "question": q}, timeout=25)
    data = r.json()
    ans = data.get("structured_response", {}).get("answer") or data.get("analysis")
    print(f"\nUser: \"{q}\" (Location: Kochi Lake)")
    print(f"GPT-OSS Answer: {ans}")

# Test Multi-Language (Hindi & Marathi)
print("\n" + "="*70)
print("MULTI-LANGUAGE TEST (Hindi & Marathi)")
print("="*70)
r_hi = requests.post(BASE_URL, json={"analysis_result": {**ctx_nashik, "language": "hi"}, "question": "यहाँ क्या बदला है?"}, timeout=25)
print("Hindi [यहाँ क्या बदला है?]:", r_hi.json().get("structured_response", {}).get("answer"))

r_mr = requests.post(BASE_URL, json={"analysis_result": {**ctx_nashik, "language": "mr"}, "question": "इथे काय बदल झाला आहे?"}, timeout=25)
print("Marathi [इथे काय बदल झाला आहे?]:", r_mr.json().get("structured_response", {}).get("answer"))
