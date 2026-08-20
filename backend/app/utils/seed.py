import logging
from sqlalchemy.orm import Session
from app.models.models import User, Queue, QueueEvent
from app.utils.security import get_password_hash
from app.config import settings

logger = logging.getLogger(__name__)

def seed_development_data(db: Session):
    """
    Seeds initial dataset for TTD Live Smart Queue:
    - 1 Administrator
    - 2 Queue Staff
    - 10 Devotees
    - Queues A, B, C
    """
    # Check if data already exists to prevent duplication
    admin_exists = db.query(User).filter(User.role == "ADMIN").first()
    if admin_exists:
        logger.info("Database already seeded. Skipping developmental seeding.")
        return

    logger.info("Seeding initial development database...")

    # 1. Seed Administrator
    admin = User(
        full_name="TTD Chief Administrator",
        mobile_number="9999999999",
        email="admin@ttd.gov.in",
        password_hash=get_password_hash(settings.DEFAULT_ADMIN_PASSWORD),
        role="ADMIN",
        preferred_language="en",
        is_active=True
    )
    db.add(admin)

    # 2. Seed Queue Staff
    staff_1 = User(
        full_name="Srivari Gate 1 Supervisor",
        mobile_number="8888888881",
        email="gate1@ttd.gov.in",
        password_hash=get_password_hash(settings.DEFAULT_STAFF_PASSWORD),
        role="STAFF",
        preferred_language="te",
        is_active=True
    )
    staff_2 = User(
        full_name="Srivari Gate 2 Supervisor",
        mobile_number="8888888882",
        email="gate2@ttd.gov.in",
        password_hash=get_password_hash(settings.DEFAULT_STAFF_PASSWORD),
        role="STAFF",
        preferred_language="en",
        is_active=True
    )
    db.add_all([staff_1, staff_2])

    # 3. Seed 10 Devotees
    devotees = []
    names = [
        "Rama Rao", "Sita Devi", "Lalitha Prasad", "Srinivasa Reddy", 
        "Krishna Murthy", "Anantha Lakshmi", "Venkatesh Rao", 
        "Padmavathi Amma", "Narayana Swamy", "Govinda Rajan"
    ]
    for idx, name in enumerate(names, 1):
        devotee = User(
            full_name=name,
            mobile_number=f"900000000{idx-1}",
            email=f"devotee{idx}@gmail.com",
            password_hash=get_password_hash(settings.DEFAULT_DEVOTEE_PASSWORD),
            role="DEVOTEE",
            preferred_language="te" if idx % 2 == 0 else "en",
            is_active=True
        )
        devotees.append(devotee)
    db.add_all(devotees)
    db.commit()

    # 4. Seed Queues A, B, C
    queue_a = Queue(
        queue_name="Queue A",
        gate_number="Gate 1",
        maximum_capacity=200,
        current_count=0,
        processing_rate_per_minute=2.5,
        status="OPEN"
    )
    queue_b = Queue(
        queue_name="Queue B",
        gate_number="Gate 2",
        maximum_capacity=450,
        current_count=0,
        processing_rate_per_minute=4.0,
        status="OPEN"
    )
    queue_c = Queue(
        queue_name="Queue C",
        gate_number="Gate 3",
        maximum_capacity=700,
        current_count=0,
        processing_rate_per_minute=5.5,
        status="OPEN"
    )
    db.add_all([queue_a, queue_b, queue_c])
    db.commit()

    # Write initial events
    for q in [queue_a, queue_b, queue_c]:
        event = QueueEvent(
            queue_id=q.id,
            event_type="QUEUE_INITIALIZED",
            previous_count=0,
            new_count=0,
            processing_rate=q.processing_rate_per_minute,
            description=f"Initial seed configuration. Gate: {q.gate_number}. Status: OPEN."
        )
        db.add(event)
    db.commit()

    logger.info("Development seeding completed successfully.")
