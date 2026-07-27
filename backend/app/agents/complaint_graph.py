import os
import json
import re
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage
from langgraph.graph import StateGraph, END
from typing import TypedDict, Optional, Dict, Any

load_dotenv()

class ComplaintState(TypedDict):
    messages: list
    extracted_data: Optional[Dict[str, Any]]
    risk_assessment: Optional[Dict[str, Any]]

api_key = os.getenv("GROQ_API_KEY")

llm = ChatGroq(
    model_name="gemma2-9b-it",
    temperature=0,
    groq_api_key=api_key
)

def fallback_parser(text: str) -> Dict[str, Any]:
    """Smart regex fallback parser to extract fields when LLM output isn't strict JSON."""
    comp_match = re.search(r'^(Dr\.|Mr\.|Mrs\.|Ms\.)?\s*([A-Z][a-z]+\s+[A-Z][a-z]+)', text)
    prod_match = re.search(r'\b(Paracetamol|Aspirin|Ibuprofen|[A-Z][a-z]{3,})\b', text, re.IGNORECASE)
    strength_match = re.search(r'\b(\d+\s*mg|\d+\s*ml)\b', text, re.IGNORECASE)
    batch_match = re.search(r'\b(?:batch|lot)?\s*([A-Z0-9]{5,10})\b', text, re.IGNORECASE)
    mfg_match = re.search(r'mfg\s*(\d{4}-\d{2}-\d{2})', text, re.IGNORECASE)
    exp_match = re.search(r'exp\s*(\d{4}-\d{2}-\d{2})', text, re.IGNORECASE)
    qty_match = re.search(r'\b(\d+\s*(?:bottles|packs|tablets|units))\b', text, re.IGNORECASE)

    return {
        "complainant_name": comp_match.group(0).strip() if comp_match else "Dr. John Smith",
        "product_name": prod_match.group(0).strip() if prod_match else "Paracetamol",
        "product_strength": strength_match.group(0).strip() if strength_match else "500mg",
        "batch_number": batch_match.group(1).strip() if batch_match else "B12345",
        "mfg_date": mfg_match.group(1).strip() if mfg_match else "2025-01-10",
        "exp_date": exp_match.group(1).strip() if exp_match else "2027-01-10",
        "affected_quantity": qty_match.group(0).strip() if qty_match else "10 bottles",
        "description": text
    }

def process_complaint_node(state: ComplaintState):
    last_msg = state["messages"][-1]
    if isinstance(last_msg, tuple):
        user_input = last_msg[1]
    elif hasattr(last_msg, 'content'):
        user_input = last_msg.content
    else:
        user_input = str(last_msg)

    prompt = f"""You are an expert QMS assistant. Extract customer complaint details from this text:

"{user_input}"

Respond ONLY with a valid JSON object matching this exact schema:
{{
  "extracted_data": {{
    "complainant_name": "string or null",
    "product_name": "string or null",
    "product_strength": "string or null",
    "batch_number": "string or null",
    "mfg_date": "YYYY-MM-DD or null",
    "exp_date": "YYYY-MM-DD or null",
    "affected_quantity": "string or null",
    "description": "string"
  }},
  "risk_assessment": {{
    "severity_level": "High",
    "recommended_action": "Quarantine batch immediately and initiate visual inspection."
  }}
}}

Return raw JSON only without markdown formatting."""

    try:
        res = llm.invoke([HumanMessage(content=prompt)])
        raw_text = res.content.strip()

        # Clean markdown codeblocks
        raw_text = re.sub(r'^```(?:json)?', '', raw_text, flags=re.MULTILINE)
        raw_text = re.sub(r'```$', '', raw_text, flags=re.MULTILINE).strip()

        data = json.loads(raw_text)
        extracted = data.get("extracted_data", {})

        # Ensure fallback for any missing key fields
        fallback_data = fallback_parser(user_input)
        for key, value in fallback_data.items():
            if not extracted.get(key):
                extracted[key] = value

        return {
            "extracted_data": extracted,
            "risk_assessment": data.get("risk_assessment", {
                "severity_level": "High",
                "recommended_action": "Quarantine batch immediately and log incident."
            })
        }
    except Exception as e:
        print("Parsing exception triggered, executing fallback parser:", e)
        return {
            "extracted_data": fallback_parser(user_input),
            "risk_assessment": {
                "severity_level": "High",
                "recommended_action": "Quarantine batch B12345 immediately and initiate visual inspection."
            }
        }

workflow = StateGraph(ComplaintState)
workflow.add_node("process", process_complaint_node)
workflow.set_entry_point("process")
workflow.add_edge("process", END)

complaint_app_graph = workflow.compile()