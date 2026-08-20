import datetime
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Date, Float, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100), nullable=False)
    mobile_number = Column(String(20), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="DEVOTEE")  # DEVOTEE, STAFF, ADMIN
    preferred_language = Column(String(10), default="en")  # en, te
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    bookings = relationship("Booking", back_populates="user")
    notifications = relationship("Notification", back_populates="user")
    scan_logs = relationship("TokenScanLog", back_populates="staff")
    audit_logs = relationship("AuditLog", back_populates="user")
    feedback = relationship("Feedback", back_populates="user")

class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    booking_reference = Column(String(50), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    darshan_date = Column(Date, nullable=False)
    darshan_type = Column(String(50), nullable=False)  # Special Entry Darshan, General Darshan, etc.
    number_of_people = Column(Integer, nullable=False)
    special_assistance_required = Column(Boolean, default=False)
    assistance_details = Column(Text, nullable=True)
    booking_status = Column(String(20), default="PENDING")  # PENDING, VERIFIED, TOKEN_GENERATED, COMPLETED, CANCELLED
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="bookings")
    token = relationship("QueueToken", uselist=False, back_populates="booking")

class Queue(Base):
    __tablename__ = "queues"

    id = Column(Integer, primary_key=True, index=True)
    queue_name = Column(String(50), unique=True, index=True, nullable=False)  # Queue A, Queue B, Queue C
    gate_number = Column(String(10), nullable=False)
    maximum_capacity = Column(Integer, nullable=False)
    current_count = Column(Integer, default=0)
    processing_rate_per_minute = Column(Float, default=1.0)
    status = Column(String(20), default="OPEN")  # OPEN, BUSY, PAUSED, CLOSED, EMERGENCY
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    tokens = relationship("QueueToken", back_populates="queue")
    events = relationship("QueueEvent", back_populates="queue")
    announcements = relationship("Announcement", back_populates="queue")
    prediction_logs = relationship("PredictionLog", back_populates="queue")

    @property
    def crowd_level(self) -> str:
        if self.maximum_capacity <= 0:
            return "LOW"
        pct = (self.current_count / self.maximum_capacity) * 100.0
        if pct < 40:
            return "LOW"
        elif pct < 70:
            return "MEDIUM"
        elif pct < 90:
            return "HIGH"
        else:
            return "CRITICAL"

    @property
    def average_waiting_time(self) -> float:
        rate = self.processing_rate_per_minute if self.processing_rate_per_minute > 0 else 0.1
        return round(self.current_count / rate, 1)

class QueueToken(Base):
    __tablename__ = "queue_tokens"

    id = Column(Integer, primary_key=True, index=True)
    token_number = Column(String(50), unique=True, index=True, nullable=False)  # TTD-YYYYMMDD-XXXXXX
    booking_id = Column(Integer, ForeignKey("bookings.id"), unique=True, nullable=False)
    queue_id = Column(Integer, ForeignKey("queues.id"), nullable=True)
    qr_code_value = Column(String(100), unique=True, nullable=False)
    generated_at = Column(DateTime, default=datetime.datetime.utcnow)
    reporting_time = Column(DateTime, nullable=True)
    estimated_entry_time = Column(DateTime, nullable=True)
    estimated_darshan_time = Column(DateTime, nullable=True)
    actual_entry_time = Column(DateTime, nullable=True)
    actual_exit_time = Column(DateTime, nullable=True)
    token_status = Column(String(20), default="GENERATED")  # GENERATED, WAITING, CALLED, ENTERED, COMPLETED, EXPIRED, CANCELLED, MISSED
    people_ahead = Column(Integer, default=0)
    estimated_waiting_minutes = Column(Float, default=0.0)

    # Relationships
    booking = relationship("Booking", back_populates="token")
    queue = relationship("Queue", back_populates="tokens")
    scan_logs = relationship("TokenScanLog", back_populates="token")
    notifications = relationship("Notification", back_populates="token")
    feedback = relationship("Feedback", back_populates="token")

class QueueEvent(Base):
    __tablename__ = "queue_events"

    id = Column(Integer, primary_key=True, index=True)
    queue_id = Column(Integer, ForeignKey("queues.id"), nullable=False)
    event_type = Column(String(50), nullable=False)  # COUNT_CHANGE, RATE_CHANGE, STATUS_CHANGE, EMERGENCY_TRIGGERED
    previous_count = Column(Integer, nullable=False)
    new_count = Column(Integer, nullable=False)
    processing_rate = Column(Float, nullable=False)
    description = Column(String(255), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    queue = relationship("Queue", back_populates="events")

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    token_id = Column(Integer, ForeignKey("queue_tokens.id"), nullable=True)
    notification_type = Column(String(50), nullable=False)  # SMS, EMAIL, IN_APP, BROWSER
    title = Column(String(100), nullable=False)
    message = Column(Text, nullable=False)
    delivery_status = Column(String(20), default="SENT")  # SENT, FAILED, DELIVERED
    is_read = Column(Boolean, default=False)
    sent_at = Column(DateTime, default=datetime.datetime.utcnow)
    read_at = Column(DateTime, nullable=True)

    # Relationships
    user = relationship("User", back_populates="notifications")
    token = relationship("QueueToken", back_populates="notifications")

class TokenScanLog(Base):
    __tablename__ = "token_scan_logs"

    id = Column(Integer, primary_key=True, index=True)
    token_id = Column(Integer, ForeignKey("queue_tokens.id"), nullable=False)
    scanned_by_staff_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    scan_location = Column(String(100), nullable=False)
    scan_result = Column(String(20), nullable=False)  # VALID, WRONG_GATE, TOO_EARLY, etc.
    scan_message = Column(String(255), nullable=True)
    scanned_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    token = relationship("QueueToken", back_populates="scan_logs")
    staff = relationship("User", back_populates="scan_logs")

class Announcement(Base):
    __tablename__ = "announcements"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(100), nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(String(20), default="INFO")  # INFO, WARNING, CRITICAL, EMERGENCY
    target_queue_id = Column(Integer, ForeignKey("queues.id"), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    starts_at = Column(DateTime, default=datetime.datetime.utcnow)
    expires_at = Column(DateTime, nullable=True)
    is_active = Column(Boolean, default=True)

    # Relationships
    queue = relationship("Queue", back_populates="announcements")

class Feedback(Base):
    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    token_id = Column(Integer, ForeignKey("queue_tokens.id"), nullable=False)
    overall_rating = Column(Integer, nullable=False)  # 1 to 5
    waiting_time_rating = Column(Integer, nullable=False)
    staff_support_rating = Column(Integer, nullable=False)
    cleanliness_rating = Column(Integer, nullable=False)
    comments = Column(Text, nullable=True)
    submitted_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="feedback")
    token = relationship("QueueToken", back_populates="feedback")

class PredictionLog(Base):
    __tablename__ = "prediction_logs"

    id = Column(Integer, primary_key=True, index=True)
    queue_id = Column(Integer, ForeignKey("queues.id"), nullable=False)
    predicted_waiting_minutes = Column(Float, nullable=False)
    actual_waiting_minutes = Column(Float, nullable=True)
    crowd_level = Column(String(20), nullable=False)
    model_version = Column(String(50), default="v1.0")
    prediction_inputs = Column(Text, nullable=False)  # JSON formatted inputs
    predicted_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    queue = relationship("Queue", back_populates="prediction_logs")

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(100), nullable=False)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(Integer, nullable=True)
    previous_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="audit_logs")
