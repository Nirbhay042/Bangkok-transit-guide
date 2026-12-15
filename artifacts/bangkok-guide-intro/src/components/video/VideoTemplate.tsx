// Video Template - Replace ReplitLoadingScene with your scenes

import { useEffect, useRef } from 'react';
import type { ComponentType } from 'react';
import { AnimatePresence } from 'framer-motion';
import { VideoCanvas, type VideoAspectRatio, useVideoAudio, useVideoPlayer, VideoPausedContext } from '@/lib/video';
import { Scene1 } from './scenes/Scene1';
import { Scene2 } from './scenes/Scene2';
import { Scene3 } from './scenes/Scene3';
import { Scene4 } from './scenes/Scene4';
import { Scene5 } from './scenes/Scene5';
import { Scene6 } from './scenes/Scene6';

export const SCENE_DURATIONS = {
  scene1: 5000,
  scene2: 5000,
  scene3: 5000,
  scene4: 5000,
  scene5: 5000,
  scene6: 5000,
};

const VIDEO_ASPECT_RATIO: VideoAspectRatio = '16:9';
const SCENE_COMPONENTS: Record<string, ComponentType> = {
  scene1: Scene1, scene2: Scene2, scene3: Scene3, scene4: Scene4, scene5: Scene5, scene6: Scene6,
};
const SCENE_START_SEC: Record<string, number> = (() => {
  const output: Record<string, number> = {};
  let elapsed = 0;
  Object.entries(SCENE_DURATIONS).forEach(([key, duration]) => {
    output[key] = elapsed / 1000;
    elapsed += duration;
  });
  return output;
})();

type VideoTemplateProps = {
  durations?: Record<string, number>;
  loop?: boolean;
  paused?: boolean;
  muted?: boolean;
  onSceneChange?: (sceneKey: string) => void;
};

export default function VideoTemplate({ durations = SCENE_DURATIONS, loop = true, paused = false, muted = false, onSceneChange }: VideoTemplateProps = {}) {
  const { currentScene, currentSceneKey } = useVideoPlayer({ durations, loop, paused });
  const bridgeAudio = useVideoAudio();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previousSceneRef = useRef<string | null>(null);
  const baseSceneKey = currentSceneKey.replace(/_r[12]$/, '');
  const SceneComponent = SCENE_COMPONENTS[baseSceneKey];
  useEffect(() => { onSceneChange?.(currentSceneKey); }, [currentSceneKey, onSceneChange]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = 1;
    if (paused || bridgeAudio.paused) { audio.pause(); return; }
    if (previousSceneRef.current !== currentSceneKey) {
      previousSceneRef.current = currentSceneKey;
      audio.currentTime = SCENE_START_SEC[baseSceneKey] ?? 0;
    }
    audio.play().catch(() => {});
  }, [baseSceneKey, bridgeAudio.paused, currentSceneKey, muted, paused]);
  return (
    <VideoPausedContext.Provider value={paused || bridgeAudio.paused}>
      <VideoCanvas
        aspectRatio={VIDEO_ASPECT_RATIO}
        style={{ backgroundColor: 'var(--color-bg-light)' }}
      >
        <AnimatePresence mode="sync">
          {SceneComponent && <SceneComponent key={currentSceneKey} />}
        </AnimatePresence>
        <audio ref={audioRef} src={`${import.meta.env.BASE_URL}audio/composite_audio.mp3`} preload="auto" autoPlay muted={muted || bridgeAudio.muted} />
      </VideoCanvas>
    </VideoPausedContext.Provider>
  );
}
