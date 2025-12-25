
import os
os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = os.environ.get(
    "GOOGLE_APPLICATION_CREDENTIALS",
    os.path.abspath("project-sentry-481914-2d2d4c3bd6c9.json")
)

import vertexai
from vertexai.generative_models import GenerativeModel, Part
from vertexai.preview import caching
import json

# CONFIGURATION
PROJECT_ID = "project-sentry-481914"
LOCATION = "us-central1"

# ---------------------------------------------------------
# PASTE YOUR CACHE ID HERE
# You can paste just the numbers (e.g., "586999...") or the full string.
# appl
# CACHE_ID_RAW = "586999227658272768" 
# GOOGL
CACHE_ID_RAW = "1441533067696013312"
# ---------------------------------------------------------

vertexai.init(project=PROJECT_ID, location=LOCATION)

def get_formatted_cache_name(raw_id):
    """Helper to ensure the Cache ID is in the correct full format."""
    if raw_id.startswith("projects/"):
        return raw_id
    return f"projects/{PROJECT_ID}/locations/{LOCATION}/cachedContents/{raw_id}"

def perform_audit(audio_path=None, deck_path=None, transcript_path=None):
    print("🕵️‍♂️  Sentry Audit Initiated...")

    # 1. Validation
    if not any([audio_path, deck_path, transcript_path]):
        raise ValueError("❌ You must provide at least one input: Audio, Deck, or Transcript.")

    # 2. Connect to the "Memory"
    full_cache_name = get_formatted_cache_name(CACHE_ID_RAW)
    print(f"... Connecting to Persistent Context Cache: {full_cache_name}")
    
    try:
        cached_content = caching.CachedContent.get(full_cache_name)
    except Exception as e:
        print(f"❌ Error finding cache. Check your ID. Details: {e}")
        return None

    model = GenerativeModel.from_cached_content(cached_content=cached_content)

    # 3. Dynamic Evidence Loading
    parts = []
    
    if audio_path and os.path.exists(audio_path):
        print(f"... Loading Audio: {audio_path}")
        with open(audio_path, "rb") as f:
            parts.append(Part.from_data(data=f.read(), mime_type="audio/mp3"))
    elif audio_path:
        print(f"⚠️ Warning: Audio file not found at {audio_path}")

    if deck_path and os.path.exists(deck_path):
        print(f"... Loading Slide Deck: {deck_path}")
        with open(deck_path, "rb") as f:
            parts.append(Part.from_data(data=f.read(), mime_type="application/pdf"))
    elif deck_path:
        print(f"⚠️ Warning: Deck file not found at {deck_path}")

    if transcript_path and os.path.exists(transcript_path):
        print(f"... Loading Transcript: {transcript_path}")
        with open(transcript_path, "r", encoding="utf-8") as f:
            parts.append(Part.from_text(f.read()))
    elif transcript_path:
        print(f"⚠️ Warning: Transcript file not found at {transcript_path}")

    if not parts:
        return "❌ Error: No valid files could be loaded."

    # 4. The Adaptive Prompt
    prompt = """
    Perform a ruthless forensic audit of the provided earnings call data.
    
    INPUTS PROVIDED:
    - Audio: {} 
    - Visual Deck: {}
    - Transcript: {}
    
    INSTRUCTIONS:
    Compare the provided inputs against the 5-year history in your memory.
    
    Output a JSON report with these keys. If a modality (like Audio) is missing, return "N/A - Data Not Provided" for that specific section.

    1. "executive_stress_analysis": 
       - (REQUIRES AUDIO) Listen to the CEO. Identify timestamps where pitch, pace, or hesitation suggests uncertainty.
       - Quote the specific phrase said during the stress spike.
    
    2. "visual_misrepresentation":
       - (REQUIRES DECK) Analyze charts. Look for truncated Y-axes, inconsistent scales, or "Vanity Metrics" (non-GAAP).
       - Compare visual claims to historical data in your memory.

    3. "textual_analysis":
       - (USES AUDIO OR TRANSCRIPT) specific phrases where the executive dodges a question or uses vague language ("headwinds", "challenging environment").
       - Contrast these statements with the hard numbers in your historical memory.

    4. "historical_contradictions":
       - Identify claims made today that directly contradict the 10-Ks in your memory.
       - Cite the specific Filing Year and Claim that proves the contradiction.

    5. "sentry_verdict": 
       - "BUY", "HOLD", or "SELL" based purely on the *honesty* and *risk* profile detected.
    """.format(
        "YES" if audio_path else "NO",
        "YES" if deck_path else "NO",
        "YES" if transcript_path else "NO"
    )

    print("... Reasoning (Gemini is analyzing available inputs)")
    
    # Add prompt to parts list
    parts.append(prompt)

    response = model.generate_content(
        parts,
        generation_config={"response_mime_type": "application/json"}
    )

    return response.text

if __name__ == "__main__":
    # EXAMPLE USAGE:
    # You can comment out lines to test different combinations
    
    # Scenario 1: Audio + Deck (Full Audit)
    result = perform_audit(audio_path="testing data\\google.mp3", deck_path="testing data\\wasd.pdf")
    
    # Scenario 2: Transcript Only (Text Audit)
    # result = perform_audit(transcript_path="transcript.txt")

    # Scenario 3: Deck + Transcript (No Audio)
    # result = perform_audit(
    #     deck_path="investor_deck.pdf", 
    #     transcript_path="transcript.txt"
    # )
    
    if result:
        # Save the report
        with open("sentry_report.json", "w") as f:
            f.write(result)
        
        print("\n✅ Audit Complete. Report saved to sentry_report.json")
        print(result)