from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user, require_roles
from app.models import Alert, AlertStatus, User
from app.schemas import AlertAction, AlertRead
from app.services.audit import audit


router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertRead])
def list_alerts(
    status: str | None = None,
    district: str | None = None,
    limit: int = 100,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[Alert]:
    query = select(Alert).order_by(Alert.created_at.desc()).limit(limit)
    if status or district:
        query = select(Alert)
        if status:
            query = query.where(Alert.status == status)
        if district:
            query = query.where(Alert.district == district)
        query = query.order_by(Alert.created_at.desc()).limit(limit)
    return list(db.scalars(query).all())


@router.post("/{alert_id}/action", response_model=AlertRead)
def action_alert(
    alert_id: int,
    payload: AlertAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("official", "admin", "doctor")),
) -> Alert:
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if payload.action == "resolve":
        alert.status = AlertStatus.RESOLVED.value
    elif payload.action == "false_positive":
        alert.status = AlertStatus.FALSE_POSITIVE.value
    elif payload.action == "acknowledge":
        alert.status = AlertStatus.ACKNOWLEDGED.value
    else:
        alert.status = AlertStatus.ACTIONED.value
        alert.recommended_actions = list(dict.fromkeys([*alert.recommended_actions, payload.action]))
    audit(db, current_user, "alert_action", "alert", alert.id, payload.model_dump())
    db.commit()
    db.refresh(alert)
    return alert
