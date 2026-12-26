# Self-Hosted Mode (8 GB RAM, CPU-only, 2–3 Users)

Run **Chrono-Fluent** completely free on your own computer with zero external API keys.

### Expected RAM usage
- **Ollama + `qwen2.5:1.5b`** (~1.1 GB RAM, fastest) or **`qwen2.5:3b`** (~2.2 GB RAM, smarter grammar tips)
- **Faster-Whisper `base` (int8)** (~0.5 GB RAM)
- **Kokoro-82M ONNX** (~0.35 GB RAM)
- **Chrono-Fluent Node server** (~0.15 GB RAM)
- **Total:** ~2.1–3.2 GB RAM — fits comfortably on an 8 GB RAM PC with room for the OS and browser.

---

### Step 1: Install Ollama and pull a small model
1. Install Ollama from <https://ollama.com/download>
2. Run in a terminal:
   ```bash
   ollama pull qwen2.5:3b
   ```
   *(If your PC feels tight on RAM, use `ollama pull qwen2.5:1.5b` instead.)*

---

### Step 2: Start the local voice service (STT + TTS)
```bash
cd self-host
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Download Kokoro-82M voice files (~330 MB total)
mkdir -p models
curl -L -o models/kokoro-v1.0.onnx \
  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -L -o models/voices-v1.0.bin \
  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

uvicorn local_voice:app --host 127.0.0.1 --port 8001
```

---

### Step 3: Point Chrono-Fluent to your local server
Create a `.env` file in the project root:
```env
AI_PROVIDER="local"
LOCAL_LLM_URL="http://127.0.0.1:11434"
LOCAL_LLM_MODEL="qwen2.5:3b"
LOCAL_STT_URL="http://127.0.0.1:8001"
LOCAL_TTS_URL="http://127.0.0.1:8001"
LOCAL_MAX_CONCURRENT="2"
```

Then install & start the app:
```bash
npm install
npm run build
npm run dev
```

*(Even if you skip Step 2, text chat, grammar reports, and Hinglish conversion still work through Ollama, and voice playback falls back automatically to the browser's built-in voice.)*

---

### Optional: Share with 2–3 friends over the internet (free)
Use Cloudflare Tunnel (`cloudflared`) to get a free HTTPS URL pointing to `http://localhost:3000`:
```bash
cloudflared tunnel --url http://localhost:3000
```
