import React, { useEffect, useState } from 'react';
import { View, Platform, StyleSheet } from 'react-native';
import {
  AudioSession, LiveKitRoom, useTracks, VideoTrack, isTrackReference, useLocalParticipant, useRoomContext, registerGlobals,
} from '@livekit/react-native';
import { Track, RoomEvent } from 'livekit-client';

// Sets up the phone's video/audio engine for LiveKit. Only runs when a call actually starts.
registerGlobals();

export const available = true;

function Stage({ video, onLeave, renderControls }) {
  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const remoteCam = tracks.find((t) => isTrackReference(t) && !t.participant.isLocal);
  const localCam = tracks.find((t) => isTrackReference(t) && t.participant.isLocal);
  const [joined, setJoined] = useState(false);
  const [front, setFront] = useState(true);
  // Speaker / earpiece (Android). Video calls start on the speaker, voice calls at your ear.
  const canSpeaker = Platform.OS === 'android' && typeof AudioSession.selectAudioOutput === 'function';
  const [speakerOn, setSpeakerOn] = useState(!!video);
  useEffect(() => {
    if (!canSpeaker) return;
    Promise.resolve(AudioSession.selectAudioOutput(video ? 'speaker' : 'earpiece')).catch(() => {});
  }, []);

  useEffect(() => {
    if (!room) return;
    const check = () => setJoined(room.remoteParticipants.size > 0);
    const left = () => {
      if (room.remoteParticipants.size === 0) onLeave('peer-left');
    };
    check();
    room.on(RoomEvent.ParticipantConnected, check);
    room.on(RoomEvent.ParticipantDisconnected, left);
    return () => {
      room.off(RoomEvent.ParticipantConnected, check);
      room.off(RoomEvent.ParticipantDisconnected, left);
    };
  }, [room]);

  const controls = {
    joined,
    micOn: isMicrophoneEnabled,
    camOn: isCameraEnabled,
    canSpeaker,
    speakerOn,
    toggleSpeaker: async () => {
      const next = !speakerOn;
      try {
        await AudioSession.selectAudioOutput(next ? 'speaker' : 'earpiece');
        setSpeakerOn(next);
      } catch {}
    },
    toggleMic: () => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled),
    toggleCam: () => localParticipant.setCameraEnabled(!isCameraEnabled),
    flip: async () => {
      const pub = localParticipant.getTrackPublication(Track.Source.Camera);
      await pub?.track?.restartTrack({ facingMode: front ? 'environment' : 'user' });
      setFront(!front);
    },
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {video && remoteCam && isTrackReference(remoteCam) ? (
        <VideoTrack trackRef={remoteCam} style={StyleSheet.absoluteFill} objectFit="cover" />
      ) : null}
      {video && isCameraEnabled && localCam && isTrackReference(localCam) ? (
        <View style={styles.pip}>
          <VideoTrack trackRef={localCam} style={StyleSheet.absoluteFill} objectFit="cover" mirror={front} zOrder={1} />
        </View>
      ) : null}
      {renderControls(controls)}
    </View>
  );
}

// Connects to the call's room and shows the video. renderControls(controls) draws the buttons.
export default function CallRoom({ url, token, video, onLeave, renderControls }) {
  useEffect(() => {
    AudioSession.startAudioSession();
    return () => {
      AudioSession.stopAudioSession();
    };
  }, []);

  return (
    <LiveKitRoom
      serverUrl={url}
      token={token}
      connect
      audio
      video={video}
      options={{ adaptiveStream: { pixelDensity: 'screen' } }}
      onDisconnected={(reason) => onLeave('disconnected', reason)}
      onError={(e) => onLeave('error', e)}
    >
      <Stage video={video} onLeave={onLeave} renderControls={renderControls} />
    </LiveKitRoom>
  );
}

const styles = StyleSheet.create({
  pip: {
    position: 'absolute', top: 96, right: 16, width: 116, height: 170, borderRadius: 22, overflow: 'hidden',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)', backgroundColor: '#000',
  },
});
