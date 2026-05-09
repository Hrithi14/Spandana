from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import CarePlan, User
from app.schemas import CarePlanCreate, CarePlanRead
from app.services.ai_agents import WellnessAgent
from app.services.audit import audit


router = APIRouter(prefix="/care-plans", tags=["care plans"])


@router.post("/generate", response_model=CarePlanRead)
def generate_care_plan(
    payload: CarePlanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CarePlan:
    if current_user.role == "urban_user" and current_user.id != payload.user_id:
        raise HTTPException(status_code=403, detail="Cannot create care plan for another user")
    plan_data = WellnessAgent().build_plan(payload.symptoms, payload.diseases, payload.medications)
    plan = CarePlan(user_id=payload.user_id, **plan_data)
    db.add(plan)
    audit(db, current_user, "generate_care_plan", "care_plan")
    db.commit()
    db.refresh(plan)
    return plan


@router.get("/{user_id}", response_model=list[CarePlanRead])
def list_care_plans(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[CarePlan]:
    if current_user.role == "urban_user" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Cannot view another user's care plans")
    return list(db.scalars(select(CarePlan).where(CarePlan.user_id == user_id).order_by(CarePlan.created_at.desc())).all())
