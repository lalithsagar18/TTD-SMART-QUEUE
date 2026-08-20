import os
import json
import joblib
import pandas as pd
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score

# Ensure model directory exists
os.makedirs("backend/app/ml/models", exist_ok=True)

def train_prediction_model():
    data_path = "backend/app/data/synthetic_crowd_data.csv"
    if not os.path.exists(data_path):
        raise FileNotFoundError(f"Synthetic data not found at {data_path}. Run generate_demo_data.py first.")
        
    print("Loading synthetic crowd data...")
    df = pd.read_csv(data_path)
    
    # We want to predict current_crowd based on historical factors and lag (previous_crowd)
    # Features to train on:
    feature_cols = [
        "hour", 
        "day_of_week", 
        "is_weekend", 
        "is_holiday", 
        "previous_crowd", 
        "queue_capacity"
    ]
    
    X = df[feature_cols]
    y = df["current_crowd"]
    
    # Split
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    print("Training HistGradientBoostingRegressor...")
    model = HistGradientBoostingRegressor(
        max_iter=100,
        learning_rate=0.1,
        max_depth=5,
        random_state=42
    )
    
    model.fit(X_train, y_train)
    
    # Predict and evaluate
    y_pred = model.predict(X_test)
    
    mae = mean_absolute_error(y_test, y_pred)
    rmse = root_mean_squared_error(y_test, y_pred)
    r2 = r2_score(y_test, y_pred)
    
    print(f"Model Evaluation Complete:")
    print(f"  MAE: {mae:.2f}")
    print(f"  RMSE: {rmse:.2f}")
    print(f"  R2 Score: {r2:.4f}")
    
    # Save the model
    model_path = "backend/app/ml/models/crowd_prediction_model.joblib"
    joblib.dump(model, model_path)
    print(f"Model saved to {model_path}")
    
    # Save model metadata
    metadata = {
        "model_name": "HistGradientBoostingRegressor",
        "trained_date": datetime.datetime.utcnow().isoformat() + "Z",
        "features": feature_cols,
        "metrics": {
            "mae": float(mae),
            "rmse": float(rmse),
            "r2_score": float(r2)
        },
        "target": "current_crowd"
    }
    
    metadata_path = "backend/app/ml/models/model_metadata.json"
    with open(metadata_path, "w") as f:
        json.dump(metadata, f, indent=2)
    print(f"Model metadata saved to {metadata_path}")

import datetime

if __name__ == "__main__":
    train_prediction_model()
