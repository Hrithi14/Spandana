from __future__ import annotations

from dataclasses import dataclass

from twilio.rest import Client

from app.core.config import get_settings


@dataclass
class NotificationResult:
    provider: str
    delivered: bool
    message: str


class SMSService:
    def __init__(self) -> None:
        self.settings = get_settings()

    def send_sms(self, to_phone: str, body: str) -> NotificationResult:
        if self.settings.twilio_account_sid and self.settings.twilio_auth_token and self.settings.twilio_phone_number:
            client = Client(self.settings.twilio_account_sid, self.settings.twilio_auth_token)
            message = client.messages.create(from_=self.settings.twilio_phone_number, to=to_phone, body=body)
            return NotificationResult(provider="twilio", delivered=True, message=message.sid)
        return NotificationResult(provider="console", delivered=True, message=f"SMS demo -> {to_phone}: {body}")
