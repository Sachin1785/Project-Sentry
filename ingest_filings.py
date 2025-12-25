import os
from dotenv import load_dotenv
import shutil
from sec_edgar_downloader import Downloader
from google.cloud import storage
from bs4 import BeautifulSoup
from markdownify import markdownify as md


# CONFIGURATION
# ---------------------------------------------------------
load_dotenv()
# IMPORTANT: SEC requires a User-Agent in specific format: "Name email@domain.com"
USER_AGENT = os.getenv("USER_AGENT", "Sentry sentry@project-sentry-481914.iam.gserviceaccount.com")
BUCKET_NAME = os.getenv("BUCKET_NAME", "sentry-financial-data-lake")  # Your bucket name
GCP_CREDENTIALS = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "project-sentry-481914-2d2d4c3bd6c9.json")         # Path to your JSON key
# ---------------------------------------------------------

# Initialize GCP Storage Client
if GCP_CREDENTIALS and os.path.exists(GCP_CREDENTIALS):
    os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = GCP_CREDENTIALS
else:
    print(f"Warning: GCP credentials file not found at {GCP_CREDENTIALS}")
storage_client = storage.Client()
bucket = storage_client.bucket(BUCKET_NAME)

def clean_filing_text(html_content):
    """
    Converts raw SEC HTML into token-efficient Markdown.
    This reduces token count by ~60% while preserving table structures (crucial for finance).
    """
    # 1. Convert HTML to Markdown (preserves tables better than pure text)
    text = md(html_content, heading_style="ATX")
    
    # 2. Remove excessive newlines created during conversion
    cleaned_text = "\n".join([line for line in text.splitlines() if line.strip()])
    
    return cleaned_text

def upload_to_gcs(local_path, destination_blob_name):
    """Uploads a file to the bucket."""
    try:
        blob = bucket.blob(destination_blob_name)
        blob.upload_from_filename(local_path)
        print(f"✅ Uploaded: gs://{BUCKET_NAME}/{destination_blob_name}")
    except Exception as e:
        print(f"❌ Upload failed for {local_path}: {e}")

def ingest_company_history(ticker, years=10):
    """
    Downloads, cleans, and uploads 10 years of history.
    """
    print(f"🚀 Starting Ingestion for ${ticker}...")
    
    # Initialize SEC Downloader
    dl = Downloader("ProjectSentry", "admin@projectsentry.com") # Update with valid email
    

    # Download 10-K (Annual) and 10-Q (Quarterly)
    # Note: 'amount' is number of filings. 10 years ~= 10 10-Ks and 40 10-Qs.
    print(f"📥 Fetching 10-Ks from SEC...")
    dl.get("10-K", ticker, limit=years)

    print(f"📥 Fetching 10-Qs from SEC...")
    dl.get("10-Q", ticker, limit=years * 4)

    # Process downloaded files
    base_dir = f"sec-edgar-filings/{ticker}"
    print("Checking for downloaded files in:", base_dir)
    print("Directory exists?", os.path.exists(base_dir))

    for root, dirs, files in os.walk(base_dir):
        print(f"Found files in {root}: {files}")
        for file in files:
            if file == "full-submission.txt":
                file_path = os.path.join(root, file)

                # Construct logical structure: AAPL/10-K/2023-09-30.txt
                parts = file_path.split(os.sep)
                filing_type = parts[-3]
                filing_id = parts[-2]

                print(f"⚙️  Processing {filing_type} - {filing_id}...")

                # Extract main HTML document from full-submission.txt
                with open(file_path, "r", encoding="utf-8") as f:
                    content = f.read()

                # Find all <DOCUMENT>...</DOCUMENT> sections
                import re
                docs = re.findall(r'<DOCUMENT>(.*?)</DOCUMENT>', content, re.DOTALL | re.IGNORECASE)
                main_html = None
                for doc in docs:
                    # Look for 10-K or 10-Q and HTML content
                    if (filing_type in doc) and ("<HTML" in doc.upper()):
                        # Extract content between <TEXT> and </TEXT>
                        text_match = re.search(r'<TEXT>(.*)</TEXT>', doc, re.DOTALL | re.IGNORECASE)
                        if text_match:
                            main_html = text_match.group(1)
                            break

                if not main_html:
                    print(f"❌ No HTML found in {file_path}, skipping upload.")
                    continue

                # CLEANING (The Token Saver)
                clean_text = clean_filing_text(main_html)

                # Save locally temporarily
                temp_clean_path = file_path.replace("full-submission.txt", "cleaned.txt")
                with open(temp_clean_path, "w", encoding="utf-8") as f:
                    f.write(clean_text)

                # Upload to GCS
                gcs_path = f"{ticker}/{filing_type}/{filing_id}.txt"
                upload_to_gcs(temp_clean_path, gcs_path)

    # Cleanup local files to save space
    shutil.rmtree("sec-edgar-filings")
    print(f"🏁 Ingestion Complete for ${ticker}")

if __name__ == "__main__":
    ticker = input("Enter Ticker Symbol (e.g., AAPL): ")
    ingest_company_history(ticker)