from fastapi import APIRouter
from typing import Dict, Any, List
from app.database import get_queues, get_pilgrims, get_alerts, get_locations
import random
import datetime

router = APIRouter(prefix="/dashboard", tags=["Dashboard Telemetry"])

@router.get("")
def read_dashboard_telemetry():
    queues = get_queues()
    pilgrims = get_pilgrims()
    alerts = get_alerts()
    locations = get_locations()
    
    # 1. Total Pilgrims Today
    total_pilgrims_today = len(pilgrims) + 24500 # base + registered
    
    # 2. Current Crowd count
    current_crowd = sum([q.get("current_count", 0) for q in queues])
    
    # 3. Average waiting time
    total_wait = 0
    active_q_count = 0
    for q in queues:
        if q["status"] == "OPEN":
            rate = q.get("processing_rate_per_minute", 2.0)
            if rate > 0:
                total_wait += (q.get("current_count", 0) / rate)
                active_q_count += 1
    avg_wait_time = int(total_wait / active_q_count) if active_q_count > 0 else 45
    
    # 4. Active Queues
    active_queues = len([q for q in queues if q["status"] == "OPEN"])
    
    # 5. Queue Utilization percentage
    total_capacity = sum([q["capacity"] for q in queues])
    queue_utilization = round((current_crowd / total_capacity * 100.0), 1) if total_capacity > 0 else 0.0
    
    # 6. Active Alerts
    active_alerts = len([a for a in alerts if not a.get("resolved", False)])
    
    # Generate crowd trend hourly data
    now = datetime.datetime.now()
    crowd_trend = []
    for i in range(8):
        time_label = (now - datetime.timedelta(hours=(7-i))).strftime("%I:%M %p")
        crowd_trend.append({
            "time": time_label,
            "Queue A": int(150 + 50 * i + random.randint(-20, 20)),
            "Queue B": int(800 + 120 * i + random.randint(-50, 50)),
            "Queue C": int(200 + 40 * i + random.randint(-30, 30))
        })
        
    # Queue Utilization breakdown
    utilization_breakdown = []
    for q in queues:
        capacity = q["capacity"]
        current = q.get("current_count", 0)
        pct = round((current / capacity * 100.0), 1) if capacity > 0 else 0
        utilization_breakdown.append({
            "name": q["name"],
            "utilization": pct,
            "current_count": current,
            "capacity": capacity
        })
        
    return {
        "kpis": {
            "total_pilgrims_today": total_pilgrims_today,
            "current_crowd": current_crowd,
            "average_waiting_time_mins": avg_wait_time,
            "active_queues": active_queues,
            "queue_utilization_pct": queue_utilization,
            "active_alerts": active_alerts
        },
        "crowd_trend": crowd_trend,
        "queue_status": utilization_breakdown,
        "recent_alerts": alerts[:5],
        "prediction_summary": {
            "horizon_1h_predicted": int(current_crowd * 1.08),
            "horizon_3h_predicted": int(current_crowd * 1.15),
            "horizon_6h_predicted": int(current_crowd * 1.25),
            "risk_status": "MEDIUM" if queue_utilization > 60 else "LOW"
        },
        "system_status": "OPERATIONAL" if active_alerts == 0 else "DEGRADED"
    }
