from fastapi import APIRouter, HTTPException
from typing import List, Dict, Any
from app.database import get_queues, get_queue, create_queue_allocation, get_pilgrims
from app.schemas.schemas import QueueResponse, QueueUpdateParams, QueueAllocationRequest, QueueAllocationResponse

router = APIRouter(prefix="/queues", tags=["Queues"])

@router.get("", response_model=List[QueueResponse])
def list_all_queues():
    return get_queues()

@router.get("/{queue_id}", response_model=QueueResponse)
def read_queue(queue_id: str):
    q = get_queue(queue_id)
    if not q:
        raise HTTPException(status_code=404, detail="Queue not found")
    return q

@router.put("/{queue_id}", response_model=QueueResponse)
def update_queue(queue_id: str, payload: QueueUpdateParams):
    q = get_queue(queue_id)
    if not q:
        raise HTTPException(status_code=404, detail="Queue not found")
        
    # Update fields in mock or DB
    if payload.capacity is not None:
        q["capacity"] = payload.capacity
    if payload.processing_rate_per_minute is not None:
        q["processing_rate_per_minute"] = payload.processing_rate_per_minute
    if payload.status is not None:
        q["status"] = payload.status
        
    q["updated_at"] = datetime.datetime.utcnow().isoformat()
    return q

@router.post("/allocate", response_model=QueueAllocationResponse)
def allocate_queue(payload: QueueAllocationRequest):
    # Get pilgrim details
    pilgrims = get_pilgrims()
    pilgrim = None
    for p in pilgrims:
        if p["id"] == payload.pilgrim_id:
            pilgrim = p
            break
            
    if not pilgrim:
        raise HTTPException(status_code=404, detail="Pilgrim not found")
        
    # Fetch queues
    all_queues = get_queues()
    
    # 1. Remove closed queues
    candidate_queues = [q for q in all_queues if q["status"] != "CLOSED" and q["status"] != "EMERGENCY"]
    
    # 2. Remove full queues
    candidate_queues = [q for q in candidate_queues if q.get("current_count", 0) < q["capacity"]]
    
    if not candidate_queues:
        # Fallback to any open queue if all are full
        candidate_queues = [q for q in all_queues if q["status"] != "CLOSED"]
        if not candidate_queues:
            raise HTTPException(status_code=400, detail="No active queues available at this time.")
            
    # Calculate scores for candidate queues
    best_queue = None
    best_score = -1.0
    best_wait_time = 0
    best_reason = ""
    
    for q in candidate_queues:
        capacity = q["capacity"]
        current_count = q.get("current_count", 0)
        rate = q.get("processing_rate_per_minute", 2.0)
        if rate <= 0:
            rate = 0.5
            
        # Estimated wait time
        wait_time = int(current_count / rate)
        
        # 3. Occupancy score (0.0 to 1.0, higher is emptier)
        occupancy_ratio = current_count / capacity if capacity > 0 else 0
        occupancy_score = 1.0 - occupancy_ratio
        
        # 4. Waiting time score (0.0 to 1.0, higher is shorter)
        # Assume max acceptable wait is 180 mins
        wait_score = max(0.0, 1.0 - (wait_time / 180.0))
        
        # 5. Capacity score (0.0 to 1.0, higher is larger capacity)
        capacity_score = min(1.0, capacity / 5000.0)
        
        # 6. Risk score
        risk_score = 1.0 if occupancy_ratio < 0.6 else (0.5 if occupancy_ratio < 0.85 else 0.1)
        
        # Priority mapping
        priority_weight = 1.0
        # VIP/Special pilgrims get routed towards Queue A (Special Entry)
        if payload.priority == "high" and "Special" in q["name"]:
            priority_weight = 2.0
        elif payload.priority == "normal" and "General" in q["name"]:
            priority_weight = 1.2
            
        # Final Score calculation
        final_score = (
            (occupancy_score * 0.3) +
            (wait_score * 0.4) +
            (capacity_score * 0.1) +
            (risk_score * 0.2)
        ) * priority_weight
        
        if final_score > best_score:
            best_score = round(final_score, 2)
            best_queue = q
            best_wait_time = wait_time
            
            # Formulate reasoning
            if wait_time < 30:
                best_reason = "Lowest waiting time and sufficient capacity"
            elif occupancy_ratio < 0.4:
                best_reason = "Queue is relatively empty with optimal throughput"
            else:
                best_reason = "Optimal processing rate for VIP pilgrims"
                
    # If no queue matched
    if not best_queue:
        best_queue = candidate_queues[0]
        best_wait_time = int(best_queue.get("current_count", 0) / best_queue.get("processing_rate_per_minute", 2.0))
        best_score = 0.5
        best_reason = "Routed to default queue."
        
    # Save the queue allocation record
    create_queue_allocation({
        "pilgrim_id": payload.pilgrim_id,
        "queue_id": best_queue["id"],
        "estimated_wait_minutes": best_wait_time,
        "reason": best_reason,
        "score": best_score
    })
    
    return {
        "recommended_queue": best_queue["id"],
        "queue_name": best_queue["name"],
        "estimated_wait_time": best_wait_time,
        "allocation_score": best_score,
        "reason": best_reason
    }

import datetime
