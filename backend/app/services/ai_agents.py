from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image
from sklearn.ensemble import IsolationForest


SYMPTOM_LEXICON: dict[str, list[str]] = {
    "fever": ["fever", "temperature", "jwara", "bukhar", "ಜ್ವರ"],
    "cough": ["cough", "khansi", "ಕೆಮ್ಮು"],
    "breathlessness": ["breathless", "shortness of breath", "asthma", "wheezing"],
    "diarrhea": ["diarrhea", "loose motion", "vomiting", "dysentery"],
    "rash": ["rash", "spots", "itching"],
    "headache": ["headache", "migraine", "ತಲೆನೋವು"],
    "body_pain": ["body pain", "joint pain", "muscle pain"],
    "fatigue": ["fatigue", "tired", "weakness"],
    "chest_pain": ["chest pain", "pressure in chest", "left arm pain"],
    "anxiety": ["anxiety", "panic", "stress", "fear"],
    "low_mood": ["sad", "hopeless", "depressed", "crying", "no interest"],
}

NUMBER_WORDS = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "ಹತ್ತು": 10,
    "ಐದು": 5,
    "ಮೂರು": 3,
    "teen": 3,
    "paanch": 5,
}

VILLAGE_HINTS = ["village", "grama", "block", "taluk", "ನಗರ", "ಗ್ರಾಮ"]


@dataclass
class SymptomExtraction:
    symptoms: list[str]
    case_count: int
    severity: str
    urgency: bool
    possible_location: str | None


class DiagnosticAgent:
    """Local rule + lightweight ML diagnostic agent for MVP triage."""

    model_name = "spandana-local-diagnostic-v1"

    def extract(self, text: str) -> SymptomExtraction:
        lowered = text.lower()
        symptoms = []
        for canonical, variants in SYMPTOM_LEXICON.items():
            if any(token.lower() in lowered for token in variants):
                symptoms.append(canonical)

        counts = [int(value) for value in re.findall(r"\b\d+\b", lowered)]
        for word, value in NUMBER_WORDS.items():
            if re.search(rf"\b{re.escape(word)}\b", lowered):
                counts.append(value)
        case_count = max(counts) if counts else max(1, len(symptoms))

        urgent_terms = ["emergency", "critical", "unconscious", "severe", "bleeding", "chest pain", "breathless"]
        urgency = any(term in lowered for term in urgent_terms) or "chest_pain" in symptoms
        severity_score = len(symptoms) + (case_count / 5) + (3 if urgency else 0)
        severity = "critical" if severity_score >= 6 else "high" if severity_score >= 4 else "moderate" if severity_score >= 2 else "low"

        possible_location = self._extract_location(text)
        return SymptomExtraction(symptoms=symptoms, case_count=case_count, severity=severity, urgency=urgency, possible_location=possible_location)

    def _extract_location(self, text: str) -> str | None:
        for hint in VILLAGE_HINTS:
            match = re.search(rf"{hint}\s+([A-Za-z\u0C80-\u0CFF ]{{3,40}})", text, re.IGNORECASE)
            if match:
                return match.group(1).strip(" .,:;")
        return None


class MentalHealthDetectionEngine:
    """Voice biomarker placeholder that works without raw DSP infrastructure."""

    model_name = "spandana-voice-stress-v1"

    def score(self, transcript: str, voice_features: dict[str, float] | None = None) -> float:
        lowered = transcript.lower()
        risk_terms = ["hopeless", "sad", "crying", "alone", "stress", "anxiety", "panic", "sleep", "tired"]
        lexical_score = sum(1 for term in risk_terms if term in lowered) / max(len(risk_terms), 1)
        feature_score = 0.0
        if voice_features:
            pause_ratio = voice_features.get("pause_ratio", 0)
            pitch_variability = voice_features.get("pitch_variability", 0.5)
            speech_rate = voice_features.get("speech_rate", 1)
            feature_score = min(1.0, pause_ratio * 0.5 + max(0, 0.5 - pitch_variability) + max(0, 0.8 - speech_rate) * 0.3)
        return round(min(1.0, lexical_score * 0.7 + feature_score * 0.3), 2)


class CardiacPredictionEngine:
    """Scores risk from HRV trend, heart rate, sleep, and stress."""

    model_name = "spandana-cardiac-risk-v1"

    def score(self, readings: list[dict[str, Any]]) -> dict[str, Any]:
        if not readings:
            return {"risk_score": 0.12, "level": "low", "reasons": ["No wearable trend available"]}
        sorted_readings = sorted(readings, key=lambda row: self._sortable_time(row.get("captured_at")))
        latest = sorted_readings[-1]
        recent_hrv = [row.get("hrv") for row in sorted_readings[-7:] if row.get("hrv") is not None]
        baseline_hrv = [row.get("hrv") for row in sorted_readings[:-1] if row.get("hrv") is not None]
        baseline = float(np.mean(baseline_hrv)) if baseline_hrv else (float(np.mean(recent_hrv)) if recent_hrv else 50.0)
        latest_hrv = latest.get("hrv") or baseline
        hrv_drop = (baseline - latest_hrv) / baseline if baseline else 0
        heart_rate = latest.get("heart_rate") or 72
        sleep = latest.get("sleep_hours") or 7
        stress = latest.get("stress") or 0.2

        risk = 0.15
        reasons = []
        if hrv_drop > 0.15:
            risk += 0.38
            reasons.append("HRV dropped more than 15% from baseline")
        if heart_rate > 105:
            risk += 0.18
            reasons.append("Resting heart rate is elevated")
        if sleep < 5:
            risk += 0.12
            reasons.append("Sleep duration is low")
        if stress > 0.7:
            risk += 0.14
            reasons.append("Stress signal is high")

        risk = round(min(0.97, risk), 2)
        level = "critical" if risk >= 0.75 else "high" if risk >= 0.55 else "moderate" if risk >= 0.32 else "low"
        return {"risk_score": risk, "level": level, "reasons": reasons or ["Signals are within normal range"], "hrv_drop_percent": round(hrv_drop * 100, 1)}

    def _sortable_time(self, value: Any) -> datetime:
        if isinstance(value, datetime):
            if value.tzinfo is None:
                return value.replace(tzinfo=timezone.utc)
            return value.astimezone(timezone.utc)
        return datetime.now(timezone.utc)


class WellnessAgent:
    model_name = "spandana-wellness-coach-v1"

    def build_plan(self, symptoms: list[str], diseases: list[str], medications: list[str]) -> dict[str, Any]:
        recommendations = ["Drink clean water regularly", "Sleep 7-8 hours", "Contact a health worker if symptoms worsen"]
        reminders: list[dict[str, Any]] = []
        if "fever" in symptoms:
            recommendations.extend(["Monitor temperature every 6 hours", "Use paracetamol only as advised by a clinician"])
        if "cough" in symptoms:
            recommendations.append("Wear a mask and avoid crowded places until cough improves")
        if "diarrhea" in symptoms:
            recommendations.extend(["Use ORS after every loose stool", "Seek care immediately for dehydration signs"])
        if "chest_pain" in symptoms:
            recommendations.append("Seek urgent medical evaluation for chest pain")
        for medicine in medications:
            reminders.append({"title": f"Take {medicine}", "time": "20:00", "channel": "sms"})
        if not reminders:
            reminders.append({"title": "Daily health follow-up", "time": "09:00", "channel": "sms"})
        family_alert = any(symptom in symptoms for symptom in ["chest_pain", "breathlessness"]) or "heart_disease" in diseases
        return {"recommendations": recommendations, "reminders": reminders, "family_alert": family_alert}


class LocalityAgent:
    """Weighted multi-source outbreak detector with anomaly scoring."""

    model_name = "spandana-locality-lookout-v1"

    def score_regions(
        self,
        asha_reports: list[dict[str, Any]],
        pharmacy_reports: list[dict[str, Any]],
        wearable_anomalies: list[dict[str, Any]] | None = None,
    ) -> list[dict[str, Any]]:
        wearable_anomalies = wearable_anomalies or []
        grouped: dict[str, dict[str, Any]] = defaultdict(lambda: {"cases": 0, "pharmacy_qty": 0, "wearable": 0, "symptoms": Counter()})

        for report in asha_reports:
            key = report.get("district") or report.get("village") or "Unknown"
            grouped[key]["cases"] += int(report.get("case_count") or 1)
            grouped[key]["location"] = report.get("village") or key
            for symptom in report.get("symptoms") or []:
                grouped[key]["symptoms"][symptom] += 1

        for report in pharmacy_reports:
            key = report.get("district") or report.get("location") or "Unknown"
            grouped[key]["pharmacy_qty"] += int(report.get("quantity") or 0)
            grouped[key]["location"] = report.get("location") or key

        for anomaly in wearable_anomalies:
            key = anomaly.get("district") or "Unknown"
            grouped[key]["wearable"] += 1

        regions = []
        for district, data in grouped.items():
            raw_score = data["cases"] * 0.08 + data["pharmacy_qty"] * 0.018 + data["wearable"] * 0.05
            confidence = round(min(0.98, 0.25 + raw_score), 2)
            risk = "critical" if confidence >= 0.78 else "high" if confidence >= 0.62 else "moderate" if confidence >= 0.42 else "low"
            lead_time = 7 if data["pharmacy_qty"] > data["cases"] * 2 else 5
            top_symptom = data["symptoms"].most_common(1)[0][0] if data["symptoms"] else "fever"
            regions.append(
                {
                    "district": district,
                    "location": data.get("location") or district,
                    "cases": data["cases"],
                    "pharmacy_qty": data["pharmacy_qty"],
                    "confidence": confidence,
                    "risk": risk,
                    "lead_time_days": lead_time,
                    "title": f"{top_symptom.replace('_', ' ').title()} risk rising in {data.get('location') or district}",
                    "source_breakdown": {
                        "asha_reports": data["cases"],
                        "pharmacy_sales": data["pharmacy_qty"],
                        "wearable_anomalies": data["wearable"],
                    },
                }
            )
        return sorted(regions, key=lambda row: row["confidence"], reverse=True)

    def pharmacy_spike_percent(self, reports: list[dict[str, Any]]) -> float:
        if not reports:
            return 0.0
        now = datetime.now(timezone.utc)
        recent = sum(r["quantity"] for r in reports if self._aware(r["created_at"]) >= now - timedelta(days=7))
        baseline = sum(r["quantity"] for r in reports if now - timedelta(days=30) <= self._aware(r["created_at"]) < now - timedelta(days=7))
        weekly_baseline = baseline / 3.3 if baseline else max(recent / 2, 1)
        return round(((recent - weekly_baseline) / weekly_baseline) * 100, 1)

    def _aware(self, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value

    def anomaly_flags(self, values: list[float]) -> list[bool]:
        if len(values) < 8:
            return [False for _ in values]
        model = IsolationForest(contamination=0.15, random_state=42)
        labels = model.fit_predict(np.array(values).reshape(-1, 1))
        return [label == -1 for label in labels]


class ReportVisionAnalyzer:
    """Offline medical report image analyzer.

    The production adapter can call OCR/document AI models. The MVP avoids storing API keys
    and still returns useful metadata plus heuristic flags from the image itself.
    """

    model_name = "spandana-report-vision-v1"

    def analyze(self, path: Path) -> dict[str, Any]:
        result: dict[str, Any] = {
            "model": self.model_name,
            "ocr_text": "",
            "detected_terms": [],
            "quality": "unknown",
            "risk_flags": [],
        }
        with Image.open(path) as image:
            width, height = image.size
            grayscale = image.convert("L")
            pixels = np.array(grayscale)
            contrast = float(pixels.std())
            brightness = float(pixels.mean())
            result.update(
                {
                    "width": width,
                    "height": height,
                    "contrast": round(contrast, 2),
                    "brightness": round(brightness, 2),
                    "quality": "good" if width >= 900 and contrast >= 25 else "review_needed",
                }
            )
            if brightness < 55 or contrast < 18:
                result["risk_flags"].append("Image may be too dark or blurry for reliable OCR")

        try:
            import pytesseract  # type: ignore

            text = pytesseract.image_to_string(str(path))
            result["ocr_text"] = text.strip()
            lowered = text.lower()
            result["detected_terms"] = [
                term
                for term in ["malaria", "dengue", "platelet", "wbc", "hemoglobin", "glucose", "fever", "infection"]
                if term in lowered
            ]
            if "platelet" in lowered and re.search(r"\b([1-9]\d{3,4})\b", lowered):
                result["risk_flags"].append("Possible low platelet value mentioned; clinician review required")
        except Exception:
            result["risk_flags"].append("OCR engine unavailable locally; image stored for clinician review")
        return result


def health_score_from_risk(cardiac_risk: float, active_alerts: int, sleep_hours: float | None = None) -> int:
    score = 92 - int(cardiac_risk * 35) - min(active_alerts * 4, 18)
    if sleep_hours is not None and sleep_hours < 6:
        score -= 7
    return max(0, min(100, score))


def haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = math.sin(d_lat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    return radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
