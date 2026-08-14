import copy
import datetime
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database.supabase import (
    FALLBACK_STORE,
    MOCK_USERS,
    MOCK_QUEUES,
    MOCK_PILGRIMS,
    MOCK_LOCATIONS,
    MOCK_STAFF,
    MOCK_CROWD_DATA,
    MOCK_PREDICTIONS,
    MOCK_ALLOCATIONS,
    MOCK_ALERTS,
    MOCK_NOTIFICATIONS,
    MOCK_AI_CONVERSATIONS,
    MOCK_SYSTEM_METRICS
)

client = TestClient(app)

@pytest.fixture(autouse=True)
def reset_database():
    now_str = datetime.datetime.utcnow().isoformat() + "Z"
    
    # Reset and deep copy mock data lists, ensuring required datetime columns exist
    users = copy.deepcopy(MOCK_USERS)
    for u in users:
        if "created_at" not in u:
            u["created_at"] = now_str
    FALLBACK_STORE["users"] = users

    queues = copy.deepcopy(MOCK_QUEUES)
    for q in queues:
        if "created_at" not in q:
            q["created_at"] = now_str
        if "updated_at" not in q:
            q["updated_at"] = now_str
    FALLBACK_STORE["queues"] = queues

    pilgrims = copy.deepcopy(MOCK_PILGRIMS)
    for p in pilgrims:
        if "created_at" not in p:
            p["created_at"] = now_str
        if "updated_at" not in p:
            p["updated_at"] = now_str
    FALLBACK_STORE["pilgrims"] = pilgrims

    locations = copy.deepcopy(MOCK_LOCATIONS)
    for l in locations:
        if "created_at" not in l:
            l["created_at"] = now_str
    FALLBACK_STORE["locations"] = locations

    staff = copy.deepcopy(MOCK_STAFF)
    for s in staff:
        if "created_at" not in s:
            s["created_at"] = now_str
    FALLBACK_STORE["staff"] = staff

    FALLBACK_STORE["crowd_data"] = copy.deepcopy(MOCK_CROWD_DATA)
    FALLBACK_STORE["crowd_predictions"] = copy.deepcopy(MOCK_PREDICTIONS)
    FALLBACK_STORE["queue_allocations"] = copy.deepcopy(MOCK_ALLOCATIONS)
    FALLBACK_STORE["alerts"] = copy.deepcopy(MOCK_ALERTS)
    FALLBACK_STORE["notifications"] = copy.deepcopy(MOCK_NOTIFICATIONS)
    FALLBACK_STORE["ai_conversations"] = copy.deepcopy(MOCK_AI_CONVERSATIONS)
    FALLBACK_STORE["system_metrics"] = copy.deepcopy(MOCK_SYSTEM_METRICS)
    yield


def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_user_registration_and_login():
    # 1. Devotee Registration
    reg_payload = {
        "full_name": "Test Devotee",
        "mobile_number": "9123456780",
        "email": "test@devotee.org",
        "password": "TestPassword123",
        "role": "PILGRIM",
        "preferred_language": "en"
    }
    response = client.post("/api/auth/register", json=reg_payload)
    assert response.status_code == 201
    assert response.json()["full_name"] == "Test Devotee"
    assert response.json()["email"] == "test@devotee.org"

    # Test duplicate registration rejection
    response_dup = client.post("/api/auth/register", json=reg_payload)
    assert response_dup.status_code == 400

    # 2. Login with Mobile
    login_payload = {
        "mobile_number": "9123456780",
        "password": "TestPassword123"
    }
    response_login = client.post("/api/auth/login/mobile", json=login_payload)
    assert response_login.status_code == 200
    assert "access_token" in response_login.json()
    assert response_login.json()["user"]["full_name"] == "Test Devotee"


def test_pilgrim_endpoints():
    payload = {
        "name": "Sanjay Kumar",
        "mobile": "+919988776655",
        "email": "sanjay@gmail.com",
        "darshan_type": "Special Entry Darshan"
    }
    response = client.post("/api/pilgrims", json=payload)
    assert response.status_code == 200
    pilgrim_id = response.json()["id"]
    assert response.json()["name"] == "Sanjay Kumar"
    assert response.json()["status"] == "WAITING"

    # Get Pilgrim details
    response_get = client.get(f"/api/pilgrims/{pilgrim_id}")
    assert response_get.status_code == 200
    assert response_get.json()["name"] == "Sanjay Kumar"

    # Update pilgrim details (e.g., status to ENTERED)
    update_payload = {
        "status": "ENTERED"
    }
    response_update = client.put(f"/api/pilgrims/{pilgrim_id}", json=update_payload)
    assert response_update.status_code == 200
    assert response_update.json()["status"] == "ENTERED"


def test_queue_endpoints():
    # 1. List queues
    response = client.get("/api/queues")
    assert response.status_code == 200
    assert len(response.json()) >= 3

    # 2. Get specific queue
    queue_id = "q1111111-1111-1111-1111-111111111111"
    response_q = client.get(f"/api/queues/{queue_id}")
    assert response_q.status_code == 200
    assert "Queue A" in response_q.json()["name"]

    # 3. Update queue parameters
    update_payload = {
        "capacity": 2500,
        "processing_rate_per_minute": 6.5,
        "status": "BUSY"
    }
    response_update = client.put(f"/api/queues/{queue_id}", json=update_payload)
    assert response_update.status_code == 200
    assert response_update.json()["capacity"] == 2500
    assert response_update.json()["processing_rate_per_minute"] == 6.5
    assert response_update.json()["status"] == "BUSY"


def test_queue_allocation():
    # Ensure pilgrim exists in mock list
    payload = {
        "pilgrim_id": "p1111111-1111-1111-1111-111111111111",
        "priority": "high"
    }
    response = client.post("/api/queues/allocate", json=payload)
    assert response.status_code == 200
    assert response.json()["recommended_queue"] is not None
    assert "queue_name" in response.json()
    assert "estimated_wait_time" in response.json()


def test_alerts_endpoints():
    # 1. List alerts
    response = client.get("/api/alerts")
    assert response.status_code == 200
    assert len(response.json()) > 0

    # 2. Create warning alert
    payload = {
        "type": "CROWD_SURGE",
        "severity": "HIGH",
        "message": "Heavy crowd congestion detected at Entry Gate 1.",
        "location_id": "c3d4e5f6-7a8b-9c0d-1e2f-3a4b5c6d7e8f"
    }
    response_create = client.post("/api/alerts", json=payload)
    assert response_create.status_code == 200
    alert_id = response_create.json()["id"]
    assert response_create.json()["type"] == "CROWD_SURGE"
    assert response_create.json()["resolved"] is False

    # 3. Resolve alert
    response_resolve = client.put(f"/api/alerts/{alert_id}/resolve")
    assert response_resolve.status_code == 200
    assert response_resolve.json()["resolved"] is True


def test_assistant_chat():
    payload = {
        "language": "English",
        "message": "how long is the wait time?"
    }
    response = client.post("/api/assistant/chat", json=payload)
    assert response.status_code == 200
    assert "response" in response.json()
    assert response.json()["language"] == "English"
