import os, requests, json, sys
from dotenv import load_dotenv
sys.path.insert(0, os.path.abspath('.'))
sys.stdout.reconfigure(encoding='utf-8')
load_dotenv()
key = os.getenv('GROQ_API_KEY')

sys_prompt = '''You are the SolveNest Earth Observation Assistant. Return ONLY valid JSON with this schema:
{
  "answer": "string (1-2 sentences natural language answer without markdown headers or tables)",
  "confidence": {"level": "low|medium|high", "value": 0.88},
  "simpleFindings": [{"label": "string", "description": "string", "findingId": "string"}],
  "actions": [{"type": "show_on_image|compare_dates|show_water|show_changes", "label": "string", "findingId": "string"}],
  "technicalDetails": [{"label": "string", "value": "string|number"}]
}
'''

payload = {
    'model': 'openai/gpt-oss-120b',
    'messages': [
        {'role': 'system', 'content': sys_prompt},
        {'role': 'user', 'content': 'Context: Location: Jaipur, Class: Built-up, NDVI: 0.18, NDWI: -0.15. Question: Show me the water level'}
    ],
    'response_format': {'type': 'json_object'},
    'temperature': 0.1
}

r = requests.post('https://api.groq.com/openai/v1/chat/completions', headers={'Authorization': f'Bearer {key}'}, json=payload, timeout=20)
print('STATUS:', r.status_code)
content = r.json()['choices'][0]['message']['content']
parsed = json.loads(content)
print(json.dumps(parsed, indent=2))
