from fastapi import APIRouter, HTTPException
from typing import List
from app.database import get_current_crowd
from app.schemas.schemas import CrowdDataResponse

router = APIRouter(prefix="/crowd", tags=["Crowd Telemetry"])

@router.get("/current", response_model=List[CrowdDataResponse])
def read_current_crowd():
    return get_current_crowd()

@router.get("/{location_id}", response_model=List[CrowdDataResponse])
def read_location_crowd(location_id: str):
    data = get_current_crowd()
    filtered = [d for d in data if d["location_id"] == location_id]
    return filtered
