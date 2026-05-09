from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class UserCreate(BaseModel):
    phone: str
    role: Literal["asha", "urban_user", "official", "pharmacy", "doctor", "admin"] = "urban_user"
    name: str | None = None
    location: str | None = None
    district: str | None = None
    language: str = "en"
    age: int | None = None
    gender: str | None = None
    allergies: list[str] = Field(default_factory=list)
    medications: list[str] = Field(default_factory=list)
    diseases: list[str] = Field(default_factory=list)
    wearable_consent: bool = False


class UserRead(UserCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class OTPRequest(BaseModel):
    phone: str
    channel: Literal["sms", "voice", "demo"] = "sms"


class OTPVerify(BaseModel):
    phone: str
    code: str
    role: Literal["asha", "urban_user", "official", "pharmacy", "doctor", "admin"] = "urban_user"
    name: str | None = None
    location: str | None = None
    district: str | None = None
    language: str = "en"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class AshaReportCreate(BaseModel):
    transcription: str
    village: str | None = None
    district: str | None = None
    language: str = "en"
    audio_url: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class AshaReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asha_worker_id: int | None
    transcription: str
    symptoms: list[str]
    village: str | None
    district: str | None
    severity: str
    case_count: int
    urgency: bool
    language: str
    audio_url: str | None
    photo_path: str | None
    photo_analysis: dict[str, Any] | None
    mental_health_risk: float
    latitude: float | None
    longitude: float | None
    verified_status: str
    created_at: datetime


class PharmacyReportCreate(BaseModel):
    medicine_category: str
    quantity: int = Field(ge=0)
    location: str
    district: str | None = None
    source: str = "api"


class PharmacyReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    pharmacy_id: int | None
    medicine_category: str
    quantity: int
    location: str
    district: str | None
    source: str
    created_at: datetime


class SMSPharmacyIngest(BaseModel):
    body: str = Field(examples=["FEVER 20 HOSKOTE"])
    from_phone: str | None = None


class WearableDataCreate(BaseModel):
    user_id: int
    hrv: float | None = None
    sleep_hours: float | None = None
    heart_rate: float | None = None
    activity_steps: int | None = None
    stress: float | None = None
    source: str = "manual"
    captured_at: datetime | None = None


class WearableDataRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    hrv: float | None
    sleep_hours: float | None
    heart_rate: float | None
    activity_steps: int | None
    stress: float | None
    source: str
    captured_at: datetime


class SymptomLogCreate(BaseModel):
    user_id: int | None = None
    symptoms: list[str]
    severity: str = "low"
    notes: str | None = None


class SymptomLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int | None
    symptoms: list[str]
    severity: str
    notes: str | None
    created_at: datetime


class AlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    title: str
    severity: str
    district: str | None
    location: str | None
    confidence: float
    status: str
    lead_time_days: int
    source_breakdown: dict[str, Any]
    recommended_actions: list[str]
    created_at: datetime


class AlertAction(BaseModel):
    action: Literal["deploy_testing", "request_fogging", "send_public_sms", "request_stock", "acknowledge", "resolve", "false_positive"]
    notes: str | None = None


class CarePlanCreate(BaseModel):
    user_id: int
    symptoms: list[str] = Field(default_factory=list)
    diseases: list[str] = Field(default_factory=list)
    medications: list[str] = Field(default_factory=list)


class CarePlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    recommendations: list[str]
    reminders: list[dict[str, Any]]
    family_alert: bool
    created_at: datetime


class DashboardSummary(BaseModel):
    total_reports_today: int
    people_reported: int
    urgent_alerts: int
    active_alerts: int
    pharmacy_spike_percent: float
    health_score: int
    district_risk: str


class MapRegion(BaseModel):
    name: str
    district: str
    latitude: float
    longitude: float
    risk: Literal["low", "moderate", "high", "critical"]
    confidence: float
    cases: int


class PublicHealthDashboard(BaseModel):
    summary: DashboardSummary
    regions: list[MapRegion]
    alerts: list[AlertRead]
    history: list[dict[str, Any]]
