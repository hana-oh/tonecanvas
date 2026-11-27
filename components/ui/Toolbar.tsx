
import React from 'react';
import { useStore } from '../../store';
import { MousePointer2, Paintbrush, MoveHorizontal, Wand2, Eraser, Layers, FileText, Activity } from 'lucide-react';
import { ActiveTool } from '../../types';

export const Toolbar: React.FC = () => {
    const { activeTool, setActiveTool, layers, toggleLayer } = useStore();

    const tools: { id: ActiveTool; icon: any; label: string }[] = [
        { id: 'cursor', icon: MousePointer2, label: 'Select' },
        { id: 'brush', icon: Paintbrush, label: 'Tone Brush' },
        { id: 'resize', icon: MoveHorizontal, label: 'Elastic Box' },
        { id: 'smudge', icon: Eraser, label: 'Smudge' },
        { id: 'wand', icon: Wand2, label: 'Magic Wand' },
    ];

    return (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/90 backdrop-blur text-white px-4 py-2 rounded-full shadow-2xl z-50 flex items-center gap-6 border border-slate-700">
            {/* Tool Selection */}
            <div className="flex items-center gap-1">
                {tools.map(tool => (
                    <button
                        key={tool.id}
                        onClick={() => setActiveTool(tool.id)}
                        className={`p-2 rounded-full transition-all relative group ${activeTool === tool.id ? 'bg-blue-600 text-white shadow-lg scale-110' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
                        title={tool.label}
                    >
                        <tool.icon size={18} />
                        <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                            {tool.label}
                        </span>
                    </button>
                ))}
            </div>

            <div className="w-px h-6 bg-slate-700" />

            {/* Layer Toggles */}
            <div className="flex items-center gap-2">
                <button 
                    onClick={() => toggleLayer('subtext')}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all border ${layers.subtext ? 'bg-indigo-500/20 border-indigo-500 text-indigo-300' : 'border-transparent text-slate-500 hover:bg-slate-800'}`}
                >
                    <Layers size={14} /> Subtext
                </button>
                <button 
                    onClick={() => toggleLayer('heatmap')}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all border ${layers.heatmap ? 'bg-red-500/20 border-red-500 text-red-300' : 'border-transparent text-slate-500 hover:bg-slate-800'}`}
                >
                    <Activity size={14} /> Heatmap
                </button>
            </div>
        </div>
    );
};
