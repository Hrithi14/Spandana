import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user, require_roles
from app.models import Alert, PharmacyReport, User
from app.schemas import PharmacyReportCreate, PharmacyReportRead, SMSPharmacyIngest
from app.services.audit import audit


router = APIRouter(prefix="/pharmacy", tags=["pharmacy"])


@router.post("/reports", response_model=PharmacyReportRead)
def create_pharmacy_report(
    payload: PharmacyReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("pharmacy", "official", "admin")),
) -> PharmacyReport:
    report = PharmacyReport(
        pharmacy_id=current_user.id,
        medicine_category=payload.medicine_category.lower(),
        quantity=payload.quantity,
        location=payload.location,
        district=payload.district,
        source=payload.source,
    )
    db.add(report)
    if payload.quantity >= 20 and payload.medicine_category.lower() in {"fever", "cough", "ors", "antibiotic"}:
        db.add(
            Alert(
                type="pharmacy_spike",
                title=f"{payload.medicine_category.title()} medicine spike in {payload.location}",
                severity="high" if payload.quantity >= 50 else "moderate",
                district=payload.district,
                location=payload.location,
                confidence=min(0.95, 0.45 + payload.quantity / 100),
                lead_time_days=5,
                source_breakdown={"pharmacy_quantity": payload.quantity, "category": payload.medicine_category},
                recommended_actions=["Review pharmacy trend", "Compare ASHA reports", "Prepare medicine stock"],
            )
        )
    audit(db, current_user, "create_pharmacy_report", "pharmacy_report")
    db.commit()
    db.refresh(report)
    return report


@router.post("/sms", response_model=PharmacyReportRead)
def ingest_sms(
    payload: SMSPharmacyIngest,
    db: Session = Depends(get_db),
) -> PharmacyReport:
    match = re.match(r"^\s*([A-Za-z_ -]+)\s+(\d+)(?:\s+(.+))?\s*$", payload.body)
    if not match:
        raise HTTPException(status_code=400, detail="Use SMS format: FEVER 20 HOSKOTE")
    category, quantity, location = match.group(1), int(match.group(2)), match.group(3) or "Unknown"
    user = db.scalar(select(User).where(User.phone == payload.from_phone)) if payload.from_phone else None
    report = PharmacyReport(
        pharmacy_id=user.id if user else None,
        medicine_category=category.lower().strip(),
        quantity=quantity,
        location=location.strip(),
        district=location.strip(),
        source="sms",
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


@router.get("/reports", response_model=list[PharmacyReportRead])
def list_pharmacy_reports(
    limit: int = 100,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[PharmacyReport]:
    return list(db.scalars(select(PharmacyReport).order_by(PharmacyReport.created_at.desc()).limit(limit)).all())
