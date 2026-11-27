
import React, { useMemo } from 'react';
import { useStore } from '../../store';
import { Book, Tag, MessageCircle, HeartHandshake, User, Edit3, X, Zap, Activity } from 'lucide-react';
import { Character, Relationship } from '../../types';

const ContextSection = ({ title, icon: Icon, children }: any) => (
    <div className="mb-4 last:mb-0">
        <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Icon size={12} /> {title}
        </h5>
        {children}
    </div>
);

const CharacterCard = ({ character, isSpeaker }: { character: Character, isSpeaker: boolean }) => (
    <div className={`p-3 rounded-xl border ${isSpeaker ? 'bg-white border-blue-200 shadow-sm' : 'bg-slate-50 border-slate-200'}`}>
        <div className="flex items-center gap-3">
             <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm shrink-0" 
                  style={{ backgroundColor: character.color }}>
                {character.name[0]}
             </div>
             <div className="min-w-0">
                 <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-slate-800 truncate">{character.name}</h4>
                    {isSpeaker && <span className="text-[9px] bg-blue-100 text-blue-600 px-1.5 rounded-full font-bold">Speaker</span>}
                 </div>
                 <div className="flex gap-1 mt-1 flex-wrap">
                     {character.traits.slice(0, 2).map(t => (
                         <span key={t} className="text-[9px] px-1.5 py-0.5 bg-white border border-slate-200 text-slate-500 rounded">{t}</span>
                     ))}
                 </div>
             </div>
        </div>
    </div>
);

export const ContextPopup: React.FC<{ selectedId: string, onClose: () => void }> = ({ selectedId, onClose }) => {
    const { novel, activeSceneIndex, glossary } = useStore();
    
    const scene = novel.scenes[activeSceneIndex];
    const block = scene?.blocks.find(b => b.id === selectedId);

    // 1. Identify Characters
    const speaker = useMemo(() => 
        novel.characters.find(c => c.id === block?.speakerId),
    [novel.characters, block]);

    const listener = useMemo(() => {
        if (!block || !scene) return null;
        const idx = scene.blocks.findIndex(b => b.id === block.id);
        // Look ahead for next speaker
        for (let i = idx + 1; i < scene.blocks.length; i++) {
             const b = scene.blocks[i];
             if (b.type === 'dialogue' && b.speakerId && b.speakerId !== block.speakerId) {
                return novel.characters.find(c => c.id === b.speakerId);
            }
        }
        return null;
    }, [block, scene, novel.characters]);

    // 2. Identify Relationship
    const relationship = useMemo(() => {
        if (!speaker || !listener) return undefined;
        return novel.relationships?.find(r => 
            (r.source === speaker.id && r.target === listener.id) || 
            (r.source === listener.id && r.target === speaker.id)
        );
    }, [novel.relationships, speaker, listener]);

    // 3. Glossary Terms relevant to this scene or global
    const activeTerms = glossary.filter(g => g.scope === 'global' || g.sceneIndex === activeSceneIndex).slice(0, 3);

    if (!block || !speaker) return null;

    return (
        <div className="w-80 bg-white/95 backdrop-blur-md border border-slate-200/60 shadow-2xl rounded-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                    <Zap size={12} className="text-yellow-500" /> Context Aware
                </span>
                <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
                    <X size={14} />
                </button>
            </div>

            <div className="p-4 overflow-y-auto max-h-[60vh] custom-scrollbar space-y-5">
                
                {/* Tone Analysis */}
                <ContextSection title="Current Tone" icon={Activity}>
                    <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                        <div className="flex justify-between items-center mb-2">
                             <span className="text-xs font-bold text-slate-700">{block.attributes.analysis?.tone || 'Neutral'}</span>
                             <div className="h-2 w-2 rounded-full" style={{ backgroundColor: block.attributes.analysis?.primaryColor || '#cbd5e1' }} />
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                             <div className="h-full bg-blue-500" style={{ width: `${(block.attributes.intensity || 5) * 10}%` }} />
                        </div>
                        <div className="mt-1 flex justify-between text-[9px] text-slate-400">
                            <span>Intensity</span>
                            <span>{(block.attributes.intensity || 5)}/10</span>
                        </div>
                    </div>
                </ContextSection>

                {/* Characters */}
                <ContextSection title="Participants" icon={User}>
                    <div className="space-y-2">
                        <CharacterCard character={speaker} isSpeaker={true} />
                        {listener && <CharacterCard character={listener} isSpeaker={false} />}
                    </div>
                </ContextSection>

                {/* Relationship */}
                {listener && relationship && (
                    <ContextSection title="Relationship Dynamic" icon={HeartHandshake}>
                        <div className="p-3 bg-gradient-to-br from-indigo-50 to-white border border-indigo-100 rounded-xl">
                            <div className="text-xs font-bold text-indigo-900 mb-1">{relationship.label}</div>
                            <p className="text-[10px] text-indigo-700 leading-relaxed italic">
                                "{relationship.dynamics || 'No specific dynamic recorded.'}"
                            </p>
                            <div className="mt-2 flex items-center gap-2">
                                <span className="text-[9px] font-bold text-indigo-400">Tension</span>
                                <div className="flex-1 h-1 bg-indigo-200 rounded-full">
                                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${relationship.tension || 0}%` }} />
                                </div>
                            </div>
                        </div>
                    </ContextSection>
                )}

                {/* Glossary */}
                {activeTerms.length > 0 && (
                    <ContextSection title="Glossary Hints" icon={Book}>
                        <div className="space-y-2">
                            {activeTerms.map(term => (
                                <div key={term.id} className="flex items-start gap-2 text-xs p-2 rounded hover:bg-slate-50 transition-colors cursor-help border border-transparent hover:border-slate-100">
                                    <Tag size={12} className="text-slate-400 mt-0.5 shrink-0" />
                                    <div>
                                        <span className="font-bold text-slate-700">{term.term}:</span>
                                        <span className="text-slate-500 ml-1">{term.definition}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </ContextSection>
                )}
            </div>
        </div>
    );
};
