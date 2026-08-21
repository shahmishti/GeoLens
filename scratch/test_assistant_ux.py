import sys, os
sys.path.insert(0, os.path.abspath('.'))
sys.stdout.reconfigure(encoding='utf-8')
from dotenv import load_dotenv
load_dotenv()
from gpt_oss_layer.ai_service import generate_ai_analysis

ctx_jaipur = {
    'location': 'Jaipur',
    'predicted_class_name': 'Built-up',
    'confidence': 0.88,
    'indices': {'ndvi': 0.18, 'ndwi': -0.15, 'ndbi': 0.22},
    'changes': {'Urban Expansion': '+8.2%', 'Vegetation Loss': '-5.8%'}
}

ctx_water = {
    'location': 'Kochi Lake',
    'predicted_class_name': 'Water',
    'confidence': 0.94,
    'indices': {'ndvi': -0.25, 'ndwi': 0.45, 'mndwi': 0.52}
}

prompts = [
    ('Show me the water level', ctx_jaipur),
    ('Is there water here?', ctx_jaipur),
    ('What changed here?', ctx_jaipur),
    ('Where did vegetation decrease?', ctx_jaipur),
    ('Can you answer in short?', ctx_jaipur),
    ('What is the dominant land cover?', ctx_jaipur),
    ('Show me the water area', ctx_water),
    ('Is there a commercial airport or gold mine visible?', ctx_jaipur)
]

for p, ctx in prompts:
    res = generate_ai_analysis(ctx, p)
    print(f'=== PROMPT: "{p}" (Location: {ctx["location"]}) ===')
    print(res)
    print()
