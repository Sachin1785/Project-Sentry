
import os
os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = os.environ.get(
    "GOOGLE_APPLICATION_CREDENTIALS",
    os.path.abspath("project-sentry-481914-2d2d4c3bd6c9.json")
)

import vertexai
from vertexai.generative_models import GenerativeModel, Part, Tool
from vertexai.preview import caching
import pyaudio
import wave
import threading
import queue
import time
import json
import tempfile
from datetime import datetime


# CONFIGURATION
# ---------------------------------------------------------
import sqlite3
PROJECT_ID = "project-sentry-481914"
LOCATION = "us-central1"
CACHE_ID_RAW = None  # Will be set by ticker lookup or argument
CHUNK_DURATION = 15 # Seconds of audio to process at a time
# ---------------------------------------------------------

def get_cache_id(ticker, db_path="sentry_cache.db"):
    try:
        conn = sqlite3.connect(db_path)
        c = conn.cursor()
        c.execute("SELECT cache_id FROM cache WHERE ticker = ?", (ticker.upper(),))
        row = c.fetchone()
        conn.close()
        if row:
            return row[0]
        else:
            return None
    except Exception as e:
        print(f"[Cache Lookup Error] {e}")
        return None

class SentryLiveEngine:
    def __init__(self, cache_id=None):
        self.is_running = False
        self.audio_queue = queue.Queue()
        self.result_queue = queue.Queue()
        self.p = pyaudio.PyAudio()
        self.stream = None
        self.frames = []
        
        # Initialize Vertex AI
        vertexai.init(project=PROJECT_ID, location=LOCATION)
        self.model = self._load_model(cache_id)
        self.chat_session = None

    def _load_model(self, cache_id):
        """Connects to the 10-Year Memory Cache."""
        if not cache_id:
            print("⚠️  No cache_id provided. Using default model.")
            return GenerativeModel("gemini-2.5-flash")
        print(f"🧠 Connecting to Sentry Memory: {cache_id}...")
        full_cache_name = f"projects/{PROJECT_ID}/locations/{LOCATION}/cachedContents/{cache_id}"
        try:
            cached_content = caching.CachedContent.get(full_cache_name)
            # We use Gemini 1.5 Flash for live speed, or Pro for depth. 
            # Given we have a cache, we must use the model the cache was built for (Pro).
            model = GenerativeModel.from_cached_content(cached_content=cached_content)
            return model
        except Exception as e:
            print(f"❌ Failed to load cache: {e}")
            # Fallback to standard model if cache fails
            return GenerativeModel("gemini-2.5-flash")

    def start_session(self):
        """Starts a new Chat Session (Short-term memory)."""
        self.chat_session = self.model.start_chat(response_validation=False)
        self.is_running = True
        
        # Start Recording Thread
        self.record_thread = threading.Thread(target=self._record_audio_loop)
        self.record_thread.start()
        
        # Start Processing Thread
        self.process_thread = threading.Thread(target=self._process_audio_loop)
        self.process_thread.start()
        
        print("🎙️ Sentry Live Ears OPEN - Listening...")

    def stop_session(self):
        """Stops the loops."""
        self.is_running = False
        if self.stream:
            self.stream.stop_stream()
            self.stream.close()
        self.p.terminate()
        print("🛑 Sentry Live Ears CLOSED.")

    def _record_audio_loop(self):
        """Captures audio from mic and chunks it."""
        FORMAT = pyaudio.paInt16
        CHANNELS = 1
        RATE = 24000 # Gemini likes 16k or 24k
        CHUNK = 1024
        
        self.stream = self.p.open(format=FORMAT,
                                channels=CHANNELS,
                                rate=RATE,
                                input=True,
                                frames_per_buffer=CHUNK)

        while self.is_running:
            frames = []
            # Record for CHUNK_DURATION seconds
            for _ in range(0, int(RATE / CHUNK * CHUNK_DURATION)):
                if not self.is_running: break
                data = self.stream.read(CHUNK)
                frames.append(data)
            
            if frames:
                self.audio_queue.put((frames, RATE))

    def _process_audio_loop(self):
        """Picks up audio chunks and sends to Gemini."""
        while self.is_running:
            try:
                # Wait for audio, timeout to check is_running flag
                frames, rate = self.audio_queue.get(timeout=1)
            except queue.Empty:
                continue

            # 1. Save chunk to temporary file (Vertex requires file/bytes)
            # We use a temp file because managing raw bytes wrappers can be finicky
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as temp_wav:
                wf = wave.open(temp_wav.name, 'wb')
                wf.setnchannels(1)
                wf.setsampwidth(self.p.get_sample_size(pyaudio.paInt16))
                wf.setframerate(rate)
                wf.writeframes(b''.join(frames))
                wf.close()
                temp_filename = temp_wav.name

            # 2. Send to Gemini
            try:
                analysis = self._analyze_chunk(temp_filename)
                if analysis:
                    self.result_queue.put(analysis)
            finally:
                # Cleanup temp file
                os.remove(temp_filename)

    def _analyze_chunk(self, audio_path):
        """Sends audio to the Chat Session."""
        with open(audio_path, "rb") as f:
            audio_part = Part.from_data(data=f.read(), mime_type="audio/wav")

        # The "Incremental" Prompt
        # We ask Gemini to maintain a running state.
        prompt = """
        SYSTEM: You are processing a LIVE earnings call stream.
        
        TASK:
        1. Listen to this new audio segment.
        2. Update your understanding of the call.
        3. Identify any NEW "Red Flags" or "Key Insights".
        4. Detect Executive Stress in this specific segment.

        Output JSON:
        {
            "timestamp": "Current Segment",
            "transcript_summary": "One sentence summary of what was just said.",
            "new_red_flags": ["List specific concerning statements", "Visual inconsistencies if referenced"],
            "executive_stress": "Low/Medium/High - Reason",
            "sentry_alert": "True if a major contradiction with 10-K history was found"
        }
        """

        try:
            # We send the audio + prompt to the CHAT session.
            # This preserves context from previous chunks!
            response = self.chat_session.send_message(
                [audio_part, prompt],
                generation_config={"response_mime_type": "application/json"}
            )
            return json.loads(response.text)
        except Exception as e:
            print(f"⚠️ Analysis Error: {e}")
            return None

    def get_latest_updates(self):
        """Generator that yields results to the UI."""
        while not self.result_queue.empty():
            yield self.result_queue.get()

# ---------------------------------------------------------
# TEST RUN (If run directly)
# ---------------------------------------------------------
if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--ticker",
        type=str,
        default=None,
        help="Ticker symbol to use for cache lookup (e.g., AAPL)",
    )
    parser.add_argument(
        "--cache_id",
        type=str,
        default=None,
        help="Directly provide a cache_id to use (overrides ticker lookup)",
    )
    args = parser.parse_args()

    cache_id = args.cache_id
    if not cache_id and args.ticker:
        cache_id = get_cache_id(args.ticker)
        if cache_id:
            print(f"[CACHE] Found cache_id for {args.ticker}: {cache_id}")
        else:
            print(f"[CACHE] No cache_id found for {args.ticker}.")
    elif cache_id:
        print(f"[CACHE] Using provided cache_id: {cache_id}")

    engine = SentryLiveEngine(cache_id=cache_id)
    engine.start_session()
    try:
        while True:
            for update in engine.get_latest_updates():
                print(f"\n[{datetime.now().strftime('%H:%M:%S')}] 🚨 SENTRY UPDATE:")
                print(json.dumps(update, indent=2))
            time.sleep(1)
    except KeyboardInterrupt:
        engine.stop_session()