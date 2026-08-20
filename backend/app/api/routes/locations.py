from fastapi import APIRouter
from typing import List
from app.database import get_locations
from app.schemas.schemas import LocationResponse

router = APIRouter(prefix="/locations", tags=["Locations"])

@router.get("", response_model=List[LocationResponse])
def read_locations():
    return get_locations()
