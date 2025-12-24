import vertexai
from vertexai.generative_models import (
    GenerativeModel, 
    Part, 
    Tool, 
    FunctionDeclaration,
    GoogleSearchRetrieval
)
from vertexai.preview import caching
import yfinance as yf
import json
import os

# CONFIGURATION
PROJECT_ID = "project-sentry-481914"
LOCATION = "us-central1"
CACHE_ID_RAW = "586999227658272768" # YOUR CACHE ID

vertexai.init(project=PROJECT_ID, location=LOCATION)

# ---------------------------------------------------------
# 1. DEFINE CUSTOM TOOLS (The "Hands")
# ---------------------------------------------------------

def get_stock_price(ticker: str):
    """
    Fetches the real-time stock price and percentage change for a given ticker.
    Args:
        ticker: The stock symbol (e.g., 'GOOGL', 'AAPL').
    """
    try:
        print(f"📡 TOOL CALLED: Fetching live price for {ticker}...")
        stock = yf.Ticker(ticker)
        # Fast fetch of the last available price
        hist = stock.history(period="1d")
        if hist.empty:
            return {"error": "No data found"}
        
        current_price = hist["Close"].iloc[-1]
        open_price = hist["Open"].iloc[-1]
        change_percent = ((current_price - open_price) / open_price) * 100
        
        return {
            "current_price": round(current_price, 2),
            "percent_change_today": round(change_percent, 2),
            "status": "Market Open" if change_percent != 0 else "Market Closed/Pre-market"
        }
    except Exception as e:
        return {"error": str(e)}

# Wrap the function in a Vertex AI Tool
price_tool_func = FunctionDeclaration(
    name="get_stock_price",
    description="Get the current live stock price and percentage change.",
    parameters={
        "type": "object",
        "properties": {
            "ticker": {"type": "string", "description": "The stock ticker symbol"}
        },
    },
)

# Combine Custom Tool + Google Search Grounding
sentry_tools = Tool(
    function_declarations=[price_tool_func],
)
google_search_tool = Tool.from_google_search_retrieval(
    google_search_retrieval=GoogleSearchRetrieval()
)

# ---------------------------------------------------------
# 2. THE AUDIT LOGIC
# ---------------------------------------------------------

def get_formatted_cache_name(raw_id):
    if raw_id.startswith("projects/"):
        return raw_id
    return f"projects/{PROJECT_ID}/locations/{LOCATION}/cachedContents/{raw_id}"

def perform_live_audit(ticker, audio_path=None, deck_path=None, transcript_path=None):
    print(f"🕵️‍♂️  Sentry Live Audit Initiated for ${ticker}...")

    # Load Memory
    full_cache_name = get_formatted_cache_name(CACHE_ID_RAW)
    try:
        cached_content = caching.CachedContent.get(full_cache_name)
    except Exception:
        print("❌ Cache ID invalid.")
        return

    # Initialize Model WITH TOOLS
    # We bind the tools here so the model knows it can use them
    model = GenerativeModel.from_cached_content(
        cached_content=cached_content,
        tools=[sentry_tools, google_search_tool] 
    )

    # Load Evidence
    parts = []
    if audio_path and os.path.exists(audio_path):
        parts.append(Part.from_data(data=open(audio_path, "rb").read(), mime_type="audio/mp3"))
    if deck_path and os.path.exists(deck_path):
        parts.append(Part.from_data(data=open(deck_path, "rb").read(), mime_type="application/pdf"))
    if transcript_path and os.path.exists(transcript_path):
        parts.append(Part.from_text(open(transcript_path, "r", encoding="utf-8").read()))

    if not parts:
        return "❌ No evidence files provided."

    # The Live-Aware Prompt
    prompt = f"""
    Perform a live forensic audit for ticker symbol: {ticker}.
    
    STEP 1: MARKET CHECK
    - Use the `get_stock_price` tool immediately to check how the market is reacting to this news.
    - If the stock is dropping >2%, adopt a highly critical tone.
    - If the stock is rising >2%, check if the optimism is justified by the data.

    STEP 2: FACT CHECKING (Search Grounding)
    - Verify any "Macroeconomic" claims (e.g., "Inflation is down", "Europe demand is weak") using Google Search.
    - If the CEO claims a "record partnership", verify if news outlets have confirmed it.

    STEP 3: MULTIMODAL AUDIT
    - Analyze the Audio/Deck/Transcript provided.
    - Cross-reference with your 5-year Memory.

    Output a JSON report with keys:
    1. "market_context": {{ "price": "...", "reaction": "..." }}
    2. "fact_check_failures": [List any claims debunked by Google Search]
    3. "executive_stress_analysis": (From Audio)
    4. "historical_contradictions": (From Memory)
    5. "sentry_final_verdict": "BUY/SELL"
    """
    
    parts.append(prompt)

    print("... Reasoning (Consulting Market & Web)...")
    
    # We use automatic_function_calling so Gemini handles the API round-trips for us
    response = model.generate_content(
        parts,
        tools=[sentry_tools, google_search_tool],
        generation_config={
            "response_mime_type": "application/json",
            "temperature": 0.2
        }
    )

    return response.text

if __name__ == "__main__":
    # Test with GOOGL (or whichever ticker you built memory for)
    # Ensure you have at least one file (deck or transcript) to run the test
    report = perform_live_audit(
        ticker="GOOGL",
        deck_path="investor_deck.pdf",
        transcript_path="transcript.txt"
    )
    
    if report:
        print("\n✅ Live Report Generated:")
        print(report)
        with open("live_sentry_report.json", "w") as f:
            f.write(report)