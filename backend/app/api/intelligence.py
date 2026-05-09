from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.websocket import manager
from app.core.database import get_db
from app.deps import get_current_user, require_roles
from app.models import Alert, AshaReport, AuditLog, PharmacyReport, User, WearableData
from app.schemas import UserRead
from app.services.ai_agents import CardiacPredictionEngine, LocalityAgent
from app.services.maps import DISTRICT_COORDINATES


router = APIRouter(tags=["intelligence"])


class RoleUpdate(BaseModel):
    role: str


class NotificationCreate(BaseModel):
    title: str
    message: str
    channel: str = "push"
    district: str | None = None
    severity: str = "moderate"


class ResourceRequestCreate(BaseModel):
    request_type: str
    district: str
    location: str | None = None
    quantity: int = 1
    priority: str = "medium"
    notes: str | None = None


DISTRICT_INTEL = [
    {
        "name": "Kolar",
        "district": "Kolar",
        "latitude": 13.1367,
        "longitude": 78.1292,
        "risk": "high",
        "confidence": 0.84,
        "cases": 42,
        "population": 1536401,
        "officer": "Dr. Nandini",
        "beds_available": 46,
        "testing_teams": 5,
    },
    {
        "name": "Bengaluru Urban",
        "district": "Bengaluru Urban",
        "latitude": 12.9716,
        "longitude": 77.5946,
        "risk": "moderate",
        "confidence": 0.61,
        "cases": 31,
        "population": 9621551,
        "officer": "Dr. Meera",
        "beds_available": 212,
        "testing_teams": 13,
    },
    {
        "name": "Mysuru",
        "district": "Mysuru",
        "latitude": 12.2958,
        "longitude": 76.6394,
        "risk": "low",
        "confidence": 0.34,
        "cases": 12,
        "population": 3001127,
        "officer": "Dr. Rao",
        "beds_available": 88,
        "testing_teams": 4,
    },
    {
        "name": "Mandya",
        "district": "Mandya",
        "latitude": 12.5218,
        "longitude": 76.8951,
        "risk": "moderate",
        "confidence": 0.56,
        "cases": 19,
        "population": 1805769,
        "officer": "Dr. Kavitha",
        "beds_available": 53,
        "testing_teams": 3,
    },
    {
        "name": "Tumakuru",
        "district": "Tumakuru",
        "latitude": 13.3409,
        "longitude": 77.1010,
        "risk": "low",
        "confidence": 0.29,
        "cases": 8,
        "population": 2678980,
        "officer": "Dr. Farhan",
        "beds_available": 67,
        "testing_teams": 4,
    },
]

RESOURCE_REQUESTS: list[dict[str, Any]] = [
    {
        "id": 1,
        "request_type": "Testing team",
        "district": "Kolar",
        "location": "Hoskote",
        "quantity": 2,
        "priority": "high",
        "status": "approved",
        "notes": "Fever cluster verification",
        "created_at": datetime.now(timezone.utc).isoformat(),
    },
    {
        "id": 2,
        "request_type": "Medicine stock",
        "district": "Kolar",
        "location": "Mulbagal",
        "quantity": 120,
        "priority": "medium",
        "status": "pending",
        "notes": "ORS and fever medicines",
        "created_at": datetime.now(timezone.utc).isoformat(),
    },
]

NOTIFICATIONS: list[dict[str, Any]] = [
    {
        "id": 1,
        "title": "Dengue watch active",
        "message": "Hoskote and Mulbagal are under 7-day fever surveillance.",
        "channel": "push",
        "district": "Kolar",
        "severity": "high",
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    },
    {
        "id": 2,
        "title": "ASHA follow-up reminders",
        "message": "Five family visits are due before 5 PM today.",
        "channel": "sms",
        "district": "Kolar",
        "severity": "moderate",
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    },
]


def _trend(days: int = 10) -> list[dict[str, Any]]:
    today = datetime.now(timezone.utc).date()
    return [
        {
            "date": (today - timedelta(days=days - index - 1)).isoformat(),
            "reports": 18 + index * 3 + (index % 2) * 4,
            "alerts": 2 + index // 2,
            "pharmacy": 42 + index * 9,
            "wearable": 18 + index * 2,
            "prediction": round(0.22 + index * 0.055, 2),
        }
        for index in range(days)
    ]


def _district_regions(db: Session) -> list[dict[str, Any]]:
    reports = db.scalars(select(AshaReport).order_by(AshaReport.created_at.desc()).limit(500)).all()
    pharmacy = db.scalars(select(PharmacyReport).order_by(PharmacyReport.created_at.desc()).limit(500)).all()
    scored = LocalityAgent().score_regions([r.__dict__ for r in reports], [p.__dict__ for p in pharmacy])
    regions: list[dict[str, Any]] = []
    for item in scored:
        lat, lng = DISTRICT_COORDINATES.get(item["location"], DISTRICT_COORDINATES.get(item["district"], (13.1367, 78.1292)))
        regions.append(
            {
                "name": item["location"],
                "district": item["district"],
                "latitude": lat,
                "longitude": lng,
                "risk": item["risk"],
                "confidence": item["confidence"],
                "cases": item["cases"],
            }
        )
    known = {region["name"] for region in regions}
    for district in DISTRICT_INTEL:
        if district["name"] not in known:
            regions.append(district)
    return regions


@router.get("/users", response_model=list[UserRead])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "official")),
) -> list[User]:
    return list(db.scalars(select(User).order_by(User.created_at.desc())).all())


@router.patch("/users/{user_id}/role", response_model=UserRead)
def update_user_role(
    user_id: int,
    payload: RoleUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.role = payload.role
    db.commit()
    db.refresh(user)
    return user


@router.get("/villages")
def villages(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(AshaReport).order_by(AshaReport.created_at.desc())).all()
    villages: dict[str, dict[str, Any]] = {}
    for row in rows:
        key = row.village or row.district or "Unknown"
        villages[key] = {
            "name": key,
            "district": row.district or "Kolar",
            "latitude": row.latitude or DISTRICT_COORDINATES.get(key, DISTRICT_COORDINATES["Kolar"])[0],
            "longitude": row.longitude or DISTRICT_COORDINATES.get(key, DISTRICT_COORDINATES["Kolar"])[1],
            "risk": row.severity,
            "cases": villages.get(key, {}).get("cases", 0) + row.case_count,
            "last_report": row.created_at.isoformat(),
        }
    for name in ["Hoskote", "Mulbagal", "Bangarapet", "Malur"]:
        villages.setdefault(
            name,
            {
                "name": name,
                "district": "Kolar",
                "latitude": DISTRICT_COORDINATES.get(name, DISTRICT_COORDINATES["Kolar"])[0],
                "longitude": DISTRICT_COORDINATES.get(name, DISTRICT_COORDINATES["Kolar"])[1],
                "risk": "low" if name == "Malur" else "moderate",
                "cases": 4 if name == "Malur" else 10,
                "last_report": datetime.now(timezone.utc).isoformat(),
            },
        )
    return list(villages.values())


@router.get("/maps/districts")
def district_map(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    return _district_regions(db)


@router.get("/analytics/districts")
def district_analytics(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, Any]:
    return {
        "regions": _district_regions(db),
        "timeline": _trend(14),
        "diseases": [
            {"name": "Dengue-like fever", "cases": 42, "confidence": 0.84},
            {"name": "Acute diarrheal disease", "cases": 19, "confidence": 0.61},
            {"name": "Respiratory infection", "cases": 28, "confidence": 0.67},
        ],
        "response": [
            {"metric": "Testing teams deployed", "value": 7},
            {"metric": "SMS alerts sent", "value": 12480},
            {"metric": "Medicine kits moved", "value": 420},
        ],
    }


@router.get("/ai/predictions")
def ai_predictions(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, Any]:
    regions = _district_regions(db)
    return {
        "forecasts": [
            {
                "district": region["district"],
                "location": region["name"],
                "disease": "Dengue-like fever" if region["risk"] in {"high", "critical"} else "Seasonal fever",
                "probability": region["confidence"],
                "lead_time_days": 6 if region["risk"] in {"high", "critical"} else 4,
                "drivers": ["ASHA symptom cluster", "Pharmacy fever spike", "Wearable stress anomalies"],
            }
            for region in regions[:6]
        ],
        "model_outputs": {
            "symptom_extraction": {"precision": 0.91, "recall": 0.88, "latest_terms": ["fever", "cough", "rash"]},
            "risk_scoring": {"score": 0.78, "level": "high", "confidence": 0.84},
            "mental_health": {"risk": 0.31, "signals": ["stress tone", "sleep disruption"]},
            "hrv_anomaly": {"drop_percent": 18.4, "affected_users": 128},
        },
        "lead_time": _trend(8),
    }


@router.get("/wearables/trends")
def wearable_trends(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> dict[str, Any]:
    rows = db.scalars(select(WearableData).order_by(WearableData.captured_at.desc()).limit(200)).all()
    risk = CardiacPredictionEngine().score([row.__dict__ for row in rows])
    return {
        "trend": _trend(12),
        "risk": risk,
        "metrics": [
            {"label": "HRV anomalies", "value": 128, "change": "+18%"},
            {"label": "Sleep disruption", "value": 342, "change": "+11%"},
            {"label": "Stress index", "value": 61, "change": "+7%"},
        ],
    }


@router.get("/notifications")
def notifications(_: User = Depends(get_current_user)) -> list[dict[str, Any]]:
    return NOTIFICATIONS


@router.post("/notifications")
async def create_notification(
    payload: NotificationCreate,
    _: User = Depends(require_roles("official", "admin", "asha", "urban_user", "doctor")),
) -> dict[str, Any]:
    notification = {
        "id": len(NOTIFICATIONS) + 1,
        **payload.model_dump(),
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    NOTIFICATIONS.insert(0, notification)
    await manager.broadcast({"type": "notification", "message": payload.message, "notification": notification})
    return notification


@router.get("/resource-requests")
def resource_requests(_: User = Depends(require_roles("official", "admin"))) -> list[dict[str, Any]]:
    return RESOURCE_REQUESTS


@router.post("/resource-requests")
async def create_resource_request(
    payload: ResourceRequestCreate,
    _: User = Depends(require_roles("official", "admin")),
) -> dict[str, Any]:
    request = {
        "id": len(RESOURCE_REQUESTS) + 1,
        **payload.model_dump(),
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    RESOURCE_REQUESTS.insert(0, request)
    await manager.broadcast({"type": "resource_request", "message": f"{payload.request_type} requested for {payload.district}"})
    return request


@router.get("/admin/system")
def admin_system(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
) -> dict[str, Any]:
    total_users = db.scalar(select(func.count(User.id))) or 0
    total_reports = db.scalar(select(func.count(AshaReport.id))) or 0
    active_alerts = db.scalar(select(func.count(Alert.id)).where(Alert.status.in_(["open", "acknowledged", "actioned"]))) or 0
    return {
        "total_users": total_users,
        "total_reports": total_reports,
        "active_alerts": active_alerts,
        "api_health": 99.96,
        "server_status": "healthy",
        "database": "PostgreSQL-ready SQLAlchemy / local SQLite",
        "uptime": "18d 04h",
        "queue_depth": 3,
    }


@router.get("/admin/api-monitoring")
def api_monitoring(_: User = Depends(require_roles("admin"))) -> dict[str, Any]:
    endpoints = [
        ("/auth/verify-otp", 72, 99.9),
        ("/dashboard/public-health", 128, 99.7),
        ("/asha-reports", 164, 99.8),
        ("/alerts", 48, 100.0),
        ("/wearables/sync", 212, 99.5),
    ]
    return {
        "timeline": _trend(12),
        "endpoints": [
            {"path": path, "response_ms": response_ms, "uptime": uptime, "status": "operational"}
            for path, response_ms, uptime in endpoints
        ],
    }


@router.get("/admin/data-sources")
def data_sources(_: User = Depends(require_roles("admin"))) -> list[dict[str, Any]]:
    return [
        {"name": "ASHA voice and web reports", "type": "field", "health": 98, "last_sync": "2 min ago", "records_today": 156},
        {"name": "Pharmacy category feeds", "type": "pharmacy", "health": 94, "last_sync": "5 min ago", "records_today": 284},
        {"name": "Wearable trend feeds", "type": "wearable", "health": 91, "last_sync": "8 min ago", "records_today": 1248},
        {"name": "Bhashini speech adapter", "type": "integration", "health": 96, "last_sync": "12 min ago", "records_today": 43},
        {"name": "Twilio / Exotel SMS", "type": "communication", "health": 99, "last_sync": "1 min ago", "records_today": 12912},
    ]


@router.get("/admin/audit-logs")
def audit_logs(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
) -> list[dict[str, Any]]:
    rows = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(50)).all()
    if rows:
        return [
            {
                "id": row.id,
                "actor_id": row.actor_id,
                "action": row.action,
                "entity": row.entity,
                "entity_id": row.entity_id,
                "metadata": row.metadata_json,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ]
    return [
        {
            "id": 1,
            "actor_id": None,
            "action": "login",
            "entity": "auth",
            "entity_id": "demo-admin",
            "metadata": {"method": "otp"},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    ]


@router.get("/admin/integrations")
def integrations(_: User = Depends(require_roles("admin"))) -> list[dict[str, Any]]:
    return [
        {"name": "Twilio / Exotel", "status": "configured", "latency_ms": 82, "purpose": "SMS and voice alerts"},
        {"name": "Bhashini", "status": "ready", "latency_ms": 180, "purpose": "Speech-to-text and translation"},
        {"name": "ABDM / EHR APIs", "status": "sandbox", "latency_ms": 240, "purpose": "Hospital records"},
        {"name": "Map services", "status": "openstreetmap", "latency_ms": 96, "purpose": "District risk mapping"},
    ]
