from fastapi import APIRouter
from app.database import supabase_enabled

router = APIRouter(tags=["Health"])

@router.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "TTD Smart Queue Backend",
        "version": "1.0.0",
        "supabase_connected": supabase_enabled
    }
