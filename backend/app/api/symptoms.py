from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import SymptomLog, User
from app.schemas import SymptomLogCreate, SymptomLogRead
from app.services.audit import audit


router = APIRouter(prefix="/symptoms", tags=["symptoms"])


@router.post("", response_model=SymptomLogRead)
def log_symptoms(
    payload: SymptomLogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SymptomLog:
    user_id = payload.user_id or current_user.id
    if current_user.role == "urban_user" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Cannot log symptoms for another user")
    log = SymptomLog(user_id=user_id, symptoms=payload.symptoms, severity=payload.severity, notes=payload.notes)
    db.add(log)
    audit(db, current_user, "log_symptoms", "symptom_log")
    db.commit()
    db.refresh(log)
    return log


@router.get("", response_model=list[SymptomLogRead])
def list_symptoms(
    user_id: int | None = None,
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[SymptomLog]:
    query = select(SymptomLog).order_by(SymptomLog.created_at.desc()).limit(limit)
    if current_user.role == "urban_user":
        query = select(SymptomLog).where(SymptomLog.user_id == current_user.id).order_by(SymptomLog.created_at.desc()).limit(limit)
    elif user_id is not None:
        query = select(SymptomLog).where(SymptomLog.user_id == user_id).order_by(SymptomLog.created_at.desc()).limit(limit)
    return list(db.scalars(query).all())
