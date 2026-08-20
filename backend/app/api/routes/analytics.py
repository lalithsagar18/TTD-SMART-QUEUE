from fastapi import APIRouter
from typing import Dict, Any, List
import random
import datetime

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("")
def get_analytics(days: int = 7):
    # Calculate synthetic analytics metrics for pilgrim flows
    now = datetime.datetime.now()
    
    # 1. Weekly chart data
    chart_data = []
    for d in range(days):
        date_str = (now - datetime.timedelta(days=d)).strftime("%Y-%m-%d")
        # Ensure weekend spikes
        dow = (now - datetime.timedelta(days=d)).weekday()
        base_pilgrims = 45000 if dow >= 5 else 28000
        pilgrims_count = int(base_pilgrims + random.randint(-4000, 4000))
        waiting_time = int(75 + (pilgrims_count / 1000) * 1.5 + random.randint(-10, 10))
        utilization = round(65.0 + (pilgrims_count / 50000.0) * 20.0, 1)
        
        chart_data.append({
            "date": date_str,
            "pilgrims": pilgrims_count,
            "avg_wait_minutes": waiting_time,
            "queue_utilization": min(utilization, 98.5)
        })
    # Reverse to chronological order
    chart_data = list(reversed(chart_data))
    
    # 2. Hourly forecast chart data
    hourly_forecast = []
    for h in range(24):
        time_str = f"{h:02d}:00"
        # Morning and evening peaks
        if 6 <= h <= 11:
            multiplier = 1.6
        elif 16 <= h <= 21:
            multiplier = 1.8
        else:
            multiplier = 0.4
        predicted = int(2500 * multiplier + random.randint(-300, 300))
        
        hourly_forecast.append({
            "hour": time_str,
            "predicted_pilgrims": max(100, predicted)
        })
        
    # Aggregate summaries
    total_pilgrims = sum([c["pilgrims"] for c in chart_data])
    avg_wait = int(sum([c["avg_wait_minutes"] for c in chart_data]) / len(chart_data))
    avg_util = round(sum([c["queue_utilization"] for c in chart_data]) / len(chart_data), 1)
    
    return {
        "summary": {
            "total_pilgrims_period": total_pilgrims,
            "avg_waiting_time_period": avg_wait,
            "average_queue_utilization": avg_util,
            "peak_hour": "06:00 PM",
            "prediction_accuracy": 94.8,
            "active_alerts": 1,
            "completed_darshan": int(total_pilgrims * 0.94),
            "average_processing_time_mins": 1.8
        },
        "daily_trends": chart_data,
        "hourly_forecast": hourly_forecast
    }
