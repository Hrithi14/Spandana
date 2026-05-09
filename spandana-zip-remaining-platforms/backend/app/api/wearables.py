from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import Alert, User, WearableData, utcnow
from app.schemas import WearableDataCreate, WearableDataRead
from app.services.ai_agents import CardiacPredictionEngine
from app.services.audit import audit


router = APIRouter(prefix="/wearables", tags=["wearables"])


@router.post("/sync", response_model=WearableDataRead)
def sync_wearable(
    payload: WearableDataCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> WearableData:
    if current_user.role == "urban_user" and current_user.id != payload.user_id:
        raise HTTPException(status_code=403, detail="Cannot sync data for another user")
    reading = WearableData(
        user_id=payload.user_id,
        hrv=payload.hrv,
        sleep_hours=payload.sleep_hours,
        heart_rate=payload.heart_rate,
        activity_steps=payload.activity_steps,
        stress=payload.stress,
        source=payload.source,
        captured_at=payload.captured_at or utcnow(),
    )
    db.add(reading)
    db.flush()

    rows = db.scalars(select(WearableData).where(WearableData.user_id == payload.user_id).order_by(WearableData.captured_at.desc()).limit(14)).all()
    risk = CardiacPredictionEngine().score([row.__dict__ for row in rows])
    if risk["level"] in {"high", "critical"}:
        user = db.get(User, payload.user_id)
        db.add(
            Alert(
                type="cardiac_risk",
                title=f"Cardiac risk signal for {user.name or user.phone if user else 'user'}",
                severity=risk["level"],
                district=user.district if user else None,
                location=user.location if user else None,
                confidence=risk["risk_score"],
                lead_time_days=0,
                source_breakdown={"model": CardiacPredictionEngine.model_name, "reasons": risk["reasons"], "hrv_drop_percent": risk["hrv_drop_percent"]},
                recommended_actions=["Notify user", "Alert doctor/family contact", "Recommend clinical evaluation"],
            )
        )
    audit(db, current_user, "sync_wearable", "wearable_data", reading.id)
    db.commit()
    db.refresh(reading)
    return reading


@router.get("/risk/{user_id}")
def get_cardiac_risk(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    if current_user.role == "urban_user" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Cannot view another user's risk")
    rows = db.scalars(select(WearableData).where(WearableData.user_id == user_id).order_by(WearableData.captured_at.desc()).limit(30)).all()
    return CardiacPredictionEngine().score([row.__dict__ for row in rows])
