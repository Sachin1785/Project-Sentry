import { GoogleGenAI } from "@google/genai";

// Initialize Gemini Client
// In a real production app, this should be handled via a backend to protect the key.
// For this demo, we assume the environment variable is available.
const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

/**
 * Converts a File object to a base64 string for the API.
 */
const fileToGenerativePart = async (file: File): Promise<{ inlineData: { data: string; mimeType: string } }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(',')[1];
      resolve({
        inlineData: {
          data: base64String,
          mimeType: file.type,
        },
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const analyzeAudioForensics = async (audioFile?: File | null, transcriptText?: string): Promise<string> => {
  if (!apiKey) return "API Key missing. Cannot analyze audio.";

  try {
    const parts = [];
    if (audioFile) {
      const audioPart = await fileToGenerativePart(audioFile);
      parts.push(audioPart);
    }
    if (transcriptText && transcriptText.trim() !== "") {
      parts.push({ text: transcriptText });
    }
    parts.push({
      text: `Provide a detailed forensic analysis of this earnings call audio and transcript. Your analysis should include:
      
      1. Tone and Sentiment: Assess the overall tone, sentiment, and emotional state of the speaker(s). Identify any shifts in tone throughout the clip.
      2. Vocal Cues: Detect and describe any hesitation, uncertainty, unusual pauses, changes in pitch, speed, or volume that may indicate lack of confidence, stress, or attempts to obscure information.
      3. Content Red Flags: Highlight any statements or responses that seem evasive, contradictory, or raise concerns based on the transcript.
      4. Behavioral Patterns: Note any patterns in speech or behavior that are atypical for earnings calls or may suggest underlying issues.
      5. Summary: Conclude with a risk assessment (1-10, where 10 is high risk) and a brief summary of key forensic findings.
      
      Be thorough and use clear, structured bullet points or sections in your response.`
    });

    const response = await ai.models.generateContent({
      model: 'gemini-flash-latest', // Use latest Gemini Flash model
      contents: {
        parts
      }
    });

    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Audio analysis failed", error);
    return "Failed to analyze audio or transcript. Ensure the file is a valid audio or transcript format.";
  }
};

export const analyzeVisualForensics = async (pdfFile: File): Promise<string> => {
  if (!apiKey) return "API Key missing. Cannot analyze visuals.";

  try {
    const visualPart = await fileToGenerativePart(pdfFile);

    const response = await ai.models.generateContent({
      model: 'gemini-flash-latest', // Use latest Gemini Flash model
      contents: {
        parts: [
            visualPart,
            { text: "Analyze the charts and visual data in this investor deck page. Look for misleading Y-axes, data masking, or inconsistent graphical representations compared to standard financial reporting. List any anomalies." }
        ]
      }
    });

    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Visual analysis failed", error);
    return "Failed to analyze visuals. Ensure the file is a valid PDF or Image.";
  }
};

export const generateInvestmentMemorandum = async (
  ticker: string,
  secData: string,
  audioAnalysis: string,
  visualAnalysis: string,
  stockData: any,
  cacheName?: string
): Promise<string> => {
  if (!apiKey) return "API Key missing. Cannot generate memorandum.";

  // If both audio and visual analysis are missing, return error for frontend popup
  const audioAvailable = !!audioAnalysis && audioAnalysis.trim() !== "";
  const visualAvailable = !!visualAnalysis && visualAnalysis.trim() !== "";
  if (!audioAvailable && !visualAvailable) {
    return "No audio or visual files attached. Please upload at least one for analysis.";
  }

  // If cache is used, we assume the SEC context is already in the model's memory.
  // We simplify the prompt to reference the context rather than injecting the massive string.
  const contextSection = cacheName 
    ? `1. SEC FILING CONTEXT: [LOADED FROM CACHE: ${cacheName}]`
    : `1. SEC FILING EXCERPTS:\n${secData}`;

  const audioSection = audioAvailable
    ? audioAnalysis
    : "Not available.";
  const visualSection = visualAvailable
    ? visualAnalysis
    : "Not available.";

  const prompt = `
    You are Project Sentry, an autonomous financial forensic agent.
    
    TARGET: ${ticker}
    CURRENT PRICE: $${stockData.price.toFixed(2)} (${stockData.change > 0 ? '+' : ''}${stockData.change.toFixed(2)}%)
    
    CONTEXT DATA:
    ${contextSection}
    
    2. AUDIO FORENSIC ANALYSIS (Earnings Call):
    ${audioSection}
    
    3. VISUAL FORENSIC ANALYSIS (Investor Deck):
    ${visualSection}
    
    TASK:
    Synthesize all the above information into a structured Investment Memorandum.
    
    IMPORTANT: For any macroeconomic claims (e.g., "Inflation is down", "Europe demand is weak") or partnership announcements (e.g., "record partnership"), use Google Search to fact-check and verify if these claims are supported by recent news or data. List any claims that cannot be verified or are contradicted by search results.
    
    The Memo must have the following sections:
    1. EXECUTIVE SUMMARY: Recommendation (BUY/SELL/HOLD) based on forensic risks.
    2. FORENSIC RED FLAGS: Synthesize the audio and visual anomalies.
    3. FACT-CHECK FINDINGS: List any macroeconomic or partnership claims that failed Google Search verification, with a brief explanation.
    4. FUNDAMENTAL CONTRADICTIONS: Cross-reference the SEC filings (from context) with the visual/audio claims. Are they telling the truth?
    5. VERDICT: Final risk assessment score (1-10, where 10 is high risk).
    
    Format the output in clean Markdown.
  `;

  try {
    const requestOptions: any = {
      model: 'gemini-flash-latest',
      contents: { role: 'user', parts: [{ text: prompt }] },
      config: {
        temperature: 0.4, 
      },
      tools: [
        { type: 'google_search' }
      ]
    };

    if (cacheName) {
      requestOptions.cachedContent = cacheName;
    }

    const response = await ai.models.generateContent(requestOptions);

    return response.text || "Failed to generate memorandum.";
  } catch (error) {
    console.error("Memo generation failed", error);
    return `Critical error during memorandum synthesis: ${(error as Error).message}`;
  }
};