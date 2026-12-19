// Plays one voice note (phone app version, using expo-audio).
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';

export function useVoicePlayer(uri) {
  const player = useAudioPlayer({ uri });
  const s = useAudioPlayerStatus(player);
  return {
    id: player,
    playing: !!s.playing,
    currentTime: s.currentTime || 0,
    duration: s.duration || 0,
    finished: !!s.didJustFinish,
    failed: false,
    play: () => {
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      player.play();
    },
    pause: () => player.pause(),
    seekTo: (sec) => player.seekTo(sec),
    setRate: (r) => player.setPlaybackRate(r),
  };
}
