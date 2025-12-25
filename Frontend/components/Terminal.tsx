import React, { useEffect, useRef } from 'react';
import { LogEntry } from '../types';
import { Terminal as TerminalIcon } from 'lucide-react';

interface TerminalProps {
  logs: LogEntry[];
}

const Terminal: React.FC<TerminalProps> = ({ logs }) => {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden shadow-xl flex flex-col h-64">
      <div className="bg-muted px-4 py-2 border-b border-border flex items-center gap-2">
        <TerminalIcon size={16} style={{ color: 'var(--google-green)' }} />
        <span className="text-xs font-mono text-muted-foreground">SENTRY_AGENT_LOGS</span>
      </div>
      <div className="flex-1 p-4 overflow-y-auto font-mono text-sm space-y-1">
        {logs.length === 0 && <span className="text-muted-foreground italic">Waiting for deployment...</span>}
        {logs.map((log) => (
          <div key={log.id} className="flex gap-3">
            <span className="text-muted-foreground shrink-0">[{log.timestamp}]</span>
            <span className={`${
              log.type === 'error' ? '' : ''
            }`}
                  style={{
                    color: log.type === 'error' ? 'var(--google-red)' :
                           log.type === 'success' ? 'var(--google-green)' :
                           log.type === 'warning' ? 'var(--google-yellow)' :
                           'var(--foreground)'
                  }}>
              {log.type === 'info' && '> '}
              {log.message}
            </span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
};

export default Terminal;
