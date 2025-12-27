---

# Project Sentry – Feature Documentation

## Overview

**Project Sentry** is an autonomous financial forensic agent that ingests multimodal data (SEC filings, audio, investor decks) to generate investment memorandums using Gemini models. It provides real-time market data, SEC filings analysis, audio/visual forensics, and synthesizes findings into actionable investment recommendations.

---

## Backend Features (Python)

### 1. **SEC Filings Ingestion and Cleaning**
- **File:** ingest_filings.py
- Downloads 10-K and 10-Q filings for a given ticker using [`sec-edgar-downloader`](https://pypi.org/project/sec-edgar-downloader/).
- Cleans and converts HTML filings to Markdown for token efficiency.
- Uploads cleaned filings to Google Cloud Storage (GCS) bucket.
- Uses `.env` for configuration, with fallback defaults.

### 2. **Persistent Memory Creation (Context Cache)**
- **File:** build_memory.py
- Scans GCS for the latest 5 10-Ks and 2 10-Qs for a ticker.
- Creates a persistent context cache in Vertex AI (Gemini) with a custom system prompt/persona.
- Returns a cache ID for use in downstream analysis.

### 3. **Live Audit with Real-Time Tools**
- **File:** live_audit.py
- Streams and chunks audio (default: 15s, configurable) for real-time analysis.
- Integrates Google Search as a tool for fact-checking.
- Loads evidence (audio, deck, transcript) and runs a multimodal audit using Gemini, referencing the persistent memory cache.
- Outputs a structured JSON report with market context, fact-checks, stress analysis, contradictions, and a final verdict.

### 4. **FastAPI Backend Server**
- **File:** fastapi_server.py
- Exposes REST API endpoints:
  - `/ticker-price/{ticker}`: Returns real-time price, change, volume, and market cap using `yfinance`.
  - `/ingest-and-cache`: Ingests filings, cleans, uploads to GCS, builds memory cache, and stores cache ID in SQLite.
- Handles CORS for frontend integration.
- Uses SQLite to map tickers to cache IDs for efficient repeated access.

---

## Frontend Features (React/TypeScript)

### 1. **User Interface & Dashboard**
- **File:** App.tsx
- Sidebar for inputting ticker, uploading audio (MP3/WAV), transcript (TXT), and investor deck (PDF).
- Tab navigation for "File Analysis" and new "Live Mode" (real-time audio streaming).
- Main dashboard displays:
  - Real-time stock price and change.
  - Terminal-style log output for agent actions and status.
  - Forensic analysis cards for audio and visual findings.
  - Final investment memorandum rendered in Markdown.

### 2. **Live Mode (Real-Time Audio Streaming)**
- **File:** components/LiveMode.tsx, services/geminiService.ts
- Records and streams audio in 30-second chunks (configurable).
- Sends each chunk to Gemini for real-time analysis and displays rolling updates.
- Tracks stress, red flags, and Sentry alerts in a live feed.

### 3. **Market Data Integration**
- **File:** mockIngestion.ts
- Fetches real-time stock data from backend API.
- Fallback to mock data if backend is unavailable.

### 4. **SEC Filings Extraction (Real-Time & Fallback)**
- **File:** secService.ts
- Fetches CIK for ticker, retrieves recent 10-K/10-Q filings from SEC EDGAR using a CORS proxy.
- Converts filings HTML to Markdown for efficient analysis.
- Provides fallback simulated filings if SEC API is blocked.

### 5. **Gemini Model Integration**
- **File:** geminiService.ts
- Uses Gemini API to:
  - Analyze audio for forensic stress signals.
  - Analyze investor deck visuals for anomalies.
  - Synthesize all findings into a structured investment memorandum.
- Supports multimodal input (audio, text, PDF).
- Handles chunked audio streaming for live mode.

### 6. **Markdown Rendering**
- **File:** MarkdownRenderer.tsx
- Renders model outputs and filings in styled Markdown, supporting tables, code, and links.

### 7. **Terminal Log Component**
- **File:** Terminal.tsx
- Displays real-time logs of agent actions, errors, and status updates.

### 8. **Analysis Cards**
- **File:** AnalysisCard.tsx
- Modular cards for displaying audio and visual forensic findings with loading states.

### 9. **Type Safety and State Management**
- **File:** types.ts
- Defines types for logs, analysis results, stock data, app state, and live mode updates.

### 10. **Configuration and Build**
- **Files:** vite.config.ts, tsconfig.json, package.json
- Vite-based build setup with React, TypeScript, and Tailwind CSS.
- Environment variable support for Gemini API key.

---

## Data Flow & Integration

1. **User selects ticker and uploads files or starts live mode on the frontend.**
2. **Frontend requests real-time stock data and SEC filings context from backend.**
3. **Backend ingests filings, cleans, uploads to GCS, and builds/returns a Gemini context cache.**
4. **Frontend sends audio, transcript, and deck to Gemini API for analysis, or streams audio in live mode.**
5. **Frontend synthesizes and displays forensic findings and investment memo, or live updates.**

---

## Security & Compliance

- SEC filings are fetched via backend or CORS proxy with proper User-Agent.
- Google Cloud credentials are stored securely and not exposed to frontend.
- Gemini API key is loaded from environment variable for frontend demo (should be backend in production).
- `.env` file is used for all sensitive configuration in Python backend.

---

## Extensibility

- Modular backend allows for additional tools (e.g., more financial data sources).
- Frontend supports additional analysis cards and new data types.
- Persistent memory cache enables rapid repeated analysis for the same ticker.
- Live mode can be extended for more real-time features.

---

## Summary Table

| Feature                        | Backend | Frontend | Description |
|------------------------------- |:-------:|:--------:|-------------|
| SEC Filings Ingestion          |   ✔     |          | Downloads, cleans, uploads filings to GCS |
| Persistent Memory Cache        |   ✔     |          | Builds Gemini context cache for each ticker |
| Real-Time Market Data          |   ✔     |    ✔     | Fetches and displays live price, change, volume, market cap |
| Audio Forensic Analysis        |   ✔     |    ✔     | Analyzes audio/transcript for stress signals |
| Visual Deck Analysis           |   ✔     |    ✔     | Analyzes investor deck for visual anomalies |
| Fact-Checking (Google Search)  |   ✔     |          | Verifies claims using Google Search tool |
| Investment Memorandum Synthesis|   ✔     |    ✔     | Generates structured memo with recommendations |
| Terminal Log UI                |         |    ✔     | Real-time agent logs and status |
| Markdown Rendering             |         |    ✔     | Renders all findings and filings in styled Markdown |
| SQLite Cache Mapping           |   ✔     |          | Maps tickers to cache IDs for efficient reuse |
| Live Mode (Streaming)          |   ✔     |    ✔     | Real-time audio chunking, streaming, and analysis |

---

## System Architecture (Mermaid)

```mermaid
graph TD
  subgraph User
    U["User: Analyst / PM"]
  end

  subgraph Frontend["Web App"]
    FE1["Dashboard & Tabs"]
    FE2["Live Mode"]
    FE3["File Upload Mode"]
    FE4["Gemini Service"]
  end

  subgraph Backend["Backend API"]
    BE1["Market Data API"]
    BE2["Ingestion & Caching"]
    BE3["SQLite Cache"]
    BE4["Filings Processing"]
    BE5["Context / Memory Builder"]
    BE6["Live Audit & Streaming"]
  end

  subgraph GCP["Google Cloud"]
    GCS["GCS: Cleaned Filings"]
    VAI["Vertex AI: Context Cache"]
  end

  subgraph External["External Services"]
    GEM["Gemini API"]
    MKT["Market Data Provider"]
    SEC["SEC EDGAR"]
  end

  %% User flow
  U --> FE1
  FE1 --> FE2
  FE1 --> FE3

  %% Frontend internal
  FE2 --> FE4
  FE3 --> FE4

  %% Frontend to backend
  FE4 --> BE1
  FE4 --> BE2

  %% Backend internals
  BE2 --> BE4
  BE2 --> BE5
  BE2 --> BE3
  BE4 --> GCS
  BE5 --> VAI
  BE6 --> VAI

  %% External integrations
  BE1 --> MKT
  BE4 --> SEC
  FE2 --> GEM
  FE3 --> GEM
  FE4 --> VAI
  FE4 --> GCS

  %% Excalidraw palette styling
  style U fill:#fae1e1,stroke:#e03131,stroke-width:2px

  style Frontend fill:#e7f5ff,stroke:#1c7ed6,stroke-width:2px
  style Backend fill:#fff3bf,stroke:#f08c00,stroke-width:2px
  style GCP fill:#ebfbee,stroke:#2f9e44,stroke-width:2px
  style External fill:#f3f0ff,stroke:#7048e8,stroke-width:2px

```

---

For more details, see the source files:
- Backend: audit_call.py, build_memory.py, fastapi_server.py, ingest_filings.py, live_audit.py, live_version.py
- Frontend: App.tsx, services, components

---

**Project Sentry** provides a full-stack, multimodal, and context-aware financial analysis platform, leveraging the latest in LLM and cloud technologies for forensic investment research.