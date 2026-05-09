from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import SymptomLog, User
from app.schemas import SymptomLogCreate
from app.services.audit import audit


router = APIRouter(prefix="/symptoms", tags=["symptoms"])


@router.post("")
def log_symptoms(
    payload: SymptomLogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    user_id = payload.user_id or current_user.id
    if current_user.role == "urban_user" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Cannot log symptoms for another user")
    log = SymptomLog(user_id=user_id, symptoms=payload.symptoms, severity=payload.severity, notes=payload.notes)
    db.add(log)
    audit(db, current_user, "log_symptoms", "symptom_log")
    db.commit()
    return {"id": log.id, "message": "Symptoms logged"}
