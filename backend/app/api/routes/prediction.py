from fastapi import APIRouter, HTTPException, Query
from typing import List, Dict, Any, Optional
import pandas as pd
import os
from app.ml.predictor import ModelLoader, predict_horizon
from app.database import get_current_crowd, get_locations, save_prediction, get_predictions
from app.schemas.schemas import CrowdPredictionRequest, CrowdPredictionResponse

router = APIRouter(prefix="/ml", tags=["ML Predictor"])

@router.get("/status")
def get_ml_status():
    ModelLoader.load_model()
    return {
        "status": "ready",
        "model_loaded": ModelLoader.model is not None,
        "metadata": ModelLoader.metadata
    }

@router.post("/predict", response_model=CrowdPredictionResponse)
def run_prediction(payload: CrowdPredictionRequest):
    # Find location
    locations = get_locations()
    loc = None
    for l in locations:
        if l["id"] == payload.location_id:
            loc = l
            break
            
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
        
    # Get current crowd for this location
    current_count = 500  # Default fallback
    crowd_history = get_current_crowd()
    for c in crowd_history:
        if c["location_id"] == payload.location_id:
            current_count = c["crowd_count"]
            break
            
    # Perform prediction
    res = predict_horizon(
        location_id=payload.location_id,
        horizon=payload.horizon,
        current_crowd=current_count,
        capacity=loc["capacity"]
    )
    
    # Save the prediction to database
    save_prediction({
        "location_id": payload.location_id,
        "horizon": payload.horizon,
        "predicted_count": res["predicted_count"],
        "confidence": res["confidence"]
    })
    
    return res

@router.get("/history")
def get_ml_history(location_id: Optional[str] = None):
    # Get synthetic crowd data for charts
    csv_path = "backend/app/data/synthetic_crowd_data.csv"
    if not os.path.exists(csv_path):
        return []
    try:
        df = pd.read_csv(csv_path)
        if location_id:
            df = df[df["location_id"] == location_id]
        # Return last 48 hours of records
        sample = df.tail(48).to_dict(orient="records")
        return sample
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading historical data: {e}")

@router.get("/predictions")
def list_predictions():
    return get_predictions()

from typing import Optional
