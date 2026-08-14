import os
import pickle
import datetime
import numpy as np
import pandas as pd
import logging
from typing import Dict, Any, Tuple, Optional
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

logger = logging.getLogger(__name__)

MODEL_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
MODEL_PATH = os.path.join(MODEL_DIR, "best_ml_model.pkl")

# Feature list for our models
FEATURES = [
    "queue_id", "hour_of_day", "day_of_week", "is_weekend", "is_festival",
    "queue_count", "maximum_capacity", "capacity_pct", "processing_rate",
    "rolling_rate", "active_gates", "recent_delay", "tokens_generated_recent"
]

def generate_synthetic_data(num_samples: int = 1000) -> pd.DataFrame:
    """
    Generates synthetic training data for simulation.
    """
    np.random.seed(42)
    
    data = []
    for _ in range(num_samples):
        queue_id = np.random.choice([1, 2, 3])
        hour_of_day = np.random.randint(4, 22) # 4 AM to 10 PM
        day_of_week = np.random.randint(0, 7)
        is_weekend = 1 if day_of_week in [5, 6] else 0
        is_festival = np.random.choice([0, 1], p=[0.85, 0.15])
        
        maximum_capacity = np.random.choice([500, 1000, 1500])
        processing_rate = np.random.uniform(1.5, 4.0)
        
        # crowd count varies with time of day and weekends/festivals
        crowd_multiplier = 1.0
        if hour_of_day in [8, 9, 10, 11, 16, 17, 18, 19]:
            crowd_multiplier += 0.3
        if is_weekend:
            crowd_multiplier += 0.2
        if is_festival:
            crowd_multiplier += 0.4
            
        queue_count = int(np.random.randint(50, int(maximum_capacity * 0.95)) * crowd_multiplier)
        queue_count = min(queue_count, maximum_capacity)
        
        capacity_pct = (queue_count / maximum_capacity) * 100.0
        rolling_rate = processing_rate + np.random.uniform(-0.3, 0.3)
        active_gates = np.random.choice([1, 2, 3])
        recent_delay = np.random.choice([0.0, 10.0, 30.0, 60.0], p=[0.7, 0.15, 0.1, 0.05])
        tokens_generated_recent = np.random.randint(10, 80)
        
        # Target: actual wait time in minutes
        # Formula plus noise
        base_time = queue_count / (processing_rate * active_gates)
        noise = np.random.normal(0, base_time * 0.08) # 8% variance
        actual_wait = base_time + recent_delay + noise
        if is_festival:
            actual_wait += np.random.uniform(15, 45) # extra festival delay
            
        actual_wait = max(5.0, actual_wait)
        
        data.append({
            "queue_id": queue_id,
            "hour_of_day": hour_of_day,
            "day_of_week": day_of_week,
            "is_weekend": is_weekend,
            "is_festival": is_festival,
            "queue_count": queue_count,
            "maximum_capacity": maximum_capacity,
            "capacity_pct": capacity_pct,
            "processing_rate": processing_rate,
            "rolling_rate": rolling_rate,
            "active_gates": active_gates,
            "recent_delay": recent_delay,
            "tokens_generated_recent": tokens_generated_recent,
            "actual_wait": actual_wait
        })
        
    return pd.DataFrame(data)

def train_and_save_best_model() -> Dict[str, Any]:
    """
    Trains Linear Regression, Random Forest, and Gradient Boosting Regressors,
    evaluates them, and saves the best performing model.
    """
    logger.info("Starting ML model training...")
    df = generate_synthetic_data(1200)
    
    X = df[FEATURES]
    y = df["actual_wait"]
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    models = {
        "Linear Regression": LinearRegression(),
        "Random Forest": RandomForestRegressor(n_estimators=100, random_state=42),
        "Gradient Boosting": GradientBoostingRegressor(random_state=42)
    }
    
    metrics = {}
    best_r2 = -float("inf")
    best_model_name = ""
    best_model = None
    
    for name, model in models.items():
        model.fit(X_train, y_train)
        preds = model.predict(X_test)
        
        mae = mean_absolute_error(y_test, preds)
        rmse = np.sqrt(mean_squared_error(y_test, preds))
        r2 = r2_score(y_test, preds)
        
        metrics[name] = {
            "MAE": round(float(mae), 3),
            "RMSE": round(float(rmse), 3),
            "R2": round(float(r2), 3)
        }
        
        if r2 > best_r2:
            best_r2 = r2
            best_model_name = name
            best_model = model
            
    # Save the best model
    os.makedirs(MODEL_DIR, exist_ok=True)
    model_data = {
        "model": best_model,
        "features": FEATURES,
        "metrics": metrics,
        "best_model_name": best_model_name
    }
    
    with open(MODEL_PATH, "wb") as f:
        pickle.dump(model_data, f)
        
    logger.info(f"ML training complete. Best model: {best_model_name} with R2: {best_r2:.3f}")
    return model_data

def get_ml_prediction(
    queue_id: int,
    queue_count: int,
    maximum_capacity: int,
    processing_rate: float,
    rolling_rate: float,
    active_gates: int,
    recent_delay: float,
    tokens_generated_recent: int,
    is_festival: bool = False
) -> Tuple[Optional[float], Dict[str, Any]]:
    """
    Tries to predict waiting time using the trained ML model.
    Falls back to formula-based if model is unavailable or encounters error.
    """
    # Auto-train if model doesn't exist yet
    if not os.path.exists(MODEL_PATH):
        try:
            model_data = train_and_save_best_model()
        except Exception as e:
            logger.error(f"Failed to auto-train ML model: {e}")
            return None, {"status": "error", "message": f"ML model training failed: {e}"}
    else:
        try:
            with open(MODEL_PATH, "rb") as f:
                model_data = pickle.load(f)
        except Exception as e:
            logger.error(f"Failed to load ML model: {e}")
            return None, {"status": "error", "message": f"ML model load failed: {e}"}

    try:
        now = datetime.datetime.now()
        hour_of_day = now.hour
        day_of_week = now.weekday()
        is_weekend = 1 if day_of_week in [5, 6] else 0
        festival_flag = 1 if is_festival else 0
        
        capacity_pct = (queue_count / maximum_capacity) * 100.0 if maximum_capacity > 0 else 0.0
        
        # Prepare inputs dictionary matching standard feature columns
        input_dict = {
            "queue_id": queue_id,
            "hour_of_day": hour_of_day,
            "day_of_week": day_of_week,
            "is_weekend": is_weekend,
            "is_festival": festival_flag,
            "queue_count": queue_count,
            "maximum_capacity": maximum_capacity,
            "capacity_pct": capacity_pct,
            "processing_rate": processing_rate,
            "rolling_rate": rolling_rate,
            "active_gates": active_gates,
            "recent_delay": recent_delay,
            "tokens_generated_recent": tokens_generated_recent
        }
        
        # Convert to DataFrame
        df_input = pd.DataFrame([input_dict])
        
        # Run prediction
        model = model_data["model"]
        prediction = model.predict(df_input[FEATURES])[0]
        
        # Basic sanity bounds
        predicted_val = max(5.0, round(float(prediction), 1))
        
        return predicted_val, {
            "status": "success",
            "model_name": model_data["best_model_name"],
            "metrics": model_data["metrics"][model_data["best_model_name"]],
            "all_metrics": model_data["metrics"],
            "inputs": input_dict
        }
        
    except Exception as e:
        logger.error(f"ML prediction exception: {e}")
        return None, {"status": "error", "message": f"ML prediction error: {e}"}
