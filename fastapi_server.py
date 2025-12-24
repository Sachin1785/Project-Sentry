from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import Optional
import uvicorn
import os
import traceback
import sqlite3

# Import the core logic from your scripts
import ingest_filings
import build_memory

import yfinance as yf
from fastapi.middleware.cors import CORSMiddleware

# SQLite DB setup
DB_PATH = "sentry_cache.db"
def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("""
        CREATE TABLE IF NOT EXISTS cache (
            ticker TEXT PRIMARY KEY,
            cache_id TEXT NOT NULL
        )
    """)
    conn.commit()
    conn.close()


# def insert_initial_cache_entries():
#     conn = sqlite3.connect(DB_PATH)
#     c = conn.cursor()
#     # Insert APPL and GOOGL cache IDs if not already present
#     c.execute("INSERT OR IGNORE INTO cache (ticker, cache_id) VALUES (?, ?)", ("AAPL", "586999227658272768"))
#     c.execute("INSERT OR IGNORE INTO cache (ticker, cache_id) VALUES (?, ?)", ("GOOGL", "4137524583886487552"))
#     conn.commit()
#     conn.close()

init_db()
# insert_initial_cache_entries()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Or specify your frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class IngestRequest(BaseModel):
    ticker: str
    years: Optional[int] = 5  # Default to 5 years for 10-K, 2 quarters for 10-Q

class MemoryResponse(BaseModel):
    cache_id: Optional[str]
    message: str
    error: Optional[str] = None


class TickerPriceResponse(BaseModel):
    price: float
    change: float
    volume: str
    marketCap: str

@app.get("/ticker-price/{ticker}", response_model=TickerPriceResponse)
def get_ticker_price(ticker: str):
    try:
        ticker = ticker.upper()
        stock = yf.Ticker(ticker)
        info = stock.info
        price = info.get("regularMarketPrice")
        prev_close = info.get("regularMarketPreviousClose")
        change = 0.0
        if price is not None and prev_close is not None and prev_close != 0:
            change = ((price - prev_close) / prev_close) * 100
        volume = info.get("volume")
        if volume is not None:
            volume = f"{float(volume)/1e6:.1f}M"
        else:
            volume = "N/A"
        market_cap = info.get("marketCap")
        if market_cap is not None:
            market_cap = f"{float(market_cap)/1e12:.1f}T"
        else:
            market_cap = "N/A"
        return TickerPriceResponse(
            price=price or 0.0,
            change=change,
            volume=volume,
            marketCap=market_cap
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch ticker price: {e}")

@app.post("/ingest-and-cache", response_model=MemoryResponse)

def ingest_and_cache(req: IngestRequest):
    try:
        ticker = req.ticker.upper()
        years = req.years or 5
        # Check DB for existing cache_id
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute("SELECT cache_id FROM cache WHERE ticker = ?", (ticker,))
        row = c.fetchone()
        if row:
            cache_id = row[0]
            conn.close()
            return MemoryResponse(cache_id=cache_id, message="Cache ID found in database.")

        # Download only the required filings (5 10-Ks, 2 10-Qs)
        def custom_ingest(ticker, years):
            print(f"🚀 Starting Custom Ingestion for ${ticker}...")
            dl = ingest_filings.Downloader("ProjectSentry", "admin@projectsentry.com")
            print(f"📥 Fetching 10-Ks from SEC...")
            dl.get("10-K", ticker, limit=years)
            print(f"📥 Fetching 10-Qs from SEC...")
            dl.get("10-Q", ticker, limit=2)
            base_dir = f"sec-edgar-filings/{ticker}"
            for root, dirs, files in os.walk(base_dir):
                for file in files:
                    if file == "full-submission.txt":
                        file_path = os.path.join(root, file)
                        parts = file_path.split(os.sep)
                        filing_type = parts[-3]
                        filing_id = parts[-2]
                        with open(file_path, "r", encoding="utf-8") as f:
                            content = f.read()
                        import re
                        docs = re.findall(r'<DOCUMENT>(.*?)</DOCUMENT>', content, re.DOTALL | re.IGNORECASE)
                        main_html = None
                        for doc in docs:
                            if (filing_type in doc) and ("<HTML" in doc.upper()):
                                text_match = re.search(r'<TEXT>(.*)</TEXT>', doc, re.DOTALL | re.IGNORECASE)
                                if text_match:
                                    main_html = text_match.group(1)
                                    break
                        if not main_html:
                            continue
                        clean_text = ingest_filings.clean_filing_text(main_html)
                        temp_clean_path = file_path.replace("full-submission.txt", "cleaned.txt")
                        with open(temp_clean_path, "w", encoding="utf-8") as f:
                            f.write(clean_text)
                        gcs_path = f"{ticker}/{filing_type}/{filing_id}.txt"
                        ingest_filings.upload_to_gcs(temp_clean_path, gcs_path)
            import shutil
            shutil.rmtree("sec-edgar-filings")

        # Run custom ingest
        custom_ingest(ticker, years)
        # Build memory (cache)
        cache_id = build_memory.create_sentry_memory(ticker)
        if not cache_id:
            conn.close()
            return MemoryResponse(cache_id=None, message="Ingestion done, but memory cache creation failed.", error="Cache creation failed.")
        # Store in DB
        c.execute("INSERT OR REPLACE INTO cache (ticker, cache_id) VALUES (?, ?)", (ticker, cache_id))
        conn.commit()
        conn.close()
        return MemoryResponse(cache_id=cache_id, message="Ingestion and memory cache creation successful.")
    except Exception as e:
        tb = traceback.format_exc()
        return MemoryResponse(cache_id=None, message="Error during ingestion and caching.", error=f"{e}\n{tb}")

if __name__ == "__main__":
    uvicorn.run("fastapi_server:app", host="0.0.0.0", port=8000, reload=True)
