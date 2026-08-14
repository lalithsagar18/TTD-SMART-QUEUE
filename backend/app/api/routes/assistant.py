import os
import logging
import httpx
from fastapi import APIRouter, HTTPException
from typing import Dict, Any, List
from app.config import settings
from app.database import get_queues, get_locations, get_alerts, save_ai_conversation
from app.schemas.schemas import ChatRequest, ChatResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])

# Clever local responder fallback if Gemini is not configured or fails
def local_fallback_response(message: str, language: str, queues_context: str) -> str:
    msg_lower = message.lower()
    
    # Simple dictionary response mapping based on language
    responses = {
        "English": {
            "queue_info": f"Here is the live queue status:\n{queues_context}\n\nPlease report to your gate only during your assigned reporting time window.",
            "emergency": "There are no critical structural emergencies active. Please follow the instructions of the volunteers on-site.",
            "general": "Welcome to the TTD Live Smart Queue AI Assistant. I can help you with waiting times, queue status, and general pilgrimage information. What would you like to know?"
        },
        "Telugu": {
            "queue_info": f"క్యూ లైన్ల తాజా సమాచారం:\n{queues_context}\n\nదయచేసి మీకు కేటాయించిన సమయానికి మాత్రమే రిపోర్ట్ గేట్ వద్దకు చేరుకోండి.",
            "emergency": "ప్రస్తుతం ఎలాంటి అత్యవసర హెచ్చరికలు లేవు. సురక్షితంగా దరిశనం చేసుకోండి.",
            "general": "తిరుమల తిరుపతి దేవస్థానం లైవ్ స్మార్ట్ క్యూ అసిస్టెంట్ కు స్వాగతం. క్యూ సమయాలు మరియు వివరాలను తెలుసుకోవడానికి నన్ను అడగండి."
        },
        "Hindi": {
            "queue_info": f"कतार की वर्तमान स्थिति इस प्रकार है:\n{queues_context}\n\nकृपया अपने आवंटित समय स्लॉट के दौरान ही रिपोर्टिंग गेट पर पहुंचें।",
            "emergency": "वर्तमान में कोई आपातकालीन अलर्ट सक्रिय नहीं है। सुरक्षित यात्रा की कामना करते हैं।",
            "general": "टीटीडी लाइव स्मार्ट कतार सहायक में आपका स्वागत है। मैं आपकी कतार स्थिति और प्रतीक्षा समय के प्रश्नों में सहायता कर सकता हूँ।"
        },
        "Tamil": {
            "queue_info": f"தற்போதைய வரிசை நிலை விபரம்:\n{queues_context}\n\nஉங்களுக்கு ஒதுக்கப்பட்ட நேரத்திற்கு மட்டுமே அறிக்கை வாயிலுக்கு வரவும்.",
            "emergency": "அவசரகால எச்சரிக்கைகள் ஏதும் இல்லை. பாதுகாப்பான தரிசனம் பெற வாழ்த்துகிறோம்.",
            "general": "டிடிடி லைவ் ஸ்மார்ட் வரிசை உதவி மையத்திற்கு உங்களை வரவேற்கிறோம். வரிசையின் விவரங்களை அறிய என்னை அணுகவும்."
        },
        "Kannada": {
            "queue_info": f"ಕ್ಯೂ ಲೈನ್‌ಗಳ ಇತ್ತೀಚಿನ ಮಾಹಿತಿ:\n{queues_context}\n\nದಯವಿಟ್ಟು ನಿಮಗೆ ನಿಗದಿಪಡಿಸಿದ ಸಮಯಕ್ಕೆ ಮಾತ್ರ ರಿಪೋರ್ಟಿಂಗ್ ಗೇಟ್‌ಗೆ ಭೇಟಿ ನೀಡಿ.",
            "emergency": "ಪ್ರಸ್ತುತ ಯಾವುದೇ ತುರ್ತು ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ. ಸುರಕ್ಷಿತ ದರ್ಶನ ಪಡೆಯಿರಿ.",
            "general": "ಟಿಟಿಡಿ ಲೈವ್ ಸ್ಮಾರ್ಟ್ ಕ್ಯೂ ಅಸಿಸ್ಟೆಂಟ್‌ಗೆ ಸುಸ್ವಾಗತ. ದರ್ಶನ ಮತ್ತು ಕ್ಯೂ ಸಮಯದ ಮಾಹಿತಿ ತಿಳಿಯಲು ನನ್ನನ್ನು ಕೇಳಿ."
        }
    }
    
    lang_res = responses.get(language, responses["English"])
    
    # Check queries
    if any(k in msg_lower for k in ["queue", "wait", "time", "how long", "క్యూ", "సమయం", "ఎంత", "समय", "कतार", "நேரம்", "வரிசை", "ಕಾಲ"]):
        return lang_res["queue_info"]
    elif any(k in msg_lower for k in ["emergency", "danger", "alert", "అపాయం", "ప్రమాదం", "आपात", "அபாயம்", "ತುರ್ತು"]):
        return lang_res["emergency"]
    return lang_res["general"]

@router.post("/chat", response_model=ChatResponse)
async def chat_with_assistant(payload: ChatRequest):
    # 1. Fetch live queue context
    queues = get_queues()
    locations = get_locations()
    alerts = get_alerts()
    
    loc_map = {l["id"]: l["name"] for l in locations}
    
    # Format queue context
    queues_desc = []
    for q in queues:
        loc_name = loc_map.get(q.get("location_id"), "Main Complex")
        current_count = q.get("current_count", 0)
        capacity = q.get("capacity", 500)
        rate = q.get("processing_rate_per_minute", 2.0)
        status = q.get("status", "OPEN")
        
        wait_time = int(current_count / rate) if rate > 0 else 0
        queues_desc.append(
            f"- {q['name']} ({status}) at {loc_name}: "
            f"Occupancy {current_count}/{capacity} devotees. Est. Wait Time: {wait_time} minutes."
        )
    
    queues_context = "\n".join(queues_desc)
    
    # Active alerts description
    active_alerts = [a for a in alerts if not a.get("resolved", False)]
    alerts_desc = []
    for a in active_alerts:
        alerts_desc.append(f"[{a.get('severity')}] {a.get('type')}: {a.get('message')}")
    alerts_context = "\n".join(alerts_desc) if alerts_desc else "No active alerts."
    
    system_prompt = (
        "You are an AI Queue Management Assistant for the Tirumala Tirupati Devasthanams (TTD) Digital Command Center.\n"
        "Here is the verified, live real-time status of the temple queue compartments:\n"
        f"{queues_context}\n\n"
        "Here are the active safety and crowd alerts:\n"
        f"{alerts_context}\n\n"
        f"Answer the pilgrim's question. The pilgrim has selected their preferred language as: {payload.language}.\n"
        "CRITICAL INSTRUCTIONS:\n"
        "1. You must respond in the pilgrim's preferred language (e.g. English, Telugu, Hindi, Tamil, Kannada).\n"
        "2. UNDER NO CIRCUMSTANCES should you invent or hallucinate waiting times, crowd counts, or location facts. Only use the data provided above.\n"
        "3. If the user asks about something you don't know, state that clearly and politely and advise them to ask temple staff on duty."
    )
    
    ai_response = ""
    used_gemini = False
    
    # 2. Try calling Google Gemini API if key is valid
    if settings.GEMINI_API_KEY and "placeholder" not in settings.GEMINI_API_KEY:
        try:
            # We call the Gemini API endpoint directly using standard httpx
            # Using v1beta or v1 model APIs: e.g., gemini-1.5-flash
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
            headers = {"Content-Type": "application/json"}
            body = {
                "contents": [
                    {
                        "parts": [
                            {"text": system_prompt},
                            {"text": f"Pilgrim message: {payload.message}"}
                        ]
                    }
                ],
                "generationConfig": {
                    "temperature": 0.2,
                    "maxOutputTokens": 400
                }
            }
            
            async with httpx.AsyncClient() as client:
                res = await client.post(url, headers=headers, json=body, timeout=12.0)
                if res.status_code == 200:
                    json_res = res.json()
                    candidates = json_res.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        if parts:
                            ai_response = parts[0].get("text", "").strip()
                            used_gemini = True
                            logger.info("Gemini API answered assistant chat successfully.")
                else:
                    logger.warning(f"Gemini API returned status code {res.status_code}: {res.text}. Falling back.")
        except Exception as e:
            logger.error(f"Gemini API chat failed: {e}. Using local fallback responses.")
            
    # 3. Fallback if Gemini failed or is not configured
    if not used_gemini:
        ai_response = local_fallback_response(payload.message, payload.language, queues_context)
        
    # Save conversation to database
    save_ai_conversation({
        "user_id": payload.user_id,
        "language": payload.language,
        "message": payload.message,
        "response": ai_response,
        "metadata": {"fallback": not used_gemini}
    })
    
    # Suggested quick reply options based on message context
    suggested = ["Check wait times", "Active alerts", "Reporting guidelines"]
    if payload.language == "Telugu":
        suggested = ["క్యూ వేచి ఉండే సమయం", "హెచ్చరికలు", "రిపోర్టింగ్ నిబంధనలు"]
    elif payload.language == "Hindi":
        suggested = ["प्रतीक्षा समय जांचें", "सक्रिय अलर्ट", "रिपोर्टिंग दिशा-निर्देश"]
        
    return {
        "response": ai_response,
        "language": payload.language,
        "suggested_actions": suggested
    }
