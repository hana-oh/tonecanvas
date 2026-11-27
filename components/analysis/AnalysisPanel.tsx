import React, { useState } from 'react';
import { TimelineChart } from './TimelineChart';
import { RelationshipGraph } from './RelationshipGraph';
import { DialogueInspector } from '../steering/DialogueInspector';

export const AnalysisPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'inspector'>('overview');

  return (
    <div className="h-full flex flex-col bg-slate-50 border-l border-slate-200">
      {/* Top Half: Visualization */}
      <div className="h-[45%] flex flex-col border-b border-slate-200 bg-white">
          <div className="flex border-b border-slate-200">
              <button 
                onClick={() => setActiveTab('overview')} 
                className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${activeTab === 'overview' ? 'text-blue-600 border-b-2 border-blue-600 bg-slate-50' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}`}
              >
                Timeline & Flow
              </button>
               <button 
                onClick={() => setActiveTab('inspector')} 
                className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${activeTab === 'inspector' ? 'text-blue-600 border-b-2 border-blue-600 bg-slate-50' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}`}
              >
                Relations Graph
              </button>
          </div>
          <div className="flex-1 overflow-hidden bg-slate-50/50">
             {activeTab === 'overview' ? <TimelineChart /> : <RelationshipGraph />}
          </div>
      </div>

      {/* Bottom Half: Inspector */}
      <div className="flex-1 overflow-hidden bg-white">
        <DialogueInspector />
      </div>
    </div>
  );
};
