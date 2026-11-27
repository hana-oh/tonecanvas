import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AnalysisPhase } from '../../types';
import { BrainCircuit, Check, Database, PenTool, GitCompare } from 'lucide-react';

interface GlassBoxProps {
  phase: AnalysisPhase;
}

export const GlassBox: React.FC<GlassBoxProps> = ({ phase }) => {
  if (phase === 'idle') return null;

  const steps = [
    { id: 'analyzing', icon: BrainCircuit, label: 'Deconstructing Semantics', color: 'text-blue-400' },
    { id: 'remembering', icon: Database, label: 'Retrieving Persona Context', color: 'text-purple-400' },
    { id: 'drafting', icon: PenTool, label: 'Generating Variations', color: 'text-yellow-400' },
    { id: 'diff', icon: GitCompare, label: 'Review Changes', color: 'text-green-400' },
  ];

  const currentIndex = steps.findIndex(s => s.id === phase);
  
  return (
    <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center z-50">
      <div className="w-80">
        <div className="space-y-4">
            {steps.map((step, idx) => {
                const Icon = step.icon;
                const isActive = idx === currentIndex;
                const isCompleted = idx < currentIndex;
                const isPending = idx > currentIndex;

                return (
                    <motion.div 
                        key={step.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: isPending ? 0.3 : 1, x: 0 }}
                        className={`flex items-center gap-4 ${isActive ? 'scale-105' : ''} transition-transform`}
                    >
                        <div className={`
                            w-8 h-8 rounded-full flex items-center justify-center border
                            ${isActive ? `${step.color} border-current shadow-[0_0_15px_rgba(0,0,0,0.3)]` : ''}
                            ${isCompleted ? 'bg-slate-800 border-slate-700 text-slate-400' : ''}
                            ${isPending ? 'border-slate-800 text-slate-700' : ''}
                        `}>
                            {isCompleted ? <Check size={14} /> : <Icon size={14} className={isActive ? 'animate-pulse' : ''} />}
                        </div>
                        <span className={`text-sm font-medium ${isActive ? 'text-slate-100' : 'text-slate-500'}`}>
                            {step.label}
                        </span>
                        {isActive && (
                             <div className="ml-auto flex gap-1">
                                <span className="w-1 h-1 bg-current rounded-full animate-bounce" style={{animationDelay: '0s'}}></span>
                                <span className="w-1 h-1 bg-current rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></span>
                                <span className="w-1 h-1 bg-current rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></span>
                             </div>
                        )}
                    </motion.div>
                )
            })}
        </div>
      </div>
    </div>
  );
};
