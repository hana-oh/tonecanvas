
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useStore } from '../../store';
import { Upload, FileText, Loader2, ZoomIn, ZoomOut, Layers, Paintbrush, Sparkles, BookOpen, RotateCcw } from 'lucide-react';
import { usePanelSync } from '../../hooks/usePanelSync';
import { useScrollSync, useZoomSync, emitZoomSync } from '../../hooks/useScrollSync';
import { getCharacterEmoji } from '../watercolor/lib/characterEmoji';
import { motion } from 'framer-motion';
import { SAMPLE_WORKS } from '../../constants';

export const EditorPanel: React.FC = () => {
  const {
    novel,
    activeSceneIndex,
    activeCharacterId,
    selectedDialogueId,
    selectedDialogueIds,
    selectDialogue,
    updateBlockText,
    updateBlockSpeaker,
    reanalyzeDialogues,
    reanalyzeSelectedBlocks,
    applyActiveToneToDialogue,
    uploadFile,
    uploadFileWithExtraction,
    loadSample,
    loadSampleWithExtraction,
    isUploading,
    extractionProgress,
    view,
    setZoomLevel,
    setActiveScene,
    processingBlockIds,
    setFocusedBlock,
    textFlowZoom,
    setTextFlowZoom,
  } = useStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scene = novel.scenes[activeSceneIndex];

  // Callback ref for scroll container — re-fires when element mounts/unmounts
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const scrollCallbackRef = useCallback((el: HTMLDivElement | null) => { setScrollEl(el); }, []);
  // Stable ref for usePanelSync (still needs RefObject)
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { containerRef.current = scrollEl; }, [scrollEl]);

  // Sample picker state
  const [showSamplePicker, setShowSamplePicker] = useState(false);

  // Upload state
  const [uploadLanguage, setUploadLanguage] = useState('Auto');
  const [uploadText, setUploadText] = useState('');

  // Drag State
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Selection-based scroll sync
  usePanelSync(containerRef as React.RefObject<HTMLElement>, 'data-id');
  // Bidirectional scroll sync with TextFlow (Panel B)
  useScrollSync(scrollEl, 'editor');
  // Zoom sync — receive zoom events from TextFlow
  useZoomSync('editor');

  // IntersectionObserver: 스크롤 위치 → focusedBlockId 갱신
  useEffect(() => {
    if (!scrollEl) return;

    const visibilityMap = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.id;
          if (id) visibilityMap.set(id, entry.intersectionRatio);
        }
        let bestId: string | null = null;
        let bestRatio = 0;
        visibilityMap.forEach((ratio, id) => {
          if (ratio > bestRatio) { bestRatio = ratio; bestId = id; }
        });
        if (bestId) setFocusedBlock(bestId);
      },
      { root: scrollEl, threshold: [0, 0.25, 0.5, 0.75, 1.0] }
    );

    const targets = scrollEl.querySelectorAll('[data-id]');
    targets.forEach(t => observer.observe(t));

    return () => observer.disconnect();
  }, [scrollEl, scene, setFocusedBlock]);

  // Ctrl+Scroll zoom sync
  const handleEditorWheel = useCallback((e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.05 : -0.05;
      setTextFlowZoom(Math.max(0, Math.min(1, textFlowZoom + delta)));
      emitZoomSync(delta, 'editor');
    }
  }, [textFlowZoom, setTextFlowZoom]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const text = event.target.result as string;
          setUploadText(text);
          uploadFileWithExtraction(text, uploadLanguage);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleTextAnalyze = () => {
    if (!uploadText.trim()) return;
    uploadFileWithExtraction(uploadText, uploadLanguage);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>, blockId: string) => {
    if (e.currentTarget.innerText !== e.target.getAttribute('data-initial-text')) {
        updateBlockText(blockId, e.currentTarget.innerText);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
      e.preventDefault();
      setDragOverId(null);
      const toneData = e.dataTransfer.getData("application/react-tone-brush");
      if (toneData) {
          applyActiveToneToDialogue(targetId);
      }
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (dragOverId !== id) setDragOverId(id);
  };

  // Compute font scale from textFlowZoom (0→14px, 1→6px)
  const fontSize = 14 - textFlowZoom * 8;
  const lineHeight = 1.8 - textFlowZoom * 0.6;

  if (isUploading) {
    const ep = extractionProgress;
    return (
      <div className="h-full flex flex-col items-center justify-center bg-white space-y-4 p-8">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
        <h3 className="text-lg font-semibold text-slate-800">
          {ep.status === 'chunking' ? 'Splitting text into chunks...'
            : ep.status === 'extracting' ? 'Extracting with LLM...'
            : ep.status === 'merging' ? 'Building novel structure...'
            : 'Analyzing Novel Structure...'}
        </h3>
        {ep.status === 'extracting' && ep.totalChunks > 0 && (
          <div className="w-full max-w-md">
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Chunk {ep.completedChunks}/{ep.totalChunks}</span>
              <span>{Math.round(ep.completedChunks / Math.max(1, ep.totalChunks) * 100)}%</span>
            </div>
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-[width] duration-500"
                style={{ width: `${ep.completedChunks / Math.max(1, ep.totalChunks) * 100}%` }}
              />
            </div>
            {ep.currentChunkPreview && (
              <p className="mt-1 text-[10px] text-slate-400 truncate">{ep.currentChunkPreview}</p>
            )}
          </div>
        )}
        {ep.error && <p className="text-xs text-red-500">{ep.error}</p>}
      </div>
    );
  }

  if (!scene || novel.scenes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full space-y-4 p-8 text-center bg-white text-slate-900">
        <div className="p-4 rounded-full bg-slate-100">
          <FileText className="w-12 h-12 text-slate-400" />
        </div>
        <h2 className="text-xl font-semibold text-slate-800">Upload Novel</h2>
        <p className="text-slate-500 max-w-md">Upload a .txt or .md file, paste text, or load a sample for AI-powered extraction.</p>

        {/* File upload area */}
        <label className="w-full max-w-lg p-8 border-2 border-dashed border-slate-300
                         rounded-xl cursor-pointer hover:border-blue-400 hover:bg-blue-50/30
                         transition-colors text-center">
          <input type="file" ref={fileInputRef} accept=".txt,.md,.text" onChange={handleFileUpload} className="hidden" />
          <Upload size={28} className="mx-auto mb-2 text-slate-400" />
          <p className="text-sm text-slate-500">Drop .txt or .md file, or click to browse</p>
        </label>

        {/* Text input */}
        <textarea
          value={uploadText}
          onChange={e => setUploadText(e.target.value)}
          placeholder="Or paste novel text here..."
          className="w-full max-w-lg h-40 p-3 border border-slate-200 rounded-lg
                     text-sm text-slate-700 resize-none focus:outline-none focus:ring-2 focus:ring-blue-200"
        />

        {/* Language selection + Samples */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Language:</span>
            {['English', 'Korean', 'Auto'].map(l => (
              <button key={l} onClick={() => setUploadLanguage(l)}
                className={`px-2.5 py-1 text-xs rounded-full transition-colors ${
                  uploadLanguage === l ? 'bg-blue-100 text-blue-600 ring-1 ring-blue-200' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                }`}>{l}</button>
            ))}
          </div>
          <div className="h-4 w-px bg-slate-200" />
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Samples:</span>
            {SAMPLE_WORKS.map((work) => (
              <button
                key={work.id}
                onClick={() => { loadSampleWithExtraction(work.id); }}
                className="text-xs text-blue-500 hover:underline"
              >
                {work.title}
              </button>
            ))}
          </div>
        </div>

        {/* Analyze button */}
        {uploadText.trim() && (
          <button
            onClick={handleTextAnalyze}
            disabled={isUploading}
            className="px-10 py-2.5 bg-blue-500 text-white rounded-lg font-medium
                       hover:bg-blue-600 disabled:opacity-40 transition-colors shadow-sm"
          >
            Analyze
          </button>
        )}

        {/* Sample picker (expanded) */}
        {showSamplePicker && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-2 gap-4 mt-4 max-w-xl w-full"
          >
            {SAMPLE_WORKS.map((work) => (
              <button
                key={work.id}
                onClick={() => { loadSampleWithExtraction(work.id); setShowSamplePicker(false); }}
                className="text-left p-5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-md transition-all group"
              >
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex -space-x-1">
                    {work.characters.slice(0, 3).map(c => (
                      <div key={c.id} className="w-5 h-5 rounded-full border-2 border-white" style={{ backgroundColor: c.color }} />
                    ))}
                  </div>
                  <span className="text-[10px] text-slate-400">{work.characters.length} characters</span>
                </div>
                <h3 className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors">{work.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{work.author}</p>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed line-clamp-2">{work.description}</p>
              </button>
            ))}
          </motion.div>
        )}

        <input type="file" className="hidden" accept=".txt,.md" onChange={handleFileUpload} />
      </div>
    );
  }

  if (view.zoomLevel === 1) {
    return (
      <div className="flex flex-col h-full bg-slate-50 overflow-hidden">
        <div className="h-14 border-b border-slate-200 flex items-center px-6 justify-between bg-white/80 backdrop-blur sticky top-0 z-10 shrink-0">
          <h1 className="font-semibold text-slate-800">Structure Overview</h1>
          <div className="flex gap-2">
            <button onClick={() => setZoomLevel(2)} className="p-1 hover:bg-slate-100 rounded text-slate-500"><ZoomIn size={18} /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-8 space-y-6">
          {novel.arcs.length === 0 && <div className="text-center text-slate-400">No narrative structure analyzed yet.</div>}
          {novel.arcs.map((arc) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={arc.id}
              className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => { setActiveScene(arc.startSceneIndex); setZoomLevel(2); }}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-1 rounded-full">Story Arc</span>
                <span className="text-xs text-slate-400">Scenes {arc.startSceneIndex + 1} - {arc.endSceneIndex + 1}</span>
              </div>
              <h2 className="text-xl font-serif-kr font-bold text-slate-800 mb-2">{arc.title}</h2>
              <p className="text-slate-600 text-sm leading-relaxed mb-4">{arc.summary}</p>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Layers size={14} />
                <span>Emotional Arc: {arc.emotionalArc}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      <div className="h-14 border-b border-slate-200 flex items-center px-6 justify-between bg-white/80 backdrop-blur sticky top-0 z-10 shrink-0">
        <h1 className="font-semibold text-slate-800 truncate">{novel.title} / {scene.title}</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={reanalyzeSelectedBlocks}
            disabled={isUploading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg
                       bg-blue-500 text-white text-xs font-medium
                       hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed
                       transition-colors shadow-sm"
            title={selectedDialogueIds.length > 0 ? `Re-analyze ${selectedDialogueIds.length} selected blocks` : 'Re-analyze all blocks in scene'}
          >
            <RotateCcw size={12} className={isUploading ? 'animate-spin' : ''} />
            Re-analyze
          </button>
        </div>
      </div>

      <div
        ref={scrollCallbackRef}
        className="flex-1 overflow-y-auto p-8 md:p-12 lg:px-20 relative bg-white custom-scrollbar"
        onWheel={handleEditorWheel}
      >
        <div
          className="max-w-3xl mx-auto font-serif-kr text-slate-800 space-y-2 transition-all duration-300"
          style={{ fontSize, lineHeight }}
        >
          {scene.blocks.map((block) => {
            if (block.type === 'heading') {
              return <h2 key={block.id} className="text-2xl font-bold text-slate-900 pt-8 pb-4">{block.text}</h2>;
            }

            if (block.type === 'narration') {
              return (
                <div
                  key={block.id}
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) => handleBlur(e, block.id)}
                  className="focus:outline-none focus:bg-slate-50 rounded px-2 -mx-2 min-h-[1em]"
                >
                  {block.text}
                </div>
              );
            }

            const speaker = novel.characters.find(c => c.id === block.speakerId);
            const isHighlight = activeCharacterId && block.speakerId === activeCharacterId;
            const isSelected = selectedDialogueIds.includes(block.id);
            const emoji = getCharacterEmoji(block.speakerId || 'narrator', novel.characters);
            const consistency = block.attributes.consistencyScore || 100;
            const isProcessing = processingBlockIds.includes(block.id);
            const isDragOver = dragOverId === block.id;

            return (
              <div
                key={block.id}
                data-id={block.id}
                className={`
                  relative rounded px-2 -mx-2 transition-all duration-200 cursor-text overflow-hidden
                  ${isHighlight ? 'bg-opacity-20' : ''}
                  ${isSelected ? 'ring-2 ring-blue-500 ring-offset-2' : ''}
                  ${isDragOver ? 'ring-2 ring-blue-400 bg-blue-50' : 'hover:bg-slate-50'}
                  ${isProcessing ? 'bg-slate-50' : ''}
                `}
                style={{ backgroundColor: isHighlight ? `${speaker?.color}20` : undefined }}
                onClick={(e) => { e.stopPropagation(); selectDialogue(block.id); }}
                onDragOver={(e) => handleDragOver(e, block.id)}
                onDragLeave={() => setDragOverId(null)}
                onDrop={(e) => handleDrop(e, block.id)}
              >
                {isProcessing && (
                  <div className="absolute inset-0 bg-white/60 z-50 flex items-center justify-center backdrop-blur-[1px]">
                    <div className="w-full h-full bg-gradient-to-r from-transparent via-white/80 to-transparent animate-shimmer absolute top-0 -left-full" />
                  </div>
                )}

                {(isHighlight || isSelected) && speaker && (
                  <div className="absolute -left-20 top-1 text-[10px] text-right w-16 font-bold truncate opacity-50 select-none">
                    {speaker.name}
                  </div>
                )}

                {isSelected && (
                  <div className="absolute -top-6 left-0 z-50">
                    <select
                      value={block.speakerId || ''}
                      onChange={(e) => { e.stopPropagation(); updateBlockSpeaker(block.id, e.target.value); }}
                      onClick={(e) => e.stopPropagation()}
                      className="text-[10px] px-2 py-0.5 rounded border border-slate-300 bg-white shadow-sm hover:border-blue-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                    >
                      <option value="">Select speaker...</option>
                      {novel.characters.map(char => (
                        <option key={char.id} value={char.id}>{char.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {isDragOver && !isProcessing && (
                  <div className="absolute right-2 top-1 pointer-events-none">
                    <Paintbrush className="text-blue-500 animate-bounce" size={14} />
                  </div>
                )}

                <span className="select-none relative z-50" style={{ marginRight: 3 }}>{emoji}</span>
                <span className="text-slate-400 select-none">"</span>
                <span
                  contentEditable={!isProcessing}
                  suppressContentEditableWarning
                  onBlur={(e) => handleBlur(e, block.id)}
                  className={`
                    focus:outline-none
                    ${consistency < 70 ? 'decoration-wavy underline decoration-red-400' : ''}
                    ${isProcessing ? 'opacity-50 blur-[1px]' : ''}
                  `}
                >
                  {block.text}
                </span>
                <span className="text-slate-400 select-none">"</span>
              </div>
            );
          })}
        </div>
        <div className="h-32" />
      </div>
      <style>{`
        @keyframes shimmer { 100% { transform: translateX(200%); } }
        .animate-shimmer { animation: shimmer 1.5s infinite; }
      `}</style>
    </div>
  );
};
