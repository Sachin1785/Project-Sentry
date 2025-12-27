import React from 'react';
import { AnalysisResult } from '../types';
import { ArrowRight } from 'lucide-react';

interface SankeyDiagramProps {
  sankey?: AnalysisResult['sankey'];
}

const SankeyDiagram: React.FC<SankeyDiagramProps> = ({ sankey }) => {
  if (!sankey || !sankey.nodes || !sankey.links) return null;

  return (
    <div className="bg-card border border-border rounded-lg p-4 mb-4">
      <h3 className="font-bold mb-4 text-lg">Contradiction Flow</h3>
      
      {/* Visual flow representation */}
      <div className="space-y-4">
        {sankey.links.map((link, idx) => {
          const sourceNode = sankey.nodes[link.source];
          const targetNode = sankey.nodes[link.target];
          
          return (
            <div key={idx} className="flex items-center space-x-4 p-3 bg-gray-50 rounded-lg">
              <div className="flex-1 p-3 bg-blue-100 rounded text-center text-sm font-medium text-blue-800">
                {sourceNode?.name}
              </div>
              
              <ArrowRight className="text-gray-400 shrink-0" size={20} />
              
              <div className="flex-1 p-3 bg-red-100 rounded text-center text-sm font-medium text-red-800">
                {targetNode?.name}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SankeyDiagram;
