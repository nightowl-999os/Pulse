import React, { memo, useMemo, useState } from 'react';
import { View, ScrollView, Pressable, ActivityIndicator, useWindowDimensions, StyleSheet } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../context/AuthContext';
import {
  avatarSvg, randomAvatar, saveAvatar, isHeadwear, styleOf,
  DEFAULT_AVATAR, DEFAULT_ADVENTURER, AVATAR_STYLES, AVATAR_TABS, GRAPHICS,
} from '../lib/avatar';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass, { Gradient } from '../components/Glass';
import Txt from '../components/Txt';
import { PrimaryButton } from '../components/ui';
import { colors, gradients } from '../theme';

const safeSvg = (recipe) => {
  try {
    return avatarSvg(recipe);
  } catch {
    return null;
  }
};

const Tile = memo(function Tile({ xml, selected, size, onPress, label }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={({ pressed }) => [styles.tile, { width: size, height: size }, selected && styles.tileOn, pressed && { transform: [{ scale: 0.94 }] }]}>
      {xml ? <SvgXml xml={xml} width={size - 10} height={size - 10} /> : <Txt size={11} color={colors.textDim}>{label}</Txt>}
      {label === 'none' ? (
        <View style={styles.noneTag}><Txt weight="bold" size={10} color="#fff">None</Txt></View>
      ) : null}
    </Pressable>
  );
});

function Swatch({ hex, selected, onPress }) {
  const clear = hex === 'transparent';
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityLabel={clear ? 'No background' : `Colour ${hex}`}>
      <View style={[styles.swatch, selected && styles.swatchOn, { backgroundColor: clear ? 'transparent' : `#${hex}` }]}>
        {clear ? <View style={styles.slash} /> : null}
      </View>
    </Pressable>
  );
}

export default function AvatarMakerScreen({ navigation }) {
  const { session, profile, refreshProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [recipe, setRecipe] = useState(() => {
    const saved = profile?.avatar_config;
    if (!saved) return randomAvatar('avataaars');
    return { ...(styleOf(saved) === 'adventurer' ? DEFAULT_ADVENTURER : DEFAULT_AVATAR), ...saved };
  });
  const styleKey = styleOf(recipe);
  const TABS = AVATAR_TABS[styleKey];
  const [tabKey, setTabKey] = useState('hair');
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[1];
  // Each style remembers its own look while you flip between them.
  const [other, setOther] = useState({});

  const switchStyle = (next) => {
    if (next === styleKey) return;
    Haptics.selectionAsync().catch(() => {});
    setOther((o) => ({ ...o, [styleKey]: recipe }));
    const remembered = other[next];
    setRecipe(remembered ?? { ...randomAvatar(next), skin: next === 'adventurer' ? 'b16a3c' : 'd08b5b', bg: recipe.bg });
    if (!AVATAR_TABS[next].some((t) => t.key === tabKey)) setTabKey('hair');
  };
  const [saving, setSaving] = useState(false);

  const set = (patch) => {
    Haptics.selectionAsync().catch(() => {});
    setRecipe((r) => ({ ...r, ...patch }));
  };

  const preview = useMemo(() => safeSvg(recipe), [recipe]);

  // Tiles show your avatar wearing each choice.
  const tileSize = Math.floor((Math.min(width, 600) - 32 - 3 * 10) / 4);
  const tiles = useMemo(() => {
    if (!tab.field) return [];
    return tab.options.map((value) => {
      const patch = { [tab.field]: value };
      // A plain look for the beard/glasses/hair tiles so the choice stands out.
      return { value, xml: safeSvg({ ...recipe, ...patch, bg: 'transparent' }) };
    });
  }, [tab, recipe]);

  const save = async () => {
    setSaving(true);
    try {
      await saveAvatar(session.user.id, recipe);
      await refreshProfile();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      navigation.goBack();
    } catch (e) {
      notify('Avatar not saved', friendlyError(e));
      setSaving(false);
    }
  };

  const shuffle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setRecipe(randomAvatar(styleKey));
  };

  return (
    <Screen>
      <ScreenHeader
        title="Your avatar"
        onBack={() => navigation.goBack()}
        right={
          <Pressable onPress={shuffle} style={styles.shuffle} accessibilityLabel="Random avatar">
            <Txt size={18}>🎲</Txt>
            <Txt weight="bold" size={13}>Shuffle</Txt>
          </Pressable>
        }
      />

      {/* Which style */}
      <View style={styles.styleSwitch}>
        {AVATAR_STYLES.map((st) => (
          <Pressable key={st.key} onPress={() => switchStyle(st.key)} style={{ flex: 1 }}>
            {styleKey === st.key ? (
              <Gradient colors={gradients.primary} horizontal style={styles.styleBtn}>
                <Txt weight="extrabold" size={14} color="#fff">{st.label}</Txt>
              </Gradient>
            ) : (
              <View style={[styles.styleBtn, styles.tabOff]}>
                <Txt weight="bold" size={14} color={colors.textDim}>{st.label}</Txt>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      {/* Big live preview */}
      <View style={styles.previewWrap}>
        <View style={[styles.preview, recipe.bg !== 'transparent' && { backgroundColor: `#${recipe.bg}` }]}>
          {preview ? (
            <SvgXml xml={preview} width={190} height={190} />
          ) : (
            <Txt size={13} color={colors.textDim} style={{ textAlign: 'center', padding: 20 }}>
              Avatars couldn’t load. Make sure the DiceBear packages are installed.
            </Txt>
          )}
        </View>
      </View>

      {/* Category tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={{ flexGrow: 0 }}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTabKey(t.key)}>
            {tab.key === t.key ? (
              <Gradient colors={gradients.primary} horizontal style={styles.tab}>
                <Txt weight="bold" size={14} color="#fff">{t.label}</Txt>
              </Gradient>
            ) : (
              <View style={[styles.tab, styles.tabOff]}>
                <Txt weight="bold" size={14} color={colors.textDim}>{t.label}</Txt>
              </View>
            )}
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110, gap: 14 }}>
        {tab.colorField && (
          <Glass radius={20} highlight={false} style={{ padding: 12 }}>
            <Txt weight="bold" size={13} color={colors.textDim} style={{ marginBottom: 10 }}>
              {tab.key === 'skin' ? 'Skin tone' : tab.key === 'bg' ? 'Background' : 'Colour'}
            </Txt>
            <View style={styles.swatches}>
              {tab.colors.map((hex) => (
                <Swatch
                  key={hex}
                  hex={hex}
                  selected={recipe[tab.colorField] === hex}
                  onPress={() => set(
                    styleKey === 'avataaars' && tab.key === 'hair' && isHeadwear(recipe.top) ? { hat: hex } : { [tab.colorField]: hex }
                  )}
                />
              ))}
            </View>
            {styleKey === 'avataaars' && tab.key === 'hair' && isHeadwear(recipe.top) ? (
              <Txt size={12} color={colors.textDim} style={{ marginTop: 8 }}>This colours your headwear.</Txt>
            ) : null}
          </Glass>
        )}

        {tab.field ? (
          <View style={styles.grid}>
            {tiles.map(({ value, xml }) => (
              <Tile key={value} xml={xml} size={tileSize} label={value} selected={recipe[tab.field] === value} onPress={() => set({ [tab.field]: value })} />
            ))}
          </View>
        ) : null}

        {styleKey === 'avataaars' && tab.key === 'outfit' && recipe.clothes === 'graphicShirt' ? (
          <Glass radius={20} highlight={false} style={{ padding: 12, gap: 10 }}>
            <Txt weight="bold" size={13} color={colors.textDim}>T-shirt print</Txt>
            <View style={styles.swatches}>
              {GRAPHICS.map((g) => (
                <Pressable key={g} onPress={() => set({ graphic: g })} style={[styles.chip, recipe.graphic === g && styles.chipOn]}>
                  <Txt weight="semibold" size={13} color={recipe.graphic === g ? '#fff' : colors.textDim}>{g}</Txt>
                </Pressable>
              ))}
            </View>
          </Glass>
        ) : null}

        <Txt size={11} color={colors.textFaint} style={{ textAlign: 'center' }}>
          {AVATAR_STYLES.find((st) => st.key === styleKey).credit}
        </Txt>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
        <PrimaryButton title="Save avatar" onPress={save} loading={saving} disabled={!preview} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  shuffle: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
    backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
  styleSwitch: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  styleBtn: { paddingVertical: 11, borderRadius: 999, alignItems: 'center' },
  previewWrap: { alignItems: 'center', paddingVertical: 14 },
  preview: {
    width: 200, height: 200, borderRadius: 100, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    backgroundColor: colors.glassStrong, borderWidth: 3, borderColor: 'rgba(255,255,255,0.25)',
  },
  tabs: { gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  tab: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  tabOff: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    backgroundColor: colors.glass, borderWidth: 2, borderColor: 'transparent',
  },
  tileOn: { borderColor: colors.pink, backgroundColor: 'rgba(255,79,154,0.14)' },
  noneTag: { position: 'absolute', bottom: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.5)' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  swatchOn: { borderWidth: 3, borderColor: '#fff', transform: [{ scale: 1.1 }] },
  slash: { position: 'absolute', left: 15, top: -4, width: 3, height: 44, backgroundColor: colors.danger, transform: [{ rotate: '45deg' }] },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
  chipOn: { backgroundColor: colors.pink, borderColor: colors.pink },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: 'rgba(11,8,32,0.85)' },
});
