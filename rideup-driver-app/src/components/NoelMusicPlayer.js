import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useVideoPlayer } from 'expo-video';
import { useTheme } from '../context/ThemeContext';

const BGM_SOURCE = require('../../assets/audio/noel-bgm.mp3');
// Âm lượng nền vừa phải (0.0 -> 1.0)
const BGM_VOLUME = 0.25;

function NoelMusicController() {
  const player = useVideoPlayer(BGM_SOURCE, (p) => {
    p.loop = true;
    p.volume = BGM_VOLUME;
    p.muted = false;
    try {
      p.play();
    } catch (_e) {
      // Một số trình duyệt chặn autoplay khi chưa tương tác
    }
  });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (!player) return;
      try {
        if (state === 'active') {
          player.play();
        } else if (state === 'background' || state === 'inactive') {
          player.pause();
        }
      } catch (_e) { }
    });
    return () => sub.remove();
  }, [player]);

  return null;
}

export default function NoelMusicPlayer() {
  const { isNoelTheme, soundEnabled } = useTheme();
  if (!isNoelTheme || !soundEnabled) return null;
  return <NoelMusicController />;
}
