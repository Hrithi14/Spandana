from html import escape
from pathlib import Path
from urllib.parse import urlparse
from uuid import uuid4

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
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
from app.services.speech import SpeechService


router = APIRouter(prefix="/asha-reports", tags=["asha reports"])


def _clean_phone(phone: str | None) -> str | None:
    if not phone:
        return None
    return phone.strip().strip('"').replace(" ", "")


def _pick_webhook_value(values: dict[str, str], *names: str) -> str | None:
    lower_map = {key.lower(): value for key, value in values.items()}
    for name in names:
        value = lower_map.get(name.lower())
        if value:
            return value.strip().strip('"')
    return None


async def _webhook_values(request: Request) -> dict[str, str]:
    if request.method.upper() == "GET":
        return {key: value for key, value in request.query_params.multi_items()}
    form = await request.form()
    return {key: str(value) for key, value in form.multi_items()}


def _voice_callback_url(path: str) -> str:
    settings = get_settings()
    route = f"{settings.api_v1_prefix}/asha-reports{path}"
    if settings.public_base_url:
        return f"{settings.public_base_url.rstrip('/')}{route}"
    return route


def _twiml_response(*verbs: str) -> Response:
    body = '<?xml version="1.0" encoding="UTF-8"?><Response>' + "".join(verbs) + "</Response>"
    return Response(content=body, media_type="application/xml")


def _say(text: str) -> str:
    return f'<Say language="en-IN" voice="alice">{escape(text)}</Say>'


def _record_call_prompt() -> str:
    settings = get_settings()
    action_url = escape(_voice_callback_url("/call/thanks"))
    callback_url = escape(_voice_callback_url("/call/recording"))
    max_length = max(30, settings.voice_recording_max_seconds)
    return (
        f'<Record action="{action_url}" method="POST" recordingStatusCallback="{callback_url}" '
        f'recordingStatusCallbackMethod="POST" recordingStatusCallbackEvent="completed" '
        f'maxLength="{max_length}" finishOnKey="#" playBeep="true" trim="trim-silence" />'
    )


def _recording_media_url(recording_url: str) -> str:
    parsed = urlparse(recording_url)
    suffix = Path(parsed.path).suffix.lower()
    if suffix in {".wav", ".mp3"}:
        return recording_url
    return f"{recording_url}.wav"


async def _download_call_recording(recording_url: str, call_sid: str | None) -> Path | None:
    settings = get_settings()
    recordings_dir = settings.media_dir / "call-recordings"
    recordings_dir.mkdir(parents=True, exist_ok=True)
    media_url = _recording_media_url(recording_url)
    suffix = Path(urlparse(media_url).path).suffix or ".wav"
    target = recordings_dir / f"{call_sid or uuid4().hex}{suffix}"
    auth = None
    if "twilio.com" in media_url and settings.twilio_account_sid and settings.twilio_auth_token:
        auth = (settings.twilio_account_sid, settings.twilio_auth_token)
    try:
        async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
            response = await client.get(media_url, auth=auth)
            response.raise_for_status()
    except httpx.HTTPError:
        return None
    target.write_bytes(response.content)
    return target


async def _translated_report_text(
    *,
    transcription: str | None,
    recording_url: str | None,
    call_sid: str | None,
    language: str,
) -> str:
    speech = SpeechService()
    if transcription:
        return await speech.translate_text(transcription, language, "en")
    if recording_url:
        if not speech.settings.bhashini_api_key:
            return "Voice report received. Transcription is pending; configure BHASHINI_API_KEY to translate call recordings automatically."
        audio_path = await _download_call_recording(recording_url, call_sid)
        if audio_path:
            _, translated = await speech.transcribe_and_translate_audio(audio_path, language, "en")
            if translated:
                return translated
    return "Voice report received. Transcription is pending; configure BHASHINI_API_KEY to translate call recordings automatically."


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
    audio_url: str | None = Form(default=None),
    db: Session = Depends(get_db),
) -> AshaReport:
    from_phone = _clean_phone(from_phone)
    user = db.scalar(select(User).where(User.phone == from_phone)) if from_phone else None
    source_language = language or (user.language if user else get_settings().voice_default_language)
    translated = await SpeechService().translate_text(transcription, source_language, "en")
    payload = AshaReportCreate(transcription=translated, village=village, district=district, language=source_language, audio_url=audio_url)
    return await _build_report(payload, db, user)


@router.api_route("/call", methods=["GET", "POST"], response_class=Response)
async def start_voice_call(request: Request) -> Response:
    values = await _webhook_values(request)
    from_phone = _clean_phone(_pick_webhook_value(values, "From", "CallFrom", "from", "callfrom"))
    prompt = (
        "Namaste. This is Spandana. Please say the village name, number of people, and symptoms after the beep. "
        "You can speak in your local language. Press hash when finished."
    )
    return _twiml_response(_say(prompt), _record_call_prompt(), _say("No report was recorded. Please call again."))


@router.api_route("/call/thanks", methods=["GET", "POST"], response_class=Response)
async def voice_call_thanks() -> Response:
    return _twiml_response(_say("Thank you. Your voice report is being translated and saved in Spandana."))


@router.api_route("/call/recording", methods=["GET", "POST"], response_class=Response)
async def voice_call_recording(request: Request, db: Session = Depends(get_db)) -> Response:
    values = await _webhook_values(request)
    recording_status = _pick_webhook_value(values, "RecordingStatus", "recordingstatus")
    if recording_status and recording_status.lower() != "completed":
        return Response(content="ignored", media_type="text/plain")

    recording_url = _pick_webhook_value(values, "RecordingUrl", "recordingurl", "stream[recordingurl]")
    transcription = _pick_webhook_value(values, "SpeechResult", "Transcription", "transcription")
    from_phone = _clean_phone(_pick_webhook_value(values, "From", "CallFrom", "from", "callfrom"))
    call_sid = _pick_webhook_value(values, "CallSid", "callsid")
    village = _pick_webhook_value(values, "village", "Village")
    district = _pick_webhook_value(values, "district", "District")
    user = db.scalar(select(User).where(User.phone == from_phone)) if from_phone else None
    language = _pick_webhook_value(values, "language", "Language") or (user.language if user else get_settings().voice_default_language)

    audio_urls = {recording_url, _recording_media_url(recording_url)} if recording_url else set()
    existing = db.scalar(select(AshaReport).where(AshaReport.audio_url.in_(audio_urls))) if audio_urls else None
    if existing:
        return Response(content="already saved", media_type="text/plain")

    translated = await _translated_report_text(
        transcription=transcription,
        recording_url=recording_url,
        call_sid=call_sid,
        language=language,
    )
    payload = AshaReportCreate(
        transcription=translated,
        village=village,
        district=district or (user.district if user else None),
        language=language,
        audio_url=recording_url,
    )
    await _build_report(payload, db, user)
    return Response(content="saved", media_type="text/plain")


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
