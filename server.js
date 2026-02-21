const express = require('express');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'bookings.json');

// Optional Google Generative API key (set in environment)
const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY || null;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Simple in-memory doctors list
const doctors = [
  { id: 'd1', name: 'Dr. Ahmed Hassan', speciality: 'Cardiology', experience: '15 years', fee: 2500 },
  { id: 'd2', name: 'Dr. Fatima Mohamed', speciality: 'Dermatology', experience: '10 years', fee: 2000 },
  { id: 'd3', name: 'Dr. Muhammad Khan', speciality: 'Neurology', experience: '12 years', fee: 3000 },
  { id: 'd4', name: 'Dr. Aisha Patel', speciality: 'Gynecology', experience: '9 years', fee: 2200 }
];

// in-memory conversational sessions (simple, short-lived)
const sessions = new Map();

// Ollama-based intent detection helper (calls local Ollama HTTP API)
async function detectIntent(message) {
  const prompt = `
Classify this message into ONE word only:

greeting
doctor_list
book_appointment
medical_question
unknown

Message: ${message}
`;
  try {
    const response = await axios.post('http://localhost:11434/api/generate', {
      model: 'llama3',
      prompt: prompt,
      stream: false
    });
    const out = (response.data && (response.data.response || response.data.output || '')) || '';
    return out.toString().trim().toLowerCase();
  } catch (e) {
    console.error('detectIntent failed', e.message || e);
    return 'unknown';
  }
}

// Load bookings from disk
let bookings = [];
function loadBookings() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      bookings = JSON.parse(raw || '[]');
    } else {
      bookings = [];
    }
  } catch (e) {
    console.error('Failed to load bookings:', e);
    bookings = [];
  }
}
function saveBookings() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(bookings, null, 2));
  } catch (e) {
    console.error('Failed to save bookings:', e);
  }
}
loadBookings();

// GET doctors
app.get('/api/doctors', (req, res) => {
  res.json(doctors);
});

// Recommend doctors (simple filter by speciality or keyword)
app.post('/api/recommend-doctors', (req, res) => {
  const { symptoms } = req.body || {};
  const q = (symptoms || '').toString().toLowerCase();
  // map common symptom keywords to specialties
  const symptomMap = {
    cardiology: ['chest', 'chest pain', 'heart', 'cardio', 'palpitations'],
    dermatology: ['rash', 'skin', 'itch', 'acne', 'eczema'],
    neurology: ['headache', 'migraine', 'seizure', 'numb', 'neurolog'],
    gynecology: ['pregnancy', 'menstrual', 'period', 'gynaec', 'gyneco']
  };
  let matched = [];
  // check direct match by speciality or name
  matched = doctors.filter(d => d.speciality.toLowerCase().includes(q) || d.name.toLowerCase().includes(q));
  // if no direct match, try symptom mapping
  if (matched.length === 0 && q) {
    for (const [spec, keys] of Object.entries(symptomMap)) {
      if (keys.some(k => q.includes(k))) {
        matched = doctors.filter(d => d.speciality.toLowerCase().includes(spec));
        break;
      }
    }
  }
  res.json({ specialty: q || 'general', doctors: matched.length ? matched : doctors.slice(0, 3) });
});

  // Simple chat endpoint integrated with Ollama for intent detection
  app.post('/chat', async (req, res) => {
    const userMessage = (req.body && req.body.message) ? req.body.message.toString().toLowerCase().trim() : '';
    if (!userMessage) return res.status(400).json({ reply: 'No message provided' });

    try {
      const intent = await detectIntent(userMessage);
      console.log('Intent:', intent);

      if (intent === 'greeting') {
        return res.json({ reply: 'Hello! How can I help you today?' });
      }

      if (intent === 'doctor_list' || intent === 'doctorlist') {
        const list = doctors.map(d => `${d.name} - ${d.speciality}`);
        return res.json({ reply: list.join('\n') });
      }

      if (intent === 'book_appointment' || intent === 'book') {
        const id = `b_${Date.now()}`;
        const booking = { id, user: 'Guest', date: new Date().toISOString() };
        bookings.push(booking);
        saveBookings();
        return res.json({ reply: 'Appointment booked successfully.' });
      }

      if (intent === 'medical_question') {
        try {
          const aiResp = await axios.post('http://localhost:11434/api/generate', {
            model: 'llama3',
            prompt: userMessage,
            stream: false
          });
          return res.json({ reply: aiResp.data.response || aiResp.data.output || 'No answer from AI' });
        } catch (e) {
          console.error('Ollama question call failed', e.message || e);
          return res.json({ reply: 'Sorry, could not fetch AI answer.' });
        }
      }

      return res.json({ reply: "Sorry, I didn’t understand." });
    } catch (error) {
      console.error('Chat handler error', error);
      return res.json({ reply: 'Server error occurred.' });
    }
  });

// GET bookings
app.get('/api/bookings', (req, res) => {
  res.json(bookings);
});

// POST bookings
app.post('/api/bookings', (req, res) => {
  const payload = req.body || {};
  const id = `b_${Date.now()}`;
  const booking = Object.assign({ id, created_at: new Date().toISOString() }, payload);
  bookings.push(booking);
  saveBookings();
  res.status(201).json(booking);
});

// DELETE single booking
app.delete('/api/bookings/:id', (req, res) => {
  const id = req.params.id;
  const prevLen = bookings.length;
  bookings = bookings.filter(b => String(b.id) !== String(id) && String(b.appointmentId) !== String(id));
  if (bookings.length === prevLen) return res.status(404).json({ error: 'Booking not found' });
  saveBookings();
  res.json({ success: true });
});

// DELETE confirmed bookings (bulk) - for simplicity: delete those with status === 'confirmed'
app.delete('/api/bookings', (req, res) => {
  // if ?confirmed=true -> delete only confirmed; otherwise delete all
  const onlyConfirmed = req.query.confirmed === 'true';
  if (onlyConfirmed) {
    bookings = bookings.filter(b => b.status !== 'confirmed');
    saveBookings();
    return res.json({ success: true, deleted: 'confirmed' });
  }
  bookings = [];
  saveBookings();
  res.json({ success: true, deleted: 'all' });
});

// Conversation export (returns last N messages from a stored conversation file) - simple placeholder
app.get('/api/conversation/export', (req, res) => {
  const convFile = path.join(__dirname, 'conversation.json');
  if (fs.existsSync(convFile)) {
    const raw = fs.readFileSync(convFile, 'utf8');
    return res.json(JSON.parse(raw || '[]'));
  }
  return res.json([]);
});

// Simple rule-based NOOR endpoint. Optionally you can wire an OpenAI key via OPENAI_API_KEY env var and extend.
app.post('/api/noor', async (req, res) => {
  const { message } = req.body || {};
  if (!message) return res.status(400).json({ error: 'No message provided' });

  const text = message.toString();

  // Emergency detection: high-priority immediate response
  const emergencyKeywords = [
    'chest pain', 'heart attack', 'severe chest', 'difficulty breathing', 'shortness of breath',
    'unconscious', 'not breathing', 'fainting', 'severe bleeding', 'loss of consciousness'
  ];
  const low = text.toLowerCase();
  if (emergencyKeywords.some(k => low.includes(k))) {
    const urgent = '⚠️ This sounds like a medical emergency. Please call your local emergency services immediately or go to the nearest emergency room. If you are in Pakistan, call 115 for ambulance.';
    // log and return emergency flag immediately
    (async () => {
      try {
        const convFile = path.join(__dirname, 'conversation.json');
        let conv = [];
        try { if (fs.existsSync(convFile)) conv = JSON.parse(await fs.promises.readFile(convFile, 'utf8') || '[]'); } catch(e) { conv = []; }
        conv.push({ id: `m_${Date.now()}`, user: '[REDACTED_EMERGENCY]', assistant: urgent, timestamp: new Date().toISOString(), meta: { emergency: true, raw: '[REDACTED]' } });
        await fs.promises.writeFile(convFile, JSON.stringify(conv, null, 2));
      } catch (e) { console.error('Emergency log failed', e); }
    })();
    return res.json({ assistant: { reply: urgent, intent: 'emergency', emergency: true } });
  }

  // If GOOGLE_API_KEY is provided, attempt to use Google Generative API to extract intent/entities and produce a structured reply.
  async function callGoogleGenerative(prompt) {
    if (!GOOGLE_API_KEY) throw new Error('No Google API key');
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta2/models/text-bison-001:generate?key=${GOOGLE_API_KEY}`;
      const body = {
        prompt: { text: prompt },
        temperature: 0.2,
        maxOutputTokens: 512
      };
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const j = await resp.json();
      // Try common locations for the generated text
      let out = null;
      if (j.candidates && j.candidates[0]) out = j.candidates[0].content || j.candidates[0].output || j.candidates[0].text;
      if (!out && j.output && Array.isArray(j.output) && j.output[0] && j.output[0].content) out = j.output[0].content;
      if (!out && j.result) out = typeof j.result === 'string' ? j.result : JSON.stringify(j.result);
      return out || JSON.stringify(j);
    } catch (e) {
      console.error('Google generative call failed', e);
      throw e;
    }
  }

  // helper to ask the model for structured JSON
  async function askModelForStructure(userText) {
    const system = `You are an intent and entity extractor and assistant for a hospital booking system. For the user's message, return ONLY a single valid JSON object with these fields: \n- intent: one of [book, find_doctor, view_appointments, cancel, doctor_availability, medical_records, general]\n- entities: an object with any of {name, date, time, doctor, specialty, phone, patient_id}\n- reply: a short assistant reply (1-2 sentences) suitable to send to the user.\nDo not add any explanation or surrounding text.`;
    const prompt = system + '\nUser: "' + userText.replace(/\"/g, '\\"') + '"\nJSON:';
    const raw = await callGoogleGenerative(prompt);
    // extract JSON substring
    const jsonMatch = raw && raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('Failed to parse model JSON', e, jsonMatch[0]);
      return null;
    }
  }

  // If Google API key present, prefer model-based NLU
  let modelResult = null;
  if (GOOGLE_API_KEY) {
    try {
      modelResult = await askModelForStructure(text);
    } catch (e) {
      modelResult = null;
    }
  }

  // simple intent classifier (fallback)
  function classifyIntent(s) {
    const lower = s.toLowerCase();
    if (/\b(book|appointment|reserve)\b/.test(lower)) return 'book';
    if (/\b(find|doctor|doctors|search)\b/.test(lower)) return 'find_doctor';
    if (/\b(check|view|my appointments|appointments)\b/.test(lower)) return 'view_appointments';
    if (/\b(cancel|reschedule)\b/.test(lower)) return 'cancel';
    if (/\b(when|available|availability|time)\b/.test(lower)) return 'doctor_availability';
    if (/\b(report|medical|history)\b/.test(lower)) return 'medical_records';
    return 'general';
  }

  function extractEntities(s) {
    const out = {};
    const lower = s.toLowerCase();
    // date (very permissive)
    const dateMatch = s.match(/(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})|(\d{4}-\d{2}-\d{2})/);
    if (dateMatch) out.date = dateMatch[0];
    // time
    const timeMatch = s.match(/(\d{1,2}:\d{2}\s?(am|pm)?)|(\d{1,2}\s?(am|pm))/i);
    if (timeMatch) out.time = timeMatch[0];
    // doctor name fuzzy match
    for (const d of doctors) {
      if (lower.includes(d.name.toLowerCase()) || lower.includes(d.name.split(' ')[1].toLowerCase())) {
        out.doctor = d.name;
        out.specialty = d.speciality;
        break;
      }
    }
    // simple name heuristic (two words, capitalized) if not doctor
    const nameMatch = s.match(/([A-Z][a-z]+\s[A-Z][a-z]+)/);
    if (nameMatch && !out.name) out.name = nameMatch[0];
    // symptoms -> specialty mapping (reuse symptomMap from recommend)
    const symptomMap = {
      cardiology: ['chest', 'chest pain', 'heart', 'palpitations'],
      dermatology: ['rash', 'skin', 'itch', 'acne', 'eczema'],
      neurology: ['headache', 'migraine', 'seizure', 'numb'],
      gynecology: ['pregnancy', 'menstrual', 'period']
    };
    for (const [spec, keys] of Object.entries(symptomMap)) {
      if (keys.some(k => lower.includes(k))) {
        out.specialty = out.specialty || spec.charAt(0).toUpperCase() + spec.slice(1);
        break;
      }
    }
    return out;
  }

  let intent = classifyIntent(text);
  let entities = extractEntities(text);

  // if model returned structured result, use it
  if (modelResult && modelResult.intent) {
    intent = modelResult.intent || intent;
    if (modelResult.entities && typeof modelResult.entities === 'object') {
      entities = Object.assign({}, entities, modelResult.entities);
    }
    if (modelResult.reply) {
      // prefer model reply later when composing response
      /* We'll pick this up below via responsePayload.assistant.reply if applicable */
    }
  }

  // session-aware slot merging (client may provide sessionId to continue)
  const incomingSessionId = req.body.sessionId;
  if (incomingSessionId && sessions.has(incomingSessionId)) {
    const stored = sessions.get(incomingSessionId);
    entities = Object.assign({}, stored.entities || {}, entities);
  }

  // merge explicit slot fields from request body (client-side slot form may submit these)
  const slotFields = ['name','date','time','doctor','specialty','phone','patient_id','patientName','patient_name'];
  for (const f of slotFields) {
    if (req.body && req.body[f]) {
      // normalize keys to simple names
      const key = f === 'patientName' ? 'name' : (f === 'patient_name' ? 'name' : f);
      entities[key] = req.body[f];
    }
  }

  // prepare structured response
  let assistantReply = 'I can help with appointments, doctors, records, and prescriptions. How can I help?';
  const responsePayload = { assistant: { intent, reply: assistantReply, entities, requiredSlots: [], sessionId: incomingSessionId || null } };

  // If model provided a reply, use it as the base assistant reply
  if (modelResult && modelResult.reply) {
    responsePayload.assistant.reply = modelResult.reply;
  }

  if (intent === 'book') {
    // check required slots
    const required = ['name', 'date', 'specialty'];
    const missing = required.filter(s => !entities[s]);

    if (missing.length > 0) {
      // create or update session
      const sessionId = incomingSessionId || `s_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
      sessions.set(sessionId, { intent: 'book', entities });
      responsePayload.assistant.reply = `I can help you book. I need: ${missing.join(', ')}.`;
      responsePayload.assistant.requiredSlots = missing;
      responsePayload.assistant.sessionId = sessionId;
    } else {
      // all slots present: create booking
      const bookingPayload = {
        name: entities.name || 'Patient',
        phone: req.body.phone || '',
        age: req.body.age || '',
        department: entities.specialty || entities.doctor || '',
        appointmentDate: entities.date,
        appointmentTime: entities.time || '09:00',
        symptoms: req.body.symptoms || '',
        status: 'confirmed'
      };
      const id = `b_${Date.now()}`;
      const booking = Object.assign({ id, created_at: new Date().toISOString() }, bookingPayload);
      bookings.push(booking);
      saveBookings();
      // clear session if any
      if (incomingSessionId) sessions.delete(incomingSessionId);
      responsePayload.assistant.reply = `✓ Appointment confirmed for ${booking.name} on ${booking.appointmentDate}. Booking ID: ${booking.id}`;
      responsePayload.assistant.booking = booking;
    }
  } else if (intent === 'find_doctor') {
    const list = doctors.map(d => ({ name: d.name, specialty: d.speciality, id: d.id }));
    responsePayload.assistant.reply = 'Here are some doctors I can recommend.';
    responsePayload.assistant.doctors = list;
  } else if (intent === 'view_appointments') {
    responsePayload.assistant.reply = 'Please provide patient name or phone to look up appointments.';
  } else if (intent === 'doctor_availability') {
    if (entities.doctor) {
      responsePayload.assistant.reply = `${entities.doctor} is generally available on weekdays. Please provide a preferred date to check exact availability.`;
    } else {
      responsePayload.assistant.reply = 'Which doctor are you asking about?';
    }
  } else if (intent === 'medical_records') {
    responsePayload.assistant.reply = 'I can fetch your reports — please provide your patient ID or email.';
  }

  // async, non-blocking conversation logging with simple PII redaction
  (async () => {
    try {
      const convFile = path.join(__dirname, 'conversation.json');
      let conv = [];
      try {
        if (fs.existsSync(convFile)) {
          const parsed = JSON.parse(await fs.promises.readFile(convFile, 'utf8') || '[]');
          conv = Array.isArray(parsed) ? parsed : [];
        }
      } catch (e) { conv = []; }
      // redact emails and phone-like numbers from user message for logs
      let safeMsg = text.replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '[REDACTED_EMAIL]');
      safeMsg = safeMsg.replace(/(\+?\d[\d\-\s]{6,}\d)/g, '[REDACTED_PHONE]');
      conv.push({ id: `m_${Date.now()}`, user: safeMsg, assistant: responsePayload.assistant.reply, timestamp: new Date().toISOString(), meta: { intent, entities } });
      await fs.promises.writeFile(convFile, JSON.stringify(conv, null, 2));
    } catch (e) {
      console.error('Conversation logging failed', e);
    }
  })();

  res.json(responsePayload);
});

// Basic health check
app.get('/api/health', (req, res) => res.json({ ok: true }));

// fallback to index
app.get('*', (req, res) => {
  const idx = path.join(__dirname, 'public', 'index.html');
  if (fs.existsSync(idx)) return res.sendFile(idx);
  res.status(404).send('Not found');
});

app.listen(PORT, () => {
  console.log(`MedAI server running on http://localhost:${PORT}`);
});
