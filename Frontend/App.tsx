import React, { useState, useCallback } from 'react';
import { 
  ShieldCheck, 
  Upload, 
  FileAudio, 
  FileText, 
  Activity, 
  Search,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  BrainCircuit,
  Database,
  Radio
} from 'lucide-react';
import MarkdownRenderer from './components/MarkdownRenderer';
import ThemeToggle from './components/ThemeToggle';
import LiveMode from './components/LiveMode';
import SankeyDiagram from './components/SankeyDiagram';
import SummaryDashboard from './components/SummaryDashboard';

import { AppState, LogEntry, AnalysisResult, StockData } from './types';
import { getMockStockData } from './services/mockIngestion';
import { fetchRealSECData } from './services/secService';
import { analyzeAudioForensics, analyzeVisualForensics, generateInvestmentMemorandum } from './services/geminiService';
import Modal from './components/Modal';
import Terminal from './components/Terminal';
import AnalysisCard from './components/AnalysisCard';



const App: React.FC = () => {
  // State
  const [activeTab, setActiveTab] = useState<'analysis' | 'live'>('analysis');
  const [ticker, setTicker] = useState<string>('GOOGL');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [transcriptFile, setTranscriptFile] = useState<File | null>(null);
  const [transcriptText, setTranscriptText] = useState<string>("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [results, setResults] = useState<AnalysisResult>({});
  const [stockData, setStockData] = useState<StockData | null>(null);

   // Modal state
   const [showNoFileModal, setShowNoFileModal] = useState(false);

  // Helper to add logs
  const addLog = useCallback((message: string, type: LogEntry['type'] = 'info') => {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs(prev => [...prev, {
      id: Math.random().toString(36).substring(7),
      timestamp,
      message,
      type
    }]);
  }, []);

  // Main Action Handler
  const handleDeployAgent = async () => {
    if (!ticker) {
      addLog("Error: Ticker symbol is required.", 'error');
      return;
    }

    // Check for at least one file attached
    if (!audioFile && !transcriptText && !pdfFile) {
      setShowNoFileModal(true);
      return;
    }

    const tickerUpper = ticker.toUpperCase();

    // Reset state
    setResults({});
    setStockData(null);
    setLogs([]); // Clear logs for new run
    setAppState(AppState.INGESTING);

    try {
      addLog(`Initializing SENTRY Protocol for target: ${tickerUpper}...`, 'info');

      // 1. Ingest Stock Data & Tools
      addLog(`Fetching real-time market data for ${tickerUpper}...`, 'info');
      const stock = await getMockStockData(tickerUpper);
      setStockData(stock);
      addLog(`Market Data Acquired: $${stock.price.toFixed(2)}`, 'success');

      // 2. Always get or create cache_id from backend
      let usedCacheId: string | undefined = undefined;
      addLog(`Requesting SEC context cache from backend for ${tickerUpper}...`, 'info');
      try {
        const resp = await fetch('http://localhost:8000/ingest-and-cache', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticker: tickerUpper })
        });
        const data = await resp.json();
        if (data.cache_id) {
          usedCacheId = data.cache_id;
          addLog(`SEC filings context loaded. Cache ID: ${usedCacheId}`, 'success');
        } else {
          addLog(`Backend did not return a cache_id. ${data.error || ''}`, 'error');
          setAppState(AppState.ERROR);
          return;
        }
      } catch (err) {
        addLog(`Backend SEC cache request failed: ${(err as Error).message}`, 'error');
        setAppState(AppState.ERROR);
        return;
      }

      // 3. Audio Analysis
      let audioRes = "No audio provided.";
      if (audioFile || transcriptText) {
        setAppState(AppState.ANALYZING_AUDIO);
        if (audioFile) {
          addLog(`Processing audio file: ${audioFile.name}...`, 'info');
        }
        if (transcriptText) {
          addLog(`Processing transcript file...`, 'info');
        }
        audioRes = await analyzeAudioForensics(audioFile, transcriptText);
        setResults(prev => ({ ...prev, audioAnalysis: audioRes }));
        addLog(`Audio Forensic Analysis complete.`, 'success');
      } else {
        addLog(`Skipping Audio Analysis (No file or transcript).`, 'warning');
      }

      // 4. Visual Analysis
      let visualRes = "No visual deck provided.";
      if (pdfFile) {
        setAppState(AppState.ANALYZING_VISUAL);
        addLog(`Processing investor deck: ${pdfFile.name}...`, 'info');
        visualRes = await analyzeVisualForensics(pdfFile);
        setResults(prev => ({ ...prev, visualAnalysis: visualRes }));
        addLog(`Visual Forensic Analysis complete.`, 'success');
      } else {
        addLog(`Skipping Visual Analysis (No file).`, 'warning');
      }

      // 5. Synthesis (The "Brain")
      setAppState(AppState.SYNTHESIZING);
      addLog(`Cross-referencing multimodal data with Cached Context...`, 'info');
      const memo = await generateInvestmentMemorandum(
        tickerUpper,
        '', // secData is not needed, context is in Gemini cache
        audioRes,
        visualRes,
        stock,
        usedCacheId
      );
      
      // Try to parse JSON data from the response
      let parsedMemo = memo;
      let extractedData = {};
      try {
        const parsed = JSON.parse(memo);
        if (parsed.markdown) {
          parsedMemo = parsed.markdown;
          extractedData = {
            summary: parsed.summary,
            risk_score: parsed.risk_score,
            red_flags: parsed.red_flags,
            sentiment: parsed.sentiment,
            verdict: parsed.verdict,
            sankey: parsed.sankey
          };
        }
      } catch (error) {
        // If parsing fails, use the response as-is
        console.log('Using response as markdown:', error);
      }
      
      setResults(prev => ({ 
        ...prev, 
        finalMemorandum: parsedMemo,
        ...extractedData
      }));
      addLog(`Investment Memorandum Generated successfully.`, 'success');
      setAppState(AppState.COMPLETE);
    } catch (error) {
      console.error(error);
      addLog(`Critical Failure: ${(error as Error).message}`, 'error');
      setAppState(AppState.ERROR);
    }
  };

  return (
    <>
      <Modal
        isOpen={showNoFileModal}
        onClose={() => setShowNoFileModal(false)}
        title="No File Attached"
      >
        <div className="space-y-2">
          <p>Please attach at least one file (audio, transcript, or investor deck) before running the analysis.</p>
          <button
            className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-500"
            onClick={() => setShowNoFileModal(false)}
          >
            OK
          </button>
        </div>
      </Modal>
      <div className="flex flex-col md:flex-row min-h-screen md:h-screen bg-background text-foreground font-sans md:overflow-hidden">
      
      {/* Sidebar / Control Panel */}
      {/* Mobile: Full width, auto height. Desktop: Fixed width, independent scroll */}
      <aside className="w-full md:w-80 bg-card border-r border-border p-6 flex flex-col gap-8 shrink-0 md:overflow-y-auto z-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3" style={{ color: 'var(--google-blue)' }}>
            <ShieldCheck size={32} />
            <h1 className="text-xl font-bold tracking-tight text-foreground">PROJECT SENTRY</h1>
          </div>
          <ThemeToggle />
        </div>

        {/* Tab Navigation */}
        <div className="flex bg-muted rounded-lg p-1">
          <button
            onClick={() => setActiveTab('analysis')}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'analysis' 
                ? 'bg-background text-foreground shadow-sm' 
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Upload size={16} />
            File Analysis
          </button>
          <button
            onClick={() => setActiveTab('live')}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'live' 
                ? 'bg-background text-foreground shadow-sm' 
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Radio size={16} />
            Live Mode
          </button>
        </div>

        {/* Ticker Input - shared between modes */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Target Ticker</label>
          <div className="relative">
            <Search className="absolute left-3 top-2.5" style={{ color: 'var(--google-blue)' }} size={16} />
            <input 
              type="text" 
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              className="w-full bg-input border border-border rounded-md py-2 pl-10 pr-3 text-foreground focus:outline-none focus:ring-2 focus:ring-ring font-mono"
              placeholder="e.g. TSLA"
            />
          </div>
          {/* No cache map UI needed, backend handles all caching */}
        </div>

        {/* File Analysis Inputs */}
        {activeTab === 'analysis' && (
        <div className="space-y-6">"

          <div className="space-y-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Earnings Audio (MP3/WAV)</label>
            <div className="relative group">
               <input 
                type="file" 
                accept="audio/*"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                className="hidden" 
                id="audio-upload"
              />
              <label 
                htmlFor="audio-upload"
                className={`flex items-center gap-3 px-4 py-3 rounded-md border border-dashed cursor-pointer transition-colors ${
                  audioFile 
                    ? 'border-[var(--google-green)] bg-[var(--google-green)]/10' 
                    : 'border-border hover:border-[var(--google-green)]/50 bg-card'
                }`}
              >
                <FileAudio 
                  size={20} 
                  className={audioFile ? '' : 'text-muted-foreground'} 
                  style={audioFile ? { color: 'var(--google-green)' } : {}}
                />
                <span className="text-sm truncate">{audioFile ? audioFile.name : 'Select Audio File'}</span>
              </label>
            </div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-4">Transcript (TXT)</label>
            <div className="relative group mt-1">
              <input
                type="file"
                accept=".txt"
                onChange={async (e) => {
                  const file = e.target.files?.[0] || null;
                  setTranscriptFile(file);
                  if (file) {
                    const text = await file.text();
                    setTranscriptText(text);
                  } else {
                    setTranscriptText("");
                  }
                }}
                className="hidden"
                id="transcript-upload"
              />
              <label
                htmlFor="transcript-upload"
                className={`flex items-center gap-3 px-4 py-3 rounded-md border border-dashed cursor-pointer transition-colors ${
                  transcriptFile 
                    ? 'border-[var(--google-yellow)] bg-[var(--google-yellow)]/10' 
                    : 'border-border hover:border-[var(--google-yellow)]/50 bg-card'
                }`}
              >
                <FileText 
                  size={20} 
                  className={transcriptFile ? '' : 'text-muted-foreground'}
                  style={transcriptFile ? { color: 'var(--google-yellow)' } : {}}
                />
                <span className="text-sm truncate">{transcriptFile ? transcriptFile.name : 'Select Transcript File'}</span>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Investor Deck (PDF)</label>
            <div className="relative group">
               <input 
                type="file" 
                accept=".pdf,image/*"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                className="hidden" 
                id="pdf-upload"
              />
              <label 
                htmlFor="pdf-upload"
                className={`flex items-center gap-3 px-4 py-3 rounded-md border border-dashed cursor-pointer transition-colors ${
                  pdfFile 
                    ? 'border-[var(--google-red)] bg-[var(--google-red)]/10' 
                    : 'border-border hover:border-[var(--google-red)]/50 bg-card'
                }`}
              >
                <FileText 
                  size={20} 
                  className={pdfFile ? '' : 'text-muted-foreground'}
                  style={pdfFile ? { color: 'var(--google-red)' } : {}}
                />
                <span className="text-sm truncate">{pdfFile ? pdfFile.name : 'Select PDF Deck'}</span>
              </label>
            </div>
          </div>
        </div>
        )}

        {/* Live Mode Instructions */}
        {activeTab === 'live' && (
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Radio size={20} className="text-blue-600 mt-0.5" />
              <div>
                <h3 className="font-semibold text-blue-900 mb-2">Live Mode Instructions</h3>
                <ul className="text-sm text-blue-800 space-y-1">
                  <li>• Click "Start Live Monitoring" to begin recording</li>
                  <li>• Audio is processed in 30-second chunks</li>
                  <li>• Real-time analysis appears as updates</li>
                  <li>• Red flags and stress levels are tracked</li>
                  <li>• Sentry alerts highlight major issues</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
        )}

        <button
          onClick={handleDeployAgent}
          disabled={appState !== AppState.IDLE && appState !== AppState.COMPLETE && appState !== AppState.ERROR}
          className={`mt-auto w-full py-4 rounded-lg font-bold text-sm tracking-wide shadow-lg transition-all
            ${(appState !== AppState.IDLE && appState !== AppState.COMPLETE && appState !== AppState.ERROR)
              ? 'bg-muted text-muted-foreground cursor-not-allowed' 
              : activeTab === 'live' 
                ? 'hidden' 
                : 'bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/20'
            }`}
        >
          {appState === AppState.IDLE || appState === AppState.COMPLETE || appState === AppState.ERROR ? (
            <span className="flex items-center justify-center gap-2"><Upload size={16} /> DEPLOY AGENT</span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full animate-ping" style={{ backgroundColor: 'var(--google-green)' }} /> PROCESSING...
            </span>
          )}
        </button>
      </aside>

      {/* Main Content Area */}
      {/* Mobile: Standard flow. Desktop: Independent scroll area */}
      <main className="flex-1 flex flex-col gap-6 p-6 md:overflow-y-auto md:h-full relative z-0">
        
        {/* Header Stats */}
        <header className="flex justify-between items-end border-b border-border pb-4 shrink-0">
          <div>
            <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
              {ticker} <span className="text-muted-foreground text-lg font-normal">/ 
                {activeTab === 'live' ? 'Live Monitor' : 'Analysis Dashboard'}</span>
            </h2>
            <div className="flex gap-4 mt-2 text-sm text-muted-foreground">
               <span className="flex items-center gap-1"><BrainCircuit size={14} /> Model: Gemini 3.0 Pro</span>
               <span className="flex items-center gap-1">
                 <Database size={14} /> 
                 Source: {activeTab === 'live' ? 'Live Audio Stream' : 'Gemini Context Cache'}
               </span>
               <span className="flex items-center gap-1"><Activity size={14} /> Status: {appState}</span>
            </div>
          </div>
          
          {stockData && (
            <div className="text-right">
              <div className="text-3xl font-mono font-bold text-foreground">${stockData.price.toFixed(2)}</div>
              <div className={`text-sm font-mono flex items-center justify-end gap-1`}
                   style={{
                     color: stockData.change >= 0 ? 'var(--google-green)' : 'var(--google-red)'
                   }}>
                {stockData.change >= 0 ? <TrendingUp size={14} /> : <TrendingUp size={14} className="rotate-180" />}
                {stockData.change > 0 ? '+' : ''}{stockData.change.toFixed(2)}%
              </div>
            </div>
          )}
        </header>

        {/* Analysis Mode Content */}
        {activeTab === 'analysis' && (
        <>
        {/* Top Section: Logs */}
        <section className="shrink-0">
          <Terminal logs={logs} />
        </section>

        {/* Middle Section: Forensic Cards */}
        {/* Fixed height to maintain grid structure, but increased to h-80 (20rem) for better visibility. Cards scroll internally. */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 h-80 shrink-0">
          <AnalysisCard 
            title="Audio Forensic Analysis" 
            icon={FileAudio} 
            content={results.audioAnalysis}
            loading={appState === AppState.ANALYZING_AUDIO}
            colorClass="google-green"
          />
          <AnalysisCard 
            title="Visual Anomalies (Decks)" 
            icon={AlertTriangle} 
            content={results.visualAnalysis}
            loading={appState === AppState.ANALYZING_VISUAL}
            colorClass="google-yellow"
          />
        </section>
        
        {/* Summary Dashboard */}
        <SummaryDashboard results={results} />
        
        {/* Sankey Diagram for Contradiction Flow */}
        {results.sankey && <SankeyDiagram sankey={results.sankey} />}

        {/* Bottom Section: Investment Memo */}
        {/* Allow this section to grow naturally. The main container (main) handles scrolling. */}
        <section className="flex-1 bg-card border border-border rounded-lg p-6 shadow-inner min-h-min">
           <div className="flex items-center gap-2 mb-4 border-b border-border pb-2"
                style={{ color: 'var(--google-blue)' }}>
              <CheckCircle2 size={20} />
              <h3 className="font-bold text-lg text-foreground">Final Investment Memorandum</h3>
           </div>
           
           {appState === AppState.SYNTHESIZING ? (
             <div className="space-y-4 animate-pulse">
               <div className="h-4 bg-muted rounded w-3/4"></div>
               <div className="h-4 bg-muted rounded w-1/2"></div>
               <div className="h-4 bg-muted rounded w-5/6"></div>
             </div>
           ) : results.finalMemorandum ? (
             <div className="prose prose-invert max-w-none">
               <MarkdownRenderer content={results.finalMemorandum} className="prose prose-invert max-w-none" />
             </div>
           ) : (
             <div className="text-muted-foreground text-center mt-10 italic">
               Waiting for agent to complete analysis cycle...
             </div>
           )}
        </section>
        </>
        )}

        {/* Live Mode Content */}
        {activeTab === 'live' && (
          <section className="flex-1">
            <LiveMode ticker={ticker} />
          </section>
        )}

      </main>
      </div>
    </>
  );
};

export default App;