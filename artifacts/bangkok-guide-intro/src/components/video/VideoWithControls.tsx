import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Repeat, Volume2, VolumeX } from 'lucide-react';
import VideoTemplate, { SCENE_DURATIONS } from './VideoTemplate';
import { useSceneControls } from './useSceneControls';

const SCENE_DETAILS = [
  { title: 'Bangkok guide home', filePath: 'src/components/video/scenes/Scene1.tsx' },
  { title: 'Metro route planner', filePath: 'src/components/video/scenes/Scene2.tsx' },
  { title: 'Hotels, dining, markets and sights', filePath: 'src/components/video/scenes/Scene3.tsx' },
  { title: 'Area guides and trip planning', filePath: 'src/components/video/scenes/Scene4.tsx' },
  { title: 'Traveler community and photos', filePath: 'src/components/video/scenes/Scene5.tsx' },
  { title: 'Bangkok Transit Guide', filePath: 'src/components/video/scenes/Scene6.tsx' },
];

function formatTime(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function VideoWithControls() {
  const isIframed = typeof window !== 'undefined' && window.self !== window.top;
  const [muted, setMuted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [tapPinned, setTapPinned] = useState(false);
  const sensorRef = useRef<HTMLDivElement | null>(null);
  const {
    sceneKeys, activeIndex, locked, paused, mountKey, tick, durations,
    activeDuration, activeStartTime, totalDuration, onSceneChange, jumpTo, toggleLock, togglePause,
  } = useSceneControls(SCENE_DURATIONS);
  const handleJumpTo = useCallback((index: number) => {
    jumpTo(index);
    const detail = SCENE_DETAILS[index];
    if (detail) window.parent.postMessage({
      type: 'REPLIT_VIDEO_SCENE_SELECTED',
      payload: { sceneIndex: index, sceneCount: sceneKeys.length, sceneTitle: detail.title, filePath: detail.filePath, lineNumber: 1 },
    }, '*');
  }, [jumpTo, sceneKeys.length]);
  const [elapsed, setElapsed] = useState(0);
  const elapsedBaseRef = useRef(0);
  useEffect(() => { setElapsed(0); elapsedBaseRef.current = 0; }, [tick]);
  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed(elapsedBaseRef.current + performance.now() - start), 60);
    return () => { window.clearInterval(timer); elapsedBaseRef.current += performance.now() - start; };
  }, [paused, tick]);
  useEffect(() => {
    if (!(collapsed && tapPinned)) return;
    const outside = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && sensorRef.current && !sensorRef.current.contains(event.target as Node)) setTapPinned(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [collapsed, tapPinned]);

  if (!isIframed) return <VideoTemplate />;
  const visible = !collapsed || hovering || tapPinned;
  const totalElapsed = Math.min(totalDuration, activeStartTime + Math.min(elapsed, activeDuration));
  return (
    <div className="relative h-screen w-full">
      <VideoTemplate key={mountKey} durations={durations} loop paused={paused} muted={muted} onSceneChange={onSceneChange} />
      <div ref={sensorRef} className="absolute bottom-0 left-0 right-0 z-50 flex flex-col justify-end" style={{ height: '25%' }}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovering(true); }}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHovering(false); }}
        onPointerDown={(event) => { if (event.pointerType !== 'mouse' && collapsed) setTapPinned(true); }}>
        <div className="flex-1 w-full" aria-hidden="true" />
        <div className={`flex items-center gap-3 border-t border-white/15 bg-[#122a42]/90 px-5 py-3 text-[#f4eedf] backdrop-blur-sm transition-all duration-200 ${visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0'}`} aria-hidden={!visible}>
          <button type="button" onClick={togglePause} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white" aria-label={paused ? 'Play' : 'Pause'}>
            {paused ? <Play size={21} /> : <Pause size={21} />}
          </button>
          <button type="button" onClick={toggleLock} className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${locked ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10'}`} aria-label={locked ? 'Loop current scene: on' : 'Loop current scene: off'} aria-pressed={locked}><Repeat size={20} /></button>
          <button type="button" onClick={() => setMuted((value) => !value)} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white" aria-label={muted ? 'Unmute audio' : 'Mute audio'}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
          <div className="h-8 w-px bg-white/20" />
          <div className="flex flex-1 items-center gap-1.5">
            {sceneKeys.map((key, index) => {
              const progress = index === activeIndex ? Math.min(1, elapsed / activeDuration) : index < activeIndex ? 1 : 0;
              return <button key={key} type="button" onClick={() => handleJumpTo(index)} aria-label={`Jump to scene ${index + 1}`} aria-current={index === activeIndex ? 'true' : undefined} className="relative h-2.5 min-w-2 flex-1 overflow-hidden rounded-full bg-white/20">
                <span className="absolute inset-y-0 left-0 rounded-full bg-[#e3a45d]" style={{ width: `${progress * 100}%` }} />
              </button>;
            })}
          </div>
          <span className="shrink-0 font-mono text-sm text-white/70">{activeIndex + 1}/{sceneKeys.length}</span>
          <span className="min-w-[9ch] shrink-0 text-right font-mono text-sm tabular-nums text-white/80">{formatTime(totalElapsed)} / {formatTime(totalDuration)}</span>
          <button type="button" onClick={() => { setCollapsed((value) => !value); setHovering(false); setTapPinned(false); }} className="grid h-11 w-11 shrink-0 place-items-center text-white/70 hover:text-white" aria-label={collapsed ? 'Show controls' : 'Hide controls'} aria-expanded={!collapsed}>{collapsed ? <ChevronUp size={24} /> : <ChevronDown size={24} />}</button>
        </div>
      </div>
    </div>
  );
}
