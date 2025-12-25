import React, { useState, useEffect, useRef } from 'react';
import { Play, Square, Activity, Mic, MicOff, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { LiveAudioRecorder } from '../services/geminiService';
import { LiveState, LiveUpdate } from '../types';

interface LiveModeProps {
  ticker: string;
}

const LiveMode: React.FC<LiveModeProps> = ({ ticker }) => {
  const [liveState, setLiveState] = useState<LiveState>(LiveState.IDLE);
  const [liveUpdates, setLiveUpdates] = useState<LiveUpdate[]>([]);
  const [audioRecorder, setAudioRecorder] = useState<LiveAudioRecorder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState<number>(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (audioRecorder) {
        audioRecorder.stopRecording();
      }
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [audioRecorder]);

  const handleUpdate = (update: LiveUpdate) => {
    setLiveUpdates(prev => [update, ...prev.slice(0, 19)]); // Keep last 20 updates
  };

  const startLiveMode = async () => {
    try {
      setError(null);
      setLiveState(LiveState.RECORDING);
      setRecordingTime(0);
      
      const recorder = new LiveAudioRecorder(handleUpdate, 30000); // 30 second chunks
      setAudioRecorder(recorder);
      
      await recorder.startRecording();
      
      // Start timing
      intervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start recording');
      setLiveState(LiveState.ERROR);
    }
  };

  const stopLiveMode = () => {
    if (audioRecorder) {
      audioRecorder.stopRecording();
      setAudioRecorder(null);
    }
    
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    
    setLiveState(LiveState.IDLE);
    setRecordingTime(0);
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getRiskColor = (stress: string): string => {
    if (stress.toLowerCase().includes('high')) return 'text-red-500';
    if (stress.toLowerCase().includes('medium')) return 'text-yellow-500';
    return 'text-green-500';
  };

  const getRiskIcon = (stress: string) => {
    if (stress.toLowerCase().includes('high')) return <AlertTriangle size={16} className="text-red-500" />;
    if (stress.toLowerCase().includes('medium')) return <Activity size={16} className="text-yellow-500" />;
    return <CheckCircle2 size={16} className="text-green-500" />;
  };

  return (
    <div className="space-y-6">
      {/* Live Mode Header */}
      <div className="bg-card border border-border rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Activity size={24} className="text-blue-500" />
            <h2 className="text-xl font-bold">Live Earnings Call Monitor</h2>
            <span className="text-sm text-muted-foreground">Target: {ticker}</span>
          </div>
          
          {liveState === LiveState.RECORDING && (
            <div className="flex items-center gap-2 text-red-500">
              <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
              <span className="font-mono text-sm">{formatTime(recordingTime)}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="flex gap-3">
          {liveState === LiveState.IDLE ? (
            <button
              onClick={startLiveMode}
              className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-500 transition-colors"
            >
              <Mic size={18} />
              Start Live Monitoring
            </button>
          ) : (
            <button
              onClick={stopLiveMode}
              className="flex items-center gap-2 bg-red-600 text-white px-6 py-3 rounded-lg hover:bg-red-500 transition-colors"
            >
              <Square size={18} />
              Stop Recording
            </button>
          )}
          
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            {liveState === LiveState.RECORDING ? (
              <>
                <Mic size={16} />
                <span>Recording in 30s chunks</span>
              </>
            ) : (
              <>
                <MicOff size={16} />
                <span>Ready to monitor</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Live Updates */}
      {liveUpdates.length > 0 && (
        <div className="bg-card border border-border rounded-lg">
          <div className="p-4 border-b border-border">
            <h3 className="font-semibold flex items-center gap-2">
              <Activity size={20} className="text-blue-500" />
              Live Analysis Stream
            </h3>
          </div>
          
          <div className="max-h-96 overflow-y-auto">
            {liveUpdates.map((update, index) => (
              <div 
                key={index}
                className={`p-4 border-b border-border last:border-b-0 ${
                  update.sentry_alert ? 'bg-red-50 border-l-4 border-l-red-500' : ''
                }`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {getRiskIcon(update.executive_stress)}
                    <span className="text-xs text-muted-foreground">
                      {new Date(update.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  
                  {update.sentry_alert && (
                    <div className="flex items-center gap-1 bg-red-100 text-red-800 px-2 py-1 rounded text-xs">
                      <AlertTriangle size={12} />
                      SENTRY ALERT
                    </div>
                  )}
                </div>
                
                <div className="space-y-2">
                  <p className="text-sm font-medium">{update.transcript_summary}</p>
                  
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Stress Level:</span>
                    <span className={getRiskColor(update.executive_stress)}>
                      {update.executive_stress}
                    </span>
                  </div>
                  
                  {update.new_red_flags && update.new_red_flags.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-red-600 uppercase">Red Flags:</span>
                      <ul className="text-sm space-y-1">
                        {update.new_red_flags.map((flag, flagIndex) => (
                          <li key={flagIndex} className="flex items-start gap-2">
                            <AlertTriangle size={12} className="text-red-500 mt-0.5 shrink-0" />
                            <span>{flag}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      
      {liveState === LiveState.RECORDING && liveUpdates.length === 0 && (
        <div className="bg-card border border-border rounded-lg p-8 text-center">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="w-3 h-3 bg-blue-500 rounded-full animate-pulse"></div>
            <span className="text-muted-foreground">Listening for audio segments...</span>
          </div>
          <p className="text-sm text-muted-foreground">
            Analysis will appear here as 30-second audio chunks are processed
          </p>
        </div>
      )}
    </div>
  );
};

export default LiveMode;