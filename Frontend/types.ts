export interface LogEntry {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface AnalysisResult {
  audioAnalysis?: string;
  visualAnalysis?: string;
  historicalContext?: string;
  finalMemorandum?: string;
  summary?: string;
  risk_score?: number;
  red_flags?: number;
  sentiment?: string;
  verdict?: string;
  sankey?: {
    nodes: { name: string }[];
    links: { source: number; target: number; value: number }[];
  };
}

export interface StockData {
  price: number;
  change: number;
  volume: string;
  marketCap: string;
}

export enum AppState {
  IDLE = 'IDLE',
  INGESTING = 'INGESTING',
  ANALYZING_AUDIO = 'ANALYZING_AUDIO',
  ANALYZING_VISUAL = 'ANALYZING_VISUAL',
  SYNTHESIZING = 'SYNTHESIZING',
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR'
}

export interface LiveUpdate {
  timestamp: string;
  transcript_summary: string;
  new_red_flags: string[];
  executive_stress: string;
  sentry_alert: boolean;
}

export enum LiveState {
  IDLE = 'idle',
  RECORDING = 'recording',
  PROCESSING = 'processing',
  ERROR = 'error'
}
