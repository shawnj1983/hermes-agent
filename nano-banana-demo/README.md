# Nano Banana restyle

Single-page demo: upload or pick a photo, prompt Gemini **2.5 Flash Image** (`gemini-2.5-flash-image`, Nano Banana) to enhance or restyle it, and see before/after on the page.

A key is required for a **live** Gemini restyle. Without one, the page still runs a labeled local sample restyle so you can try the UI.

## Run locally

```bash
cd nano-banana-demo
npm install
cp .env.example .env.local   # optional
# Put a free AI Studio key in .env.local as GEMINI_API_KEY=
# or paste it into the page (stored in sessionStorage for that tab only)
npm run dev
```

Open http://127.0.0.1:43123

Get a free key: https://aistudio.google.com/apikey  
Do not put the key in the browser bundle or commit it.

## Published app

The generate route uses `GEMINI_API_KEY` on the server only. Add it under [Apps → App Secrets](https://cursor.com/dashboard/apps/security/secrets). Private/team access uses Grok Build sign-in; there is no extra login.
