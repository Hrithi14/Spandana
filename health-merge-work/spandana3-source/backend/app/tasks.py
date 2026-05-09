from celery import Celery

from app.core.config import get_settings


settings = get_settings()
celery_app = Celery("spandana", broker=settings.redis_url, backend=settings.redis_url)


@celery_app.task
def send_follow_up_reminder(phone: str, message: str) -> dict[str, str]:
    from app.services.notifications import SMSService

    result = SMSService().send_sms(phone, message)
    return {"provider": result.provider, "delivered": str(result.delivered), "message": result.message}
