from __future__ import annotations

import re
from collections import Counter
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


app = FastAPI(title="Spandana AI Disease Analysis Service", version="1.0.0")


SYMPTOMS = {
    "fever": ["fever", "temperature", "jwara", "bukhar"],
    "cough": ["cough", "khansi"],
    "sore_throat": ["sore throat", "throat pain", "throat irritation"],
    "cold": ["cold", "runny nose", "blocked nose", "sneezing"],
    "vomiting": ["vomiting", "vomit", "nausea", "ulti"],
    "loose_motion": ["loose motion", "diarrhea", "dast", "watery stool"],
    "stomach_pain": ["stomach pain", "abdominal pain", "belly pain", "stomach ache"],
    "dehydration": ["dehydration", "dry mouth", "less urine"],
    "body_pain": ["body pain", "joint pain", "muscle pain", "ache"],
    "headache": ["headache", "head pain"],
    "eye_pain": ["eye pain", "pain behind eyes"],
    "rash": ["rash", "spots", "red marks"],
    "breathing_issue": ["breathing difficulty", "breathing issue", "breathing problem", "difficulty breathing", "breathless", "shortness of breath", "wheezing"],
    "chest_pain": ["chest pain", "chest tightness"],
    "chills": ["chills", "shivering"],
    "bleeding": ["bleeding", "blood"],
    "weakness": ["weakness", "tired", "fatigue"],
}

NO_WORRY_DISEASE = "no worrying disease pattern detected"

DISEASE_PROFILES = [
    {
        "name": "possible dengue",
        "symptoms": ["fever", "body_pain", "headache", "eye_pain", "rash", "vomiting", "bleeding", "weakness"],
        "minimum_symptoms": 3,
        "strong_symptoms": ["bleeding", "rash"],
        "training_text": "fever body pain headache eye pain rash vomiting bleeding low platelet severe weakness dengue",
    },
    {
        "name": "possible malaria",
        "symptoms": ["fever", "chills", "body_pain", "headache", "vomiting", "weakness"],
        "minimum_symptoms": 3,
        "strong_symptoms": ["chills"],
        "training_text": "fever chills shivering body pain headache vomiting weakness malaria",
    },
    {
        "name": "possible diarrheal disease",
        "symptoms": ["loose_motion", "vomiting", "stomach_pain", "dehydration", "fever", "weakness"],
        "minimum_symptoms": 2,
        "strong_symptoms": ["dehydration", "loose_motion"],
        "training_text": "loose motion diarrhea vomiting dehydration stomach pain fever watery stool weakness diarrheal disease",
    },
    {
        "name": "possible respiratory infection",
        "symptoms": ["cough", "fever", "sore_throat", "cold", "breathing_issue", "chest_pain", "weakness"],
        "minimum_symptoms": 2,
        "strong_symptoms": ["breathing_issue", "chest_pain"],
        "training_text": "cough fever sore throat cold breathing difficulty wheezing chest congestion chest pain respiratory infection",
    },
    {
        "name": "possible viral fever",
        "symptoms": ["fever", "body_pain", "headache", "weakness", "cold", "cough", "sore_throat"],
        "minimum_symptoms": 2,
        "strong_symptoms": ["fever"],
        "training_text": "fever body pain headache weakness tired cold cough sore throat viral fever",
    },
]

DISEASE_VECTORIZER = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
DISEASE_MATRIX = DISEASE_VECTORIZER.fit_transform(profile["training_text"] for profile in DISEASE_PROFILES)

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


def extract_explicit_case_count(text: str) -> int | None:
    lowered = lower(text)
    match = re.search(r"\b(\d+)\s*(people|persons|patients|cases|members|children)\b", lowered)
    if match:
        return max(1, int(match.group(1)))
    for word, value in NUMBER_WORDS.items():
        if re.search(rf"\b{word}\s*(people|persons|patients|cases|members|children)\b", lowered):
            return value
    return None


def extract_case_count(text: str) -> int:
    explicit_count = extract_explicit_case_count(text)
    if explicit_count:
        return explicit_count
    return 1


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


def no_worry_classification() -> dict[str, Any]:
    return {
        "possible_disease": NO_WORRY_DISEASE,
        "confidence": 0.22,
        "matched_symptoms": [],
        "profile_symptoms": [],
        "matched_profile_count": 0,
        "match_score": 0.0,
        "no_worry": True,
    }


def classify_disease(transcript: str, symptoms: list[str]) -> dict[str, Any]:
    if not symptoms:
        return no_worry_classification()

    symptom_set = set(symptoms)
    query = DISEASE_VECTORIZER.transform([transcript + " " + " ".join(symptoms)])
    tfidf_scores = cosine_similarity(query, DISEASE_MATRIX).flatten()
    scored_profiles = []

    for index, profile in enumerate(DISEASE_PROFILES):
        matched = [symptom for symptom in profile["symptoms"] if symptom in symptom_set]
        strong_hit = any(symptom in symptom_set for symptom in profile["strong_symptoms"])
        symptom_ratio = len(matched) / len(profile["symptoms"])
        match_score = symptom_ratio * 0.7 + float(tfidf_scores[index]) * 0.25 + len(matched) * 0.04 + (0.12 if strong_hit else 0)
        scored_profiles.append((match_score, profile, matched, strong_hit))

    match_score, best_profile, matched, strong_hit = max(scored_profiles, key=lambda item: item[0])
    enough_symptoms = len(matched) >= int(best_profile["minimum_symptoms"]) or strong_hit
    confident_match = match_score >= 0.34
    if not enough_symptoms or not confident_match:
        return no_worry_classification()

    return {
        "possible_disease": best_profile["name"],
        "confidence": round(min(0.96, 0.42 + match_score * 0.45), 4),
        "matched_symptoms": matched,
        "profile_symptoms": best_profile["symptoms"],
        "matched_profile_count": len(matched),
        "match_score": match_score,
        "no_worry": False,
    }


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
    case_count = extract_explicit_case_count(transcript)
    if case_count and not slots.get("case_count"):
        slots["case_count"] = case_count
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
    case_count = extract_case_count(transcript)
    houses = extract_houses_visited(transcript)
    village = payload.village or extract_village(transcript)
    disease_match = classify_disease(transcript, symptoms)
    possible_disease = disease_match["possible_disease"]
    if disease_match["no_worry"]:
        cluster_count, cluster_reasons = 0, []
        score = min(0.29, risk_score(symptoms, duration, case_count, cluster_count))
    else:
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
    if disease_match["no_worry"]:
        reasons.append("No trained disease symptom pattern matched strongly")
        reasons.append("Report: not to worry much based on the entered symptoms; continue routine observation and contact PHC if symptoms continue or worsen")
    else:
        reasons.append(
            f"Matched trained disease profile: {possible_disease} "
            f"({disease_match['matched_profile_count']}/{len(disease_match['profile_symptoms'])} symptoms matched)"
        )
    reasons.extend(cluster_reasons)

    confidence = round(min(0.98, max(float(disease_match["confidence"]), score - 0.08)), 4)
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
