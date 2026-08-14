import datetime
from typing import Optional
from sqlalchemy.orm import Session
from app.models.models import Queue, QueueToken, Booking, QueueEvent
from app.config import settings
from app.services.ws import manager
import logging

logger = logging.getLogger(__name__)

def get_effective_processing_rate(queue: Queue, db: Session) -> float:
    """
    Returns the queue's processing rate. Prevents division by zero by guaranteeing
    a minimum rate of 0.1 tokens per minute.
    """
    rate = queue.processing_rate_per_minute
    if rate <= 0:
        return 0.1
    return rate

def calculate_waiting_time_formula(
    people_ahead: int,
    current_count: int,
    max_capacity: int,
    processing_rate: float,
    operational_delay: float = 0.0,
    group_size: int = 1
) -> float:
    """
    Calculates waiting time using the primary formula:
    base_waiting_time = people_ahead / effective_processing_rate
    estimated_waiting_time = base_waiting_time + operational_delay
    """
    effective_rate = processing_rate if processing_rate > 0 else 0.1
    base_waiting_time = people_ahead / effective_rate
    
    # Subtle addition based on capacity density or group size
    density_factor = (current_count / max_capacity) * 5.0 if max_capacity > 0 else 0.0
    group_factor = (group_size - 1) * 0.5
    
    estimated_waiting_time = base_waiting_time + operational_delay + density_factor + group_factor
    return max(0.0, estimated_waiting_time)

def allocate_queue_for_booking(db: Session, booking: Booking) -> tuple[Optional[Queue], str, float, str]:
    """
    Allocates the best available queue for a booking based on queue score.
    Returns: (Selected Queue, Gate Number, Est Wait Time, Reason)
    """
    available_queues = db.query(Queue).filter(
        Queue.status.in_(["OPEN", "BUSY"])
    ).all()

    if not available_queues:
        return None, "", 0.0, "No queues are currently open or available."

    best_queue = None
    best_score = float('inf')
    best_wait_time = 0.0
    reason = ""

    weight = settings.ALLOCATION_WEIGHT_CAPACITY

    for queue in available_queues:
        # Prevent allocation if adding group size exceeds max capacity
        if queue.current_count + booking.number_of_people > queue.maximum_capacity:
            continue

        effective_rate = get_effective_processing_rate(queue, db)
        
        # Calculate scores
        est_waiting_minutes = queue.current_count / effective_rate
        capacity_pct = (queue.current_count / queue.maximum_capacity) * 100.0 if queue.maximum_capacity > 0 else 0.0
        
        # Queue score = wait_time + capacity_pct * weight
        score = est_waiting_minutes + (capacity_pct * weight)

        if score < best_score:
            best_score = score
            best_queue = queue
            best_wait_time = est_waiting_minutes
            reason = (
                f"Assigned to {queue.queue_name} (Gate {queue.gate_number}) with score {score:.1f}. "
                f"Current wait is {est_waiting_minutes:.1f} mins at {capacity_pct:.1f}% capacity."
            )

    if not best_queue:
        return None, "", 0.0, "All open queues are at full capacity."

    return best_queue, best_queue.gate_number, best_wait_time, reason

async def recalculate_queue_times(db: Session, queue_id: int, operational_delay: float = 0.0):
    """
    Recalculates the estimated waiting times and positions of all tokens waiting in a queue.
    """
    queue = db.query(Queue).filter(Queue.id == queue_id).first()
    if not queue:
        return

    # Fetch waiting and called tokens in this queue sorted by generated time (FIFO)
    waiting_tokens = db.query(QueueToken).filter(
        QueueToken.queue_id == queue_id,
        QueueToken.token_status.in_(["GENERATED", "WAITING", "CALLED"])
    ).order_by(QueueToken.generated_at.asc()).all()

    effective_rate = get_effective_processing_rate(queue, db)
    
    current_people_ahead = 0
    now = datetime.datetime.utcnow()

    for idx, token in enumerate(waiting_tokens):
        token.people_ahead = current_people_ahead
        
        # Estimate waiting time
        wait_minutes = calculate_waiting_time_formula(
            people_ahead=current_people_ahead,
            current_count=queue.current_count,
            max_capacity=queue.maximum_capacity,
            processing_rate=effective_rate,
            operational_delay=operational_delay,
            group_size=token.booking.number_of_people
        )
        
        token.estimated_waiting_minutes = round(wait_minutes, 1)
        
        # Set reporting, entry, and darshan timestamps
        reporting = now + datetime.timedelta(minutes=wait_minutes)
        token.reporting_time = reporting
        token.estimated_entry_time = reporting + datetime.timedelta(minutes=15)
        token.estimated_darshan_time = reporting + datetime.timedelta(minutes=45)

        # Accumulate people ahead (group size of this token is added)
        current_people_ahead += token.booking.number_of_people

    db.commit()

    # Trigger WebSocket broadcasts for the updated queue status and token counts
    payload = {
        "event": "QUEUE_TIMES_RECALCULATED",
        "queue_id": queue_id,
        "queue_name": queue.queue_name,
        "current_count": queue.current_count,
        "status": queue.status,
        "average_waiting_time": round((current_people_ahead / effective_rate), 1) if current_people_ahead > 0 else 0.0,
        "timestamp": now.isoformat()
    }
    await manager.broadcast(payload)
