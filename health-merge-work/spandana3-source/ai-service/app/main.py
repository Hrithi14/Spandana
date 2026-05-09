from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any

import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


app = FastAPI(title="Spandana AI Disease Analysis Service", version="1.0.0")


SYMPTOMS = {
    "fever": ["fever", "temperature", "jwara", "bukhar"],
    "cough": ["cough", "khansi", "sore throat"],
    "vomiting": ["vomiting", "vomit", "nausea", "ulti"],
    "loose_motion": ["loose motion", "diarrhea", "dast", "watery stool"],
    "body_pain": ["body pain", "joint pain", "muscle pain", "ache"],
    "headache": ["headache", "head pain"],
    "rash": ["rash", "spots", "red marks"],
    "breathing_issue": ["breathing", "breathless", "shortness of breath", "wheezing"],
    "chills": ["chills", "shivering"],
    "bleeding": ["bleeding", "blood"],
    "weakness": ["weakness", "tired", "fatigue"],
}

DISEASE_PROFILES = {
    "possible dengue": "fever body pain headache rash vomiting bleeding low platelet severe weakness",
    "possible malaria": "fever chills shivering body pain headache vomiting",
    "possible diarrheal disease": "loose motion diarrhea vomiting dehydration stomach pain fever",
    "possible respiratory infection": "cough fever breathing issue sore throat wheezing chest congestion",
    "possible viral fever": "fever body pain headache weakness cough",
    "possible severe infection": "fever vomiting breathing issue weakness many days severe unconscious bleeding",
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
    "eleven": 11,
    "twelve": 12,
}


class NextQuestionRequest(BaseModel):
    transcript: str = ""
    slots: dict[str, Any] = Field(default_factory=dict)


class NextQuestionResponse(BaseModel):
    done: bool
    question: str | None = None
    slots: dict[str, Any]


class AnalyzeRequest(BaseModel):
    transcript: str
    village: str | None = None
    district: str | None = None
    historical_reports: list[dict[str, Any]] = Field(default_factory=list)


class AnalyzeResponse(BaseModel):
    possible_disease: str
    confidence: float
    risk_level: str
    urgency_level: str
    symptoms: list[str]
    duration_days: int | None = None
    patient_age: int | None = None
    case_count: int
    houses_visited: int | None = None
    village: str | None = None
    district: str | None = None
    reasons: list[str]


def lower(text: str) -> str:
    return text.lower().strip()


def extract_symptoms(text: str) -> list[str]:
    lowered = lower(text)
    found = []
    for canonical, variants in SYMPTOMS.items():
        if any(token in lowered for token in variants):
            found.append(canonical)
    return found


def numbers(text: str) -> list[int]:
    lowered = lower(text)
    values = [int(value) for value in re.findall(r"\b\d+\b", lowered)]
    values.extend(value for word, value in NUMBER_WORDS.items() if re.search(rf"\b{word}\b", lowered))
    return values


def extract_duration(text: str) -> int | None:
    lowered = lower(text)
    match = re.search(r"\b(\d+)\s*(day|days|din|dina|week|weeks)\b", lowered)
    if match:
        value = int(match.group(1))
        return value * 7 if match.group(2).startswith("week") else value
    for word, value in NUMBER_WORDS.items():
        if re.search(rf"\b{word}\s+(day|days)\b", lowered):
            return value
    return None


def extract_age(text: str) -> int | None:
    lowered = lower(text)
    match = re.search(r"\b(?:age|aged|patient is)\s*(\d{1,3})\b", lowered)
    if match:
        age = int(match.group(1))
        return age if 0 < age < 120 else None
    return None


def extract_case_count(text: str, symptom_count: int) -> int:
    lowered = lower(text)
    match = re.search(r"\b(\d+)\s*(people|persons|patients|cases|members|children)\b", lowered)
    if match:
        return max(1, int(match.group(1)))
    return max(1, symptom_count)


def extract_houses_visited(text: str) -> int | None:
    match = re.search(r"\b(\d+)\s*(houses|homes|households)\b", lower(text))
    return int(match.group(1)) if match else None


def extract_village(text: str) -> str | None:
    patterns = [
        r"\bfrom\s+([A-Za-z][A-Za-z .'-]{2,40}?)\s+(?:village|grama|gaon)\b",
        r"\b(?:village|grama|gaon|ooru)\s+([A-Za-z][A-Za-z .'-]{2,40}?)(?=\s+(?:has|with|had|is|for|and)\b|[.,-]|$)",
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            return match.group(1).strip(" .,-")
    return None


def classify_disease(transcript: str, symptoms: list[str]) -> tuple[str, float]:
    profile_names = list(DISEASE_PROFILES)
    documents = [transcript + " " + " ".join(symptoms)] + [DISEASE_PROFILES[name] for name in profile_names]
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
    matrix = vectorizer.fit_transform(documents)
    scores = cosine_similarity(matrix[0], matrix[1:]).flatten()
    best_index = int(np.argmax(scores))
    best_score = float(scores[best_index])
    if not symptoms:
        return "needs clinical review", 0.25
    return profile_names[best_index], round(min(0.96, 0.45 + best_score * 0.5), 4)


def cluster_pressure(historical_reports: list[dict[str, Any]], symptoms: list[str], possible_disease: str) -> tuple[int, list[str]]:
    symptom_set = set(symptoms)
    count = 0
    reasons = []
    disease_counter: Counter[str] = Counter()
    for report in historical_reports:
        report_symptoms = set(report.get("symptoms") or [])
        disease = str(report.get("possible_disease") or "").lower()
        if symptom_set and len(symptom_set.intersection(report_symptoms)) >= max(1, min(2, len(symptom_set))):
            count += 1
        if disease:
            disease_counter[disease] += 1
    if count >= 3:
        reasons.append(f"{count} nearby reports had overlapping symptoms in the last 7 days")
    if disease_counter and disease_counter.most_common(1)[0][0] == possible_disease.lower():
        reasons.append(f"{disease_counter.most_common(1)[0][1]} recent reports had the same disease risk label")
    return count, reasons


def risk_score(symptoms: list[str], duration_days: int | None, case_count: int, cluster_count: int) -> float:
    score = 0.18 + len(symptoms) * 0.07 + min(case_count, 10) * 0.025 + min(cluster_count, 10) * 0.035
    if duration_days:
        score += min(duration_days, 14) * 0.025
    if {"breathing_issue", "bleeding"}.intersection(symptoms):
        score += 0.28
    if {"vomiting", "loose_motion"}.issubset(symptoms):
        score += 0.18
    return min(0.98, score)


def level_from_score(score: float) -> str:
    if score >= 0.78:
        return "critical"
    if score >= 0.58:
        return "high"
    if score >= 0.34:
        return "moderate"
    return "low"


def urgency_from(symptoms: list[str], duration_days: int | None, risk_level: str) -> str:
    if "breathing_issue" in symptoms or "bleeding" in symptoms:
        return "immediate"
    if risk_level in {"critical", "high"} or (duration_days and duration_days >= 7):
        return "same_day"
    if risk_level == "moderate":
        return "follow_up_24h"
    return "routine_follow_up"


def merge_slots(transcript: str, existing: dict[str, Any]) -> dict[str, Any]:
    slots = dict(existing or {})
    symptoms = extract_symptoms(transcript)
    if symptoms:
        slots["symptoms"] = sorted(set(slots.get("symptoms") or []).union(symptoms))
    duration = extract_duration(transcript)
    if duration:
        slots["duration_days"] = duration
    age = extract_age(transcript)
    if age:
        slots["patient_age"] = age
    village = extract_village(transcript)
    if village:
        slots["village_name"] = village
    values = numbers(transcript)
    if values and not slots.get("case_count"):
        slots["case_count"] = max(1, max(values))
    return slots


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "spandana-ai-service"}


@app.post("/next-question", response_model=NextQuestionResponse)
def next_question(payload: NextQuestionRequest) -> NextQuestionResponse:
    slots = merge_slots(payload.transcript or "", payload.slots)
    missing = []
    if not slots.get("symptoms"):
        missing.append("symptoms")
    if not slots.get("duration_days"):
        missing.append("duration")
    if not slots.get("patient_age"):
        missing.append("age")
    if not slots.get("village_name"):
        missing.append("village")
    if not slots.get("case_count"):
        missing.append("affected_people")

    if len(missing) == 0:
        return NextQuestionResponse(done=True, slots=slots)

    topic = missing[0]
    context = {
        "symptoms": "What symptoms are present? Please mention fever, vomiting, loose motion, body pain, cough, breathing issue, or other symptoms.",
        "duration": "Since how many days has the patient had these symptoms?",
        "age": "What is the age of the patient?",
        "village": "Please say the village name.",
        "affected_people": "How many people in the household or village have similar symptoms?",
    }
    return NextQuestionResponse(done=False, question=context[topic], slots=slots)


@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(payload: AnalyzeRequest) -> AnalyzeResponse:
    transcript = payload.transcript.strip()
    symptoms = extract_symptoms(transcript)
    duration = extract_duration(transcript)
    patient_age = extract_age(transcript)
    case_count = extract_case_count(transcript, len(symptoms))
    houses = extract_houses_visited(transcript)
    village = payload.village or extract_village(transcript)
    possible_disease, confidence = classify_disease(transcript, symptoms)
    cluster_count, cluster_reasons = cluster_pressure(payload.historical_reports, symptoms, possible_disease)
    score = risk_score(symptoms, duration, case_count, cluster_count)
    risk_level = level_from_score(score)
    urgency_level = urgency_from(symptoms, duration, risk_level)

    reasons = []
    if symptoms:
        reasons.append("Symptoms detected: " + ", ".join(symptoms))
    if duration:
        reasons.append(f"Symptoms reported for {duration} day{'s' if duration != 1 else ''}")
    if case_count > 1:
        reasons.append(f"{case_count} people/cases mentioned")
    reasons.extend(cluster_reasons)
    if not reasons:
        reasons.append("Transcript needs PHC review because clear symptoms were not detected")

    confidence = round(min(0.98, max(confidence, score - 0.08)), 4)
    return AnalyzeResponse(
        possible_disease=possible_disease,
        confidence=confidence,
        risk_level=risk_level,
        urgency_level=urgency_level,
        symptoms=symptoms,
        duration_days=duration,
        patient_age=patient_age,
        case_count=case_count,
        houses_visited=houses,
        village=village,
        district=payload.district,
        reasons=reasons,
    )
