from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.api.websocket import manager
from app.deps import get_current_user, require_roles
from app.models import Alert, AshaReport, Severity, User
from app.schemas import AshaReportCreate, AshaReportRead
from app.services.ai_agents import DiagnosticAgent, MentalHealthDetectionEngine, ReportVisionAnalyzer
from app.services.audit import audit
from app.services.maps import MapService
from app.services.notifications import SMSService


router = APIRouter(prefix="/asha-reports", tags=["asha reports"])


async def _build_report(
    payload: AshaReportCreate,
    db: Session,
    current_user: User | None,
    photo_path: str | None = None,
    photo_analysis: dict | None = None,
) -> AshaReport:
    diagnostic = DiagnosticAgent().extract(payload.transcription)
    mental_health_risk = MentalHealthDetectionEngine().score(payload.transcription)
    village = payload.village or diagnostic.possible_location
    geo = await MapService().geocode(village, payload.district)
    report = AshaReport(
        asha_worker_id=current_user.id if current_user else None,
        transcription=payload.transcription,
        symptoms=diagnostic.symptoms,
        village=village,
        district=payload.district,
        severity=diagnostic.severity,
        case_count=diagnostic.case_count,
        urgency=diagnostic.urgency,
        language=payload.language,
        audio_url=payload.audio_url,
        photo_path=photo_path,
        photo_analysis=photo_analysis,
        mental_health_risk=mental_health_risk,
        latitude=payload.latitude or geo.latitude,
        longitude=payload.longitude or geo.longitude,
    )
    db.add(report)
    db.flush()
    created_alerts: list[Alert] = []

    if report.urgency or report.severity in {Severity.HIGH.value, Severity.CRITICAL.value}:
        alert = Alert(
            type="clinical_triage",
            title=f"Urgent report from {report.village or report.district or 'unknown area'}",
            severity=report.severity,
            district=report.district,
            location=report.village,
            confidence=0.82 if report.urgency else 0.68,
            lead_time_days=0,
            source_breakdown={"asha_report_id": report.id, "symptoms": report.symptoms, "cases": report.case_count},
            recommended_actions=["Call ASHA worker", "Dispatch nearest medical team", "Send care instructions by SMS"],
        )
        db.add(alert)
        created_alerts.append(alert)
        if current_user and current_user.phone:
            SMSService().send_sms(current_user.phone, "Spandana: urgent case logged. Medical officer review has been triggered.")

    if mental_health_risk >= 0.55:
        mental_alert = Alert(
            type="mental_health",
            title=f"Mental health support recommended in {report.village or report.district or 'reported area'}",
            severity="moderate",
            district=report.district,
            location=report.village,
            confidence=mental_health_risk,
            lead_time_days=0,
            source_breakdown={"asha_report_id": report.id, "model": MentalHealthDetectionEngine.model_name},
            recommended_actions=["Notify ASHA worker", "Recommend counselor follow-up"],
        )
        db.add(mental_alert)
        created_alerts.append(mental_alert)
    audit(db, current_user, "create_report", "asha_report", report.id)
    db.commit()
    db.refresh(report)
    await manager.broadcast(
        {
            "type": "report_created",
            "message": f"New ASHA report received from {report.village or report.district or 'field worker'}",
            "report_id": report.id,
            "alerts_created": len(created_alerts),
        }
    )
    return report


@router.post("", response_model=AshaReportRead)
async def create_report(
    payload: AshaReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("asha", "official", "admin")),
) -> AshaReport:
    return await _build_report(payload, db, current_user)


@router.post("/voice-webhook", response_model=AshaReportRead)
async def voice_webhook(
    transcription: str = Form(...),
    from_phone: str | None = Form(default=None),
    village: str | None = Form(default=None),
    district: str | None = Form(default=None),
    language: str = Form(default="en"),
    db: Session = Depends(get_db),
) -> AshaReport:
    user = db.scalar(select(User).where(User.phone == from_phone)) if from_phone else None
    payload = AshaReportCreate(transcription=transcription, village=village, district=district, language=language)
    return await _build_report(payload, db, user)


@router.post("/upload-photo", response_model=AshaReportRead)
async def upload_report_photo(
    file: UploadFile = File(...),
    transcription: str = Form(default="Uploaded medical report photo for AI review"),
    village: str | None = Form(default=None),
    district: str | None = Form(default=None),
    language: str = Form(default="en"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("asha", "official", "admin")),
) -> AshaReport:
    settings = get_settings()
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image uploads are supported")
    suffix = Path(file.filename or "report.jpg").suffix or ".jpg"
    target = settings.media_dir / f"report-{uuid4().hex}{suffix}"
    target.write_bytes(await file.read())
    analysis = ReportVisionAnalyzer().analyze(target)
    payload = AshaReportCreate(transcription=transcription, village=village, district=district, language=language)
    return await _build_report(payload, db, current_user, str(target), analysis)


@router.get("", response_model=list[AshaReportRead])
def list_reports(
    district: str | None = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[AshaReport]:
    query = select(AshaReport).order_by(AshaReport.created_at.desc()).limit(limit)
    if district:
        query = select(AshaReport).where(AshaReport.district == district).order_by(AshaReport.created_at.desc()).limit(limit)
    return list(db.scalars(query).all())


@router.post("/{report_id}/verify", response_model=AshaReportRead)
def verify_report(
    report_id: int,
    status: str = "verified",
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("official", "admin")),
) -> AshaReport:
    report = db.get(AshaReport, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    report.verified_status = status
    audit(db, current_user, "verify_report", "asha_report", report.id, {"status": status})
    db.commit()
    db.refresh(report)
    return report
