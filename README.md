# MedAI — Demo Agent + Frontend

This repository contains a small demo of the MedAI frontend connected to a backend AI agent.

What is included:
- `server.js` — Express server exposing API endpoints used by the frontend
- `public/index.html` — simple demo frontend (booking form + chat)
- `public/noor.html` — NOOR placeholder page
- `bookings.json` — persisted bookings storage

Getting started:
1. Install dependencies:

```powershell
cd c:\Users\hp\icat
npm install
```

2. Start the server:

```powershell
npm start
```

3. Open http://localhost:3000 in your browser.

Notes:
- The AI endpoint `/api/noor` currently uses a simple rule-based responder and logs conversations to `conversation.json`.
- You can extend `server.js` to call OpenAI by adding an OpenAI client and wiring `OPENAI_API_KEY`.
- The provided `public/index.html` is a compact demo. Replace it with your full HTML/CSS/JS content from your attachments if you want the complete UI.

If you want, I can now:
- Wire the full HTML/CSS/JS assets you pasted into `public/` (index/noor),
- Add OpenAI integration (requires an API key in env),
- Add PDF export / WhatsApp hooks.

Tell me which next step you'd like me to do.