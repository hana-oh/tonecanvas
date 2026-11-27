
import React, { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '../../store';
import { steerDialogue } from '../../services/geminiService';
import { GlassBox } from './GlassBox';
import { SteeringConfig } from '../../types';
import { Sliders, Sparkles, AlertTriangle, User, CheckCircle2, GripVertical, MessageSquareQuote, Pencil, Check, X } from 'lucide-react';

const Slider = ({ label, value, onChange, minLabel, maxLabel }: any) => (
  <div className="space-y-1">
    <div className="flex justify-between text-xs text-slate-500">
        <span>{minLabel}</span>
        <span className="text-slate-800 font-medium">{label}</span>
        <span>{maxLabel}</span>
    </div>
    <input 
        type="range" 
        min="0" max="100" 
        value={value} 
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
    />
  </div>
);

export const DialogueInspector: React.FC = () => {
  const { 
    novel, 
    activeCharacterId,
    activeSceneIndex,
    selectedDialogueIds,
    toggleDialogueSelection,
    updateDialogueBatch, 
    analysisPhase, 
    setAnalysisPhase 
  } = useStore();

  const [config, setConfig] = useState<SteeringConfig>({
    politeness: 50,
    directness: 50,
    calmness: 50,
    customPrompt: ''
  });

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [isDragging, setIsDragging] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);

  // Start editing a dialogue
  const handleStartEdit = useCallback((id: string, text: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setEditingId(id);
    setEditText(text);
    setTimeout(() => editInputRef.current?.focus(), 0);
  }, []);

  // Save edited dialogue
  const handleSaveEdit = useCallback(() => {
    if (editingId && editText.trim()) {
      updateDialogueBatch([{ id: editingId, text: editText.trim() }]);
    }
    setEditingId(null);
    setEditText('');
  }, [editingId, editText, updateDialogueBatch]);

  // Cancel editing
  const handleCancelEdit = useCallback(() => {
    setEditingId(null);
    setEditText('');
  }, []);

  const activeCharacter = novel.characters.find(c => c.id === activeCharacterId);
  const characterDialogues = activeCharacter 
    ? novel.scenes[activeSceneIndex].blocks.filter(b => b.type === 'dialogue' && b.speakerId === activeCharacterId)
    : [];

  const handleBatchSteer = async () => {
    if (!activeCharacter || selectedDialogueIds.length === 0) return;
    
    setAnalysisPhase('analyzing');
    setTimeout(() => setAnalysisPhase('remembering'), 800);
    setTimeout(() => setAnalysisPhase('drafting'), 1800);
    
    const newDrafts: Record<string, string> = {};
    const targets = characterDialogues.filter(d => selectedDialogueIds.includes(d.id));
    
    for (const d of targets) {
        // Adapt ContentBlock to Dialogue interface for service call (temporary)
        // Ideally rewrite service signature, but casting works since they match shape
        const res = await steerDialogue(d as any, activeCharacter, config, "Context...");
        newDrafts[d.id] = res;
    }

    setTimeout(() => {
        setDrafts(newDrafts);
        setAnalysisPhase('diff');
    }, 2500);
  };

  const handleApplyBatch = () => {
    const updates = Object.entries(drafts).map(([id, text]) => ({ id, text }));
    updateDialogueBatch(updates);
    setDrafts({});
    setAnalysisPhase('idle');
  };

  const handleMouseDown = (id: string) => {
      setIsDragging(true);
      toggleDialogueSelection(id, false);
  };

  const handleMouseEnter = (id: string) => {
      if (isDragging) {
          toggleDialogueSelection(id, true);
      }
  };

  const handleMouseUp = () => {
      setIsDragging(false);
  };

  if (!activeCharacter) {
    return (
        <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-3 p-8 text-center bg-slate-50">
            <User size={40} className="opacity-20" />
            <p className="text-sm">Select a character on the timeline or editor to view their dialogue stream.</p>
        </div>
    );
  }

  return (
    <div 
        className="h-full flex flex-col relative bg-slate-50"
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
    >
        <GlassBox phase={analysisPhase} />
        
        <div className="p-4 border-b border-slate-200 bg-white shadow-sm z-10 flex justify-between items-center">
             <div className="flex items-center gap-3">
                <div 
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-md"
                    style={{ backgroundColor: activeCharacter.color }}
                >
                    {activeCharacter.name[0]}
                </div>
                <div>
                    <h3 className="font-serif-kr font-bold text-slate-900">{activeCharacter.name}</h3>
                    <p className="text-xs text-slate-500">{characterDialogues.length} Dialogues</p>
                </div>
            </div>
            <div className="text-xs text-slate-400 font-mono">
                {selectedDialogueIds.length} Selected
            </div>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto p-4 space-y-3 select-none" ref={containerRef}>
                {characterDialogues.map((dlg, idx) => {
                    const isSelected = selectedDialogueIds.includes(dlg.id);
                    const hasDraft = !!drafts[dlg.id];
                    const isEditing = editingId === dlg.id;
                    const analysis = dlg.attributes.analysis || { tone: 'Neutral', relation: 'Neutral' };
                    const consistencyScore = dlg.attributes.consistencyScore || 100;

                    return (
                        <div
                            key={dlg.id}
                            onMouseDown={() => !isEditing && handleMouseDown(dlg.id)}
                            onMouseEnter={() => !isEditing && handleMouseEnter(dlg.id)}
                            className={`
                                relative p-4 rounded-xl border transition-all duration-200
                                group hover:shadow-md
                                ${isEditing ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400' : isSelected ? 'bg-blue-50 border-blue-400 shadow-sm ring-1 ring-blue-400' : 'bg-white border-slate-200'}
                                ${isEditing ? '' : 'cursor-pointer'}
                            `}
                        >
                            <div className="absolute left-3 top-4 text-slate-300 group-hover:text-slate-400">
                                <GripVertical size={14} />
                            </div>

                            <div className="pl-6">
                                <div className="flex flex-wrap gap-2 mb-2">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider ${analysis.tone.includes('Aggressive') ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                                        {analysis.tone}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-purple-50 text-purple-700">
                                        {analysis.relation}
                                    </span>
                                    {consistencyScore < 80 && (
                                        <span className="flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 px-1.5 rounded border border-amber-100">
                                            <AlertTriangle size={10} /> Inconsistent
                                        </span>
                                    )}
                                </div>

                                <div className="font-serif-kr text-slate-800 leading-relaxed text-sm">
                                    {isEditing ? (
                                        <div className="space-y-2">
                                            <textarea
                                                ref={editInputRef}
                                                value={editText}
                                                onChange={(e) => setEditText(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && !e.shiftKey) {
                                                        e.preventDefault();
                                                        handleSaveEdit();
                                                    }
                                                    if (e.key === 'Escape') {
                                                        handleCancelEdit();
                                                    }
                                                }}
                                                className="w-full p-2 border border-amber-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                                                rows={3}
                                                placeholder="Edit the line..."
                                            />
                                            <div className="flex gap-2 justify-end">
                                                <button
                                                    onClick={handleCancelEdit}
                                                    className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded flex items-center gap-1"
                                                >
                                                    <X size={12} /> Cancel
                                                </button>
                                                <button
                                                    onClick={handleSaveEdit}
                                                    className="px-2 py-1 text-xs text-white bg-amber-500 hover:bg-amber-600 rounded flex items-center gap-1"
                                                >
                                                    <Check size={12} /> Save
                                                </button>
                                            </div>
                                        </div>
                                    ) : hasDraft ? (
                                        <div className="space-y-2">
                                            <div className="opacity-40 line-through text-xs">{dlg.text}</div>
                                            <div className="text-blue-700 font-medium flex gap-2 items-start">
                                                <Sparkles size={14} className="mt-1 shrink-0" />
                                                {drafts[dlg.id]}
                                            </div>
                                        </div>
                                    ) : (
                                        dlg.text
                                    )}
                                </div>
                            </div>

                            {/* Edit button - visible on hover */}
                            {!isEditing && !hasDraft && (
                                <button
                                    onClick={(e) => handleStartEdit(dlg.id, dlg.text, e)}
                                    className={`absolute top-3 right-10 transition-opacity p-1 rounded hover:bg-slate-100 ${isSelected ? 'opacity-70' : 'opacity-0 group-hover:opacity-50'}`}
                                    title="Edit manually"
                                >
                                    <Pencil size={14} className="text-slate-500" />
                                </button>
                            )}

                            <div className={`absolute top-3 right-3 transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-30'}`}>
                                <CheckCircle2 size={18} className={isSelected ? 'text-blue-600 fill-blue-100' : 'text-slate-400'} />
                            </div>
                        </div>
                    );
                })}
            </div>
            
            <AnimatePresence>
                <motion.div 
                    initial={{ y: 100 }}
                    animate={{ y: 0 }}
                    className="bg-white border-t border-slate-200 p-5 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] z-20"
                >
                    <div className="flex justify-between items-center mb-4">
                        <div className="flex items-center gap-2 text-sm text-slate-800 font-bold">
                            <Sliders size={16} /> 
                            {selectedDialogueIds.length > 0 
                                ? `Steering ${selectedDialogueIds.length} Lines` 
                                : "Select dialogues to steer"}
                        </div>
                        {analysisPhase === 'diff' && (
                            <div className="flex gap-2">
                                <button onClick={() => {setDrafts({}); setAnalysisPhase('idle');}} className="text-xs px-3 py-1.5 rounded-full hover:bg-slate-100 text-slate-600">Discard</button>
                                <button onClick={handleApplyBatch} className="text-xs px-3 py-1.5 rounded-full bg-blue-600 text-white font-medium hover:bg-blue-700 shadow-sm">Apply All Changes</button>
                            </div>
                        )}
                    </div>

                    <div className={`transition-opacity duration-300 ${selectedDialogueIds.length === 0 ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                        <div className="grid grid-cols-3 gap-6 mb-5">
                            <Slider 
                                label="Tone" 
                                minLabel="Rude" maxLabel="Polite" 
                                value={config.politeness} 
                                onChange={(v: number) => setConfig({...config, politeness: v})} 
                            />
                            <Slider 
                                label="Subtext" 
                                minLabel="Hidden" maxLabel="Direct" 
                                value={config.directness} 
                                onChange={(v: number) => setConfig({...config, directness: v})} 
                            />
                            <Slider 
                                label="Emotion" 
                                minLabel="High" maxLabel="Calm" 
                                value={config.calmness} 
                                onChange={(v: number) => setConfig({...config, calmness: v})} 
                            />
                        </div>
                        
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <MessageSquareQuote className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                <input 
                                    type="text" 
                                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all placeholder:text-slate-400"
                                    placeholder='Prompt: e.g. "Make them sound more aristrocratic" or "Add hesitation"'
                                    value={config.customPrompt}
                                    onChange={(e) => setConfig({...config, customPrompt: e.target.value})}
                                />
                            </div>
                            <button 
                                onClick={handleBatchSteer}
                                className="bg-gradient-to-br from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-5 rounded-lg font-medium text-sm flex items-center gap-2 shadow-sm transition-all active:scale-95"
                            >
                                <Sparkles size={16} /> 
                                {analysisPhase === 'diff' ? 'Regenerate' : 'Generate'}
                            </button>
                        </div>
                    </div>
                </motion.div>
            </AnimatePresence>
        </div>
    </div>
  );
};
