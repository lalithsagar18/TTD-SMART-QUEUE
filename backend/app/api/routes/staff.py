from fastapi import APIRouter, HTTPException
from typing import List
import datetime
from app.database import get_staff, get_locations, create_notification
from app.schemas.schemas import StaffResponse, StaffAssignRequest

router = APIRouter(prefix="/staff", tags=["Staff Management"])

@router.get("", response_model=List[StaffResponse])
def list_staff_members():
    return get_staff()

@router.post("/assign", response_model=StaffResponse)
def assign_staff_task(payload: StaffAssignRequest):
    staff_list = get_staff()
    staff_member = None
    for s in staff_list:
        if s["id"] == payload.staff_id:
            staff_member = s
            break
            
    if not staff_member:
        raise HTTPException(status_code=404, detail="Staff member not found")
        
    locations = get_locations()
    loc = None
    for l in locations:
        if l["id"] == payload.location_id:
            loc = l
            break
            
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
        
    # Update staff fields
    staff_member["location_id"] = payload.location_id
    staff_member["current_task"] = payload.task
    staff_member["status"] = "BUSY"
    staff_member["updated_at"] = datetime.datetime.utcnow().isoformat() + "Z"
    
    # Notify staff member if user_id is mapped
    if staff_member["user_id"]:
        create_notification({
            "user_id": staff_member["user_id"],
            "type": "STAFF",
            "title": "New Assignment Dispatch",
            "message": f"Report to {loc['name']} for task: {payload.task}"
        })
        
    return staff_member

@router.put("/{staff_id}", response_model=StaffResponse)
def update_staff_status(staff_id: str, payload: dict):
    staff_list = get_staff()
    staff_member = None
    for s in staff_list:
        if s["id"] == staff_id:
            staff_member = s
            break
            
    if not staff_member:
        raise HTTPException(status_code=404, detail="Staff member not found")
        
    if "status" in payload:
        staff_member["status"] = payload["status"]
    if "current_task" in payload:
        staff_member["current_task"] = payload["current_task"]
    if "location_id" in payload:
        staff_member["location_id"] = payload["location_id"]
        
    staff_member["updated_at"] = datetime.datetime.utcnow().isoformat() + "Z"
    return staff_member
