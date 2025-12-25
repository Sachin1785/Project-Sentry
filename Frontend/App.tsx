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
  Database
} from 'lucide-react';
import MarkdownRenderer from './components/MarkdownRenderer';

import { AppState, LogEntry, AnalysisResult, StockData } from './types';
import { getMockStockData } from './services/mockIngestion';
import { fetchRealSECData } from './services/secService';
import { analyzeAudioForensics, analyzeVisualForensics, generateInvestmentMemorandum } from './services/geminiService';
import Modal from './components/Modal';
import Terminal from './components/Terminal';
import AnalysisCard from './components/AnalysisCard';



const App: React.FC = () => {
  // State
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
      setResults(prev => ({ ...prev, finalMemorandum: memo }));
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
      <div className="flex flex-col md:flex-row min-h-screen md:h-screen bg-slate-950 text-slate-200 font-sans md:overflow-hidden">
      
      {/* Sidebar / Control Panel */}
      {/* Mobile: Full width, auto height. Desktop: Fixed width, independent scroll */}
      <aside className="w-full md:w-80 bg-slate-900 border-r border-slate-800 p-6 flex flex-col gap-8 shrink-0 md:overflow-y-auto z-10">
        <div className="flex items-center gap-3 text-emerald-500">
          <ShieldCheck size={32} />
          <h1 className="text-xl font-bold tracking-tight text-white">PROJECT SENTRY</h1>
        </div>

        {/* Inputs */}
        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Target Ticker</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-slate-500" size={16} />
              <input 
                type="text" 
                value={ticker}
                onChange={(e) => setTicker(e.target.value.toUpperCase())}
                className="w-full bg-slate-950 border border-slate-700 rounded-md py-2 pl-10 pr-3 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 font-mono"
                placeholder="e.g. TSLA"
              />
            </div>
            {/* No cache map UI needed, backend handles all caching */}
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Earnings Audio (MP3/WAV)</label>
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
                className={`flex items-center gap-3 px-4 py-3 rounded-md border border-dashed cursor-pointer transition-colors ${audioFile ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-700 hover:border-slate-500 bg-slate-950'}`}
              >
                <FileAudio size={20} className={audioFile ? 'text-emerald-400' : 'text-slate-500'} />
                <span className="text-sm truncate">{audioFile ? audioFile.name : 'Select Audio File'}</span>
              </label>
            </div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-4">Transcript (TXT)</label>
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
                className={`flex items-center gap-3 px-4 py-3 rounded-md border border-dashed cursor-pointer transition-colors ${transcriptFile ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-700 hover:border-slate-500 bg-slate-950'}`}
              >
                <FileText size={20} className={transcriptFile ? 'text-emerald-400' : 'text-slate-500'} />
                <span className="text-sm truncate">{transcriptFile ? transcriptFile.name : 'Select Transcript File'}</span>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Investor Deck (PDF)</label>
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
                className={`flex items-center gap-3 px-4 py-3 rounded-md border border-dashed cursor-pointer transition-colors ${pdfFile ? 'border-indigo-500 bg-indigo-500/10' : 'border-slate-700 hover:border-slate-500 bg-slate-950'}`}
              >
                <FileText size={20} className={pdfFile ? 'text-indigo-400' : 'text-slate-500'} />
                <span className="text-sm truncate">{pdfFile ? pdfFile.name : 'Select PDF Deck'}</span>
              </label>
            </div>
          </div>
        </div>

        <button
          onClick={handleDeployAgent}
          disabled={appState !== AppState.IDLE && appState !== AppState.COMPLETE && appState !== AppState.ERROR}
          className={`mt-auto w-full py-4 rounded-lg font-bold text-sm tracking-wide shadow-lg transition-all
            ${(appState !== AppState.IDLE && appState !== AppState.COMPLETE && appState !== AppState.ERROR)
              ? 'bg-slate-800 text-slate-500 cursor-not-allowed' 
              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/20'
            }`}
        >
          {appState === AppState.IDLE || appState === AppState.COMPLETE || appState === AppState.ERROR ? (
            <span className="flex items-center justify-center gap-2"><Upload size={16} /> DEPLOY AGENT</span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-200 animate-ping" /> PROCESSING...
            </span>
          )}
        </button>
      </aside>

      {/* Main Content Area */}
      {/* Mobile: Standard flow. Desktop: Independent scroll area */}
      <main className="flex-1 flex flex-col gap-6 p-6 md:overflow-y-auto md:h-full relative z-0">
        
        {/* Header Stats */}
        <header className="flex justify-between items-end border-b border-slate-800 pb-4 shrink-0">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              {ticker} <span className="text-slate-500 text-lg font-normal">/ Analysis Dashboard</span>
            </h2>
            <div className="flex gap-4 mt-2 text-sm text-slate-400">
               <span className="flex items-center gap-1"><BrainCircuit size={14} /> Model: Gemini 3.0 Pro</span>
               <span className="flex items-center gap-1">
                 <Database size={14} /> 
                 Source: Gemini Context Cache
               </span>
               <span className="flex items-center gap-1"><Activity size={14} /> Status: {appState}</span>
            </div>
          </div>
          
          {stockData && (
            <div className="text-right">
              <div className="text-3xl font-mono font-bold text-white">${stockData.price.toFixed(2)}</div>
              <div className={`text-sm font-mono flex items-center justify-end gap-1 ${stockData.change >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {stockData.change >= 0 ? <TrendingUp size={14} /> : <TrendingUp size={14} className="rotate-180" />}
                {stockData.change > 0 ? '+' : ''}{stockData.change.toFixed(2)}%
              </div>
            </div>
          )}
        </header>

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
            colorClass="text-emerald-400"
          />
          <AnalysisCard 
            title="Visual Anomalies (Decks)" 
            icon={AlertTriangle} 
            content={results.visualAnalysis}
            loading={appState === AppState.ANALYZING_VISUAL}
            colorClass="text-amber-400"
          />
        </section>

        {/* Bottom Section: Investment Memo */}
        {/* Allow this section to grow naturally. The main container (main) handles scrolling. */}
        <section className="flex-1 bg-slate-900 border border-slate-800 rounded-lg p-6 shadow-inner min-h-min">
           <div className="flex items-center gap-2 mb-4 text-indigo-400 border-b border-slate-800 pb-2">
              <CheckCircle2 size={20} />
              <h3 className="font-bold text-lg text-slate-200">Final Investment Memorandum</h3>
           </div>
           
           {appState === AppState.SYNTHESIZING ? (
             <div className="space-y-4 animate-pulse">
               <div className="h-4 bg-slate-800 rounded w-3/4"></div>
               <div className="h-4 bg-slate-800 rounded w-1/2"></div>
               <div className="h-4 bg-slate-800 rounded w-5/6"></div>
             </div>
           ) : results.finalMemorandum ? (
             <div className="prose prose-invert prose-emerald max-w-none">
               <MarkdownRenderer content={results.finalMemorandum} className="prose prose-invert prose-emerald max-w-none" />
             </div>
           ) : (
             <div className="text-slate-600 text-center mt-10 italic">
               Waiting for agent to complete analysis cycle...
             </div>
           )}
        </section>

      </main>
      </div>
    </>
  );
};

export default App;