
import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { useStore } from '../../store';
import { motion, AnimatePresence } from 'framer-motion';
import { Paintbrush, AlertTriangle, Eraser, Wand2, GripHorizontal, Type } from 'lucide-react';
import { usePanelSync } from '../../hooks/usePanelSync';
import { Character, ContentBlock } from '../../types';
import { ContextPopup } from '../dashboard/ContextPopup';

// --- Helpers ---
const hexToRgba = (hex: string, alpha: number) => {
    let r = 0, g = 0, b = 0;
    if (hex.length === 4) {
        r = parseInt("0x" + hex[1] + hex[1]);
        g = parseInt("0x" + hex[2] + hex[2]);
        b = parseInt("0x" + hex[3] + hex[3]);
    } else if (hex.length === 7) {
        r = parseInt("0x" + hex[1] + hex[2]);
        g = parseInt("0x" + hex[3] + hex[4]);
        b = parseInt("0x" + hex[5] + hex[6]);
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const BoundingBoxHandle = ({ position, onMouseDown }: { position: string, onMouseDown: (e: React.MouseEvent) => void }) => {
    let classes = "absolute w-3 h-3 bg-white border-2 border-blue-600 z-50 rounded-full hover:bg-blue-600 transition-colors shadow-sm";
    
    switch(position) {
        case 'right': classes += " right-[-6px] top-1/2 -translate-y-1/2 cursor-ew-resize"; break;
        case 'left': classes += " left-[-6px] top-1/2 -translate-y-1/2 cursor-ew-resize"; break;
    }
    
    return <div className={`resize-handle ${classes}`} onMouseDown={onMouseDown} />;
}

export const DialogueSwimlane: React.FC = () => {
    const { 
        novel, 
        activeSceneIndex,
        activeCharacterId, 
        selectCharacter, 
        selectDialogue, 
        selectedDialogueIds,
        toggleDialogueSelection,
        selectedDialogueId,
        applyActiveToneToDialogue,
        updateBlockLayout,
        processingBlockIds,
        activeTool,
        resizeDialogue,
        smudgeDialogues,
        autoSelectInconsistent,
        layers
    } = useStore();

    const containerRef = useRef<HTMLDivElement>(null);
    const scene = novel.scenes[activeSceneIndex];
    
    const [isSelecting, setIsSelecting] = useState(false);
    const [selectionStart, setSelectionStart] = useState<{x: number, y: number} | null>(null);
    const [selectionCurrent, setSelectionCurrent] = useState<{x: number, y: number} | null>(null);
    const [preDragSelection, setPreDragSelection] = useState<string[]>([]);
    
    const [resizingState, setResizingState] = useState<{
        active: boolean;
        startX: number;
        targetIds: string[];
        initialScales: Record<string, number>;
    } | null>(null);

    const [popupTop, setPopupTop] = useState<number | null>(null);
    const [dragOverId, setDragOverId] = useState<string | null>(null);

    usePanelSync(containerRef, 'data-id');

    const visibleCharacters = useMemo(() => novel.characters, [novel.characters]);

    // Chronological order: Display ALL blocks from the scene
    const allBlocks = useMemo(() => scene?.blocks || [], [scene]);

    useEffect(() => {
        if (!selectedDialogueId || !containerRef.current) {
            setPopupTop(null);
            return;
        }
        const el = containerRef.current.querySelector(`[data-id="${selectedDialogueId}"]`);
        if (el) {
             setPopupTop((el as HTMLElement).offsetTop);
        }
    }, [selectedDialogueId, allBlocks]);

    const getCoords = (e: React.MouseEvent) => {
        if (!containerRef.current) return { x: 0, y: 0 };
        const rect = containerRef.current.getBoundingClientRect();
        return {
            x: e.clientX - rect.left + containerRef.current.scrollLeft,
            y: e.clientY - rect.top + containerRef.current.scrollTop
        };
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest('.interactive-bubble')) return;
        if ((e.target as HTMLElement).closest('.resize-handle')) return;

        setIsSelecting(true);
        const coords = getCoords(e);
        setSelectionStart(coords);
        setSelectionCurrent(coords);
        
        if (e.shiftKey) {
            setPreDragSelection(selectedDialogueIds);
        } else {
            setPreDragSelection([]);
            if (selectedDialogueIds.length > 0) selectDialogue(null); 
        }
    };

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (isSelecting && selectionStart && containerRef.current) {
            const current = getCoords(e);
            setSelectionCurrent(current);

            const left = Math.min(selectionStart.x, current.x);
            const top = Math.min(selectionStart.y, current.y);
            const width = Math.abs(current.x - selectionStart.x);
            const height = Math.abs(current.y - selectionStart.y);

            const bubbles = containerRef.current.querySelectorAll('.interactive-bubble');
            const containerRect = containerRef.current.getBoundingClientRect();
            
            const newSelection = new Set(preDragSelection);

            bubbles.forEach((b) => {
                const rect = (b as HTMLElement).getBoundingClientRect();
                const bLeft = rect.left - containerRect.left + containerRef.current!.scrollLeft;
                const bTop = rect.top - containerRect.top + containerRef.current!.scrollTop;
                
                if (
                    left < bLeft + rect.width &&
                    left + width > bLeft &&
                    top < bTop + rect.height &&
                    top + height > bTop
                ) {
                    const id = b.getAttribute('data-id');
                    if (id) newSelection.add(id);
                }
            });
            
            newSelection.forEach(id => toggleDialogueSelection(id, true));
        }

        if (resizingState && resizingState.active) {
            const deltaX = e.clientX - resizingState.startX;
            const targetIds = resizingState.targetIds;
            
            targetIds.forEach(id => {
                 const initialScale = resizingState.initialScales[id] || 1.0;
                 const scaleChange = deltaX / 300; 
                 const newScale = Math.max(0.4, Math.min(1.5, initialScale + scaleChange));
                 updateBlockLayout([id], newScale);
            });
        }

    }, [isSelecting, selectionStart, preDragSelection, resizingState, toggleDialogueSelection, updateBlockLayout]);

    const handleMouseUp = () => {
        if (isSelecting) {
            setIsSelecting(false);
            setSelectionStart(null);
            setSelectionCurrent(null);
        }

        if (resizingState && resizingState.active) {
            const firstId = resizingState.targetIds[0];
            const block = allBlocks.find(b => b.id === firstId);
            const finalScale = block?.attributes.displayScale || 1.0;
            
            if (Math.abs(finalScale - 1.0) > 0.05) {
                resizeDialogue(resizingState.targetIds, finalScale);
            }
            setResizingState(null);
        }
    };

    const handleResizeStart = (e: React.MouseEvent, id: string) => {
        e.stopPropagation(); e.preventDefault();
        let targets = selectedDialogueIds.includes(id) ? [...selectedDialogueIds] : [id];
        const initialScales: Record<string, number> = {};
        allBlocks.forEach(b => {
            if (targets.includes(b.id)) initialScales[b.id] = b.attributes.displayScale || 1.0;
        });
        setResizingState({ active: true, startX: e.clientX, targetIds: targets, initialScales });
        document.body.style.cursor = 'ew-resize';
    };

    const handleDrop = (e: React.DragEvent, targetId: string) => {
        e.preventDefault(); setDragOverId(null);
        const toneData = e.dataTransfer.getData("application/react-tone-brush");
        if (toneData) applyActiveToneToDialogue(targetId);
    };

    const handleDragOver = (e: React.DragEvent, id: string) => {
        e.preventDefault(); e.dataTransfer.dropEffect = "copy";
        if (dragOverId !== id) setDragOverId(id);
    };

    const handleBubbleClick = (e: React.MouseEvent, block: ContentBlock) => {
        e.stopPropagation();
        if (activeTool === 'wand') {
            if (block.speakerId) autoSelectInconsistent(block.speakerId);
            return;
        }
        if (e.shiftKey) toggleDialogueSelection(block.id, true);
        else selectDialogue(block.id);
    };

    const handleSmudgeClick = (e: React.MouseEvent, id1: string, id2: string) => {
        e.stopPropagation(); smudgeDialogues(id1, id2);
    };

    if (!scene) return <div className="h-full bg-slate-50" />;

    return (
        <div 
            className="h-full flex flex-col bg-[#fcfcfc] relative"
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
        >
            {/* Legend / Character Lane Mapping */}
            <div className="flex border-b border-slate-200 bg-white/95 backdrop-blur z-20 h-11 shrink-0 px-6 items-center gap-6 overflow-x-auto">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] shrink-0">Canvas Presence</span>
                <div className="flex gap-3">
                    {visibleCharacters.map((char) => (
                        <div 
                            key={char.id}
                            onClick={() => selectCharacter(activeCharacterId === char.id ? null : char.id)}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all cursor-pointer ${activeCharacterId === char.id ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-transparent border-transparent hover:bg-slate-50'}`}
                        >
                            <div className="w-2.5 h-2.5 rounded-full shadow-inner" style={{ backgroundColor: char.color }} />
                            <span className={`text-[11px] font-bold ${activeCharacterId === char.id ? 'text-slate-900' : 'text-slate-500'}`}>
                                {char.name}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Main Canvas Area */}
            <div 
                className={`flex-1 overflow-y-auto relative custom-scrollbar p-10 md:p-16 lg:p-20 ${activeTool === 'cursor' ? '' : 'cursor-crosshair'}`}
                ref={containerRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
            >
                {/* Marquee Box */}
                {isSelecting && selectionStart && selectionCurrent && (
                    <div 
                        className="absolute bg-blue-500/10 border border-blue-400/50 z-50 pointer-events-none rounded"
                        style={{
                            left: Math.min(selectionStart.x, selectionCurrent.x),
                            top: Math.min(selectionStart.y, selectionCurrent.y),
                            width: Math.abs(selectionCurrent.x - selectionStart.x),
                            height: Math.abs(selectionCurrent.y - selectionStart.y),
                        }}
                    />
                )}
                
                {/* Context Popup Overlay */}
                <AnimatePresence>
                    {selectedDialogueId && popupTop !== null && (
                        <motion.div 
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0, top: popupTop }}
                            exit={{ opacity: 0, x: 20 }}
                            className="absolute right-6 z-50 pointer-events-auto"
                            style={{ top: popupTop }} 
                        >
                            <ContextPopup selectedId={selectedDialogueId} onClose={() => selectDialogue(null)} />
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="max-w-4xl mx-auto space-y-6">
                    {allBlocks.map((block, i) => {
                        const speaker = visibleCharacters.find(c => c.id === block.speakerId);
                        const isSelected = selectedDialogueIds.includes(block.id);
                        const isProcessing = processingBlockIds.includes(block.id);
                        const isDragOver = dragOverId === block.id;
                        const charIndex = visibleCharacters.findIndex(c => c.id === block.speakerId);
                        
                        const scale = block.attributes.displayScale || 1.0;
                        const widthPercent = block.type === 'dialogue' ? Math.min(100, 70 * scale) : 100;
                        const indent = block.type === 'dialogue' && charIndex !== -1 ? Math.min(charIndex * 48, 240) : 0;

                        // Visual Style for different block types
                        if (block.type === 'heading') {
                            return (
                                <div key={block.id} data-id={block.id} className="py-8 text-center border-y border-slate-100/50 my-12 bg-white/50 rounded-xl">
                                    <h2 className="text-3xl font-serif-kr font-bold text-slate-900 tracking-tight">{block.text}</h2>
                                    <div className="w-16 h-1 bg-slate-200 mx-auto mt-4 rounded-full" />
                                </div>
                            );
                        }

                        const bubbleBg = block.type === 'dialogue' && speaker 
                            ? hexToRgba(speaker.color, isSelected ? 0.2 : 0.1) 
                            : (isSelected ? 'rgba(59, 130, 246, 0.05)' : 'transparent');

                        return (
                            <div key={block.id} className="relative group/row">
                                {/* SMUDGE ZONE between blocks */}
                                {i > 0 && activeTool === 'smudge' && (
                                    <div 
                                        className="h-10 -mt-5 mb-0 z-30 flex items-center justify-center opacity-0 hover:opacity-100 cursor-pointer group/smudge"
                                        onClick={(e) => handleSmudgeClick(e, allBlocks[i-1].id, block.id)}
                                    >
                                        <div className="bg-white border border-indigo-200 text-indigo-600 px-4 py-1.5 rounded-full shadow-lg text-[10px] font-bold flex items-center gap-2 hover:scale-110 transition-transform">
                                            <Eraser size={12} /> Smudge Blend
                                        </div>
                                        <div className="absolute w-full h-[1px] bg-indigo-100 top-1/2 -z-10 group-hover/smudge:scale-x-100 scale-x-0 transition-transform origin-left" />
                                    </div>
                                )}

                                <div 
                                    className={`flex w-full items-start relative transition-all duration-500 ease-out`}
                                    style={{ paddingLeft: `${indent}px` }}
                                >
                                    {/* Sidebar Indicator */}
                                    {block.type === 'dialogue' && speaker && (
                                        <div className="mr-4 mt-2 opacity-40 group-hover/row:opacity-100 transition-opacity flex flex-col items-center gap-1">
                                            <div className="w-7 h-7 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: speaker.color }} />
                                            <span className="text-[9px] font-bold text-slate-400 uppercase truncate max-w-[50px]">{speaker.name.split(' ')[0]}</span>
                                        </div>
                                    )}

                                    {/* Content Bubble */}
                                    <motion.div
                                        layout
                                        data-id={block.id}
                                        className={`
                                            interactive-bubble relative rounded-2xl px-6 py-4 transition-all duration-300
                                            ${isSelected ? 'shadow-[0_8px_30px_rgb(0,0,0,0.06)] ring-1 ring-blue-500/30' : ''}
                                            ${isDragOver ? 'ring-4 ring-blue-400/20' : ''}
                                            ${block.type === 'narration' ? 'border border-transparent hover:border-slate-100 hover:bg-white/40' : 'border border-transparent'}
                                        `}
                                        style={{ 
                                            width: `${widthPercent}%`,
                                            backgroundColor: bubbleBg,
                                            // Scale effects
                                            fontSize: scale > 1.2 ? '1.15em' : (scale < 0.8 ? '0.85em' : '1em'),
                                            lineHeight: scale > 1.2 ? '1.9' : '1.7',
                                            transformOrigin: 'left center'
                                        }}
                                        onClick={(e) => handleBubbleClick(e, block)}
                                        onDragOver={(e) => handleDragOver(e, block.id)}
                                        onDragLeave={() => setDragOverId(null)}
                                        onDrop={(e) => handleDrop(e, block.id)}
                                    >
                                        {/* Resize Handle */}
                                        {isSelected && <BoundingBoxHandle position="right" onMouseDown={(e) => handleResizeStart(e, block.id)} />}
                                        
                                        {/* Tool State Icons */}
                                        {activeTool === 'wand' && block.type === 'dialogue' && (block.attributes.consistencyScore || 100) < 85 && (
                                            <div className="absolute -left-3 -top-3 bg-red-500 text-white rounded-full p-1.5 shadow-lg animate-bounce z-10">
                                                <AlertTriangle size={14} />
                                            </div>
                                        )}

                                        {isProcessing && (
                                            <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] z-50 flex items-center justify-center rounded-2xl">
                                                <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="text-blue-500">
                                                    <Paintbrush size={24} />
                                                </motion.div>
                                            </div>
                                        )}

                                        {/* Actual Text */}
                                        <div className={`font-serif-kr text-slate-800 ${block.type === 'narration' ? 'text-slate-600 italic leading-relaxed' : 'font-medium'}`}>
                                            {block.type === 'dialogue' && <span className="text-slate-400 mr-1 opacity-50">“</span>}
                                            {block.text}
                                            {block.type === 'dialogue' && <span className="text-slate-400 ml-1 opacity-50">”</span>}
                                        </div>

                                        {/* Subtext Layer (Inner Thoughts) */}
                                        {(layers.subtext || isSelected) && block.attributes.subtext && (
                                            <motion.div 
                                                initial={{ opacity: 0, y: 5 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                className="mt-4 pt-4 border-t border-slate-900/5 text-[11px] text-slate-500 italic flex gap-3"
                                            >
                                                <div className="flex items-center gap-1 shrink-0 font-bold text-slate-400 not-italic uppercase tracking-wider">
                                                    <Type size={12} /> Subtext
                                                </div>
                                                <p className="leading-snug">{block.attributes.subtext}</p>
                                            </motion.div>
                                        )}
                                        
                                        {/* Heatmap Layer */}
                                        {layers.heatmap && block.type === 'dialogue' && (
                                            <div 
                                                className="absolute bottom-0 left-0 h-1 rounded-full bg-red-500" 
                                                style={{ width: `${100 - (block.attributes.consistencyScore || 100)}%`, opacity: 0.5 }} 
                                            />
                                        )}
                                    </motion.div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className="h-64" /> {/* Spacer at bottom */}
            </div>
        </div>
    );
};
