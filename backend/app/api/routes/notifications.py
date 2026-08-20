from fastapi import APIRouter, HTTPException
from typing import List, Optional
from app.database import get_notifications
from app.schemas.schemas import NotificationResponse

router = APIRouter(prefix="/notifications", tags=["Notifications"])

@router.get("", response_model=List[NotificationResponse])
def read_notifications(user_id: Optional[str] = None):
    notifications = get_notifications()
    if user_id:
        notifications = [n for n in notifications if n["user_id"] == user_id]
    return notifications

@router.put("/{notification_id}/read", response_model=NotificationResponse)
def mark_as_read(notification_id: str):
    notifications = get_notifications()
    for n in notifications:
        if n["id"] == notification_id:
            n["is_read"] = True
            return n
    raise HTTPException(status_code=404, detail="Notification not found")

@router.put("/read-all")
def mark_all_read(user_id: Optional[str] = None):
    notifications = get_notifications()
    count = 0
    for n in notifications:
        if not user_id or n["user_id"] == user_id:
            if not n["is_read"]:
                n["is_read"] = True
                count += 1
    return {"message": f"Successfully marked {count} notifications as read"}

from typing import Optional
