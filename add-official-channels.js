// Adds the "Official channels" strip to Pulse's chat list.
// Run it from your pulse folder:   node add-official-channels.js
// It makes a backup first (src\screens\ChatListScreen.js.backup) and changes nothing if anything looks different.
const fs = require('fs');
const path = require('path');

const file = path.join('src', 'screens', 'ChatListScreen.js');
if (!fs.existsSync(file)) {
  console.log('Could not find ' + file + '. Run this from inside your pulse folder.');
  process.exit(1);
}
let s = fs.readFileSync(file, 'utf8');
if (s.includes('OfficialStrip')) {
  console.log('The Official channels strip is already added. Nothing to do.');
  process.exit(0);
}

const edits = [];
const add = (find, replace) => edits.push([find, replace]);

// 1. Helper: which chats are official (the small Pulse logo badge).
add(
  `// The number on the badge; "marked unread" chats just get a dot.`,
  `// Official accounts (Pulse, Nightschool, Bolt Vault) carry the "verified" badge.
const isOfficial = (c) => !c.is_group && c.other_badge === 'verified';
// The number on the badge; "marked unread" chats just get a dot.`
);

// 2. The strip itself.
add(
  `function ChatRow({ chat, myId, online, onPress, onLongPress, moment, onOpenMoments }) {`,
  `// A small box at the top of the chat list that keeps the official accounts together.
function OfficialStrip({ items, onOpen, onLongPress, onToggle }) {
  return (
    <Glass radius={20} style={styles.offCard}>
      <View style={styles.offHead}>
        <View style={styles.offTitle}>
          <Icon name="pulse" size={13} color={colors.accent} />
          <Txt weight="semibold" size={12} color={colors.textDim}>Official channels</Txt>
        </View>
        <Pressable onPress={onToggle} hitSlop={12} style={styles.offToggle} accessibilityLabel="Expand official channels">
          <Txt weight="semibold" size={12} color={colors.textDim}>Expand</Txt>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <Icon name="chevron" size={13} color={colors.textDim} />
          </View>
        </Pressable>
      </View>
      <View style={styles.offGrid}>
        {items.map((c) => {
          const n = Number(c.unread_count) || 0;
          return (
            <Pressable
              key={c.chat_id}
              onPress={() => onOpen(c)}
              onLongPress={() => onLongPress(c)}
              delayLongPress={320}
              style={({ pressed }) => [styles.offItem, pressed && { opacity: 0.7 }]}
            >
              <View>
                <Avatar name={c.other_display_name} uri={c.other_avatar_url} userId={c.other_id} size={30} />
                {n > 0 ? (
                  <Gradient colors={gradients.primary} style={styles.offBadge}>
                    <Txt weight="extrabold" size={9} color="#fff" style={{ lineHeight: 12 }}>{n > 99 ? '99+' : n}</Txt>
                  </Gradient>
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semibold" size={12} numberOfLines={1}>{c.other_display_name}</Txt>
                <Txt size={10} color={n > 0 ? colors.accent : colors.textDim} numberOfLines={1}>{n > 0 ? n + ' new' : 'Official'}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

function ChatRow({ chat, myId, online, onPress, onLongPress, moment, onOpenMoments }) {`
);

// 3. Remember compact / expanded (versioned storage key).
add(
  `  const [statusOpen, setStatusOpen] = useState(false);`,
  `  const [statusOpen, setStatusOpen] = useState(false);
  const [compactOff, setCompactOff] = useState(true); // official channels as a small strip
  useEffect(() => {
    AsyncStorage.getItem('pulse.compactOfficials.v1').then((v) => { if (v === '0') setCompactOff(false); }).catch(() => {});
  }, []);
  const toggleOff = () =>
    setCompactOff((on) => {
      const next = !on;
      AsyncStorage.setItem('pulse.compactOfficials.v1', next ? '1' : '0').catch(() => {});
      return next;
    });`
);

// 4. Work out the strip and the list under it.
add(
  `  const newMoments = Object.entries(moments)`,
  `  const officials = useMemo(() => (chats ?? []).filter((c) => isOfficial(c) && !c.archived), [chats]);
  const stripOn = officials.length > 0 && !filter.trim() && folderId === 'all' && !showArchived;
  const compactOn = stripOn && compactOff;
  const listData = useMemo(() => (compactOn && visible ? visible.filter((c) => !isOfficial(c)) : visible), [visible, compactOn]);

  const newMoments = Object.entries(moments)`
);

// 5. Show it.
add(`          data={visible}`, `          data={listData}`);
add(
  `          ListHeaderComponent={
            <>
`,
  `          ListHeaderComponent={
            <>
            {compactOn ? <OfficialStrip items={officials} onOpen={openChat} onLongPress={setChatMenu} onToggle={toggleOff} /> : null}
            {stripOn && !compactOn ? (
              <Pressable onPress={toggleOff} hitSlop={10} style={styles.offCompact} accessibilityLabel="Compact official channels">
                <Txt weight="semibold" size={12} color={colors.textDim}>Compact channels</Txt>
                <View style={{ transform: [{ rotate: '-90deg' }] }}>
                  <Icon name="chevron" size={13} color={colors.textDim} />
                </View>
              </Pressable>
            ) : null}
`
);

// 6. Styles.
add(
  `  chipOn: { backgroundColor: '#7B5CFF' },`,
  `  chipOn: { backgroundColor: '#7B5CFF' },
  offCard: { marginHorizontal: 14, marginBottom: 10, padding: 10 },
  offHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 2 },
  offTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  offToggle: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 2 },
  offGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  offItem: { flexBasis: '30%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' },
  offBadge: { position: 'absolute', top: -5, right: -6, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  offCompact: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 2, marginHorizontal: 18, marginBottom: 6, paddingVertical: 2 },`
);

// Check every spot exists exactly once before touching anything.
for (const [find] of edits) {
  const count = s.split(find).length - 1;
  if (count !== 1) {
    console.log('Stopped, nothing changed. This part of ChatListScreen.js looks different from what I expected:');
    console.log(find.split('\n')[0]);
    console.log('(found ' + count + ' times). Send me your ChatListScreen.js and I will fix it.');
    process.exit(1);
  }
}
fs.writeFileSync(file + '.backup', s);
for (const [find, replace] of edits) s = s.replace(find, () => replace);
fs.writeFileSync(file, s);
console.log('Done. Official channels strip added. Backup saved as ' + file + '.backup');
