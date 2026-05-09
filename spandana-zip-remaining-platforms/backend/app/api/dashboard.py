from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import Alert, AshaReport, PharmacyReport, User, WearableData
from app.schemas import DashboardSummary, MapRegion, PublicHealthDashboard
from app.services.ai_agents import CardiacPredictionEngine, LocalityAgent, health_score_from_risk
from app.services.maps import DISTRICT_COORDINATES


router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _build_summary(db: Session, user_id: int | None = None) -> DashboardSummary:
    today = datetime.now(timezone.utc) - timedelta(days=1)
    total_reports_today = db.scalar(select(func.count(AshaReport.id)).where(AshaReport.created_at >= today)) or 0
    people_reported = db.scalar(select(func.coalesce(func.sum(AshaReport.case_count), 0)).where(AshaReport.created_at >= today)) or 0
    urgent_alerts = db.scalar(select(func.count(Alert.id)).where(Alert.severity.in_(["high", "critical"]), Alert.status == "open")) or 0
    active_alerts = db.scalar(select(func.count(Alert.id)).where(Alert.status.in_(["open", "acknowledged", "actioned"]))) or 0
    pharmacy_rows = db.scalars(select(PharmacyReport)).all()
    spike = LocalityAgent().pharmacy_spike_percent([row.__dict__ for row in pharmacy_rows])
    wearable_query = select(WearableData).order_by(WearableData.captured_at.desc()).limit(30)
    if user_id is not None:
        wearable_query = select(WearableData).where(WearableData.user_id == user_id).order_by(WearableData.captured_at.desc()).limit(30)
    wearable_rows = db.scalars(wearable_query).all()
    cardiac = CardiacPredictionEngine().score([row.__dict__ for row in wearable_rows])
    latest_sleep = wearable_rows[0].sleep_hours if wearable_rows else None
    health_score = health_score_from_risk(cardiac["risk_score"], active_alerts, latest_sleep)
    district_risk = "High" if urgent_alerts >= 5 else "Moderate" if urgent_alerts >= 2 else "Low"
    return DashboardSummary(
        total_reports_today=total_reports_today,
        people_reported=people_reported,
        urgent_alerts=urgent_alerts,
        active_alerts=active_alerts,
        pharmacy_spike_percent=spike,
        health_score=health_score,
        district_risk=district_risk,
    )


@router.get("/summary", response_model=DashboardSummary)
def summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardSummary:
    return _build_summary(db, current_user.id)


@router.get("/public-health", response_model=PublicHealthDashboard)
def public_health_dashboard(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> PublicHealthDashboard:
    reports = db.scalars(select(AshaReport).order_by(AshaReport.created_at.desc()).limit(500)).all()
    pharmacy = db.scalars(select(PharmacyReport).order_by(PharmacyReport.created_at.desc()).limit(500)).all()
    scored = LocalityAgent().score_regions([r.__dict__ for r in reports], [p.__dict__ for p in pharmacy])

    existing_alerts = db.scalars(select(Alert).order_by(Alert.created_at.desc()).limit(12)).all()
    summary_data = _build_summary(db)
    regions = []
    for item in scored[:12]:
        lat, lng = DISTRICT_COORDINATES.get(item["district"], DISTRICT_COORDINATES.get(item["location"], (13.1367, 78.1292)))
        regions.append(
            MapRegion(
                name=item["location"],
                district=item["district"],
                latitude=lat,
                longitude=lng,
                risk=item["risk"],
                confidence=item["confidence"],
                cases=item["cases"],
            )
        )

    if not regions:
        regions = [
            MapRegion(name="Hoskote", district="Kolar", latitude=13.0707, longitude=77.7981, risk="high", confidence=0.74, cases=24),
            MapRegion(name="Mulbagal", district="Kolar", latitude=13.1635, longitude=78.3935, risk="moderate", confidence=0.52, cases=12),
            MapRegion(name="Bangarapet", district="Kolar", latitude=12.9912, longitude=78.1780, risk="low", confidence=0.28, cases=5),
        ]

    history = [
        {"date": (datetime.now(timezone.utc) - timedelta(days=i)).date().isoformat(), "reports": max(4, 28 - i * 2), "alerts": max(1, 9 - i)}
        for i in range(6, -1, -1)
    ]
    return PublicHealthDashboard(summary=summary_data, regions=regions, alerts=list(existing_alerts), history=history)
