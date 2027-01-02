# Swara Studio

Malayalam and English text-to-speech studio: React + Vite front end, Express API, Gemini voices.

## Run locally

```bash
npm install
cp .env.example .env   # then fill in GEMINI_API_KEY and APP_PASSWORD
npm run dev            # http://localhost:3000
```

## Deploy on Vercel

Import this repository, then add these environment variables and redeploy:

| Name | Value |
|---|---|
| `GEMINI_API_KEY` | Key from https://aistudio.google.com/apikey |
| `APP_PASSWORD` | Password for opening the app, at least 12 characters |
| `DAILY_LIMIT` | Optional, default 100 Gemini requests a day |

`vercel.json` holds the rest of the setup. Never commit `.env`.

`DAILY_LIMIT` is counted per server instance, so it is a soft limit. Set a hard spending cap in your Google account.

## Clone a voice

**Free (IndicF5):** needs a free Hugging Face token in `HF_TOKEN`. Add a 5 to 12 second Malayalam sample and its exact words. The voice is saved in your browser, and the sample is sent to AI4Bharat's public demo for each take. It has a daily quota and can be offline.

**Google (paid):** needs a paid Gemini project. Choose **Clone a voice** and add two recordings of the same adult: a 10 to 30 second sample, and that person reading Google's consent sentence. Google checks that they match. Only clone your own voice or that of someone who has agreed.

## Connect to Claude

Set `MCP_KEY` (at least 24 characters, different from `APP_PASSWORD`) and redeploy. In Claude, add a custom connector with the URL `https://<your-app>/api/mcp`, sign-in method **API key**, sent as **Authorization: Bearer**.

Claude can list the ready-made voices, create links that open the app with a script and voice filled in, and make a voice file itself with `generate_voice`. That tool returns a signed download link that works for 60 minutes; opening it makes the audio with the server's Gemini key and counts toward `DAILY_LIMIT`. Nothing is stored. Claude cannot read your takes or create cloned voices.

## Layout

- `api/index.ts`: the API, with the password check. Vercel runs this file.
- `server.ts`: runs the same API plus the front end on your own computer.
- `private/reference.mp4`: the reference reel, served only after sign-in. Not included in the repository; without it the reference player stays empty and **Re-analyze voice** is unavailable. Everything else works.
- `src/`: the front end. Takes are saved in the browser.
