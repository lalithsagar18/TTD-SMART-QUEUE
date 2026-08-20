import os
from pydantic_settings import BaseSettings
from dotenv import load_dotenv

load_dotenv()

class Settings(BaseSettings):
    PROJECT_NAME: str = "TTD Live Smart Queue Management System"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://ttd_user:ttd_secure_pass@localhost:5432/ttd_queue")
    
    # Supabase & Gemini
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "https://placeholder.supabase.co")
    SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "placeholder")
    SUPABASE_SERVICE_ROLE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "placeholder")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "placeholder")
    ALLOWED_ORIGINS: str = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:5174")
    DEMO_MODE: bool = os.getenv("DEMO_MODE", "true").lower() in ("true", "1", "yes")

    # Security
    JWT_SECRET: str = os.getenv("JWT_SECRET", "super_secret_dev_hash_key_for_jwt_tokens_replace_in_production_12345")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
    REFRESH_TOKEN_EXPIRE_DAYS: int = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7"))
    
    # Default Credentials
    DEFAULT_ADMIN_PASSWORD: str = os.getenv("DEFAULT_ADMIN_PASSWORD", "AdminSecurePassword123")
    DEFAULT_STAFF_PASSWORD: str = os.getenv("DEFAULT_STAFF_PASSWORD", "StaffSecurePassword123")
    DEFAULT_DEVOTEE_PASSWORD: str = os.getenv("DEFAULT_DEVOTEE_PASSWORD", "DevoteeSecurePassword123")
    
    # Smart Queue Allocation
    ALLOCATION_WEIGHT_CAPACITY: float = float(os.getenv("ALLOCATION_WEIGHT_CAPACITY", "0.5"))
    
    # WebSockets origins
    WS_CORS_ORIGINS: str = os.getenv("WS_CORS_ORIGINS", "http://localhost:5173,http://localhost:3000,http://localhost:5174")

    class Config:
        case_sensitive = True

settings = Settings()
