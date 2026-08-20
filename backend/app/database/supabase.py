import os
import uuid
import datetime
import logging
from typing import Dict, List, Any, Optional
from app.config import settings

logger = logging.getLogger(__name__)

# Initialize Supabase client
supabase_client = None
supabase_enabled = False

if not settings.DEMO_MODE:
    try:
        from supabase import create_client, Client
        if settings.SUPABASE_URL and settings.SUPABASE_ANON_KEY and "placeholder" not in settings.SUPABASE_URL:
            supabase_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
            supabase_enabled = True
            logger.info("Supabase client initialized successfully.")
        else:
            logger.warning("Supabase configuration keys missing or placeholders. Using Demo Mode fallback.")
    except ImportError:
        logger.warning("supabase python package not found. Using Demo Mode fallback.")
    except Exception as e:
        logger.error(f"Error initializing Supabase client: {e}. Using Demo Mode fallback.")
else:
    logger.info("Running in DEMO_MODE. Using in-memory fallback store.")

# --- MOCK / IN-MEMORY FALLBACK STORE ---
# Seed data for demo purposes

# Initial locations
MOCK_LOCATIONS = [
    {"id": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d", "name": "Tirumala Temple", "latitude": 13.6833, "longitude": 79.3500, "capacity": 20000},
    {"id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "name": "Vaikuntam Queue Complex", "latitude": 13.6828, "longitude": 79.3485, "capacity": 15000},
    {"id": "c3d4e5f6-7a8b-9c0d-1e2f-3a4b5c6d7e8f", "name": "Entry Gate 1", "latitude": 13.6845, "longitude": 79.3512, "capacity": 5000},
    {"id": "d4e5f67a-8b9c-0d1e-2f3a-4b5c6d7e8f9a", "name": "Entry Gate 2", "latitude": 13.6850, "longitude": 79.3520, "capacity": 5000},
    {"id": "e5f67a8b-9c0d-1e2f-3a4b-5c6d7e8f9a0b", "name": "Central Parking", "latitude": 13.6800, "longitude": 79.3450, "capacity": 3000},
    {"id": "f67a8b9c-0d1e-2f3a-4b5c-6d7e8f9a0b1c", "name": "Medical Center", "latitude": 13.6820, "longitude": 79.3470, "capacity": 500},
    {"id": "7a8b9c0d-1e2f-3a4b-5c6d-7e8f9a0b1c2d", "name": "Emergency Exit", "latitude": 13.6815, "longitude": 79.3460, "capacity": 100},
    {"id": "8b9c0d1e-2f3a-4b5c-6d7e-8f9a0b1c2d3e", "name": "Pilgrim Waiting Area", "latitude": 13.6830, "longitude": 79.3490, "capacity": 8000},
    {"id": "9c0d1e2f-3a4b-5c6d-7e8f-9a0b1c2d3e4f", "name": "Food and Water Facility", "latitude": 13.6835, "longitude": 79.3495, "capacity": 4000}
]

# Initial queues
MOCK_QUEUES = [
    {"id": "q1111111-1111-1111-1111-111111111111", "name": "Queue A (Special Entry)", "location_id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "capacity": 2000, "current_count": 450, "processing_rate_per_minute": 5.0, "status": "OPEN"},
    {"id": "q2222222-2222-2222-2222-222222222222", "name": "Queue B (General)", "location_id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "capacity": 5000, "current_count": 1800, "processing_rate_per_minute": 8.0, "status": "OPEN"},
    {"id": "q3333333-3333-3333-3333-333333333333", "name": "Queue C (Divya Darshan)", "location_id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "capacity": 3000, "current_count": 600, "processing_rate_per_minute": 4.0, "status": "OPEN"}
]

# Initial users
MOCK_USERS = [
    {"id": "u1111111-1111-1111-1111-111111111111", "email": "admin@ttd.org", "role": "ADMIN", "full_name": "TTD Chief Administrator", "mobile_number": "9999999999", "preferred_language": "en", "is_active": True},
    {"id": "u2222222-2222-2222-2222-222222222222", "email": "staff@ttd.org", "role": "STAFF", "full_name": "Vaikuntam Hall Manager", "mobile_number": "8888888881", "preferred_language": "te", "is_active": True},
    {"id": "u3333333-3333-3333-3333-333333333333", "email": "pilgrim@ttd.org", "role": "PILGRIM", "full_name": "Lalith Sagar", "mobile_number": "9000000001", "preferred_language": "te", "is_active": True}
]

# Initial pilgrims
MOCK_PILGRIMS = [
    {"id": "p1111111-1111-1111-1111-111111111111", "token_number": "TTD-20260814-001001", "name": "Srinivas Rao", "mobile": "+919876543210", "email": "srinivas@gmail.com", "queue_id": "q1111111-1111-1111-1111-111111111111", "status": "WAITING", "darshan_type": "Special Entry Darshan", "reporting_time": "2026-08-14T12:00:00Z"},
    {"id": "p2222222-2222-2222-2222-222222222222", "token_number": "TTD-20260814-001002", "name": "Vijay Kumar", "mobile": "+918765432109", "email": "vijay@gmail.com", "queue_id": "q2222222-2222-2222-2222-222222222222", "status": "CALLED", "darshan_type": "General Darshan", "reporting_time": "2026-08-14T11:00:00Z"},
    {"id": "p3333333-3333-3333-3333-333333333333", "token_number": "TTD-20260814-001003", "name": "Lalith Sagar", "mobile": "+919000000001", "email": "pilgrim@ttd.org", "queue_id": "q1111111-1111-1111-1111-111111111111", "status": "WAITING", "darshan_type": "Special Entry Darshan", "reporting_time": "2026-08-14T13:00:00Z"}
]

# Initial staff
MOCK_STAFF = [
    {"id": "s1111111-1111-1111-1111-111111111111", "user_id": "u2222222-2222-2222-2222-222222222222", "name": "Vaikuntam Hall Manager", "department": "Crowd Control", "location_id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "status": "AVAILABLE", "current_task": "Managing Vaikuntam Compartment 12"},
    {"id": "s2222222-2222-2222-2222-222222222222", "user_id": None, "name": "Ramesh Kumar", "department": "Security", "location_id": "c3d4e5f6-7a8b-9c0d-1e2f-3a4b5c6d7e8f", "status": "AVAILABLE", "current_task": "Gate 1 entry verification"},
    {"id": "s3333333-3333-3333-3333-333333333333", "user_id": None, "name": "Dr. Anjali", "department": "Medical Services", "location_id": "f67a8b9c-0d1e-2f3a-4b5c-6d7e8f9a0b1c", "status": "BUSY", "current_task": "Treating heat stroke pilgrim"}
]

# Initial crowd data
MOCK_CROWD_DATA = [
    {"id": str(uuid.uuid4()), "timestamp": datetime.datetime.utcnow().isoformat(), "location_id": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d", "crowd_count": 8500, "occupancy_percent": 42.5},
    {"id": str(uuid.uuid4()), "timestamp": datetime.datetime.utcnow().isoformat(), "location_id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "crowd_count": 9200, "occupancy_percent": 61.3}
]

# Initial predictions
MOCK_PREDICTIONS = []

# Initial queue allocations
MOCK_ALLOCATIONS = []

# Initial alerts
MOCK_ALERTS = [
    {"id": "al111111-1111-1111-1111-111111111111", "type": "QUEUE_OVERFLOW", "severity": "WARNING", "message": "Queue B occupancy has exceeded 80% capacity.", "location_id": "b2c3d4e5-f67a-8b9c-0d1e-2f3a4b5c6d7e", "resolved": False, "created_at": datetime.datetime.utcnow().isoformat()}
]

# Initial notifications
MOCK_NOTIFICATIONS = [
    {"id": str(uuid.uuid4()), "user_id": "u3333333-3333-3333-3333-333333333333", "type": "QUEUE", "title": "Queue Assigned", "message": "You have been assigned to Queue A (Special Entry). Estimated wait: 45 minutes.", "is_read": False, "created_at": datetime.datetime.utcnow().isoformat()}
]

# Initial AI conversations
MOCK_AI_CONVERSATIONS = []

# Initial system metrics
MOCK_SYSTEM_METRICS = [
    {"id": str(uuid.uuid4()), "metric_name": "active_darshan_rate", "metric_value": 450.0, "timestamp": datetime.datetime.utcnow().isoformat()},
    {"id": str(uuid.uuid4()), "metric_name": "average_wait_time", "metric_value": 78.5, "timestamp": datetime.datetime.utcnow().isoformat()}
]

# Store mappings to make CRUD simple
FALLBACK_STORE = {
    "users": MOCK_USERS,
    "locations": MOCK_LOCATIONS,
    "queues": MOCK_QUEUES,
    "pilgrims": MOCK_PILGRIMS,
    "staff": MOCK_STAFF,
    "crowd_data": MOCK_CROWD_DATA,
    "crowd_predictions": MOCK_PREDICTIONS,
    "queue_allocations": MOCK_ALLOCATIONS,
    "alerts": MOCK_ALERTS,
    "notifications": MOCK_NOTIFICATIONS,
    "ai_conversations": MOCK_AI_CONVERSATIONS,
    "system_metrics": MOCK_SYSTEM_METRICS
}

# --- REPOSITORY INTERFACE FUNCTIONS ---

def get_users() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("users").select("*").execute()
        return res.data
    return FALLBACK_STORE["users"]

def get_pilgrims() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("pilgrims").select("*").execute()
        return res.data
    return FALLBACK_STORE["pilgrims"]

def get_queues() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("queues").select("*").execute()
        return res.data
    return FALLBACK_STORE["queues"]

def get_queue(queue_id: str) -> Optional[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("queues").select("*").eq("id", queue_id).execute()
        return res.data[0] if res.data else None
    for q in FALLBACK_STORE["queues"]:
        if q["id"] == queue_id:
            return q
    return None

def get_locations() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("locations").select("*").execute()
        return res.data
    return FALLBACK_STORE["locations"]

def get_current_crowd() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("crowd_data").select("*").order("timestamp", desc=True).limit(50).execute()
        return res.data
    return FALLBACK_STORE["crowd_data"]

def get_predictions() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("crowd_predictions").select("*").order("timestamp", desc=True).execute()
        return res.data
    return FALLBACK_STORE["crowd_predictions"]

def get_alerts() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("alerts").select("*").order("created_at", desc=True).execute()
        return res.data
    return FALLBACK_STORE["alerts"]

def get_staff() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("staff").select("*").execute()
        return res.data
    return FALLBACK_STORE["staff"]

def get_notifications() -> List[Dict[str, Any]]:
    if supabase_enabled:
        res = supabase_client.table("notifications").select("*").order("created_at", desc=True).execute()
        return res.data
    return FALLBACK_STORE["notifications"]

def create_pilgrim(pilgrim_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in pilgrim_data:
        pilgrim_data["id"] = str(uuid.uuid4())
    if "created_at" not in pilgrim_data:
        pilgrim_data["created_at"] = datetime.datetime.utcnow().isoformat()
    if "updated_at" not in pilgrim_data:
        pilgrim_data["updated_at"] = datetime.datetime.utcnow().isoformat()
    
    if supabase_enabled:
        res = supabase_client.table("pilgrims").insert(pilgrim_data).execute()
        return res.data[0] if res.data else pilgrim_data
    
    FALLBACK_STORE["pilgrims"].append(pilgrim_data)
    return pilgrim_data

def create_queue_allocation(allocation_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in allocation_data:
        allocation_data["id"] = str(uuid.uuid4())
    if "created_at" not in allocation_data:
        allocation_data["created_at"] = datetime.datetime.utcnow().isoformat()
        
    if supabase_enabled:
        res = supabase_client.table("queue_allocations").insert(allocation_data).execute()
        return res.data[0] if res.data else allocation_data
        
    FALLBACK_STORE["queue_allocations"].append(allocation_data)
    
    # Update pilgrim queue assignment in fallback store
    for p in FALLBACK_STORE["pilgrims"]:
        if p["id"] == allocation_data.get("pilgrim_id"):
            p["queue_id"] = allocation_data.get("queue_id")
            p["status"] = "WAITING"
            
    # Update queue counts in fallback store
    for q in FALLBACK_STORE["queues"]:
        if q["id"] == allocation_data.get("queue_id"):
            q["current_count"] = q.get("current_count", 0) + 1
            
    return allocation_data

def create_alert(alert_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in alert_data:
        alert_data["id"] = str(uuid.uuid4())
    if "created_at" not in alert_data:
        alert_data["created_at"] = datetime.datetime.utcnow().isoformat()
    if "resolved" not in alert_data:
        alert_data["resolved"] = False
        
    if supabase_enabled:
        res = supabase_client.table("alerts").insert(alert_data).execute()
        return res.data[0] if res.data else alert_data
        
    FALLBACK_STORE["alerts"].append(alert_data)
    
    # Create notification for staff/admin if it's high severity
    if alert_data.get("severity") in ("HIGH", "CRITICAL"):
        for u in FALLBACK_STORE["users"]:
            if u["role"] in ("ADMIN", "STAFF"):
                create_notification({
                    "user_id": u["id"],
                    "type": "ALERT",
                    "title": f"🚨 EMERGENCY: {alert_data.get('type')}",
                    "message": alert_data.get("message")
                })
    return alert_data

def save_prediction(prediction_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in prediction_data:
        prediction_data["id"] = str(uuid.uuid4())
    if "created_at" not in prediction_data:
        prediction_data["created_at"] = datetime.datetime.utcnow().isoformat()
        
    if supabase_enabled:
        res = supabase_client.table("crowd_predictions").insert(prediction_data).execute()
        return res.data[0] if res.data else prediction_data
        
    FALLBACK_STORE["crowd_predictions"].append(prediction_data)
    return prediction_data

def save_ai_conversation(conversation_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in conversation_data:
        conversation_data["id"] = str(uuid.uuid4())
    if "created_at" not in conversation_data:
        conversation_data["created_at"] = datetime.datetime.utcnow().isoformat()
        
    if supabase_enabled:
        res = supabase_client.table("ai_conversations").insert(conversation_data).execute()
        return res.data[0] if res.data else conversation_data
        
    FALLBACK_STORE["ai_conversations"].append(conversation_data)
    return conversation_data

def create_notification(notification_data: Dict[str, Any]) -> Dict[str, Any]:
    if "id" not in notification_data:
        notification_data["id"] = str(uuid.uuid4())
    if "created_at" not in notification_data:
        notification_data["created_at"] = datetime.datetime.utcnow().isoformat()
    if "is_read" not in notification_data:
        notification_data["is_read"] = False
        
    if supabase_enabled:
        res = supabase_client.table("notifications").insert(notification_data).execute()
        return res.data[0] if res.data else notification_data
        
    FALLBACK_STORE["notifications"].append(notification_data)
    return notification_data
