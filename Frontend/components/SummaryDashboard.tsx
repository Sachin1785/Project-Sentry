import React from 'react';
import { AnalysisResult } from '../types';
import { AlertTriangle } from 'lucide-react';

interface SummaryDashboardProps {
  results: AnalysisResult;
}

const SummaryDashboard: React.FC<SummaryDashboardProps> = ({ results }) => {
  if (!results.summary) return null;

  return (
    <div className="bg-card border border-border rounded-lg p-6 mb-6">
      <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
        <AlertTriangle size={20} className="text-blue-500" />
        Executive Summary
      </h2>
      
      {/* Summary Text */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-blue-900">{results.summary}</p>
      </div>
    </div>
  );
};

export default SummaryDashboard;