from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import create_access_token, hash_secret, verify_secret
from app.deps import get_current_user
from app.models import OTPCode, User
from app.schemas import OTPRequest, OTPVerify, TokenResponse, UserRead
from app.services.notifications import SMSService


router = APIRouter(prefix="/auth", tags=["auth"])


def _as_aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


@router.post("/request-otp")
def request_otp(payload: OTPRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    settings = get_settings()
    code = settings.demo_otp if settings.environment == "local" else f"{__import__('random').randint(0, 999999):06d}"
    otp = OTPCode(
        phone=payload.phone,
        code_hash=hash_secret(code),
        expires_at=datetime.now(timezone.utc) + timedelta(seconds=settings.otp_ttl_seconds),
    )
    db.add(otp)
    db.commit()
    SMSService().send_sms(payload.phone, f"Your Spandana OTP is {code}. It expires in 5 minutes.")
    response = {"message": "OTP sent"}
    if settings.environment == "local":
        response["demo_otp"] = code
    return response


@router.post("/verify-otp", response_model=TokenResponse)
def verify_otp(payload: OTPVerify, db: Session = Depends(get_db)) -> TokenResponse:
    otp = db.scalars(
        select(OTPCode)
        .where(OTPCode.phone == payload.phone, OTPCode.consumed.is_(False))
        .order_by(OTPCode.created_at.desc())
    ).first()
    if not otp or _as_aware(otp.expires_at) < datetime.now(timezone.utc) or not verify_secret(payload.code, otp.code_hash):
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    otp.consumed = True

    user = db.scalar(select(User).where(User.phone == payload.phone))
    if not user:
        user = User(
            phone=payload.phone,
            role=payload.role,
            name=payload.name,
            location=payload.location,
            district=payload.district,
            language=payload.language,
        )
        db.add(user)
    else:
        user.role = payload.role or user.role
        user.name = payload.name or user.name
        user.location = payload.location or user.location
        user.district = payload.district or user.district
        user.language = payload.language or user.language
    db.commit()
    db.refresh(user)
    token = create_access_token(str(user.id), {"role": user.role})
    return TokenResponse(access_token=token, user=UserRead.model_validate(user))


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)) -> User:
    return current_user
