from fastapi import APIRouter

from app.api import alerts, auth, care_plans, dashboard, intelligence, pharmacy, reports, symptoms, wearables, websocket


api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(reports.router)
api_router.include_router(pharmacy.router)
api_router.include_router(wearables.router)
api_router.include_router(alerts.router)
api_router.include_router(care_plans.router)
api_router.include_router(symptoms.router)
api_router.include_router(dashboard.router)
api_router.include_router(intelligence.router)
api_router.include_router(websocket.router)
