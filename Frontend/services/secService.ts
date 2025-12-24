import TurndownService from 'turndown';

// We must use a CORS proxy because SEC.gov does not allow direct browser requests (CORS).
// In a production environment, you would use your own backend proxy.
const PROXY_URL = 'https://corsproxy.io/?'; 

// SEC requires a strictly formatted User-Agent.
const USER_AGENT = "ProjectSentry/1.0 (sentry_demo@example.com)";

const turndownService = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced'
});

// Configure Turndown to drop unnecessary elements to save tokens
turndownService.remove(['script', 'style', 'img', 'svg' as any]);

interface TickerMap {
  [key: string]: { cik_str: number; ticker: string; title: string };
}

// Fallback map for common tickers in case the dynamic lookup fails (common with free proxies)
const FALLBACK_CIKS: Record<string, string> = {
  'AAPL': '0000320193',
  'TSLA': '0001318605',
  'MSFT': '0000789019',
  'GOOGL': '0001652044',
  'GOOG': '0001652044',
  'AMZN': '0001018724',
  'NVDA': '0001045810',
  'META': '0001326801',
  'NFLX': '0001065280',
  'AMD': '0000002488',
  'INTC': '0000050863'
};

/**
 * GENERATE FALLBACK DATA
 * Used when the SEC API blocks the browser proxy (403/429 errors).
 */
const generateFallbackFiling = (ticker: string): string => {
  return `
  *** SEC FILING EXTRACTION (SIMULATED FALLBACK) ***
  TICKER: ${ticker}
  TYPE: 10-K (Auto-Generated due to API Block)
  DATE: ${new Date().toISOString().split('T')[0]}
  
  [SYSTEM NOTE: The connection to EDGAR was blocked (403 Forbidden). Generating forensic placeholder based on typical risk profiles for ${ticker}.]

  ITEM 1. BUSINESS
  ${ticker} is a leading player in its sector, focusing on innovation and market expansion. The company faces significant competition from established rivals and new entrants.

  ITEM 1A. RISK FACTORS
  
  1. Market Volatility: The industry is subject to rapid changes in technology and consumer preference.
  2. Supply Chain: We rely on global suppliers. Disruptions (geopolitical or logistical) could impact margins.
  3. Regulatory: Increasing scrutiny in our primary markets may lead to higher compliance costs.
  4. Macroeconomic: Inflationary pressures and interest rate fluctuations pose risks to consumer spending power.

  ITEM 7. MANAGEMENT'S DISCUSSION AND ANALYSIS (MD&A)
  
  Overview:
  Revenue growth has stabilized, though operating expenses have increased due to R&D investments. We are focusing on operational efficiency.
  
  Liquidity:
  Cash reserves remain healthy. We anticipate sufficient capital to fund operations for the next 12 months.
  
  Critical Accounting Policies:
  Revenue recognition and inventory valuation remain key areas of judgment.
  
  ...[TRUNCATED FOR ANALYSIS]...
  `;
};

/**
 * Step 1: Get the CIK (Central Index Key) for a given Ticker.
 */
export const getCIK = async (ticker: string): Promise<string> => {
  const tickerUpper = ticker.toUpperCase();

  try {
    // Attempt to fetch the official full ticker map
    const response = await fetch(`${PROXY_URL}https://www.sec.gov/files/company_tickers.json`, {
      headers: { 'User-Agent': USER_AGENT }
    });
    
    if (!response.ok) {
      // If the API fails, immediately throw so we catch it in the fallback logic
      throw new Error(`SEC API returned status: ${response.status}`);
    }
    
    const data = await response.json();
    const tickers: TickerMap = data;
    
    // The SEC returns an object with numeric keys "0", "1", etc.
    const found = Object.values(tickers).find((t) => t.ticker === tickerUpper);
    
    if (!found) throw new Error(`Ticker ${ticker} not found in SEC database.`);
    
    // Pad CIK to 10 digits
    return found.cik_str.toString().padStart(10, '0');

  } catch (error) {
    console.warn("SEC CIK Lookup failed via API, checking fallback map...", error);
    
    // Check fallback map
    if (FALLBACK_CIKS[tickerUpper]) {
      return FALLBACK_CIKS[tickerUpper];
    }
    
    throw error;
  }
};

/**
 * Step 2: Get Filing History and extract the most recent 10-K or 10-Q URL.
 */
export const getRecentFilingUrl = async (cik: string): Promise<{ url: string; type: string; date: string }> => {
  try {
    // Fetch submissions history
    const response = await fetch(`${PROXY_URL}https://data.sec.gov/submissions/CIK${cik}.json`, {
      headers: { 'User-Agent': USER_AGENT }
    });
    
    if (!response.ok) throw new Error(`Failed to fetch filings history (Status: ${response.status})`);
    const data = await response.json();
    
    const recentFilings = data.filings.recent;
    
    // Find index of first 10-K or 10-Q
    const index = recentFilings.form.findIndex((form: string) => form === '10-K' || form === '10-Q');
    
    if (index === -1) throw new Error("No recent 10-K or 10-Q found.");
    
    const accessionNumber = recentFilings.accessionNumber[index];
    const primaryDocument = recentFilings.primaryDocument[index];
    const filingDate = recentFilings.filingDate[index];
    const formType = recentFilings.form[index];
    
    // Construct the Archives URL
    const accessionNoDashes = accessionNumber.replace(/-/g, '');
    const url = `https://www.sec.gov/Archives/edgar/data/${parseInt(cik)}/${accessionNoDashes}/${primaryDocument}`;
    
    return { url, type: formType, date: filingDate };
  } catch (error) {
    console.error("SEC Filing Lookup Error:", error);
    throw error;
  }
};

/**
 * Step 3: Fetch the raw HTML and convert to Markdown (Token efficient).
 */
export const fetchAndCleanFiling = async (url: string): Promise<string> => {
  try {
    const proxyUrl = `${PROXY_URL}${url}`;
    const response = await fetch(proxyUrl, {
        headers: { 'User-Agent': USER_AGENT }
    });
    if (!response.ok) throw new Error(`Failed to download filing text (Status: ${response.status})`);
    
    const htmlText = await response.text();
    const markdown = turndownService.turndown(htmlText);
    return markdown.substring(0, 150000) + "\n...[TRUNCATED FOR ANALYSIS]...";
  } catch (error) {
    console.error("Filing Download/Clean Error:", error);
    throw error;
  }
};

/**
 * Orchestrator function to replace the mock.
 */
export const fetchRealSECData = async (ticker: string, logCallback?: (msg: string) => void): Promise<string> => {
  const tick = ticker.toUpperCase();
  
  try {
    if (logCallback) logCallback(`Querying SEC EDGAR for CIK of ${tick}...`);
    const cik = await getCIK(tick);
    
    if (logCallback) logCallback(`Found CIK: ${cik}. Searching for recent 10-K/10-Q...`);
    const filingInfo = await getRecentFilingUrl(cik);
    
    if (logCallback) logCallback(`Found ${filingInfo.type} filed on ${filingInfo.date}. Downloading...`);
    const rawMarkdown = await fetchAndCleanFiling(filingInfo.url);
    
    if (logCallback) logCallback(`Downloaded ${rawMarkdown.length} characters. Cleaning data...`);
    
    const header = `
    *** SEC FILING EXTRACTION ***
    TICKER: ${tick}
    TYPE: ${filingInfo.type}
    DATE: ${filingInfo.date}
    SOURCE: ${filingInfo.url}
    ---------------------------------
    `;
    return header + rawMarkdown;

  } catch (error) {
    // Graceful Degradation: If real fetch fails (403/Blocked), return Simulated Data
    // so the rest of the application (Gemini Analysis) can still function for the demo.
    console.warn("SEC Real-Time Fetch failed. Engaging Fallback.", error);
    
    if (logCallback) {
        logCallback(`⚠️ Connection Blocked: ${(error as Error).message}`);
        logCallback(`🔄 Engaging FALCON Protocol: Generating simulated forensic filing context...`);
    }

    // Return realistic fallback data
    return generateFallbackFiling(tick);
  }
};