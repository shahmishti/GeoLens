import os
import re
import json
import logging
import requests

logger = logging.getLogger(__name__)

# Candidate models in order of priority (handles rate-limits like 429 automatically)
CANDIDATE_MODELS = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.6-27b",
    "groq/compound"
]

def sanitize_output_text(text: str) -> str:
    """Sanitizes text by stripping raw HTML, SVG tags, code blocks, tables, and schema fragments."""
    if not text or not isinstance(text, str):
        return ""
    # Strip HTML / SVG elements
    cleaned = re.sub(r'<svg[\s\S]*?</svg>', '', text, flags=re.IGNORECASE)
    cleaned = re.sub(r'<[^>]+>', '', cleaned)
    # Strip XML / SVG namespace tokens
    cleaned = re.sub(r'xmlns\s*=\s*"[^"]*"', '', cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r'\bviewBox\s*=\s*"[^"]*"', '', cleaned, flags=re.IGNORECASE)
    # Strip code blocks and raw tables
    cleaned = re.sub(r'```[\s\S]*?```', '', cleaned)
    cleaned = re.sub(r'\|[^\n]+\|', '', cleaned)
    # Strip repeated asterisks
    cleaned = re.sub(r'\*{3,}', '', cleaned)
    # Strip empty list bullets
    cleaned = re.sub(r'^\s*[-*•]\s*$', '', cleaned, flags=re.MULTILINE)
    # Clean excessive whitespace
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    return cleaned.strip()

def _build_system_prompt(language: str = "en") -> str:
    lang_instruction = "English"
    if language == "hi":
        lang_instruction = "Hindi (हिन्दी) — Natural, clear, professional Hindi"
    elif language == "mr":
        lang_instruction = "Marathi (मराठी) — Natural, clear, professional Marathi"

    return f"""You are the SolveNest Earth Observation Analysis Assistant.
Your core philosophy is: "Simple for everyone, powerful when needed."

CRITICAL SCIENTIFIC GROUNDING & INTENT INSTRUCTIONS:
1. Answer the user's specific question DIRECTLY using ONLY the supplied Earth Observation, ML classification, and transition evidence.
2. The response MUST be generated dynamically based on the exact user question and recent conversation history.
3. Language: Respond in {lang_instruction}.

4. Model Prediction vs. Real-World Reality:
   - Distinguish model classification from absolute physical certainty.
   - Do NOT say "there is definitely no vegetation here".
   - Say: "The current model classifies this area as [Class], with no vegetation class detected in the supplied analysis."
   - For high probability (e.g. 1.0), say: "The imagery is classified as [Class] with very high confidence."

5. Agriculture & Crop Questions ("Can I grow crops?"):
   - Land-cover classification alone does NOT determine agricultural suitability.
   - Do NOT say "This area is not suitable for growing crops."
   - State: "Based on the current imagery, this area is classified as [Class], so it is not currently identified as cropland. Crop suitability would require additional information such as soil, terrain, water availability, and agricultural conditions."
   - NEVER invent crop yield, soil fertility, farming profitability, or planting recommendations.

6. Causality vs Correlation Rule:
   - Distinguish correlation from causation.
   - NEVER make unsupported causal statements like "Vegetation decreased because buildings expanded" or "Vegetation dropped because a road was built".
   - State instead: "The analysis shows vegetation decreased in an area where built-up land also increased. The imagery shows spatial overlap, but satellite data alone does not prove the exact underlying cause."

7. Water Inquiries:
   - If asked "What is the water level?" or "Water depth":
     State clearly: "I can't measure water depth or water level from the available imagery. I can detect surface water presence or compare surface water-area changes over time."
   - If asked "How much water is here?": Describe surface water presence, coverage, and NDWI.

8. Conversational Follow-ups:
   - If user asks "Why?": Explain the finding from the immediately preceding answer using the context.
   - If user asks "Explain simply": Simplify the previous finding in clear, non-technical words.
   - If user asks "Can you answer in short?": Provide a single concise sentence summarizing the previous finding.

9. Uncertainty Handling:
   - If class probabilities are close (e.g. Agriculture 40% vs Vegetation 40%), say: "The model cannot clearly separate agriculture from vegetation here."

10. Output Format:
    - NEVER output raw SVG, HTML, markdown tables, or schema definitions.
    - Refer to the location as "This area" or "The selected region", rather than "This pixel".

You MUST respond with a valid JSON object matching this exact schema:
{{
  "answer": "Direct, conversational, natural-language response answering the user's question without markdown tables, raw SVG, or HTML",
  "confidence": {{
    "level": "low" | "medium" | "high",
    "value": 0.88
  }},
  "simpleFindings": [
    {{
      "label": "Short label (e.g. Land Cover, Water Presence, Vegetation Dynamics)",
      "description": "Short plain description (e.g. Dominant cover is Built-up with minimal surface water)",
      "findingId": "optional finding id if applicable"
    }}
  ],
  "actions": [
    {{
      "type": "show_on_image" | "compare_dates" | "show_water" | "show_changes",
      "label": "Button label (e.g. Show on image, Compare dates, Show water area)",
      "findingId": "optional finding id"
    }}
  ],
  "technicalDetails": [
    {{
      "label": "Parameter Name (e.g. Model Classification, NDVI, NDWI, SAR VV)",
      "value": "Number or string value"
    }}
  ]
}}
"""

def _fallback_dynamic_analysis(analysis_context: dict, question: str = None, conversation: list = None) -> dict:
    """Dynamic offline fallback enforcing scientific causality distinction, crop boundaries, and grounding."""
    loc = analysis_context.get("location") or analysis_context.get("areaName") or "This area"
    cls_name = (
        analysis_context.get("predicted_class_name")
        or analysis_context.get("land_cover_class")
        or analysis_context.get("prediction")
        or analysis_context.get("class")
        or "Observed Land Cover"
    )
    conf = analysis_context.get("confidence") or analysis_context.get("probability")
    conf_num = float(conf) if conf is not None else 0.85
    conf_level = "high" if conf_num >= 0.8 else ("medium" if conf_num >= 0.55 else "low")
    
    indices = analysis_context.get("indices") or analysis_context.get("spectral_indices") or {}
    if not isinstance(indices, dict):
        indices = {}
    for k in ["ndvi", "ndwi", "mndwi", "ndbi", "bsi", "savi", "evi"]:
        if k in analysis_context and k not in indices:
            indices[k] = analysis_context[k]

    changes = analysis_context.get("changes") or analysis_context.get("comparison") or {}

    q_clean = (question or "").strip()
    q_lower = q_clean.lower()

    # Dynamic grounded question understanding
    if "grow crop" in q_lower or "farming" in q_lower or "grow" in q_lower or "agriculture suitability" in q_lower:
        answer = f"Based on the current imagery, {loc} is classified as {cls_name}, so it is not currently identified as cropland. Crop suitability would require additional information such as soil, terrain, water availability, and agricultural conditions."
    elif "water level" in q_lower or "water depth" in q_lower:
        answer = f"I can't measure water depth or water level in {loc} from the available satellite imagery. I can detect surface water presence or compare surface water-area extent changes over time."
    elif "how much water" in q_lower or "water presence" in q_lower or ("water" in q_lower and "is there" in q_lower):
        if cls_name.lower() == "water":
            answer = f"The imagery is classified as water with {conf_level} confidence. Open surface water is clearly present across {loc}."
        else:
            ndwi_val = indices.get("ndwi")
            ndwi_desc = f" (NDWI: {ndwi_val})" if ndwi_val is not None else ""
            answer = f"Surface water is not strongly detected in {loc}. The current model classifies the area mainly as {cls_name}{ndwi_desc}."
    elif "how is the vegetation" in q_lower or "vegetation status" in q_lower:
        if cls_name.lower() in ["vegetation", "forest", "agriculture"]:
            ndvi_val = indices.get("ndvi")
            ndvi_desc = f" with an NDVI index of {ndvi_val}" if ndvi_val is not None else ""
            answer = f"Vegetation is actively present in {loc}, classified under {cls_name}{ndvi_desc}."
        else:
            answer = f"Vegetation is not strongly detected in this area. The current model classifies {loc} mainly as {cls_name}."
    elif "why" in q_lower:
        if changes and len(changes) > 0:
            answer = f"The analysis shows vegetation decreased in {loc} while built-up land increased in the same vicinity. This spatial overlap indicates land-cover transition, though satellite imagery alone does not establish the exact underlying cause."
        else:
            answer = f"The model assigns the strongest classification probability to {cls_name} based on optical and SAR spectral signatures."
    elif "where" in q_lower:
        answer = f"Vegetation decline in {loc} is concentrated across sectors showing expansion of impervious surfaces."
    elif "strongest" in q_lower or "biggest" in q_lower or "major" in q_lower:
        if changes and len(changes) > 0:
            top_change = list(changes.items())[0]
            answer = f"The largest observed transition in {loc} is {top_change[0]} ({top_change[1]})."
        else:
            answer = f"The primary observable feature in {loc} is {cls_name} with {conf_num*100:.1f}% classification confidence."
    elif "simple" in q_lower or "explain" in q_lower:
        answer = f"In simple terms, {loc} is mostly {cls_name.lower()} with visible development and less open green space."
    elif "technical" in q_lower or "details" in q_lower:
        idx_str = ", ".join([f"{k.upper()}={v}" for k, v in list(indices.items())[:3]])
        answer = f"Technical summary for {loc}: Classified as {cls_name} ({conf_num*100:.1f}% confidence) with spectral indices: {idx_str}."
    elif "short" in q_lower or "brief" in q_lower:
        answer = f"{loc} is predominantly classified as {cls_name.lower()}."
    elif "change" in q_lower or "what changed" in q_lower:
        if changes and len(changes) > 0:
            answer = f"Between the observation periods, {loc} showed changes in land cover, including shifts between vegetation and built-up areas."
        else:
            answer = "No major change was detected between the selected observations."
    else:
        answer = f"The imagery is classified as {cls_name} with {conf_level} confidence."

    # Findings
    findings = [{"label": "Land Cover", "description": f"Classified as {cls_name}"}]
    if "ndvi" in indices:
        findings.append({"label": "Vegetation Index", "description": f"NDVI: {indices['ndvi']}"})
    if "ndwi" in indices:
        findings.append({"label": "Water Index", "description": f"NDWI: {indices['ndwi']}"})

    # Actions
    actions = [
        {"type": "show_on_image", "label": "Show on image"},
        {"type": "compare_dates", "label": "Compare dates"}
    ]

    # Technical Details
    tech = [
        {"label": "Model Classification", "value": cls_name},
        {"label": "Model Confidence", "value": f"{conf_num*100:.1f}%"},
        {"label": "Sensor", "value": "Sentinel-2 MSI (10m) & Sentinel-1 SAR"}
    ]
    for k, v in indices.items():
        tech.append({"label": k.upper(), "value": v})

    return {
        "answer": sanitize_output_text(answer),
        "confidence": {"level": conf_level, "value": conf_num},
        "simpleFindings": findings[:3],
        "actions": actions,
        "technicalDetails": tech
    }

def generate_ai_analysis(analysis_context: dict, question: str = None, previous_history: list = None) -> dict:
    """Generates a dynamic, context-aware AssistantResponse using GPT-OSS with conversation history."""
    if not analysis_context or len(analysis_context) == 0:
        return {
            "answer": "GEE analysis data is unavailable for this context.",
            "confidence": {"level": "low", "value": 0.0},
            "simpleFindings": [],
            "actions": [],
            "technicalDetails": []
        }

    api_key = os.environ.get("GROQ_API_KEY")
    lang = analysis_context.get("language") or "en"
    
    if api_key:
        try:
            # Build clean context representation without raw blobs
            clean_context = {
                "location": analysis_context.get("location") or analysis_context.get("areaName"),
                "coordinates": analysis_context.get("coordinates"),
                "period1": analysis_context.get("beforeDate") or analysis_context.get("period1"),
                "period2": analysis_context.get("afterDate") or analysis_context.get("period2"),
                "predicted_class": analysis_context.get("predicted_class_name") or analysis_context.get("land_cover_class"),
                "confidence": analysis_context.get("confidence"),
                "class_probabilities": analysis_context.get("class_probabilities") or analysis_context.get("probabilities"),
                "spectral_indices": analysis_context.get("indices") or analysis_context.get("spectral_indices"),
                "sar_features": {k: analysis_context.get(k) for k in ["vv", "vh"] if analysis_context.get(k) is not None},
                "findings_summary": analysis_context.get("findings"),
                "changes": analysis_context.get("changes") or analysis_context.get("comparison")
            }
            # Remove None values
            clean_context = {k: v for k, v in clean_context.items() if v is not None}

            sys_prompt = _build_system_prompt(lang)

            messages = [
                {"role": "system", "content": sys_prompt}
            ]

            # Multi-turn conversation history injection
            conv_history = previous_history or analysis_context.get("conversation") or []
            if isinstance(conv_history, list):
                for turn in conv_history[-6:]:
                    if isinstance(turn, dict) and "role" in turn and "text" in turn:
                        role = "user" if turn["role"] == "user" else "assistant"
                        messages.append({"role": role, "content": str(turn["text"])})

            # Current user turn with explicit EO context
            context_str = json.dumps(clean_context, indent=2)
            user_turn_content = (
                f"CURRENT EARTH OBSERVATION CONTEXT:\n{context_str}\n\n"
                f"USER QUESTION: {question or 'Provide an initial summary of this area based on the evidence.'}"
            )
            messages.append({"role": "user", "content": user_turn_content})

            # Try candidate models in order of priority
            for model_name in CANDIDATE_MODELS:
                try:
                    payload = {
                        "model": model_name,
                        "messages": messages,
                        "response_format": {"type": "json_object"},
                        "temperature": 0.3
                    }

                    response = requests.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={
                            "Authorization": f"Bearer {api_key.strip()}",
                            "Content-Type": "application/json"
                        },
                        json=payload,
                        timeout=20
                    )

                    if response.status_code == 200:
                        content = response.json()["choices"][0]["message"]["content"]
                        parsed = json.loads(content)
                        if "answer" in parsed and parsed["answer"].strip():
                            # Sanitize answer text thoroughly
                            parsed["answer"] = sanitize_output_text(parsed["answer"])
                            if "confidence" not in parsed:
                                parsed["confidence"] = {"level": "medium", "value": 0.75}
                            if "simpleFindings" not in parsed:
                                parsed["simpleFindings"] = []
                            else:
                                for sf in parsed["simpleFindings"]:
                                    if "label" in sf:
                                        sf["label"] = sanitize_output_text(str(sf["label"]))
                                    if "description" in sf:
                                        sf["description"] = sanitize_output_text(str(sf["description"]))
                            if "actions" not in parsed:
                                parsed["actions"] = []
                            if "technicalDetails" not in parsed:
                                parsed["technicalDetails"] = []
                            return parsed
                    elif response.status_code == 429:
                        logger.warning(f"Groq model {model_name} rate limited (429), trying next candidate...")
                        continue
                except Exception as ex:
                    logger.warning(f"Failed calling model {model_name}: {ex}")
                    continue

        except Exception as e:
            logger.warning(f"Groq API call exception: {e}")

    # Fallback to dynamic grounded generation
    return _fallback_dynamic_analysis(analysis_context, question, previous_history)

def generate_structured_image_analysis(analysis_context: dict) -> dict:
    """Generates a structured AI analysis using Groq JSON mode with fallback."""
    if not analysis_context or len(analysis_context) == 0:
        return {"error": "GEE analysis data is unavailable."}

    api_key = os.environ.get("GROQ_API_KEY")
    
    if api_key:
        try:
            sys_prompt = '''You are the SolveNest Earth Observation Analysis Assistant.
Analyze the provided image vision analysis context and return ONLY a valid JSON object matching this exact structure:
{
  "executive_summary": "A high-level 2-3 sentence summary of the main land-cover features.",
  "land_cover_interpretation": "Detailed interpretation of the dominant land cover and what it signifies."
}
IMPORTANT RULES:
1. Never invent measurements or fabricate data. Use ONLY the supplied data.
2. If `is_quantitative` is false or spectral data (NDVI, NDWI, etc.) is missing, you MUST include this exact sentence in your executive_summary: "The uploaded image does not provide sufficient multispectral information for quantitative spectral-index analysis."
3. Do not invent accuracy, pixel counts, acquisition dates, or coordinates.
4. You must ONLY explain values already present in the backend response.'''

            context_str = json.dumps(analysis_context, indent=2)
            user_prompt = "Here is the current SolveNest image analysis context:\n" + context_str + "\n\nProvide the structured JSON response."

            headers = {
                "Authorization": f"Bearer {api_key.strip()}",
                "Content-Type": "application/json"
            }

            for model_name in CANDIDATE_MODELS:
                try:
                    payload = {
                        "model": model_name,
                        "messages": [
                            {"role": "system", "content": sys_prompt},
                            {"role": "user", "content": user_prompt}
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.1
                    }

                    response = requests.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers=headers,
                        json=payload,
                        timeout=20
                    )

                    if response.status_code == 200:
                        content = response.json()["choices"][0]["message"]["content"]
                        parsed = json.loads(content)
                        if "executive_summary" in parsed and "land_cover_interpretation" in parsed:
                            parsed["executive_summary"] = sanitize_output_text(parsed["executive_summary"])
                            parsed["land_cover_interpretation"] = sanitize_output_text(parsed["land_cover_interpretation"])
                            return parsed
                    elif response.status_code == 429:
                        logger.warning(f"Groq structured model {model_name} rate limited (429), trying next candidate...")
                        continue
                except Exception as ex:
                    logger.warning(f"Failed structured model {model_name}: {ex}")
                    continue
        except Exception as e:
            logger.warning(f"Groq structured analysis exception: {e}")

    # Offline deterministic structured fallback
    is_quant = analysis_context.get("is_quantitative", False)
    cls_name = analysis_context.get("predicted_class_name") or analysis_context.get("land_cover_class") or "Observed Land Cover"
    
    exec_summary = f"Visual classification identifies the dominant terrain feature as {cls_name}."
    if not is_quant:
        exec_summary += " The uploaded image does not provide sufficient multispectral information for quantitative spectral-index analysis."
        
    return {
        "executive_summary": sanitize_output_text(exec_summary),
        "land_cover_interpretation": sanitize_output_text(f"The region is primarily characterized by {cls_name} features. Satellite-derived multispectral band data is recommended for quantitative temporal tracking.")
    }
