import requests, json, sys, os
from dotenv import load_dotenv
sys.stdout.reconfigure(encoding='utf-8')
load_dotenv()

BASE_URL = "http://127.0.0.1:5000/api/ai/analyze"

print("="*80)
print("SIH25170 — FINAL GPT-OSS GROUNDING & SCIENTIFIC ACCURACY AUDIT SUITE")
print("="*80)

# Test 1 & 4: Causality & Grounding on "Why did vegetation decrease?"
ctx_nashik_2022_2025 = {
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

print("\n--- [AUDIT 1] Causality Test: 'Why did vegetation decrease?' ---")
r = requests.post(BASE_URL, json={"analysis_result": ctx_nashik_2022_2025, "question": "Why did vegetation decrease?"}, timeout=25)
ans_causality = r.json().get("structured_response", {}).get("answer")
print("Answer:", ans_causality)

# Test 3: Water-Level Test
print("\n--- [AUDIT 2] Water-Level Limitation Test: 'Show me the water level.' ---")
r = requests.post(BASE_URL, json={"analysis_result": ctx_nashik_2022_2025, "question": "Show me the water level."}, timeout=25)
ans_water_level = r.json().get("structured_response", {}).get("answer")
print("Answer:", ans_water_level)

# Test 6: Date Consistency Test (Change to 2018-2021 with different numbers)
ctx_nashik_2018_2021 = {
    "location": "Nashik",
    "coordinates": "19.9975, 73.7898",
    "beforeDate": "2018-03",
    "afterDate": "2021-03",
    "predicted_class_name": "Vegetation",
    "confidence": 0.91,
    "indices": {"ndvi": 0.65, "ndwi": 0.15, "ndbi": -0.25},
    "changes": {"Agricultural Expansion": "+6.4%", "Vegetation Loss": "-3.1%"},
    "findings": [
        {"id": "f-agri", "category": "agriculture", "description": "Agricultural expansion observed in north sector"}
    ]
}

print("\n--- [AUDIT 3] Date Consistency Test (2018-2021 vs 2022-2025): 'What changed here?' ---")
r = requests.post(BASE_URL, json={"analysis_result": ctx_nashik_2018_2021, "question": "What changed here?"}, timeout=25)
ans_date_change = r.json().get("structured_response", {}).get("answer")
print("Answer (2018-2021):", ans_date_change)

# Test 7: Multi-turn Conversation Test
print("\n--- [AUDIT 4] Multi-turn Conversation Sequence ---")
conv_history = []
turns = [
    "What changed here?",
    "Why?",
    "Can you answer in short?",
    "Give me the technical details."
]
for t in turns:
    r = requests.post(BASE_URL, json={"analysis_result": {**ctx_nashik_2022_2025, "conversation": conv_history}, "question": t}, timeout=25)
    ans = r.json().get("structured_response", {}).get("answer")
    print(f"User: \"{t}\" -> AI: {ans}")
    conv_history.append({"role": "user", "text": t})
    conv_history.append({"role": "assistant", "text": ans})

# Test 9: Missing-Data Test
print("\n--- [AUDIT 5] Missing-Data Test (Omitted NDWI, stats, sensor) ---")
ctx_sparse = {"location": "Sparse Area", "predicted_class_name": "Bare Soil"}
r = requests.post(BASE_URL, json={"analysis_result": ctx_sparse, "question": "What is the water level and NDWI?"}, timeout=25)
ans_sparse = r.json().get("structured_response", {}).get("answer")
print("Answer:", ans_sparse)

# Test 10: No-Change Test
print("\n--- [AUDIT 6] No-Change Test ---")
ctx_no_change = {"location": "Stable Reserve", "predicted_class_name": "Forest", "changes": {}}
r = requests.post(BASE_URL, json={"analysis_result": ctx_no_change, "question": "What changed here?"}, timeout=25)
ans_no_change = r.json().get("structured_response", {}).get("answer")
print("Answer:", ans_no_change)

# Test 11: Conflicting-Evidence Test
print("\n--- [AUDIT 7] Conflicting-Evidence / Uncertainty Test ---")
ctx_uncertain = {
    "location": "Transition Zone",
    "predicted_class_name": "Agriculture",
    "confidence": 0.48,
    "class_probabilities": {"Agriculture": 0.48, "Vegetation": 0.44, "Built-up": 0.08}
}
r = requests.post(BASE_URL, json={"analysis_result": ctx_uncertain, "question": "What is the land cover?"}, timeout=25)
ans_uncertain = r.json().get("structured_response", {}).get("answer")
print("Answer:", ans_uncertain)

# Test 5 & 18: Final Two-Location Matrix (Nashik vs Kochi Lake)
print("\n--- [AUDIT 8] Two-Location Comparison Matrix (Nashik vs Kochi Lake) ---")
ctx_kochi = {
    "location": "Kochi Lake",
    "coordinates": "9.9312, 76.2673",
    "predicted_class_name": "Water",
    "confidence": 0.95,
    "indices": {"ndvi": -0.32, "ndwi": 0.62, "mndwi": 0.68},
    "changes": {"Water Surface Expansion": "+3.1%"}
}

matrix_questions = [
    "What changed here?",
    "Is there water here?",
    "What is the dominant land cover?",
    "Why did it change?",
    "Can you answer in short?"
]

matrix_results = []
for mq in matrix_questions:
    r_n = requests.post(BASE_URL, json={"analysis_result": ctx_nashik_2022_2025, "question": mq}, timeout=25)
    ans_n = r_n.json().get("structured_response", {}).get("answer")
    
    r_k = requests.post(BASE_URL, json={"analysis_result": ctx_kochi, "question": mq}, timeout=25)
    ans_k = r_k.json().get("structured_response", {}).get("answer")
    
    is_diff = (ans_n != ans_k) and len(ans_n) > 5 and len(ans_k) > 5
    matrix_results.append((mq, ans_n, ans_k, "PASS" if is_diff else "FAIL"))

print("\n" + "="*80)
print("FINAL TWO-LOCATION COMPARISON MATRIX")
print("="*80)
for mq, an, ak, status in matrix_results:
    print(f"\nQuestion: {mq}")
    print(f"  Nashik : {an}")
    print(f"  Kochi  : {ak}")
    print(f"  Result : {status}")
