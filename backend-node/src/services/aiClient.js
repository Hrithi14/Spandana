import axios from 'axios';
import { config } from '../config.js';

const SYMPTOMS = {
  fever: ['fever', 'temperature', 'jwara', 'bukhar'],
  cough: ['cough', 'khansi'],
  sore_throat: ['sore throat', 'throat pain', 'throat irritation'],
  cold: ['cold', 'runny nose', 'blocked nose', 'sneezing'],
  vomiting: ['vomiting', 'vomit', 'nausea', 'ulti'],
  loose_motion: ['loose motion', 'diarrhea', 'dast', 'watery stool'],
  stomach_pain: ['stomach pain', 'abdominal pain', 'belly pain', 'stomach ache'],
  dehydration: ['dehydration', 'dry mouth', 'less urine'],
  body_pain: ['body pain', 'joint pain', 'muscle pain', 'ache'],
  headache: ['headache', 'head pain'],
  eye_pain: ['eye pain', 'pain behind eyes'],
  rash: ['rash', 'spots', 'red marks'],
  breathing_issue: ['breathing difficulty', 'breathing issue', 'breathless', 'shortness of breath', 'wheezing'],
  chest_pain: ['chest pain', 'chest tightness'],
  chills: ['chills', 'shivering'],
  bleeding: ['bleeding', 'blood'],
  weakness: ['weakness', 'tired', 'fatigue']
};

export const NO_WORRY_DISEASE = 'no worrying disease pattern detected';

const TRAINED_DISEASE_PROFILES = [
  {
    name: 'possible dengue',
    symptoms: ['fever', 'body_pain', 'headache', 'eye_pain', 'rash', 'vomiting', 'bleeding', 'weakness'],
    minimumSymptoms: 3,
    strongSymptoms: ['bleeding', 'rash'],
    trainingText: 'fever body pain headache eye pain rash vomiting bleeding low platelet severe weakness dengue'
  },
  {
    name: 'possible malaria',
    symptoms: ['fever', 'chills', 'body_pain', 'headache', 'vomiting', 'weakness'],
    minimumSymptoms: 3,
    strongSymptoms: ['chills'],
    trainingText: 'fever chills shivering body pain headache vomiting weakness malaria'
  },
  {
    name: 'possible diarrheal disease',
    symptoms: ['loose_motion', 'vomiting', 'stomach_pain', 'dehydration', 'fever', 'weakness'],
    minimumSymptoms: 2,
    strongSymptoms: ['dehydration', 'loose_motion'],
    trainingText: 'loose motion diarrhea vomiting dehydration stomach pain fever watery stool weakness diarrheal disease'
  },
  {
    name: 'possible respiratory infection',
    symptoms: ['cough', 'fever', 'sore_throat', 'cold', 'breathing_issue', 'chest_pain', 'weakness'],
    minimumSymptoms: 2,
    strongSymptoms: ['breathing_issue', 'chest_pain'],
    trainingText: 'cough fever sore throat cold breathing difficulty wheezing chest congestion chest pain respiratory infection'
  },
  {
    name: 'possible viral fever',
    symptoms: ['fever', 'body_pain', 'headache', 'weakness', 'cold', 'cough', 'sore_throat'],
    minimumSymptoms: 2,
    strongSymptoms: ['fever'],
    trainingText: 'fever body pain headache weakness tired cold cough sore throat viral fever'
  }
];

function tokenize(text) {
  return lower(text).match(/[a-z0-9_]+/g) || [];
}

function termCounts(tokens) {
  const counts = new Map();
  for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
  return counts;
}

function trainTextModel(profiles) {
  const documents = profiles.map((profile) => tokenize(`${profile.trainingText} ${profile.symptoms.join(' ')}`));
  const vocabulary = [...new Set(documents.flat())].sort();
  const idf = new Map();
  for (const token of vocabulary) {
    const documentsWithToken = documents.filter((document) => document.includes(token)).length;
    idf.set(token, Math.log((documents.length + 1) / (documentsWithToken + 1)) + 1);
  }
  const vectors = documents.map((document) => vectorizeTokens(document, vocabulary, idf));
  return { vocabulary, idf, vectors };
}

function vectorizeTokens(tokens, vocabulary, idf) {
  const counts = termCounts(tokens);
  const total = Math.max(1, tokens.length);
  return vocabulary.map((token) => ((counts.get(token) || 0) / total) * (idf.get(token) || 0));
}

function cosineSimilarity(left, right) {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] * left[index];
    rightNorm += right[index] * right[index];
  }
  if (!leftNorm || !rightNorm) return 0;
  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

const TRAINED_TEXT_MODEL = trainTextModel(TRAINED_DISEASE_PROFILES);

const NUMBER_WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12
};

function lower(text) {
  return String(text || '').toLowerCase();
}

function extractSymptoms(text) {
  const lowered = lower(text);
  return Object.entries(SYMPTOMS)
    .filter(([, variants]) => variants.some((term) => lowered.includes(term)))
    .map(([symptom]) => symptom);
}

function extractDuration(text) {
  const lowered = lower(text);
  const digitMatch = lowered.match(/\b(\d+)\s*(day|days|week|weeks|din|dina)\b/);
  if (digitMatch) {
    const value = Number(digitMatch[1]);
    return digitMatch[2].startsWith('week') ? value * 7 : value;
  }
  for (const [word, value] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\s+(day|days)\\b`).test(lowered)) return value;
  }
  return null;
}

function extractAge(text) {
  const match = lower(text).match(/\b(?:age|aged|patient is)\s*(\d{1,3})\b/);
  if (!match) return null;
  const age = Number(match[1]);
  return age > 0 && age < 120 ? age : null;
}

function extractExplicitCaseCount(text) {
  const lowered = lower(text);
  const match = lowered.match(/\b(\d+)\s*(people|persons|patients|cases|members|children)\b/);
  if (match) return Math.max(1, Number(match[1]));
  for (const [word, value] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\s*(people|persons|patients|cases|members|children)\\b`).test(lowered)) {
      return value;
    }
  }
  return null;
}

function extractCaseCount(text) {
  const explicitCount = extractExplicitCaseCount(text);
  if (explicitCount) return explicitCount;
  return 1;
}

function extractHousesVisited(text) {
  const match = lower(text).match(/\b(\d+)\s*(houses|homes|households)\b/);
  return match ? Number(match[1]) : null;
}

function extractVillage(text) {
  const patterns = [
    /\bfrom\s+([A-Za-z][A-Za-z .'-]{2,40}?)\s+(?:village|grama|gaon)\b/i,
    /\b(?:village|grama|gaon|ooru)\s+([A-Za-z][A-Za-z .'-]{2,40}?)(?=\s+(?:has|with|had|is|for|and)\b|[.,-]|$)/i
  ];
  for (const pattern of patterns) {
    const match = String(text || '').match(pattern);
    if (match) return match[1].trim().replace(/[.,-]+$/, '');
  }
  return null;
}

function noWorryClassification() {
  return {
    possibleDisease: NO_WORRY_DISEASE,
    confidence: 0.22,
    matchedSymptoms: [],
    profileSymptoms: [],
    matchScore: 0,
    matchedProfileCount: 0,
    noWorry: true
  };
}

function classifyDisease(transcript, symptoms) {
  if (!symptoms.length) return noWorryClassification();

  const symptomSet = new Set(symptoms);
  const queryVector = vectorizeTokens(
    tokenize(`${transcript} ${symptoms.join(' ')}`),
    TRAINED_TEXT_MODEL.vocabulary,
    TRAINED_TEXT_MODEL.idf
  );
  const scoredProfiles = TRAINED_DISEASE_PROFILES.map((profile, index) => {
    const matchedSymptoms = profile.symptoms.filter((symptom) => symptomSet.has(symptom));
    const strongHit = profile.strongSymptoms.some((symptom) => symptomSet.has(symptom));
    const symptomRatio = matchedSymptoms.length / profile.symptoms.length;
    const textScore = cosineSimilarity(queryVector, TRAINED_TEXT_MODEL.vectors[index]);
    const matchScore = symptomRatio * 0.7 + textScore * 0.25 + matchedSymptoms.length * 0.04 + (strongHit ? 0.12 : 0);
    return { profile, matchedSymptoms, strongHit, matchScore, textScore };
  }).sort((a, b) => b.matchScore - a.matchScore);

  const best = scoredProfiles[0];
  const enoughSymptoms = best.matchedSymptoms.length >= best.profile.minimumSymptoms || best.strongHit;
  const confidentMatch = best.matchScore >= 0.34;
  if (!best || !enoughSymptoms || !confidentMatch) return noWorryClassification();

  return {
    possibleDisease: best.profile.name,
    confidence: Math.min(0.96, Number((0.42 + best.matchScore * 0.45).toFixed(4))),
    matchedSymptoms: best.matchedSymptoms,
    profileSymptoms: best.profile.symptoms,
    matchScore: best.matchScore,
    matchedProfileCount: best.matchedSymptoms.length,
    noWorry: false
  };
}

function clusterPressure(historicalReports, symptoms, possibleDisease) {
  const symptomSet = new Set(symptoms);
  let count = 0;
  let sameDisease = 0;
  for (const report of historicalReports || []) {
    const reportSymptoms = new Set(report.symptoms || []);
    const overlap = [...symptomSet].filter((symptom) => reportSymptoms.has(symptom)).length;
    if (overlap >= Math.max(1, Math.min(2, symptomSet.size))) count += 1;
    if (String(report.possible_disease || '').toLowerCase() === possibleDisease.toLowerCase()) sameDisease += 1;
  }
  const reasons = [];
  if (count >= 3) reasons.push(`${count} nearby reports had overlapping symptoms in the last 7 days`);
  if (sameDisease >= 2) reasons.push(`${sameDisease} recent reports had the same disease risk label`);
  return { count, reasons };
}

function riskScore(symptoms, durationDays, caseCount, clusterCount) {
  let score = 0.18 + symptoms.length * 0.07 + Math.min(caseCount, 10) * 0.025 + Math.min(clusterCount, 10) * 0.035;
  if (durationDays) score += Math.min(durationDays, 14) * 0.025;
  if (symptoms.includes('breathing_issue') || symptoms.includes('bleeding')) score += 0.28;
  if (symptoms.includes('vomiting') && symptoms.includes('loose_motion')) score += 0.18;
  return Math.min(0.98, score);
}

function riskLevel(score) {
  if (score >= 0.78) return 'critical';
  if (score >= 0.58) return 'high';
  if (score >= 0.34) return 'moderate';
  return 'low';
}

function urgencyLevel(symptoms, durationDays, level) {
  if (symptoms.includes('breathing_issue') || symptoms.includes('bleeding')) return 'immediate';
  if (level === 'critical' || level === 'high' || (durationDays && durationDays >= 7)) return 'same_day';
  if (level === 'moderate') return 'follow_up_24h';
  return 'routine_follow_up';
}

function mergeSlots(transcript, existing = {}) {
  const slots = { ...existing };
  const symptoms = extractSymptoms(transcript);
  if (symptoms.length) slots.symptoms = [...new Set([...(slots.symptoms || []), ...symptoms])].sort();
  const duration = extractDuration(transcript);
  if (duration) slots.duration_days = duration;
  const age = extractAge(transcript);
  if (age) slots.patient_age = age;
  const village = extractVillage(transcript);
  if (village) slots.village_name = village;
  const caseCount = extractExplicitCaseCount(transcript);
  if (caseCount && !slots.case_count) slots.case_count = caseCount;
  return slots;
}

function fallbackNextQuestion({ transcript, slots }) {
  const merged = mergeSlots(transcript, slots);
  const missing = [
    !merged.symptoms?.length && 'symptoms',
    !merged.duration_days && 'duration',
    !merged.patient_age && 'age',
    !merged.village_name && 'village',
    !merged.case_count && 'affected_people'
  ].filter(Boolean);
  if (!missing.length) return { done: true, slots: merged };
  const question = {
    symptoms: 'What symptoms are present?',
    duration: 'Since how many days has the patient had these symptoms?',
    age: 'What is the age of the patient?',
    village: 'Please say the village name.',
    affected_people: 'How many people have similar symptoms?'
  }[missing[0]];
  return { done: false, question, slots: merged };
}

function fallbackAnalyzeReport({ transcript, village, district, historicalReports }) {
  const symptoms = extractSymptoms(transcript);
  const durationDays = extractDuration(transcript);
  const patientAge = extractAge(transcript);
  const caseCount = extractCaseCount(transcript);
  const housesVisited = extractHousesVisited(transcript);
  const resolvedVillage = village || extractVillage(transcript);
  const diseaseMatch = classifyDisease(transcript, symptoms);
  const possibleDisease = diseaseMatch.possibleDisease;
  const cluster = diseaseMatch.noWorry
    ? { count: 0, reasons: [] }
    : clusterPressure(historicalReports, symptoms, possibleDisease);
  const score = diseaseMatch.noWorry ? Math.min(0.29, riskScore(symptoms, durationDays, caseCount, 0)) : riskScore(symptoms, durationDays, caseCount, cluster.count);
  const level = riskLevel(score);
  const urgency = urgencyLevel(symptoms, durationDays, level);
  const reasons = [];
  if (symptoms.length) reasons.push(`Symptoms detected: ${symptoms.join(', ')}`);
  if (durationDays) reasons.push(`Symptoms reported for ${durationDays} day${durationDays === 1 ? '' : 's'}`);
  if (caseCount > 1) reasons.push(`${caseCount} people/cases mentioned`);
  if (diseaseMatch.noWorry) {
    reasons.push('No trained disease symptom pattern matched strongly');
    reasons.push('Report: not to worry much based on the entered symptoms; continue routine observation and contact PHC if symptoms continue or worsen');
  } else {
    reasons.push(`Matched trained disease profile: ${possibleDisease} (${diseaseMatch.matchedProfileCount}/${diseaseMatch.profileSymptoms.length} symptoms matched)`);
  }
  reasons.push(...cluster.reasons);

  return {
    possible_disease: possibleDisease,
    confidence: Math.min(0.98, Math.max(diseaseMatch.confidence, Number((score - 0.08).toFixed(4)))),
    risk_level: level,
    urgency_level: urgency,
    symptoms,
    duration_days: durationDays,
    patient_age: patientAge,
    case_count: caseCount,
    houses_visited: housesVisited,
    village: resolvedVillage,
    district,
    reasons
  };
}

export async function nextQuestion({ transcript, slots }) {
  try {
    const { data } = await axios.post(
      `${config.aiServiceUrl}/next-question`,
      { transcript, slots: slots || {} },
      { timeout: 1500 }
    );
    return data;
  } catch (error) {
    if (config.nodeEnv !== 'production') return fallbackNextQuestion({ transcript, slots });
    throw error;
  }
}

export async function analyzeReport({ transcript, village, district, historicalReports }) {
  try {
    const { data } = await axios.post(
      `${config.aiServiceUrl}/analyze`,
      {
        transcript,
        village,
        district,
        historical_reports: historicalReports || []
      },
      { timeout: 2500 }
    );
    return data;
  } catch (error) {
    if (config.nodeEnv !== 'production') {
      return fallbackAnalyzeReport({ transcript, village, district, historicalReports });
    }
    throw error;
  }
}
