from __future__ import annotations

import base64
from pathlib import Path

import httpx

from app.core.config import get_settings


class SpeechService:
    """Bhashini speech-to-text adapter with a no-key local fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()

    async def transcribe_audio(self, audio_path: Path, language: str = "en") -> str:
        if not self.settings.bhashini_api_key:
            return "Demo transcription unavailable without BHASHINI_API_KEY. Please add typed symptoms or configure Bhashini."

        audio_b64 = base64.b64encode(audio_path.read_bytes()).decode("utf-8")
        payload = {
            "pipelineTasks": [
                {
                    "taskType": "asr",
                    "config": {"language": {"sourceLanguage": language}, "serviceId": "ai4bharat/conformer-multilingual"},
                }
            ],
            "inputData": {"audio": [{"audioContent": audio_b64}]},
        }
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                self.settings.bhashini_base_url,
                headers={"Authorization": self.settings.bhashini_api_key},
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
        try:
            return data["pipelineResponse"][0]["output"][0]["source"]
        except (KeyError, IndexError):
            return ""
