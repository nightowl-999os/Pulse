import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import { LinearGradient as Grad } from 'expo-linear-gradient';
import Txt from './Txt';
import { AuraGem } from './AuraTag';
import { useAuraOf, useAuraBadgeOf } from '../context/AuraContext';

// The Pulse app icon in miniature.
function PulseLogo({ size = 16 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id="pulseLogo" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#6C5CFF" />
          <Stop offset="0.5" stopColor="#B04CFF" />
          <Stop offset="1" stopColor="#FF4F9A" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="24" height="24" rx="6.5" fill="url(#pulseLogo)" />
      <Path d="M7.2 5.3h9.6a3.2 3.2 0 0 1 3.2 3.2v5.1a3.2 3.2 0 0 1-3.2 3.2h-6.3l-3.9 2.7.8-2.7a3.2 3.2 0 0 1-3.4-3.2V8.5a3.2 3.2 0 0 1 3.2-3.2Z" fill="#fff" />
      <Path d="M7 11.2h2.3l1.3-2.6 2 5 1.4-3.3.9 1H17" stroke="#9B4DFF" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

const LABELS = { ceo: 'CEO', founder: 'FOUNDER', team: 'TEAM' };

// Shown after special accounts' names: the Pulse logo, plus a small tag for staff.
// userId (or aura) adds the ✦ gem for Pulse Aura members.
export default function NameBadge({ badge, size = 16, userId, aura, auraBadge }) {
  const auraFromId = useAuraOf(aura === undefined ? userId : null);
  const badgeFromId = useAuraBadgeOf(auraBadge === undefined ? userId : null);
  const auraOn = aura ?? auraFromId;
  const myPick = auraBadge !== undefined ? auraBadge : badgeFromId;
  if (!badge && !auraOn) return null;
  const label = LABELS[badge];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 2 }}>
      {badge ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityLabel={label ? `Pulse ${label}` : 'Verified'}>
          <PulseLogo size={size} />
          {label ? (
            <Grad
              colors={['#FFC24B', '#FF7A59']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5 }}
            >
              <Txt weight="extrabold" size={Math.round(size * 0.6)} color="#fff" style={{ lineHeight: Math.round(size * 0.85), letterSpacing: 0.6 }}>
                {label}
              </Txt>
            </Grad>
          ) : null}
        </View>
      ) : null}
      {auraOn ? <AuraGem size={size} badge={myPick} /> : null}
    </View>
  );
}
