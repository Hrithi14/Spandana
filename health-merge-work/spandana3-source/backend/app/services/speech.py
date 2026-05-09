from __future__ import annotations

import base64
import re
from pathlib import Path

import httpx

from app.core.config import get_settings


LANGUAGE_ALIASES = {
    "english": "en",
    "en-in": "en",
    "hindi": "hi",
    "hi-in": "hi",
    "kannada": "kn",
    "kan": "kn",
    "kn-in": "kn",
    "telugu": "te",
    "te-in": "te",
    "tamil": "ta",
    "ta-in": "ta",
    "marathi": "mr",
    "mr-in": "mr",
}

LOCAL_TRANSLATION_GLOSSARY = {
    "bukhar": "fever",
    "बुखार": "fever",
    "khansi": "cough",
    "खांसी": "cough",
    "saans phoolna": "breathlessness",
    "saans": "breathing",
    "dast": "diarrhea",
    "ulti": "vomiting",
    "gaon": "village",
    "गाँव": "village",
    "jwara": "fever",
    "ಜ್ವರ": "fever",
    "kemmu": "cough",
    "ಕೆಮ್ಮು": "cough",
    "talenuvu": "headache",
    "ತಲೆನೋವು": "headache",
    "grama": "village",
    "ಗ್ರಾಮ": "village",
    "usirata": "breathing",
    "vanti": "vomiting",
    "daggu": "cough",
    "jvaram": "fever",
    "ooru": "village",
    "kaichal": "fever",
    "irumal": "cough",
}

LOCAL_NUMBER_GLOSSARY = {
    "ek": "one",
    "do": "two",
    "teen": "three",
    "char": "four",
    "paanch": "five",
    "che": "six",
    "saat": "seven",
    "aath": "eight",
    "nau": "nine",
    "das": "ten",
    "ondu": "one",
    "eradu": "two",
    "mooru": "three",
    "nalku": "four",
    "aidu": "five",
    "aaru": "six",
    "elu": "seven",
    "entu": "eight",
    "ombattu": "nine",
    "hattu": "ten",
    "ಒಂದು": "one",
    "ಎರಡು": "two",
    "ಮೂರು": "three",
    "ಐದು": "five",
}


class SpeechService:
    """Bhashini speech-to-text and translation adapter with local fallbacks."""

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
                    "config": {
                        "language": {"sourceLanguage": self.normalize_language(language)},
                        "serviceId": "ai4bharat/conformer-multilingual",
                        "audioFormat": audio_path.suffix.lstrip(".") or "wav",
                    },
                }
            ],
            "inputData": {"input": [{"source": None}], "audio": [{"audioContent": audio_b64}]},
        }
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                self.settings.bhashini_base_url,
                headers={"Authorization": self.settings.bhashini_api_key},
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
        return self._first_pipeline_value(data, "source", "text", "transcript")

    async def translate_text(self, text: str, source_language: str = "en", target_language: str = "en") -> str:
        source_text = text.strip()
        if not source_text:
            return ""

        source = self.normalize_language(source_language)
        target = self.normalize_language(target_language)
        if source == target:
            return source_text
        if not self.settings.bhashini_api_key:
            return self.local_translate_to_english(source_text) if target == "en" else source_text

        payload = {
            "pipelineTasks": [
                {
                    "taskType": "translation",
                    "config": {
                        "language": {"sourceLanguage": source, "targetLanguage": target},
                        "serviceId": "ai4bharat/indictrans-v2-all-gpu--t4",
                    },
                }
            ],
            "inputData": {"input": [{"source": source_text}]},
        }
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.post(
                    self.settings.bhashini_base_url,
                    headers={"Authorization": self.settings.bhashini_api_key},
                    json=payload,
                )
                response.raise_for_status()
                data = response.json()
        except httpx.HTTPError:
            return self.local_translate_to_english(source_text) if target == "en" else source_text
        translated = self._first_pipeline_value(data, "target", "translation", "source")
        return translated or source_text

    async def transcribe_and_translate_audio(self, audio_path: Path, language: str = "en", target_language: str = "en") -> tuple[str, str]:
        source_text = await self.transcribe_audio(audio_path, language)
        translated_text = await self.translate_text(source_text, language, target_language)
        return source_text, translated_text

    def normalize_language(self, language: str | None) -> str:
        if not language:
            return "en"
        normalized = language.strip().lower().replace("_", "-")
        return LANGUAGE_ALIASES.get(normalized, normalized.split("-")[0])

    def local_translate_to_english(self, text: str) -> str:
        translated = text
        for source, target in {**LOCAL_TRANSLATION_GLOSSARY, **LOCAL_NUMBER_GLOSSARY}.items():
            if source.isascii():
                translated = re.sub(rf"\b{re.escape(source)}\b", target, translated, flags=re.IGNORECASE)
            else:
                translated = translated.replace(source, target)
        return translated

    def _first_pipeline_value(self, data: dict, *keys: str) -> str:
        for pipeline_response in data.get("pipelineResponse", []):
            for output in pipeline_response.get("output", []):
                for key in keys:
                    value = output.get(key)
                    if isinstance(value, str) and value.strip():
                        return value.strip()
        return ""
