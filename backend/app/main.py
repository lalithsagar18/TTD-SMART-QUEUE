import os
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.ml.predictor import ModelLoader
from app.api.routes import (
    health, auth, dashboard, prediction, crowd, queues, pilgrims, locations, alerts, analytics, staff, notifications, assistant
)

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="TTD Live Smart Queue Management System API",
    description="AI-powered queue and crowd management platform for TTD pilgrimage environment.",
    version="1.0.0"
)

# Configure CORS
origins = [o.strip() for o in settings.ALLOWED_ORIGINS.split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load ML model once on startup
@app.on_event("startup")
def startup_event():
    logger.info("Starting FastAPI application...")
    try:
        ModelLoader.load_model()
    except Exception as e:
        logger.error(f"Failed to load ML model on startup: {e}")

# Include Route Routers
app.include_router(health.router)
app.include_router(auth.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(prediction.router, prefix="/api")
app.include_router(crowd.router, prefix="/api")
app.include_router(queues.router, prefix="/api")
app.include_router(pilgrims.router, prefix="/api")
app.include_router(locations.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(staff.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")
app.include_router(assistant.router, prefix="/api")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
