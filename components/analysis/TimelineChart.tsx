
import React from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { useStore } from '../../store';

export const TimelineChart: React.FC = () => {
  const { novel, activeSceneIndex, activeCharacterId, setActiveScene, selectCharacter } = useStore();

  // Transform data for Stream Graph (Stacked Area)
  const data = novel.scenes.map((scene, idx) => {
    const point: any = { index: idx, name: scene.title };
    
    novel.characters.forEach(char => {
      // Logic: Character presence in blocks
      const charBlocks = scene.blocks.filter(b => b.type === 'dialogue' && b.speakerId === char.id);
      let flowValue = 0;
      
      if (charBlocks.length > 0) {
          // Intensity + Frequency
          const intensitySum = charBlocks.reduce((acc, b) => acc + (b.attributes.intensity || 5), 0);
          flowValue = (intensitySum / charBlocks.length) + (charBlocks.length * 0.5);
      } else if (scene.charactersInvolved.includes(char.id)) {
          flowValue = 2; // Passive presence
      }
      
      point[char.id] = flowValue;
    });
    return point;
  });

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-xl text-xs z-50">
          <p className="font-bold text-slate-800 mb-2 border-b border-slate-100 pb-1">{data[label]?.name || `Scene ${label + 1}`}</p>
          <div className="space-y-1">
            {payload.map((entry: any) => {
                const char = novel.characters.find(c => c.id === entry.name);
                if (!entry.value) return null;
                return (
                    <div key={entry.name} className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: char?.color || entry.color }} />
                        <span className="text-slate-600 font-medium">{char?.name}:</span>
                        <span className="text-slate-900">{entry.value.toFixed(1)}</span>
                    </div>
                )
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full h-full p-4 flex flex-col bg-slate-50">
      <div className="flex justify-between items-center mb-2">
         <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Narrative Flow & Presence</h3>
         <div className="flex gap-2">
            {novel.characters.map(c => (
                <button 
                    key={c.id}
                    onClick={() => selectCharacter(activeCharacterId === c.id ? null : c.id)}
                    className={`w-3 h-3 rounded-full transition-transform ${activeCharacterId === c.id ? 'scale-125 ring-2 ring-offset-1 ring-slate-400' : 'opacity-60 hover:opacity-100'}`}
                    style={{ backgroundColor: c.color }}
                    title={c.name}
                />
            ))}
         </div>
      </div>
      
      <div className="flex-1 min-h-0 bg-white rounded-lg border border-slate-200 shadow-sm p-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            onClick={(e: any) => {
                if (e && e.activeLabel !== undefined) setActiveScene(e.activeLabel);
            }}
            margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
          >
            <defs>
                {novel.characters.map((char, i) => (
                    <linearGradient key={char.id} id={`grad-${char.id}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={char.color} stopOpacity={0.8}/>
                        <stop offset="95%" stopColor={char.color} stopOpacity={0.1}/>
                    </linearGradient>
                ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis 
                dataKey="index" 
                stroke="#94a3b8" 
                tick={{fontSize: 10, fill: '#64748b'}} 
                tickFormatter={(val) => `Ch.${val + 1}`} 
                axisLine={false}
                tickLine={false}
                dy={10}
            />
            <YAxis hide />
            <Tooltip content={<CustomTooltip />} />
            <ReferenceLine x={activeSceneIndex} stroke="#0f172a" strokeDasharray="3 3" />
            
            {novel.characters.map(char => (
               <Area
                 key={char.id}
                 type="natural"
                 dataKey={char.id}
                 stackId="1" 
                 stroke={char.color}
                 fill={`url(#grad-${char.id})`}
                 fillOpacity={activeCharacterId && activeCharacterId !== char.id ? 0.1 : 1}
                 strokeOpacity={activeCharacterId && activeCharacterId !== char.id ? 0.2 : 1}
                 strokeWidth={2}
               />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
