from fastapi import APIRouter, HTTPException
from typing import List
import datetime
from app.database import get_alerts, create_alert
from app.schemas.schemas import AlertResponse, AlertCreate

router = APIRouter(prefix="/alerts", tags=["Alerts"])

@router.get("", response_model=List[AlertResponse])
def read_alerts():
    return get_alerts()

@router.post("", response_model=AlertResponse)
def trigger_alert(payload: AlertCreate):
    alert_data = {
        "type": payload.type,
        "severity": payload.severity,
        "message": payload.message,
        "location_id": payload.location_id,
        "resolved": False
    }
    res = create_alert(alert_data)
    return res

@router.put("/{alert_id}/resolve", response_model=AlertResponse)
def resolve_alert(alert_id: str):
    alerts = get_alerts()
    for al in alerts:
        if al["id"] == alert_id:
            al["resolved"] = True
            al["resolved_at"] = datetime.datetime.utcnow().isoformat() + "Z"
            return al
    raise HTTPException(status_code=404, detail="Alert not found")
