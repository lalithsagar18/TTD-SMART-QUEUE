from fastapi import APIRouter, HTTPException
from typing import List
import random
import datetime
from app.database import get_pilgrims, create_pilgrim, get_pilgrims
from app.schemas.schemas import PilgrimResponse, PilgrimCreate, PilgrimUpdate

router = APIRouter(prefix="/pilgrims", tags=["Pilgrims"])

@router.get("", response_model=List[PilgrimResponse])
def list_pilgrims():
    return get_pilgrims()

@router.get("/{pilgrim_id}", response_model=PilgrimResponse)
def get_pilgrim_details(pilgrim_id: str):
    pilgrims = get_pilgrims()
    for p in pilgrims:
        if p["id"] == pilgrim_id:
            return p
    raise HTTPException(status_code=404, detail="Pilgrim not found")

@router.post("", response_model=PilgrimResponse)
def register_pilgrim(payload: PilgrimCreate):
    # Generate token number format: TTD-YYYYMMDD-XXXXXX
    today_str = datetime.datetime.now().strftime("%Y%m%d")
    rand_suffix = random.randint(100000, 999999)
    token_number = f"TTD-{today_str}-{rand_suffix}"
    
    # Calculate reporting and estimated times
    now = datetime.datetime.utcnow()
    reporting_time = now + datetime.timedelta(hours=2)
    estimated_entry = reporting_time + datetime.timedelta(minutes=30)
    estimated_darshan = estimated_entry + datetime.timedelta(hours=2)
    
    pilgrim_data = {
        "name": payload.name,
        "mobile": payload.mobile,
        "email": payload.email,
        "darshan_type": payload.darshan_type,
        "queue_id": payload.queue_id,
        "token_number": token_number,
        "status": "WAITING",
        "reporting_time": reporting_time.isoformat() + "Z",
        "estimated_entry_time": estimated_entry.isoformat() + "Z",
        "estimated_darshan_time": estimated_darshan.isoformat() + "Z"
    }
    
    res = create_pilgrim(pilgrim_data)
    return res

@router.put("/{pilgrim_id}", response_model=PilgrimResponse)
def update_pilgrim_details(pilgrim_id: str, payload: PilgrimUpdate):
    pilgrims = get_pilgrims()
    pilgrim = None
    for p in pilgrims:
        if p["id"] == pilgrim_id:
            pilgrim = p
            break
            
    if not pilgrim:
        raise HTTPException(status_code=404, detail="Pilgrim not found")
        
    if payload.name is not None:
        pilgrim["name"] = payload.name
    if payload.mobile is not None:
        pilgrim["mobile"] = payload.mobile
    if payload.queue_id is not None:
        pilgrim["queue_id"] = payload.queue_id
    if payload.status is not None:
        pilgrim["status"] = payload.status
        if payload.status == "ENTERED":
            pilgrim["actual_entry_time"] = datetime.datetime.utcnow().isoformat() + "Z"
        elif payload.status == "COMPLETED":
            pilgrim["actual_exit_time"] = datetime.datetime.utcnow().isoformat() + "Z"
            
    pilgrim["updated_at"] = datetime.datetime.utcnow().isoformat() + "Z"
    return pilgrim
