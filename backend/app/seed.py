from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Alert, AshaReport, CarePlan, PharmacyReport, User, WearableData


def seed_demo_data(db: Session) -> None:
    def ensure_user(phone: str, **values) -> User:
        user = db.scalar(select(User).where(User.phone == phone))
        if user:
            for key, value in values.items():
                if getattr(user, key) in (None, "", [], False) and value not in (None, "", [], False):
                    setattr(user, key, value)
            return user
        user = User(phone=phone, **values)
        db.add(user)
        db.flush()
        return user

    asha = ensure_user("+919900000001", role="asha", name="Sunita", location="Hoskote Village", district="Kolar", language="kn")
    urban = ensure_user(
        "+919900000002",
        role="urban_user",
        name="Vikram",
        location="Bengaluru",
        district="Bengaluru Urban",
        language="en",
        wearable_consent=True,
        medications=["Metformin", "Vitamin D"],
        diseases=["Type 2 diabetes"],
    )
    official = ensure_user("+919900000003", role="official", name="Dr. Nandini", location="Kolar District", district="Kolar", language="en")
    pharmacy = ensure_user("+919900000004", role="pharmacy", name="Hoskote Medicals", location="Hoskote", district="Kolar", language="en")
    ensure_user("+919900000005", role="admin", name="Ananya Rao", location="Command Center", district="Karnataka", language="en")

    if db.scalar(select(AshaReport.id).limit(1)):
        db.commit()
        return

    now = datetime.now(timezone.utc)
    db.add_all(
        [
            AshaReport(
                asha_worker_id=asha.id,
                transcription="I visited 5 homes. Three people have fever and cough in Hoskote village.",
                symptoms=["fever", "cough"],
                village="Hoskote",
                district="Kolar",
                severity="high",
                case_count=3,
                urgency=True,
                language="en",
                latitude=13.0707,
                longitude=77.7981,
                created_at=now - timedelta(hours=2),
            ),
            AshaReport(
                asha_worker_id=asha.id,
                transcription="Two children have diarrhea and weakness in Bangarapet block.",
                symptoms=["diarrhea", "fatigue"],
                village="Bangarapet",
                district="Kolar",
                severity="moderate",
                case_count=2,
                language="en",
                latitude=12.9912,
                longitude=78.1780,
                created_at=now - timedelta(hours=6),
            ),
            AshaReport(
                asha_worker_id=asha.id,
                transcription="Four families report body pain and fever near Mulbagal market.",
                symptoms=["fever", "body pain"],
                village="Mulbagal",
                district="Kolar",
                severity="moderate",
                case_count=4,
                language="en",
                latitude=13.1635,
                longitude=78.3935,
                created_at=now - timedelta(hours=4),
            ),
            AshaReport(
                asha_worker_id=asha.id,
                transcription="One elderly patient reports sadness, poor sleep, and anxiety after fever.",
                symptoms=["poor sleep", "anxiety", "fatigue"],
                village="Malur",
                district="Kolar",
                severity="low",
                case_count=1,
                language="en",
                mental_health_risk=0.62,
                latitude=13.0035,
                longitude=77.9389,
                created_at=now - timedelta(hours=8),
            ),
        ]
    )
    db.add_all(
        [
            PharmacyReport(pharmacy_id=pharmacy.id, medicine_category="fever", quantity=42, location="Hoskote", district="Kolar", source="dashboard"),
            PharmacyReport(pharmacy_id=pharmacy.id, medicine_category="cough", quantity=24, location="Mulbagal", district="Kolar", source="sms"),
            PharmacyReport(pharmacy_id=pharmacy.id, medicine_category="ors", quantity=14, location="Bangarapet", district="Kolar", source="api"),
            PharmacyReport(pharmacy_id=pharmacy.id, medicine_category="antibiotic", quantity=31, location="Kolar", district="Kolar", source="api"),
        ]
    )
    for day, hrv in enumerate([58, 56, 57, 54, 52, 48, 45]):
        db.add(
            WearableData(
                user_id=urban.id,
                hrv=hrv,
                sleep_hours=7.2 - day * 0.1,
                heart_rate=72 + day,
                activity_steps=7245 - day * 230,
                stress=0.25 + day * 0.04,
                source="demo",
                captured_at=now - timedelta(days=6 - day),
            )
        )
    db.add_all(
        [
            Alert(
                type="outbreak_prediction",
                title="Dengue outbreak predicted in Hoskote Block",
                severity="high",
                district="Kolar",
                location="Hoskote",
                confidence=0.84,
                status="open",
                lead_time_days=6,
                source_breakdown={"asha_reports": 15, "pharmacy_sales": 230, "wearable_anomalies": 4},
                recommended_actions=["Deploy testing team", "Request fogging", "Send public SMS alert"],
            ),
            Alert(
                type="pharmacy_spike",
                title="Fever medicines rising in Mulbagal Block",
                severity="moderate",
                district="Kolar",
                location="Mulbagal",
                confidence=0.66,
                status="open",
                lead_time_days=5,
                source_breakdown={"pharmacy_sales": 124},
                recommended_actions=["Check stock", "Verify ASHA reports"],
            ),
        ]
    )
    db.add(
        CarePlan(
            user_id=urban.id,
            recommendations=["30 min walk", "Drink 8 glasses of water", "Take medicines on schedule"],
            reminders=[{"title": "Take medicine", "time": "20:00", "channel": "app"}],
        )
    )
    db.commit()
