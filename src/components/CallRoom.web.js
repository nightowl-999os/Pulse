import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Room, RoomEvent, Track } from 'livekit-client';
import Txt from './Txt';

// Calls in the browser, using LiveKit's web library. Joins the same rooms as the phone app,
// so web ↔ phone calls work. Same props as the phone version.
export const available = true;

const fill = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', background: '#000' };
const pip = {
  position: 'absolute', top: 110, right: 16, width: 140, height: 200, objectFit: 'cover', borderRadius: 18,
  border: '2px solid rgba(255,255,255,0.35)', background: '#000', transform: 'scaleX(-1)', zIndex: 2,
};

export default function CallRoom({ url, token, video, onLeave, renderControls }) {
  const roomRef = useRef(null);
  const remoteVideo = useRef(null);
  const localVideo = useRef(null);
  const audioEls = useRef([]);
  const left = useRef(false);

  const [joined, setJoined] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(!!video);
  const [remoteVisible, setRemoteVisible] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const attachLocal = () => {
    const pub = roomRef.current?.localParticipant.getTrackPublication(Track.Source.Camera);
    if (pub?.track && localVideo.current) pub.track.attach(localVideo.current);
  };

  useEffect(() => {
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    const leave = (why, detail) => {
      if (left.current) return;
      left.current = true;
      onLeave(why, detail);
    };

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Video && remoteVideo.current) {
        track.attach(remoteVideo.current);
        setRemoteVisible(true);
      }
      if (track.kind === Track.Kind.Audio) {
        const el = track.attach();
        el.autoplay = true;
        document.body.appendChild(el);
        audioEls.current.push(el);
      }
    });
    room.on(RoomEvent.TrackUnsubscribed, (track) => {
      track.detach().forEach((el) => {
        if (el.tagName === 'AUDIO') el.remove();
      });
      if (track.kind === Track.Kind.Video) setRemoteVisible(false);
    });
    room.on(RoomEvent.ParticipantConnected, () => setJoined(true));
    room.on(RoomEvent.ParticipantDisconnected, () => {
      if (room.remoteParticipants.size === 0) leave('peer-left');
    });
    room.on(RoomEvent.Disconnected, (reason) => leave('disconnected', reason));
    room.on(RoomEvent.LocalTrackPublished, (pub) => {
      if (pub.track?.kind === Track.Kind.Video && localVideo.current) pub.track.attach(localVideo.current);
    });
    // Browsers sometimes block sound until you click something.
    room.on(RoomEvent.AudioPlaybackStatusChanged, () => setAudioBlocked(!room.canPlaybackAudio));

    (async () => {
      try {
        await room.connect(url, token);
        setJoined(room.remoteParticipants.size > 0);
        await room.localParticipant.setMicrophoneEnabled(true);
        if (video) await room.localParticipant.setCameraEnabled(true);
        setAudioBlocked(!room.canPlaybackAudio);
      } catch (e) {
        console.warn('Call connection failed', e);
        leave('error', e);
      }
    })();

    return () => {
      left.current = true;
      audioEls.current.forEach((el) => el.remove());
      room.disconnect();
    };
  }, []);

  useEffect(() => {
    if (camOn) setTimeout(attachLocal, 50);
  }, [camOn]);

  const controls = {
    joined,
    micOn,
    camOn,
    toggleMic: async () => {
      await roomRef.current?.localParticipant.setMicrophoneEnabled(!micOn);
      setMicOn(!micOn);
    },
    toggleCam: async () => {
      await roomRef.current?.localParticipant.setCameraEnabled(!camOn);
      setCamOn(!camOn);
    },
    // Switch to the next camera, if the computer has more than one.
    flip: async () => {
      const room = roomRef.current;
      if (!room) return;
      const cams = await Room.getLocalDevices('videoinput');
      if (cams.length < 2) return;
      const current = room.getActiveDevice('videoinput');
      const i = cams.findIndex((c) => c.deviceId === current);
      await room.switchActiveDevice('videoinput', cams[(i + 1) % cams.length].deviceId);
    },
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {video ? <video ref={remoteVideo} autoPlay playsInline style={{ ...fill, display: remoteVisible ? 'block' : 'none' }} /> : null}
      {video ? <video ref={localVideo} autoPlay playsInline muted style={{ ...pip, display: camOn ? 'block' : 'none' }} /> : null}
      {audioBlocked && (
        <Pressable onPress={() => roomRef.current?.startAudio().then(() => setAudioBlocked(false))} style={styles.audioBtn}>
          <Txt weight="bold" size={14} color="#fff">🔊 Tap to turn on sound</Txt>
        </Pressable>
      )}
      {renderControls(controls)}
    </View>
  );
}

const styles = StyleSheet.create({
  audioBtn: {
    position: 'absolute', top: 60, alignSelf: 'center', zIndex: 3, paddingHorizontal: 18, paddingVertical: 10,
    borderRadius: 999, backgroundColor: 'rgba(255,79,154,0.9)',
  },
});
