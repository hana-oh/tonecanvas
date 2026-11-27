
import React, { useState, useMemo } from 'react';
import { useStore } from '../../store';
import { Book, Plus, Tag, GripHorizontal, ChevronDown, ChevronUp, Zap, MessageCircle, HeartHandshake, User, Edit3, Globe } from 'lucide-react';
import { ToneWheel } from './ToneWheel';
import { Character, ContentBlock, Relationship } from '../../types';

// --- Sub-components ---

const ToneSlider = ({ label, minLabel, maxLabel, value, onChange }: any) => (
    <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            <span>{minLabel}</span>
            <span>{maxLabel}</span>
        </div>
        <div className="relative h-4 flex items-center">
            <div className="absolute inset-x-0 h-1 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-slate-300" style={{ width: `${value}%` }} />
            </div>
            <input 
                type="range" 
                min="0" max="100" 
                value={value} 
                onChange={(e) => onChange(parseInt(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div 
                className="w-3 h-3 bg-white border border-slate-300 shadow-sm rounded-full absolute pointer-events-none transition-all"
                style={{ left: `calc(${value}% - 6px)` }}
            />
        </div>
        <div className="text-center text-[10px] font-medium text-slate-600">{label}</div>
    </div>
);

const CharacterContextCard: React.FC<{
    character: Character;
    role: 'Speaker' | 'Listener';
    currentTone?: any;
}> = ({ character, role, currentTone }) => (
    <div className="bg-white border border-slate-200 rounded-xl p-4 border-l-4 shadow-sm" style={{ borderLeftColor: character.color }}>
        <div className="flex justify-between items-center mb-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                {role === 'Speaker' ? <MessageCircle size={12} /> : <User size={12} />} {role}
            </span>
            <button className="text-slate-300 hover:text-blue-500 transition-colors"><Edit3 size={12} /></button>
        </div>
        
        <div className="flex items-center gap-3 mb-3">
             <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-serif-kr font-bold shadow-sm" style={{ backgroundColor: character.color }}>
                {character.name[0]}
             </div>
             <div>
                 <h4 className="text-sm font-bold text-slate-800">{character.name}</h4>
                 <div className="flex gap-1 mt-1">
                     {character.traits.slice(0, 2).map(t => (
                         <span key={t} className="text-[9px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded border border-slate-200">{t}</span>
                     ))}
                 </div>
             </div>
        </div>

        {character.speechPatterns && character.speechPatterns.length > 0 && (
            <div className="mb-3">
                 <h5 className="text-[10px] font-bold text-slate-400 mb-1">💬 Speech Patterns</h5>
                 <ul className="text-xs text-slate-600 list-disc list-inside space-y-0.5">
                    {character.speechPatterns.slice(0, 2).map((p, i) => (
                        <li key={i}>{p}</li>
                    ))}
                 </ul>
            </div>
        )}

        {role === 'Speaker' && currentTone && (
            <div className="pt-2 border-t border-slate-100 mt-2">
                 <h5 className="text-[10px] font-bold text-slate-400 mb-1">🎨 Current Tone</h5>
                 <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                     <div className="h-full" style={{ width: '60%', backgroundColor: currentTone?.primaryColor || character.color }} />
                 </div>
            </div>
        )}
    </div>
);

const RelationshipCard: React.FC<{
    speaker: Character;
    listener: Character;
    relationship?: Relationship;
}> = ({ speaker, listener, relationship }) => (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
        <div className="flex justify-between items-center mb-3">
             <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <HeartHandshake size={12} /> Relationship
            </span>
        </div>

        <div className="flex items-center justify-center gap-3 mb-3 text-xs font-medium text-slate-700">
             <span>{speaker.name}</span>
             <div className="flex-1 h-px bg-slate-300 relative flex justify-center">
                 <span className="absolute -top-2 px-1 bg-slate-50 text-[10px] text-slate-400">
                    {relationship?.label || '???'}
                 </span>
             </div>
             <span>{listener.name}</span>
        </div>

        {relationship?.dynamics && (
            <div className="bg-white p-2 rounded border border-slate-100 text-xs text-slate-600 italic mb-3">
                "{relationship.dynamics}"
            </div>
        )}

        <div className="flex items-center gap-2">
             <span className="text-[10px] font-bold text-slate-500">⚡ Tension</span>
             <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                 <div className="h-full bg-amber-400" style={{ width: `${relationship?.tension || 50}%` }} />
             </div>
        </div>
    </div>
);

const EmptyContextState = ({ recentChars, onSelect }: { recentChars: Character[], onSelect: (id: string) => void }) => (
    <div className="h-full flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-slate-50 p-6 rounded-2xl border border-dashed border-slate-200 mb-6">
            <Zap size={32} className="text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500 font-medium">Select a dialogue bubble to reveal<br/>context and relationships.</p>
        </div>
        {recentChars.length > 0 && (
            <div className="w-full">
                <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Quick Access</h5>
                <div className="flex justify-center gap-2 flex-wrap">
                    {recentChars.map(c => (
                        <button 
                            key={c.id} 
                            onClick={() => onSelect(c.id)}
                            className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full text-xs text-slate-600 hover:border-blue-300 hover:text-blue-600 transition-all"
                        >
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                            {c.name}
                        </button>
                    ))}
                </div>
            </div>
        )}
    </div>
);

export const ContextGlossaryPanel: React.FC = () => {
    const { 
        glossary, 
        novel, 
        activeSceneIndex, 
        activeToneParams, 
        setActiveToneParams,
        selectCharacter,
        selectedDialogueId
    } = useStore();

    const [isGlossaryExpanded, setGlossaryExpanded] = useState(true);

    // Derived Context Data
    const scene = novel.scenes[activeSceneIndex];
    const selectedBlock = useMemo(() => 
        scene?.blocks.find(b => b.id === selectedDialogueId), 
    [scene, selectedDialogueId]);

    const speaker = useMemo(() => 
        novel.characters.find(c => c.id === selectedBlock?.speakerId),
    [novel.characters, selectedBlock]);

    // Simple heuristic to find listener: Look ahead/behind for different speaker
    const listener = useMemo(() => {
        if (!selectedBlock || !scene) return null;
        const idx = scene.blocks.findIndex(b => b.id === selectedBlock.id);
        if (idx === -1) return null;

        // Look back
        for (let i = idx - 1; i >= 0; i--) {
            const b = scene.blocks[i];
            if (b.type === 'dialogue' && b.speakerId && b.speakerId !== selectedBlock.speakerId) {
                return novel.characters.find(c => c.id === b.speakerId);
            }
        }
        // Look forward
        for (let i = idx + 1; i < scene.blocks.length; i++) {
             const b = scene.blocks[i];
             if (b.type === 'dialogue' && b.speakerId && b.speakerId !== selectedBlock.speakerId) {
                return novel.characters.find(c => c.id === b.speakerId);
            }
        }
        return null;
    }, [selectedBlock, scene, novel.characters]);

    const relationship = useMemo(() => {
        if (!speaker || !listener) return undefined;
        return novel.relationships?.find(r => 
            (r.source === speaker.id && r.target === listener.id) || 
            (r.source === listener.id && r.target === speaker.id)
        );
    }, [novel.relationships, speaker, listener]);

    const otherChars = useMemo(() => {
        if (!scene) return [];
        return novel.characters.filter(c => 
            scene.charactersInvolved.includes(c.id) && 
            c.id !== speaker?.id && 
            c.id !== listener?.id
        );
    }, [novel.characters, scene, speaker, listener]);

    const activeTerms = glossary.filter(g => g.scope === 'global' || g.sceneIndex === activeSceneIndex);

    // Draggable Tone Ball Logic
    const handleDragStart = (e: React.DragEvent) => {
        // Encode tone params into Drag Data
        const payload = JSON.stringify(activeToneParams);
        e.dataTransfer.setData("application/react-tone-brush", payload);
        e.dataTransfer.effectAllowed = "copy";
        
        // Custom Ghost Image
        const dragIcon = document.createElement("div");
        dragIcon.style.width = "24px";
        dragIcon.style.height = "24px";
        dragIcon.style.backgroundColor = activeToneParams.color;
        dragIcon.style.border = "2px solid white";
        dragIcon.style.borderRadius = "50%";
        dragIcon.style.boxShadow = "0 4px 6px rgba(0,0,0,0.3)";
        dragIcon.style.position = "absolute";
        dragIcon.style.top = "-1000px";
        document.body.appendChild(dragIcon);
        e.dataTransfer.setDragImage(dragIcon, 12, 12);
        
        // Cleanup ghost element
        setTimeout(() => document.body.removeChild(dragIcon), 0);
    };

    return (
        <div className="h-full flex flex-col bg-white border-l border-slate-200 font-sans text-slate-900">
            
            {/* SECTION 1: Context Popup (Dynamic) */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 relative">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex justify-between">
                    <span>Context Aware Panel</span>
                    <span>{scene?.title}</span>
                </div>
                
                {selectedBlock && speaker ? (
                    <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-300">
                        <CharacterContextCard 
                            character={speaker} 
                            role="Speaker" 
                            currentTone={selectedBlock.attributes.analysis}
                        />
                        
                        {listener && (
                            <RelationshipCard 
                                speaker={speaker} 
                                listener={listener} 
                                relationship={relationship} 
                            />
                        )}

                        {listener && (
                             <CharacterContextCard 
                                character={listener} 
                                role="Listener" 
                            />
                        )}

                        {otherChars.length > 0 && (
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <h5 className="text-[10px] font-bold text-slate-400 uppercase mb-2">Also in Scene</h5>
                                <div className="space-y-1.5">
                                    {otherChars.map(c => (
                                        <div key={c.id} className="flex items-center gap-2 text-xs text-slate-600">
                                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                                            {c.name}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <EmptyContextState 
                        recentChars={novel.characters.slice(0, 4)} 
                        onSelect={selectCharacter} 
                    />
                )}
            </div>

            {/* SECTION 2: Tone Brush Palette (Fixed) */}
            <div className="border-t border-slate-200 bg-slate-50/50 p-4 shrink-0">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-2">
                        <GripHorizontal size={14} /> Tone Brush Palette
                    </h3>
                    
                    {/* Draggable Source */}
                    <div 
                        draggable
                        onDragStart={handleDragStart}
                        className="flex items-center gap-2 px-3 py-1 bg-white border border-slate-200 rounded-full cursor-grab active:cursor-grabbing hover:border-blue-400 hover:shadow-md transition-all shadow-sm group"
                        title="Drag to apply tone"
                    >
                        <div className="w-3 h-3 rounded-full group-hover:scale-110 transition-transform" style={{ backgroundColor: activeToneParams.color }} />
                        <span className="text-[10px] font-bold text-slate-600 select-none">Drag Brush</span>
                    </div>
                </div>

                <div className="flex gap-4">
                    {/* Compact Wheel */}
                    <div className="scale-75 -ml-4 -my-4 origin-center">
                         <ToneWheel 
                            color={activeToneParams.color} 
                            onChange={(c) => setActiveToneParams({ color: c })} 
                        />
                    </div>
                    
                    {/* Sliders */}
                    <div className="flex-1 space-y-3 pt-1">
                         <ToneSlider 
                            minLabel="Past" maxLabel="Future" 
                            value={activeToneParams.axis1}
                            onChange={(v: number) => setActiveToneParams({ axis1: v })}
                        />
                         <ToneSlider 
                            minLabel="Soft" maxLabel="Strong" 
                            value={activeToneParams.axis2}
                            onChange={(v: number) => setActiveToneParams({ axis2: v })}
                        />
                         <ToneSlider 
                            minLabel="Low" maxLabel="High" 
                            value={activeToneParams.axis3}
                            onChange={(v: number) => setActiveToneParams({ axis3: v })}
                        />
                    </div>
                </div>
            </div>

            {/* SECTION 3: Collapsible Glossary */}
            <div className="border-t border-slate-200 bg-white shrink-0 transition-all duration-300">
                <button 
                    onClick={() => setGlossaryExpanded(!isGlossaryExpanded)}
                    className="w-full flex items-center justify-between p-3 hover:bg-slate-50 transition-colors"
                >
                    <span className="text-xs font-bold uppercase text-slate-500 flex items-center gap-2">
                        <Globe size={14} /> Glossary ({activeTerms.length})
                    </span>
                    {isGlossaryExpanded ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronUp size={14} className="text-slate-400" />}
                </button>

                {isGlossaryExpanded && (
                    <div className="p-3 pt-0 max-h-48 overflow-y-auto custom-scrollbar border-t border-slate-50 space-y-2">
                         {activeTerms.length === 0 && (
                             <div className="text-xs text-slate-400 italic text-center py-2">No terms for this scene.</div>
                         )}
                         {activeTerms.map(term => (
                             <div key={term.id} className="group p-2 rounded-lg border border-slate-100 hover:border-slate-300 hover:shadow-sm transition-all bg-white relative">
                                 <div className="flex items-center gap-2 mb-1">
                                    <Tag size={10} className={term.scope === 'global' ? 'text-slate-300' : 'text-green-500'} />
                                    <span className="text-xs font-bold text-slate-800">{term.term}</span>
                                 </div>
                                 <p className="text-[10px] text-slate-500 leading-relaxed pl-4">{term.definition}</p>
                             </div>
                         ))}
                         <button className="w-full py-1.5 text-xs text-blue-600 font-medium border border-dashed border-blue-200 rounded-lg hover:bg-blue-50 flex items-center justify-center gap-1">
                             <Plus size={12} /> Add Term
                         </button>
                    </div>
                )}
            </div>

        </div>
    );
};
