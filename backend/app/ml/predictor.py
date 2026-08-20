import os
import json
import joblib
import datetime
import logging
from typing import Dict, Any, List, Optional

logger = logging.getLogger(__name__)

# Model loading logic
MODEL_PATH = "backend/app/ml/models/crowd_prediction_model.joblib"
METADATA_PATH = "backend/app/ml/models/model_metadata.json"

class ModelLoader:
    model = None
    metadata = {}
    
    @classmethod
    def load_model(cls):
        if cls.model is not None:
            return
            
        if os.path.exists(MODEL_PATH):
            try:
                cls.model = joblib.load(MODEL_PATH)
                logger.info("ML Predictor model loaded successfully.")
            except Exception as e:
                logger.error(f"Error loading ML model from {MODEL_PATH}: {e}")
                
        if os.path.exists(METADATA_PATH):
            try:
                with open(METADATA_PATH, "r") as f:
                    cls.metadata = json.load(f)
                logger.info("ML Predictor metadata loaded successfully.")
            except Exception as e:
                logger.error(f"Error loading ML model metadata from {METADATA_PATH}: {e}")

# Helper helper functions

def predict_crowd(
    hour: int, 
    day_of_week: int, 
    is_weekend: int, 
    is_holiday: int, 
    previous_crowd: int, 
    queue_capacity: int
) -> int:
    """
    Predicts crowd count using the trained HistGradientBoostingRegressor.
    """
    ModelLoader.load_model()
    
    if ModelLoader.model is None:
        # Fallback heuristic if model is not loaded
        base = queue_capacity * 0.4
        factor = 1.3 if is_weekend or is_holiday else 1.0
        return int(base * factor + (previous_crowd * 0.1))
        
    try:
        import pandas as pd
        input_data = pd.DataFrame([{
            "hour": hour,
            "day_of_week": day_of_week,
            "is_weekend": is_weekend,
            "is_holiday": is_holiday,
            "previous_crowd": previous_crowd,
            "queue_capacity": queue_capacity
        }])
        prediction = ModelLoader.model.predict(input_data)[0]
        return int(max(0, prediction))
    except Exception as e:
        logger.error(f"Error running model prediction: {e}")
        return int(previous_crowd * 1.05)

def predict_horizon(location_id: str, horizon: str, current_crowd: int, capacity: int) -> Dict[str, Any]:
    """
    Predicts crowd counts and metrics for a future horizon (1h, 3h, 6h, 12h).
    """
    now = datetime.datetime.utcnow()
    
    # Calculate offset hours
    hours_to_add = 1
    if horizon == "3h":
        hours_to_add = 3
    elif horizon == "6h":
        hours_to_add = 6
    elif horizon == "12h":
        hours_to_add = 12
        
    future_time = now + datetime.timedelta(hours=hours_to_add)
    future_hour = future_time.hour
    future_dow = future_time.weekday()
    future_weekend = 1 if future_dow >= 5 else 0
    
    # Simulate a holiday look up
    future_holiday = 0
    if future_time.month == 10 and future_time.day in (2, 3, 4): # Brahmotsavam
        future_holiday = 1
        
    predicted_count = predict_crowd(
        hour=future_hour,
        day_of_week=future_dow,
        is_weekend=future_weekend,
        is_holiday=future_holiday,
        previous_crowd=current_crowd,
        queue_capacity=capacity
    )
    
    occupancy_percent = round((predicted_count / capacity) * 100.0, 1) if capacity > 0 else 0.0
    risk_level = calculate_risk(occupancy_percent)
    confidence = calculate_confidence(predicted_count, capacity)
    recommended_action = calculate_recommended_action(risk_level, location_id)
    
    # Wait time simulation
    base_wait = occupancy_percent * 1.8
    if occupancy_percent > 80:
        base_wait += (occupancy_percent - 80) ** 1.8
    wait_time = max(5, int(base_wait))
    
    return {
        "horizon": horizon,
        "predicted_count": predicted_count,
        "occupancy_percent": occupancy_percent,
        "risk_level": risk_level,
        "confidence": confidence,
        "recommended_action": recommended_action,
        "estimated_wait_minutes": wait_time,
        "peak_time": future_time.strftime("%I:00 %p"),
        "peak_window": f"{(future_time - datetime.timedelta(hours=1)).strftime('%I:%M %p')} - {(future_time + datetime.timedelta(hours=1)).strftime('%I:%M %p')}"
    }

def calculate_risk(occupancy_percent: float) -> str:
    if occupancy_percent < 50:
        return "LOW"
    elif occupancy_percent < 70:
        return "MEDIUM"
    elif occupancy_percent < 90:
        return "HIGH"
    else:
        return "CRITICAL"

def calculate_confidence(predicted_count: int, capacity: int) -> float:
    # A mock confidence score based on proximity of crowd to extreme limits
    pct = (predicted_count / capacity) * 100.0 if capacity > 0 else 0
    if pct > 95 or pct < 5:
        return 0.88 # harder to predict extreme queues
    return round(0.92 + (0.06 * (1.0 - abs(50.0 - pct) / 50.0)), 2)

def calculate_recommended_action(risk_level: str, location_name: str) -> str:
    if risk_level == "LOW":
        return f"Normal operations at {location_name}. Keep all gates open."
    elif risk_level == "MEDIUM":
        return f"Monitor queue entrance at {location_name}. Prepare backup scanning gates."
    elif risk_level == "HIGH":
        return f"Divert incoming pilgrims from {location_name} to alternate locations. Increase staff."
    else: # CRITICAL
        return f"🚨 EMERGENCY: Halt gate admissions for {location_name} immediately! Dispatch crowd control."
