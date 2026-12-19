import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

const shapes = {
  send: (c) => <Path d="M4 12 20 4l-6 16-2.6-6.4L4 12Z" fill={c} stroke={c} strokeWidth={1.6} strokeLinejoin="round" />,
  plus: (c) => <Path d="M12 5v14M5 12h14" stroke={c} strokeWidth={2.2} strokeLinecap="round" />,
  close: (c) => <Path d="M6 6l12 12M18 6 6 18" stroke={c} strokeWidth={2.2} strokeLinecap="round" />,
  forward: (c) => <Path d="M14 8l5 5-5 5M19 13h-9a5 5 0 0 0-5 5v1" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  archive: (c) => (
    <>
      <Rect x={3.5} y={4.5} width={17} height={4.5} rx={1.5} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M5 9v8.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V9M10 13h4" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  unread: (c) => (
    <>
      <Path d="M20 12.5V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h6" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
      <Circle cx={18.5} cy={5.5} r={2.6} fill={c} />
    </>
  ),
  reply: (c) => <Path d="M10 8 5 13l5 5M5 13h9a5 5 0 0 1 5 5v1" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  search: (c) => (
    <>
      <Circle cx={11} cy={11} r={6.5} stroke={c} strokeWidth={2} fill="none" />
      <Path d="m16 16 4 4" stroke={c} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  image: (c) => (
    <>
      <Rect x={3.5} y={4.5} width={17} height={15} rx={3} stroke={c} strokeWidth={2} fill="none" />
      <Circle cx={9} cy={10} r={1.8} fill={c} />
      <Path d="m4.5 17 4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
    </>
  ),
  camera: (c) => (
    <>
      <Path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-8Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
      <Circle cx={12} cy={12.5} r={3.3} stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  copy: (c) => (
    <>
      <Rect x={8} y={8} width={12} height={12} rx={2.5} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  trash: (c) => <Path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  dots: (c) => (
    <>
      <Circle cx={12} cy={5} r={1.9} fill={c} />
      <Circle cx={12} cy={12} r={1.9} fill={c} />
      <Circle cx={12} cy={19} r={1.9} fill={c} />
    </>
  ),
  flag: (c) => <Path d="M5 21V4m0 0h11l-2 4 2 4H5" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  block: (c) => (
    <>
      <Circle cx={12} cy={12} r={8} stroke={c} strokeWidth={2} fill="none" />
      <Path d="m6.5 6.5 11 11" stroke={c} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  video: (c) => (
    <>
      <Rect x={3} y={6} width={13} height={12} rx={3} stroke={c} strokeWidth={2} fill="none" />
      <Path d="m16 10.5 5-3v9l-5-3" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
    </>
  ),
  play: (c) => <Path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.4-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5Z" fill={c} />,
  pulse: (c) => <Path d="M3 12h4l2-5 3.5 10 2.5-7 1.5 2H21" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  hourglass: (c) => <Path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  grid: (c) => (
    <>
      <Rect x={4} y={4} width={7} height={7} rx={2} stroke={c} strokeWidth={2} fill="none" />
      <Rect x={13} y={4} width={7} height={7} rx={2} stroke={c} strokeWidth={2} fill="none" />
      <Rect x={4} y={13} width={7} height={7} rx={2} stroke={c} strokeWidth={2} fill="none" />
      <Rect x={13} y={13} width={7} height={7} rx={2} stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  leaf: (c) => <Path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15M5 19l7-7" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  moments: (c) => (
    <>
      <Circle cx={12} cy={12} r={8.5} stroke={c} strokeWidth={2} strokeDasharray="4 2.6" fill="none" />
      <Circle cx={12} cy={12} r={3.6} fill={c} />
    </>
  ),
  eye: (c) => (
    <>
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
      <Circle cx={12} cy={12} r={3} stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  text: (c) => <Path d="M5 6h14M12 6v13M9 19h6" stroke={c} strokeWidth={2.2} strokeLinecap="round" fill="none" />,
  zoomout: (c) => (
    <>
      <Circle cx={11} cy={11} r={6.5} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M8 11h6M16 16l4 4" stroke={c} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  group: (c) => (
    <>
      <Circle cx={9} cy={8.5} r={3.3} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
      <Circle cx={16.5} cy={9} r={2.6} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M17.5 14.2c2 .4 3.2 1.9 3.6 4.3" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  crown: (c) => <Path d="M4 17 3 7l5 4 4-6 4 6 5-4-1 10H4Z" fill={c} stroke={c} strokeWidth={1.2} strokeLinejoin="round" />,
  phone: (c) => <Path d="M6.6 3.8 9 3.4l1.6 4-2 1.4a11 11 0 0 0 6.6 6.6l1.4-2 4 1.6-.4 2.4a2 2 0 0 1-2 1.6C10 19 5 14 4.9 5.8a2 2 0 0 1 1.7-2Z" fill={c} />,
  hangup: (c) => <Path d="M3.5 13.6c4.6-4.1 12.4-4.1 17 0l-1.8 2.6-3.8-1.1-.3-2.4a10 10 0 0 0-5.2 0l-.3 2.4-3.8 1.1-1.8-2.6Z" fill={c} />,
  mic: (c) => (
    <>
      <Rect x={9} y={3} width={6} height={11} rx={3} fill={c} />
      <Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  micoff: (c) => (
    <>
      <Rect x={9} y={3} width={6} height={11} rx={3} fill={c} opacity={0.5} />
      <Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M4 4l16 16" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  camoff: (c) => (
    <>
      <Rect x={3} y={6} width={13} height={12} rx={3} stroke={c} strokeWidth={2} fill="none" opacity={0.6} />
      <Path d="m16 10.5 5-3v9l-5-3M3 3l18 18" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  flip: (c) => <Path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  pause: (c) => (
    <>
      <Rect x={6.5} y={5} width={4} height={14} rx={1.5} fill={c} />
      <Rect x={13.5} y={5} width={4} height={14} rx={1.5} fill={c} />
    </>
  ),
  sync: (c) => (
    <>
      <Circle cx={9} cy={12} r={5.5} stroke={c} strokeWidth={2} fill="none" />
      <Circle cx={15} cy={12} r={5.5} stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  sticker: (c) => (
    <>
      <Path d="M20 12.5V8a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h4.5L20 12.5Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
      <Path d="M12.5 20v-3.5a4 4 0 0 1 4-4H20" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
      <Circle cx={9} cy={10} r={1.2} fill={c} />
      <Circle cx={14} cy={10} r={1.2} fill={c} />
    </>
  ),
  edit: (c) => <Path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" stroke={c} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />,
  sparkle: (c) => <Path d="M12 3 L14 10 L21 12 L14 14 L12 21 L10 14 L3 12 L10 10 Z" fill={c} />,
  bell: (c) => (
    <>
      <Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
      <Path d="M10 20.5a2 2 0 0 0 4 0" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  belloff: (c) => (
    <>
      <Path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8" stroke={c} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
      <Path d="M10 20.5a2 2 0 0 0 4 0M4 4l16 16" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  gear: (c) => (
    <>
      <Path d="M12 2.8l1.6 2.3 2.7-.6.9 2.6 2.6.9-.6 2.7 2.3 1.6-2.3 1.6.6 2.7-2.6.9-.9 2.6-2.7-.6L12 21.2l-1.6-2.3-2.7.6-.9-2.6-2.6-.9.6-2.7L2.5 12l2.3-1.6-.6-2.7 2.6-.9.9-2.6 2.7.6L12 2.8Z" stroke={c} strokeWidth={1.8} strokeLinejoin="round" fill="none" />
      <Circle cx={12} cy={12} r={3.2} stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  palette: (c) => (
    <>
      <Path d="M12 3a9 9 0 0 0 0 18c1.3 0 2-.8 2-1.8 0-1.3-1-1.6-1-2.7 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" stroke={c} strokeWidth={2} fill="none" />
      <Circle cx={7.5} cy={11} r={1.4} fill={c} /><Circle cx={10} cy={7} r={1.4} fill={c} /><Circle cx={14.5} cy={7} r={1.4} fill={c} />
    </>
  ),
  shield: (c) => <Path d="M12 3l7 3v5c0 5-3.2 8.6-7 10-3.8-1.4-7-5-7-10V6l7-3Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />,
  info: (c) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M12 11v6M12 7.5v.01" stroke={c} strokeWidth={2.4} strokeLinecap="round" />
    </>
  ),
  logout: (c) => <Path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  user: (c) => (
    <>
      <Circle cx={12} cy={8} r={4} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M4 20c1-4 4-6 8-6s7 2 8 6" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  mail: (c) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={3} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M4 7l8 6 8-6" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
    </>
  ),
  doc: (c) => <Path d="M7 3h7l4 4v14H7V3ZM14 3v4h4M10 12h5M10 16h5" stroke={c} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />,
  check: (c) => <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={c} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  paperclip: (c) => <Path d="M20 11.5 12.4 19a5 5 0 0 1-7.1-7.1l7.8-7.8a3.4 3.4 0 0 1 4.8 4.8l-7.8 7.8a1.7 1.7 0 0 1-2.4-2.4l7.1-7.1" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  file: (c) => (
    <>
      <Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
      <Path d="M14 3v5h5" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
    </>
  ),
  at: (c) => (
    <>
      <Circle cx={12} cy={12} r={3.6} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M15.6 12v1.4a2.4 2.4 0 0 0 4.8 0V12a8.4 8.4 0 1 0-3.4 6.8" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  speaker: (c) => (
    <>
      <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5Z" fill={c} />
      <Path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" stroke={c} strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  people: (c) => (
    <>
      <Circle cx={9} cy={8.5} r={3.3} fill={c} />
      <Path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0Z" fill={c} />
      <Circle cx={17} cy={9.5} r={2.6} fill={c} opacity={0.75} />
      <Path d="M15.5 13.6a5 5 0 0 1 6.2 5.9h-5" fill={c} opacity={0.75} />
    </>
  ),
  star: (c) => <Path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" fill={c} />,
  lock: (c) => (
    <>
      <Rect x={5} y={10.5} width={14} height={10} rx={2.6} fill={c} />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke={c} strokeWidth={2.2} fill="none" />
    </>
  ),
  pin: (c) => (
    <>
      <Path d="M9 3.5h6l-1 5.5 3.5 3.5h-11L10 9 9 3.5Z" fill={c} />
      <Path d="M12 12.5V21" stroke={c} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  clock: (c) => (
    <>
      <Circle cx={12} cy={12} r={8.5} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M12 7.5V12l3 2" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  ghost: (c) => (
    <>
      <Path d="M5 20V11a7 7 0 0 1 14 0v9l-2.3-1.8L14.3 20 12 18.2 9.7 20l-2.4-1.8L5 20Z" fill={c} />
      <Circle cx={9.5} cy={11} r={1.4} fill="#0B0820" />
      <Circle cx={14.5} cy={11} r={1.4} fill="#0B0820" />
    </>
  ),
  replay: (c) => <Path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  apps: (c) => (
    <>
      <Rect x={4} y={4} width={6.5} height={6.5} rx={2.2} fill={c} />
      <Rect x={13.5} y={4} width={6.5} height={6.5} rx={3.25} fill={c} />
      <Rect x={4} y={13.5} width={6.5} height={6.5} rx={3.25} fill={c} />
      <Rect x={13.5} y={13.5} width={6.5} height={6.5} rx={2.2} fill={c} />
    </>
  ),
  warn: (c) => (
    <>
      <Path d="M12 4 21 19.5H3L12 4Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />
      <Path d="M12 10v4" stroke={c} strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx={12} cy={16.8} r={1.2} fill={c} />
    </>
  ),
  back: (c) => <Path d="M15 5 8 12l7 7" stroke={c} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  chevron: (c) => <Path d="m9 6 6 6-6 6" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  chat: (c) => <Path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill="none" />,
};

export default function Icon({ name, size = 22, color = '#fff' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {shapes[name]?.(color)}
    </Svg>
  );
}
