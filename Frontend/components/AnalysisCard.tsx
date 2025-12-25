import React from 'react';
import MarkdownRenderer from './MarkdownRenderer';
import { LucideIcon } from 'lucide-react';

interface AnalysisCardProps {
  title: string;
  icon: LucideIcon;
  content?: string;
  loading?: boolean;
  colorClass: string;
}

const AnalysisCard: React.FC<AnalysisCardProps> = ({ title, icon: Icon, content, loading, colorClass }) => {
  return (
    <div className="bg-card border border-border rounded-lg p-5 flex flex-col h-full min-h-50">
      <div className="flex items-center gap-2 mb-3 shrink-0">
        <div className={`p-2 rounded-md bg-muted`} style={{ color: `var(--${colorClass})` }}>
          <Icon size={18} />
        </div>
        <h3 className="font-semibold text-foreground">{title}</h3>
      </div>
      <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
        {loading ? (
          <div className="h-full flex flex-col justify-center items-center gap-3 text-muted-foreground animate-pulse">
            <div className="w-8 h-8 border-2 border-current border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-mono">PROCESSING...</span>
          </div>
        ) : content ? (
            <MarkdownRenderer content={content} className="prose prose-invert prose-sm max-w-none text-foreground" />
        ) : (
          <div className="h-full flex items-center justify-center text-muted-foreground text-sm italic">
            Awaiting input data...
          </div>
        )}
      </div>
    </div>
  );
};

export default AnalysisCard;