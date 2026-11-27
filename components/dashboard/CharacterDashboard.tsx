
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useStore } from '../../store';
import { CharacterBeat, Character, ContentBlock } from '../../types';
import { User, MessageSquare, Zap, RefreshCw, PenTool, Users, BookOpen, Brain, Tag } from 'lucide-react';

// --- Helper to Generate Beats (Mock) ---
const generateBeats = (dialogues: ContentBlock[], allDialogues: ContentBlock[], character: Character): (CharacterBeat & { interactingIds: string[] })[] => {
    const beats: (CharacterBeat & { interactingIds: string[] })[] = [];
    if (dialogues.length === 0) return beats;

    const chunkSize = 4;
    for (let i = 0; i < dialogues.length; i += chunkSize) {
        const chunk = dialogues.slice(i, i + chunkSize);
        const combinedText = chunk.map((d) => d.text).join(' ');
        
        let mood = 'Neutral';
        if (combinedText.includes('?')) mood = 'Inquisitive';
        if (combinedText.includes('!')) mood = 'Intense';
        if (combinedText.match(/\.\.\./)) mood = 'Hesitant';
        if (combinedText.length < 20) mood = 'Passive';

        const startIdx = allDialogues.findIndex(d => d.id === chunk[0].id);
        const endIdx = allDialogues.findIndex(d => d.id === chunk[chunk.length - 1].id);
        const surrounding = allDialogues.slice(Math.max(0, startIdx - 2), Math.min(allDialogues.length, endIdx + 2));
        const interactingIds = Array.from(new Set(surrounding.map(d => d.speakerId).filter((id): id is string => !!id && id !== character.id)));

        beats.push({
            id: `beat-${i}`,
            range: { startId: chunk[0].id, endId: chunk[chunk.length - 1].id },
            dialogueIds: chunk.map((d) => d.id),
            timestamp: i,
            mood: mood,
            innerThought: `I wonder about ${chunk[0].text.substring(0, 10)}...`,
            traitsInEffect: character.traits.slice(0, 2),
            interactingIds: interactingIds
        });
    }
    return beats;
};

// --- Beat Card Component ---
interface BeatCardProps {
    beat: CharacterBeat & { interactingIds: string[] };
    isActive: boolean;
    allCharacters: Character[];
    onSelect: () => void;
    onSave: (id: string, data: { mood: string, thought: string, traits: string[], glossary: string }) => void | Promise<void>;
    isProcessing: boolean;
}

const BeatCard: React.FC<BeatCardProps> = ({ 
    beat, 
    isActive, 
    allCharacters,
    onSelect, 
    onSave,
    isProcessing 
}) => {
    const [isEditing, setIsEditing] = useState(false);
    const [activeTab, setActiveTab] = useState<'psy' | 'rel' | 'ctx'>('psy');
    const cardRef = useRef<HTMLDivElement>(null);

    // Form State
    const [mood, setMood] = useState(beat.mood);
    const [thought, setThought] = useState(beat.innerThought);
    const [traits, setTraits] = useState(beat.traitsInEffect);
    const [glossary, setGlossary] = useState(""); 

    useEffect(() => {
        if (isActive && cardRef.current) {
            cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [isActive]);

    const handleSave = () => {
        setIsEditing(false);
        onSave(beat.id, { mood, thought, traits, glossary });
    };

    const interactingChars = allCharacters.filter(c => beat.interactingIds.includes(c.id));

    return (
        <div ref={cardRef} className="flex relative group">
            <div className="mr-4 flex flex-col items-center flex-shrink-0">
                <div className={`w-3 h-3 rounded-full border-2 z-10 transition-all duration-300 ${isActive ? 'bg-blue-500 border-blue-500 scale-125 ring-2 ring-blue-200' : 'bg-slate-50 border-slate-300'}`} />
                <div className="w-0.5 flex-1 bg-slate-200 -mt-1 group-last:hidden" />
            </div>

            <div 
                onClick={() => !isActive && onSelect()}
                className={`
                    flex-1 mb-6 rounded-xl border transition-all duration-300 relative overflow-hidden
                    ${isActive ? 'bg-white border-blue-300 shadow-lg ring-1 ring-blue-50' : 'bg-white border-slate-200 hover:border-blue-200 cursor-pointer'}
                `}
            >
                <div className={`px-4 py-3 flex justify-between items-center ${isActive ? 'bg-blue-50/50 border-b border-blue-100' : ''}`}>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                        <MessageSquare size={10} />
                        Lines {beat.range.startId.split('-').pop()} - {beat.range.endId.split('-').pop()}
                    </span>
                    {isActive && !isEditing && (
                        <button onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} className="text-blue-600 hover:text-blue-800 transition-colors" title="Edit Beat Context">
                            <PenTool size={14} />
                        </button>
                    )}
                </div>

                {!isActive && (
                    <div className="px-4 py-3">
                        <div className="flex items-center gap-2 mb-2">
                            <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-600">
                                {mood}
                            </span>
                            {interactingChars.map(c => (
                                <span key={c.id} className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} title={`Interacting with ${c.name}`} />
                            ))}
                        </div>
                        <p className="text-xs text-slate-500 line-clamp-2 italic">"{thought}"</p>
                    </div>
                )}

                {isActive && (
                    <div className="animate-in fade-in duration-300">
                        <div className="flex border-b border-slate-100">
                            <button 
                                onClick={() => setActiveTab('psy')}
                                className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 transition-colors ${activeTab === 'psy' ? 'text-blue-600 border-b-2 border-blue-600 bg-white' : 'text-slate-400 hover:text-slate-600 bg-slate-50'}`}
                            >
                                <Brain size={12} /> Persona
                            </button>
                            <button 
                                onClick={() => setActiveTab('rel')}
                                className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 transition-colors ${activeTab === 'rel' ? 'text-blue-600 border-b-2 border-blue-600 bg-white' : 'text-slate-400 hover:text-slate-600 bg-slate-50'}`}
                            >
                                <Users size={12} /> Relations
                            </button>
                            <button 
                                onClick={() => setActiveTab('ctx')}
                                className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 transition-colors ${activeTab === 'ctx' ? 'text-blue-600 border-b-2 border-blue-600 bg-white' : 'text-slate-400 hover:text-slate-600 bg-slate-50'}`}
                            >
                                <BookOpen size={12} /> Context
                            </button>
                        </div>

                        <div className="p-4 bg-white min-h-[160px]">
                            {activeTab === 'psy' && (
                                <div className="space-y-3">
                                    {isEditing ? (
                                        <>
                                            <div>
                                                <label className="text-[10px] text-slate-400 font-bold block mb-1">CURRENT MOOD</label>
                                                <input 
                                                    value={mood} 
                                                    onChange={(e) => setMood(e.target.value)} 
                                                    className="w-full text-sm font-bold text-slate-800 border-b border-blue-300 focus:outline-none bg-transparent"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-[10px] text-slate-400 font-bold block mb-1">INNER THOUGHT</label>
                                                <textarea 
                                                    value={thought}
                                                    onChange={(e) => setThought(e.target.value)}
                                                    className="w-full text-xs text-slate-600 bg-slate-50 p-2 rounded border border-slate-200 focus:border-blue-300 focus:outline-none resize-none"
                                                    rows={2}
                                                />
                                            </div>
                                            <div>
                                                <label className="text-[10px] text-slate-400 font-bold block mb-1">ACTIVE TRAITS (Comma separated)</label>
                                                <input 
                                                    value={traits.join(', ')} 
                                                    onChange={(e) => setTraits(e.target.value.split(',').map(s => s.trim()))} 
                                                    className="w-full text-xs text-slate-600 bg-slate-50 p-2 rounded border border-slate-200 focus:outline-none"
                                                />
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xl font-bold text-slate-800">{mood}</span>
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                                {traits.map(t => (
                                                    <span key={t} className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full border border-slate-200">#{t}</span>
                                                ))}
                                            </div>
                                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 mt-2">
                                                <p className="text-xs text-slate-600 italic">"{thought}"</p>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}
                            
                            {/* Simplified other tabs for brevity */}
                        </div>
                    </div>
                )}
                
                {isProcessing && isActive && (
                    <div className="absolute inset-0 bg-white/90 backdrop-blur-[1px] flex flex-col items-center justify-center z-20">
                        <RefreshCw className="animate-spin text-blue-600 mb-2" size={24} />
                        <span className="text-xs font-bold text-blue-600">Rewriting Beat...</span>
                    </div>
                )}
            </div>
        </div>
    );
};

export const CharacterDashboard: React.FC = () => {
    const { 
        novel, 
        activeCharacterId, 
        activeSceneIndex,
        selectedDialogueId,
        toggleDialogueSelection,
        rewriteBeat,
        analysisPhase
    } = useStore();
    
    const scene = novel.scenes[activeSceneIndex];
    const activeCharacter = novel.characters.find(c => c.id === activeCharacterId);

    const charDialogues = useMemo(() => {
        if (!scene || !activeCharacter) return [];
        return scene.blocks.filter(b => b.type === 'dialogue' && b.speakerId === activeCharacterId);
    }, [scene, activeCharacterId]);

    const allDialogues = useMemo(() => {
        if (!scene) return [];
        return scene.blocks.filter(b => b.type === 'dialogue');
    }, [scene]);

    const beats = useMemo(() => {
        if (!activeCharacter) return [];
        return generateBeats(charDialogues, allDialogues, activeCharacter);
    }, [charDialogues, allDialogues, activeCharacter]);

    const activeBeatId = useMemo(() => {
        if (!selectedDialogueId) return null;
        const found = beats.find(b => b.dialogueIds.includes(selectedDialogueId));
        return found ? found.id : null;
    }, [selectedDialogueId, beats]);

    const handleSelectBeat = (beat: CharacterBeat) => {
        if (beat.dialogueIds.length > 0) {
            toggleDialogueSelection(beat.dialogueIds[0]); 
            beat.dialogueIds.forEach(id => toggleDialogueSelection(id, true));
        }
    };

    const handleBeatUpdate = async (beatId: string, data: { mood: string, thought: string, traits: string[], glossary: string }) => {
        const beat = beats.find(b => b.id === beatId);
        if (!beat) return;
        await rewriteBeat(beat.dialogueIds, data);
    };

    if (!activeCharacter) {
         return (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 bg-white p-6 text-center">
                <User size={48} className="mb-4 opacity-20" />
                <p className="text-sm font-medium">Select a character to view their evolution.</p>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col bg-slate-50 font-sans">
            <div className="p-5 bg-white border-b border-slate-200 shadow-sm z-20 shrink-0">
                 <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full shadow flex items-center justify-center text-white font-bold transition-all text-xl"
                         style={{ backgroundColor: activeCharacter.color }}>
                        {activeCharacter.name?.[0]}
                    </div>
                    <div>
                        <h2 className="text-lg font-bold font-serif-kr text-slate-800">{activeCharacter.name}</h2>
                        <div className="flex gap-2">
                            {activeCharacter.traits.slice(0, 3).map(t => (
                                <span key={t} className="text-[10px] text-slate-500 font-medium px-1.5 py-0.5 bg-slate-100 rounded">#{t}</span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 relative">
                 <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-slate-200 z-0" />
                 
                 <div className="space-y-0 relative z-10 pb-20">
                    <div className="ml-10 mb-6">
                        <span className="bg-slate-200 text-slate-600 text-[10px] font-bold px-2 py-1 rounded-full uppercase tracking-wider shadow-sm">
                            Scene Start
                        </span>
                    </div>

                    {beats.map((beat) => (
                        <BeatCard 
                            key={beat.id}
                            beat={beat}
                            allCharacters={novel.characters}
                            isActive={activeBeatId === beat.id}
                            onSelect={() => handleSelectBeat(beat)}
                            onSave={(id, data) => handleBeatUpdate(id, data)}
                            isProcessing={analysisPhase !== 'idle'}
                        />
                    ))}

                    <div className="ml-10 mt-6 opacity-50">
                        <span className="bg-slate-100 text-slate-400 text-[10px] font-bold px-2 py-1 rounded-full uppercase tracking-wider">
                            Scene End
                        </span>
                    </div>
                 </div>
            </div>
        </div>
    );
};
