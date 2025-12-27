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

// Live Mode Audio Recording and Analysis
export class LiveAudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioStream: MediaStream | null = null;
  private audioChunks: Blob[] = [];
  private chunkDuration: number = 30000; // 30 seconds
  private onUpdate: ((update: any) => void) | null = null;
  private isRecording: boolean = false;
  private intervalId: NodeJS.Timeout | null = null;
  private chatHistory: any[] = [];
  private isProcessing: boolean = false;

  constructor(onUpdate: (update: any) => void, chunkDurationMs: number = 30000) {
    this.onUpdate = onUpdate;
    this.chunkDuration = chunkDurationMs;
  }

  async startRecording(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Audio recording not supported in this browser');
    }

    try {
      this.audioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 24000,
          echoCancellation: true,
          noiseSuppression: true
        }
      });

      this.mediaRecorder = new MediaRecorder(this.audioStream, {
        mimeType: 'audio/webm;codecs=opus'
      });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        console.log('MediaRecorder stopped, processing chunk...');
        this.processAudioChunk();
        // Restart recording immediately if still in recording state
        if (this.isRecording && this.mediaRecorder) {
          setTimeout(() => {
            if (this.isRecording && this.mediaRecorder && this.mediaRecorder.state === 'inactive') {
              console.log('Restarting recording...');
              this.mediaRecorder.start();
            }
          }, 100);
        }
      };

      this.isRecording = true;
      this.startChunking();
      
    } catch (error) {
      throw new Error(`Failed to start recording: ${error}`);
    }
  }

  private startChunking(): void {
    if (!this.mediaRecorder) return;

    this.mediaRecorder.start();
    
    this.intervalId = setInterval(() => {
      if (this.mediaRecorder && this.isRecording && this.mediaRecorder.state === 'recording') {
        console.log('Stopping chunk for processing...');
        this.mediaRecorder.stop();
      }
    }, this.chunkDuration);
  }

  private async processAudioChunk(): Promise<void> {
    if (this.audioChunks.length === 0 || !apiKey || this.isProcessing) return;

    this.isProcessing = true;
    console.log(`Processing audio chunk with ${this.audioChunks.length} pieces...`);

    try {
      const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
      const chunksToProcess = [...this.audioChunks]; // Copy before clearing
      this.audioChunks = []; // Clear chunks

      console.log(`Audio blob size: ${audioBlob.size} bytes`);

      // Convert blob to base64
      const base64Audio = await this.blobToBase64(audioBlob);
      
      const prompt = `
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
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-flash-latest',
        contents: {
          parts: [
            {
              inlineData: {
                data: base64Audio.split(',')[1],
                mimeType: 'audio/webm'
              }
            },
            { text: prompt }
          ]
        }
      });

      if (response.text && this.onUpdate) {
        try {
          const update = JSON.parse(response.text);
          console.log('Received update:', update);
          this.onUpdate({
            ...update,
            timestamp: new Date().toISOString()
          });
        } catch (parseError) {
          console.error('Failed to parse response:', parseError);
          console.log('Raw response:', response.text);
        }
      }
    } catch (error) {
      console.error('Error processing audio chunk:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  stopRecording(): void {
    this.isRecording = false;
    
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    
    if (this.audioStream) {
      this.audioStream.getTracks().forEach(track => track.stop());
      this.audioStream = null;
    }
  }
}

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
    
    At the very top of your response, output a JSON block with the following keys:
    {
      "summary": "3-5 sentence executive summary",
      "risk_score": 1-10,
      "red_flags": integer,
      "sentiment": "positive|neutral|negative",
      "verdict": "BUY|SELL|HOLD",
      "sankey": {
        "nodes": [
          { "name": "Claim: ..." },
          { "name": "SEC: ..." },
          { "name": "Contradiction: ..." }
        ],
        "links": [
          { "source": 0, "target": 1, "value": 1 },
          { "source": 1, "target": 2, "value": 1 }
        ]
      }
    }
    After the JSON, provide a clear, concise summary and conclusion.
    Then, include the full detailed investment memorandum in Markdown.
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

    const responseText = response.text || "Failed to generate memorandum.";
    
    // Parse JSON block from response
    const jsonMatch = responseText.match(/^```json\s*\n({[\s\S]*?})\s*\n```/) || responseText.match(/^({[\s\S]*?})\n/);
    let parsedData = null;
    let cleanedMarkdown = responseText;
    
    if (jsonMatch) {
      try {
        parsedData = JSON.parse(jsonMatch[1]);
        // Remove the JSON block from the response
        cleanedMarkdown = responseText.replace(jsonMatch[0], '').trim();
      } catch (error) {
        console.error('Failed to parse JSON from response:', error);
      }
    }
    
    // Return both parsed data and cleaned markdown
    if (parsedData) {
      return JSON.stringify({
        markdown: cleanedMarkdown,
        ...parsedData
      });
    }
    
    return responseText;
  } catch (error) {
    console.error("Memo generation failed", error);
    return `Critical error during memorandum synthesis: ${(error as Error).message}`;
  }
};