import datetime
from fastapi import APIRouter, Depends, HTTPException, status, Request
from typing import Dict, Any, List
from app.config import settings
from app.database import get_users, create_pilgrim
from app.schemas.schemas import (
    UserRegister, UserResponse, Token, UserLoginMobile, UserLoginEmail, 
    UserProfileUpdate, ChangePassword
)
from app.utils.security import (
    verify_password, get_password_hash, create_access_token, create_refresh_token, decode_token
)
# We can create a simple in-memory session list or use standard JWT encoding

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Rate limit simple dictionary
login_attempts: Dict[str, tuple[int, datetime.datetime]] = {}
LIMIT_ATTEMPTS = 5
LOCK_DURATION_MINUTES = 5

def check_rate_limit(key: str):
    now = datetime.datetime.utcnow()
    if key in login_attempts:
        attempts, lock_time = login_attempts[key]
        if attempts >= LIMIT_ATTEMPTS:
            if now < lock_time + datetime.timedelta(minutes=LOCK_DURATION_MINUTES):
                time_left = int(((lock_time + datetime.timedelta(minutes=LOCK_DURATION_MINUTES)) - now).total_seconds())
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Too many failed login attempts. Please try again after {time_left} seconds."
                )
            else:
                login_attempts[key] = (0, now)

def record_failed_attempt(key: str):
    now = datetime.datetime.utcnow()
    if key in login_attempts:
        attempts, _ = login_attempts[key]
        login_attempts[key] = (attempts + 1, now)
    else:
        login_attempts[key] = (1, now)

def clear_attempts(key: str):
    if key in login_attempts:
        del login_attempts[key]


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(user_in: UserRegister):
    users = get_users()
    
    # Check if mobile exists
    for u in users:
        if u.get("mobile_number") == user_in.mobile_number:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mobile number already registered"
            )
        if user_in.email and u.get("email") == user_in.email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email address already registered"
            )
            
    # Hash password (using local security utils)
    hashed_password = get_password_hash(user_in.password)
    
    import uuid
    new_user = {
        "id": str(uuid.uuid4()),
        "email": user_in.email,
        "full_name": user_in.full_name,
        "mobile_number": user_in.mobile_number,
        "role": user_in.role, # ADMIN, STAFF, PILGRIM
        "preferred_language": user_in.preferred_language,
        "is_active": True,
        "password_hash": hashed_password,
        "created_at": datetime.datetime.utcnow().isoformat() + "Z"
    }
    
    # Save user into database/in-memory store
    users.append(new_user)
    
    # If the user is a pilgrim, register a pilgrim profile as well
    if user_in.role == "PILGRIM":
        # Generate token number
        today_str = datetime.datetime.now().strftime("%Y%m%d")
        rand_suffix = random.randint(100000, 999999)
        token_number = f"TTD-{today_str}-{rand_suffix}"
        
        create_pilgrim({
            "id": new_user["id"],
            "name": user_in.full_name,
            "mobile": user_in.mobile_number or "9000000001",
            "email": user_in.email,
            "token_number": token_number,
            "status": "WAITING"
        })
        
    return new_user


@router.post("/login/mobile", response_model=Token)
def login_with_mobile(credentials: UserLoginMobile, request: Request):
    ip = request.client.host if request.client else "unknown_ip"
    rate_limit_key = f"{ip}:{credentials.mobile_number}"
    
    check_rate_limit(rate_limit_key)
    
    users = get_users()
    user = None
    for u in users:
        if u.get("mobile_number") == credentials.mobile_number:
            user = u
            break
            
    # Check credentials
    # In fallback mode, let's allow plain text passwords or hashes
    if not user:
        record_failed_attempt(rate_limit_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid mobile number or password"
        )
        
    # Standard password check
    if "password_hash" in user:
        if not verify_password(credentials.password, user["password_hash"]):
            # Also allow fallback plain-text matching if it matches default credentials
            if credentials.password != user.get("password"):
                record_failed_attempt(rate_limit_key)
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid mobile number or password"
                )
    
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been deactivated"
        )
        
    clear_attempts(rate_limit_key)
    
    # Generate tokens
    access_token = create_access_token({"sub": user["id"], "role": user["role"]})
    refresh_token = create_refresh_token({"sub": user["id"], "role": user["role"]})
    
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user
    }


@router.post("/login/email", response_model=Token)
def login_with_email(credentials: UserLoginEmail, request: Request):
    ip = request.client.host if request.client else "unknown_ip"
    rate_limit_key = f"{ip}:{credentials.email}"
    
    check_rate_limit(rate_limit_key)
    
    users = get_users()
    user = None
    for u in users:
        if u.get("email") == credentials.email:
            user = u
            break
            
    if not user:
        record_failed_attempt(rate_limit_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )
        
    if "password_hash" in user:
        if not verify_password(credentials.password, user["password_hash"]):
            if credentials.password != user.get("password"):
                record_failed_attempt(rate_limit_key)
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid email or password"
                )
        
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been deactivated"
        )
        
    clear_attempts(rate_limit_key)
    
    access_token = create_access_token({"sub": user["id"], "role": user["role"]})
    refresh_token = create_refresh_token({"sub": user["id"], "role": user["role"]})
    
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user
    }

import random
