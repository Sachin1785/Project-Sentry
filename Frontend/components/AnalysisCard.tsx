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
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 flex flex-col h-full min-h-[200px]">
      <div className="flex items-center gap-2 mb-3 shrink-0">
        <div className={`p-2 rounded-md bg-slate-950 ${colorClass}`}>
          <Icon size={18} />
        </div>
        <h3 className="font-semibold text-slate-200">{title}</h3>
      </div>
      <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
        {loading ? (
          <div className="h-full flex flex-col justify-center items-center gap-3 text-slate-500 animate-pulse">
            <div className="w-8 h-8 border-2 border-current border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-mono">PROCESSING...</span>
          </div>
        ) : content ? (
            <MarkdownRenderer content={content} className="prose prose-invert prose-sm max-w-none text-slate-300" />
        ) : (
          <div className="h-full flex items-center justify-center text-slate-600 text-sm italic">
            Awaiting input data...
          </div>
        )}
      </div>
    </div>
  );
};

export default AnalysisCard;