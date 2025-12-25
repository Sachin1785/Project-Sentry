import os
from dotenv import load_dotenv
import vertexai
from vertexai.generative_models import Part
from vertexai.preview import caching
from google.cloud import storage
import datetime


# CONFIGURATION
# ---------------------------------------------------------
load_dotenv()
PROJECT_ID = os.getenv("PROJECT_ID")
LOCATION = os.getenv("LOCATION")
BUCKET_NAME = os.getenv("BUCKET_NAME")
# ---------------------------------------------------------

# Authenticate (if not already handled by environment)
os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")

vertexai.init(project=PROJECT_ID, location=LOCATION)

def get_optimized_history(ticker):
    """
    Retrieves a curated list of files to stay under the 1M token limit.
    Strategy: 5 Years of Annual Reports + 2 Most Recent Quarters.
    """
    storage_client = storage.Client()
    blobs = list(storage_client.list_blobs(BUCKET_NAME, prefix=f"{ticker}/"))
    
    ten_ks = []
    ten_qs = []

    print(f"🔍 Scanning storage for ${ticker}...")

    for blob in blobs:
        if not blob.name.endswith(".txt"):
            continue
            
        # Parse Filenames (Assumes structure: Ticker/Type/YYYY-MM-DD.txt)
        parts = blob.name.split("/")
        if len(parts) >= 3:
            filing_type = parts[1]
            date_str = parts[2].replace(".txt", "")
            
            if filing_type == "10-K":
                ten_ks.append((date_str, blob.name))
            elif filing_type == "10-Q":
                ten_qs.append((date_str, blob.name))

    # SORT descending (Newest first)
    ten_ks.sort(key=lambda x: x[0], reverse=True)
    ten_qs.sort(key=lambda x: x[0], reverse=True)

    # SELECTION LOGIC (The "5-Year Rule")
    # 5 Annual Reports (~500k - 700k tokens)
    selected_10ks = ten_ks[:5] 
    # 2 Recent Quarterly Reports (~50k tokens) - High relevance context
    selected_10qs = ten_qs[:2] 

    print(f"📊 Optimization Results:")
    print(f"   - 10-Ks: Found {len(ten_ks)}, Keeping {len(selected_10ks)} (Years: {[x[0] for x in selected_10ks]})")
    print(f"   - 10-Qs: Found {len(ten_qs)}, Keeping {len(selected_10qs)} (Dates: {[x[0] for x in selected_10qs]})")
    
    # Construct GCS URIs
    final_uris = [f"gs://{BUCKET_NAME}/{path}" for _, path in selected_10ks]
    final_uris += [f"gs://{BUCKET_NAME}/{path}" for _, path in selected_10qs]
    
    return final_uris

def create_sentry_memory(ticker):
    print(f"🧠 Building Persistent Memory for ${ticker}...")
    
    # 1. Gather Data References
    file_uris = get_optimized_history(ticker)
    
    if not file_uris:
        print("❌ No files found. Check your bucket/ticker.")
        return None

    # 2. Create Content Parts
    contents = [Part.from_uri(uri=uri, mime_type="text/plain") for uri in file_uris]

    # 3. Define the Sentry Persona
    sentry_persona = """
    You are Project Sentry, an elite autonomous financial auditor.
    
    Your Capabilities:
    1. Deep Forensic Analysis: You detect inconsistencies between current claims and historical records.
    2. Skepticism: You assume executive optimism usually hides risk. You look for the "unsaid."
    3. Precision: You cite specific 10-K/10-Q years and page numbers when identifying contradictions.
    
    Your Memory:
    You have access to the last 5 years of 10-K filings and recent 10-Qs.
    ALWAYS cross-reference new inputs against this history.
    """

    # 4. Create the Cache
    try:
        cached_content = caching.CachedContent.create(
            model_name="gemini-2.5-pro", # Correct model name
            system_instruction=sentry_persona,
            contents=contents,
            ttl=datetime.timedelta(hours=12),
            display_name=f"sentry-memory-{ticker}"
        )

        print(f"\n✅ Memory Created Successfully!")
        print(f"🆔 CACHE NAME: {cached_content.name}")
        print(f"⚠️  SAVE THIS ID. You need it for the analysis phase.")
        return cached_content.name

    except Exception as e:
        print(f"\n❌ Creation Failed: {e}")
        return None

if __name__ == "__main__":
    ticker = input("Enter Ticker Symbol to Build Memory (e.g., AAPL): ")
    create_sentry_memory(ticker)