import datetime
import os
from typing import Optional
from sqlalchemy.orm import Session
from app.models.models import Notification, User
from app.services.ws import manager
import logging

logger = logging.getLogger(__name__)

# Base Directory for mock notification log outputs
MOCK_LOGS_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "mock_notifications")
os.makedirs(MOCK_LOGS_DIR, exist_ok=True)

class NotificationProvider:
    """
    Simulated SMS & Email provider interface. Can be swapped for Twilio/SendGrid in production.
    """
    @staticmethod
    def send_sms(mobile_number: str, message: str):
        log_content = f"[{datetime.datetime.utcnow().isoformat()}] SMS to {mobile_number}: {message}\n"
        # Write to local file
        sms_log_path = os.path.join(MOCK_LOGS_DIR, "sms_deliveries.log")
        with open(sms_log_path, "a", encoding="utf-8") as f:
            f.write(log_content)
        # Log to terminal console
        logger.info(f"==> [SIMULATED SMS] Sent to {mobile_number}: {message}")

    @staticmethod
    def send_email(email_address: str, subject: str, message: str):
        log_content = f"[{datetime.datetime.utcnow().isoformat()}] EMAIL to {email_address} | Subject: {subject} | Body: {message}\n"
        # Write to local file
        email_log_path = os.path.join(MOCK_LOGS_DIR, "email_deliveries.log")
        with open(email_log_path, "a", encoding="utf-8") as f:
            f.write(log_content)
        # Log to terminal console
        logger.info(f"==> [SIMULATED EMAIL] Sent to {email_address} | Subject: {subject} | Message: {message}")

async def create_and_send_notification(
    db: Session,
    user_id: int,
    notification_type: str, # SMS, EMAIL, IN_APP, BROWSER, ALL
    title: str,
    message: str,
    token_id: Optional[int] = None
) -> list[Notification]:
    """
    Creates and records notifications in the database, logs them via simulated providers,
    and broadcasts to the WebSocket client if they are online.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return []

    # Map "ALL" or individual notification types
    types_to_send = []
    if notification_type == "ALL":
        types_to_send = ["IN_APP", "BROWSER"]
        if user.mobile_number:
            types_to_send.append("SMS")
        if user.email:
            types_to_send.append("EMAIL")
    else:
        types_to_send = [notification_type]

    notifications_created = []

    for n_type in types_to_send:
        # Check for duplication (avoid identical notification within last 3 minutes)
        three_minutes_ago = datetime.datetime.utcnow() - datetime.timedelta(minutes=3)
        duplicate = db.query(Notification).filter(
            Notification.user_id == user_id,
            Notification.notification_type == n_type,
            Notification.title == title,
            Notification.message == message,
            Notification.sent_at >= three_minutes_ago
        ).first()

        if duplicate:
            logger.info(f"Duplicate notification suppressed for user {user_id} ({n_type})")
            continue

        notification = Notification(
            user_id=user_id,
            token_id=token_id,
            notification_type=n_type,
            title=title,
            message=message,
            delivery_status="SENT",
            is_read=False,
            sent_at=datetime.datetime.utcnow()
        )

        db.add(notification)
        db.commit()
        db.refresh(notification)
        notifications_created.append(notification)

        # Trigger delivery via simulated providers
        try:
            if n_type == "SMS":
                NotificationProvider.send_sms(user.mobile_number, message)
            elif n_type == "EMAIL" and user.email:
                NotificationProvider.send_email(user.email, title, message)
            
            # Send live WebSocket update
            websocket_payload = {
                "event": "NOTIFICATION_RECEIVED",
                "notification": {
                    "id": notification.id,
                    "type": notification.notification_type,
                    "title": notification.title,
                    "message": notification.message,
                    "is_read": notification.is_read,
                    "sent_at": notification.sent_at.isoformat()
                }
            }
            await manager.send_personal_message(websocket_payload, user_id)
            
        except Exception as e:
            logger.error(f"Error delivery notification type {n_type}: {e}")
            notification.delivery_status = "FAILED"
            db.commit()

    return notifications_created
