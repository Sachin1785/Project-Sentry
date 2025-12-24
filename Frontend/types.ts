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
