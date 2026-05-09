from datetime import datetime, timezone
from enum import StrEnum
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy import JSON as SAJSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserRole(StrEnum):
    ASHA = "asha"
    URBAN_USER = "urban_user"
    OFFICIAL = "official"
    PHARMACY = "pharmacy"
    DOCTOR = "doctor"
    ADMIN = "admin"


class AlertStatus(StrEnum):
    OPEN = "open"
    ACKNOWLEDGED = "acknowledged"
    ACTIONED = "actioned"
    RESOLVED = "resolved"
    FALSE_POSITIVE = "false_positive"


class Severity(StrEnum):
    LOW = "low"
    MODERATE = "moderate"
    HIGH = "high"
    CRITICAL = "critical"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    phone: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    role: Mapped[str] = mapped_column(String(32), default=UserRole.URBAN_USER.value, index=True)
    name: Mapped[str | None] = mapped_column(String(120))
    location: Mapped[str | None] = mapped_column(String(180), index=True)
    district: Mapped[str | None] = mapped_column(String(120), index=True)
    language: Mapped[str] = mapped_column(String(16), default="en")
    age: Mapped[int | None] = mapped_column(Integer)
    gender: Mapped[str | None] = mapped_column(String(32))
    allergies: Mapped[list[str]] = mapped_column(SAJSON, default=list)
    medications: Mapped[list[str]] = mapped_column(SAJSON, default=list)
    diseases: Mapped[list[str]] = mapped_column(SAJSON, default=list)
    wearable_consent: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    reports: Mapped[list["AshaReport"]] = relationship(back_populates="asha_worker")
    wearable_data: Mapped[list["WearableData"]] = relationship(back_populates="user")
    care_plans: Mapped[list["CarePlan"]] = relationship(back_populates="user")


class OTPCode(Base):
    __tablename__ = "otp_codes"

    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(String(32), index=True)
    code_hash: Mapped[str] = mapped_column(String(255))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    consumed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AshaReport(Base):
    __tablename__ = "asha_reports"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    asha_worker_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    transcription: Mapped[str] = mapped_column(Text)
    symptoms: Mapped[list[str]] = mapped_column(SAJSON, default=list)
    village: Mapped[str | None] = mapped_column(String(120), index=True)
    district: Mapped[str | None] = mapped_column(String(120), index=True)
    severity: Mapped[str] = mapped_column(String(32), default=Severity.LOW.value)
    case_count: Mapped[int] = mapped_column(Integer, default=1)
    urgency: Mapped[bool] = mapped_column(Boolean, default=False)
    language: Mapped[str] = mapped_column(String(16), default="en")
    audio_url: Mapped[str | None] = mapped_column(String(500))
    photo_path: Mapped[str | None] = mapped_column(String(500))
    photo_analysis: Mapped[dict[str, Any] | None] = mapped_column(SAJSON)
    mental_health_risk: Mapped[float] = mapped_column(Float, default=0.0)
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    verified_status: Mapped[str] = mapped_column(String(32), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    asha_worker: Mapped[User | None] = relationship(back_populates="reports")


class PharmacyReport(Base):
    __tablename__ = "pharmacy_reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    pharmacy_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    medicine_category: Mapped[str] = mapped_column(String(120), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    location: Mapped[str] = mapped_column(String(180), index=True)
    district: Mapped[str | None] = mapped_column(String(120), index=True)
    source: Mapped[str] = mapped_column(String(32), default="api")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class WearableData(Base):
    __tablename__ = "wearable_data"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hrv: Mapped[float | None] = mapped_column(Float)
    sleep_hours: Mapped[float | None] = mapped_column(Float)
    heart_rate: Mapped[float | None] = mapped_column(Float)
    activity_steps: Mapped[int | None] = mapped_column(Integer)
    stress: Mapped[float | None] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(80), default="manual")
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    user: Mapped[User] = relationship(back_populates="wearable_data")


class SymptomLog(Base):
    __tablename__ = "symptom_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    symptoms: Mapped[list[str]] = mapped_column(SAJSON, default=list)
    severity: Mapped[str] = mapped_column(String(32), default=Severity.LOW.value)
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str] = mapped_column(String(80), index=True)
    title: Mapped[str] = mapped_column(String(240))
    severity: Mapped[str] = mapped_column(String(32), default=Severity.LOW.value, index=True)
    district: Mapped[str | None] = mapped_column(String(120), index=True)
    location: Mapped[str | None] = mapped_column(String(180), index=True)
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(32), default=AlertStatus.OPEN.value, index=True)
    lead_time_days: Mapped[int] = mapped_column(Integer, default=0)
    source_breakdown: Mapped[dict[str, Any]] = mapped_column(SAJSON, default=dict)
    recommended_actions: Mapped[list[str]] = mapped_column(SAJSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class CarePlan(Base):
    __tablename__ = "care_plans"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    recommendations: Mapped[list[str]] = mapped_column(SAJSON, default=list)
    reminders: Mapped[list[dict[str, Any]]] = mapped_column(SAJSON, default=list)
    family_alert: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped[User] = relationship(back_populates="care_plans")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(String(120), index=True)
    entity: Mapped[str] = mapped_column(String(120))
    entity_id: Mapped[str | None] = mapped_column(String(80))
    metadata_json: Mapped[dict[str, Any]] = mapped_column(SAJSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
