# Chrono-Fluent

A spoken English practice studio created by **Chronosphere** (**Macro Vision Academy, Burhanpur**) — made for anyone who struggles with spoken English and wants to practice out loud, fix everyday grammar gently, and build real speaking confidence.

## Run Locally (Free, Self-Hosted, 8 GB RAM)

Chrono-Fluent supports a completely free local mode (`AI_PROVIDER="local"`) using **Ollama** + **Faster-Whisper** + **Kokoro-82M** with zero paid API keys.

See **`self-host/README.md`** for step-by-step instructions.

## Run with Cloud API

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
2. Leave `AI_PROVIDER="gemini"`.
3. Run:
   ```bash
   npm install
   npm run dev
   ```
4. Open `http://localhost:3000`.
