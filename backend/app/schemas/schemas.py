from pydantic import BaseModel, Field, EmailStr
from typing import Optional, List, Dict, Any
import datetime

# --- USER SCHEMAS ---
class UserBase(BaseModel):
    full_name: str
    email: Optional[str] = None
    role: Optional[str] = 'PILGRIM' # ADMIN, STAFF, PILGRIM
    mobile_number: Optional[str] = None
    preferred_language: Optional[str] = 'en'

class UserRegister(UserBase):
    password: str

class UserLoginMobile(BaseModel):
    mobile_number: str
    password: str

class UserLoginEmail(BaseModel):
    email: str
    password: str

class UserResponse(UserBase):
    id: str
    is_active: bool
    created_at: datetime.datetime

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: Optional[UserResponse] = None

class UserProfileUpdate(BaseModel):
    full_name: str
    preferred_language: str
    mobile_number: Optional[str] = None

class ChangePassword(BaseModel):
    current_password: str
    new_password: str

# --- LOCATION SCHEMAS ---
class LocationBase(BaseModel):
    name: str
    latitude: float
    longitude: float
    capacity: int

class LocationResponse(LocationBase):
    id: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True

# --- QUEUE SCHEMAS ---
class QueueBase(BaseModel):
    name: str
    location_id: Optional[str] = None
    capacity: int
    processing_rate_per_minute: float
    status: str # OPEN, BUSY, PAUSED, CLOSED, EMERGENCY

class QueueResponse(QueueBase):
    id: str
    current_count: int
    created_at: datetime.datetime
    updated_at: datetime.datetime

    class Config:
        from_attributes = True

class QueueUpdateParams(BaseModel):
    capacity: Optional[int] = None
    processing_rate_per_minute: Optional[float] = None
    status: Optional[str] = None

# --- PILGRIM SCHEMAS ---
class PilgrimBase(BaseModel):
    name: str
    mobile: str
    email: Optional[str] = None
    darshan_type: Optional[str] = 'General Darshan'

class PilgrimCreate(PilgrimBase):
    queue_id: Optional[str] = None

class PilgrimUpdate(BaseModel):
    name: Optional[str] = None
    mobile: Optional[str] = None
    queue_id: Optional[str] = None
    status: Optional[str] = None

class PilgrimResponse(PilgrimBase):
    id: str
    token_number: str
    queue_id: Optional[str] = None
    status: str
    reporting_time: Optional[datetime.datetime] = None
    estimated_entry_time: Optional[datetime.datetime] = None
    estimated_darshan_time: Optional[datetime.datetime] = None
    actual_entry_time: Optional[datetime.datetime] = None
    actual_exit_time: Optional[datetime.datetime] = None
    created_at: datetime.datetime

    class Config:
        from_attributes = True

# --- CROWD DATA SCHEMAS ---
class CrowdDataResponse(BaseModel):
    id: str
    timestamp: datetime.datetime
    location_id: str
    crowd_count: int
    occupancy_percent: float

    class Config:
        from_attributes = True

# --- CROWD PREDICTION SCHEMAS ---
class CrowdPredictionRequest(BaseModel):
    location_id: str
    horizon: str # 1h, 3h, 6h, 12h

class CrowdPredictionResponse(BaseModel):
    horizon: str
    predicted_count: int
    occupancy_percent: float
    risk_level: str
    confidence: float
    recommended_action: str
    estimated_wait_minutes: int
    peak_time: str
    peak_window: str

# --- QUEUE ALLOCATION SCHEMAS ---
class QueueAllocationRequest(BaseModel):
    pilgrim_id: str
    priority: Optional[str] = 'normal'

class QueueAllocationResponse(BaseModel):
    recommended_queue: str
    queue_name: str
    estimated_wait_time: int
    allocation_score: float
    reason: str

# --- ALERT SCHEMAS ---
class AlertBase(BaseModel):
    type: str # CROWD_SURGE, QUEUE_OVERFLOW, MEDICAL_EMERGENCY, etc.
    severity: str # INFO, WARNING, HIGH, CRITICAL
    message: str
    location_id: Optional[str] = None

class AlertCreate(AlertBase):
    pass

class AlertResponse(AlertBase):
    id: str
    resolved: bool
    created_at: datetime.datetime
    resolved_at: Optional[datetime.datetime] = None

    class Config:
        from_attributes = True

# --- STAFF SCHEMAS ---
class StaffBase(BaseModel):
    name: str
    department: str
    location_id: Optional[str] = None
    status: str # AVAILABLE, BUSY, EMERGENCY, OFFLINE
    current_task: Optional[str] = None

class StaffAssignRequest(BaseModel):
    staff_id: str
    location_id: str
    task: str

class StaffResponse(StaffBase):
    id: str
    user_id: Optional[str] = None
    created_at: datetime.datetime

    class Config:
        from_attributes = True

# --- NOTIFICATION SCHEMAS ---
class NotificationResponse(BaseModel):
    id: str
    user_id: str
    type: str
    title: str
    message: str
    is_read: bool
    created_at: datetime.datetime

    class Config:
        from_attributes = True

# --- SYSTEM METRICS SCHEMAS ---
class SystemMetricResponse(BaseModel):
    metric_name: str
    metric_value: float
    timestamp: datetime.datetime

    class Config:
        from_attributes = True

# --- ASSISTANT SCHEMAS ---
class ChatRequest(BaseModel):
    user_id: Optional[str] = None
    language: str # English, Telugu, Hindi, Tamil, Kannada
    message: str

class ChatResponse(BaseModel):
    response: str
    language: str
    suggested_actions: Optional[List[str]] = None
