// Plays one voice note in the browser with a plain <audio> element.
// Why not expo-audio here: iPhones (Safari) only play sound when play() runs straight away from the
// tap, with nothing awaited first, and they mute sound that goes through Web Audio when the phone's
// silent switch is on. A plain audio element started directly from the tap avoids both.
import { useEffect, useRef, useState } from 'react';

export function useVoicePlayer(uri) {
  const ref = useRef(null);
  const [s, setS] = useState({ playing: false, currentTime: 0, duration: 0, finished: false, failed: false });

  useEffect(() => {
    const a = new Audio();
    a.preload = 'metadata';
    a.setAttribute('playsinline', '');
    a.src = uri;
    ref.current = a;
    const update = () =>
      setS((prev) => ({
        playing: !a.paused && !a.ended,
        currentTime: a.currentTime || 0,
        duration: Number.isFinite(a.duration) ? a.duration : 0,
        finished: a.ended,
        failed: prev.failed,
      }));
    const fail = () => setS((prev) => ({ ...prev, playing: false, failed: true }));
    const events = ['play', 'playing', 'pause', 'timeupdate', 'loadedmetadata', 'durationchange', 'ended', 'seeked'];
    events.forEach((e) => a.addEventListener(e, update));
    a.addEventListener('error', fail);
    return () => {
      events.forEach((e) => a.removeEventListener(e, update));
      a.removeEventListener('error', fail);
      a.pause();
      a.removeAttribute('src');
      a.load();
      ref.current = null;
    };
  }, [uri]);

  return {
    id: ref,
    ...s,
    play: () => {
      const a = ref.current;
      if (!a) return;
      setS((prev) => ({ ...prev, failed: false }));
      const p = a.play(); // must happen right inside the tap for iPhones
      if (p?.catch) {
        p.catch((e) => {
          if (e?.name !== 'AbortError') setS((prev) => ({ ...prev, playing: false, failed: true }));
        });
      }
    },
    pause: () => ref.current?.pause(),
    seekTo: (sec) => {
      if (ref.current) ref.current.currentTime = sec;
    },
    setRate: (r) => {
      if (!ref.current) return;
      ref.current.playbackRate = r;
      ref.current.preservesPitch = true;
    },
  };
}
