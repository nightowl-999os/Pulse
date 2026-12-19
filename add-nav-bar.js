// Adds the bottom bar / side rail and the "Navigation style" setting.
// Run it from your pulse folder:   node add-nav-bar.js
// It backs up App.js and SettingsScreen.js first, and changes nothing if anything looks different.
const fs = require('fs');
const path = require('path');

const files = {
  app: 'App.js',
  settings: path.join('src', 'screens', 'SettingsScreen.js'),
};
for (const f of Object.values(files)) {
  if (!fs.existsSync(f)) {
    console.log('Could not find ' + f + '. Run this from inside your pulse folder.');
    process.exit(1);
  }
}
for (const f of ['NavChrome.js'].map((n) => path.join('src', 'components', n)).concat([path.join('src', 'context', 'NavStyleContext.js')])) {
  if (!fs.existsSync(f)) {
    console.log('Missing ' + f + '. Copy the src folder from the zip into your pulse folder first.');
    process.exit(1);
  }
}

let app = fs.readFileSync(files.app, 'utf8');
let settings = fs.readFileSync(files.settings, 'utf8');
if (app.includes('NavChrome') || settings.includes('useNavStyle')) {
  console.log('The navigation bar is already added. Nothing to do.');
  process.exit(0);
}

const appEdits = [
  [
    `import { ThemeProvider, useAppTheme } from './src/context/ThemeContext';`,
    `import { ThemeProvider, useAppTheme } from './src/context/ThemeContext';
import { NavStyleProvider } from './src/context/NavStyleContext';
import NavChrome from './src/components/NavChrome';`,
  ],
  [
    `const navigationRef = createNavigationContainerRef();`,
    `const navigationRef = createNavigationContainerRef();
// The name of the screen you are on, so the bottom bar knows when to show.
const RouteContext = React.createContext(null);`,
  ],
  [
    `  const { session, loading, profile, awaitingCode, addingAccount } = useAuth();`,
    `  const { session, loading, profile, awaitingCode, addingAccount } = useAuth();
  const routeName = React.useContext(RouteContext);`,
  ],
  [
    `    <Stack.Navigator screenOptions={() => ({ ...screenOptions, contentStyle: { backgroundColor: colors.base } })}>`,
    `    <NavChrome route={signedIn ? routeName : null} navigationRef={navigationRef}>
    <Stack.Navigator screenOptions={() => ({ ...screenOptions, contentStyle: { backgroundColor: colors.base } })}>`,
  ],
  [
    `    </Stack.Navigator>
    </>`,
    `    </Stack.Navigator>
    </NavChrome>
    </>`,
  ],
  [
    `  const { version, ready } = useAppTheme();
  if (!ready) return <Splash />;`,
    `  const { version, ready } = useAppTheme();
  const [routeName, setRouteName] = React.useState(null);
  if (!ready) return <Splash />;`,
  ],
  [
    `      onStateChange={(state) => {
        savedNavState = state;
      }}
    >
      <Root />
    </NavigationContainer>`,
    `      onReady={() => setRouteName(navigationRef.getCurrentRoute()?.name ?? null)}
      onStateChange={(state) => {
        savedNavState = state;
        setRouteName(navigationRef.getCurrentRoute()?.name ?? null);
      }}
    >
      <RouteContext.Provider value={routeName}>
        <Root />
      </RouteContext.Provider>
    </NavigationContainer>`,
  ],
  [`                <ThemedNavigation />`, `                <NavStyleProvider>
                  <ThemedNavigation />
                </NavStyleProvider>`],
];

const settingsEdits = [
  [
    `import AsyncStorage from '@react-native-async-storage/async-storage';`,
    `import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavStyle } from '../context/NavStyleContext';`,
  ],
  [
    `export default function SettingsScreen({ navigation }) {`,
    `// A setting with a few buttons you tap, always visible (no hidden menus).
function ChoiceRow({ icon, tint = gradients.primary, label, sub, options, value, onChange, last }) {
  return (
    <View style={[styles.row, !last && styles.divider, { flexWrap: 'wrap' }]}>
      <Gradient colors={tint} style={styles.rowIcon}>
        <Icon name={icon} size={17} color="#fff" />
      </Gradient>
      <View style={{ flex: 1, minWidth: 120 }}>
        <Txt weight="semibold" size={15}>{label}</Txt>
        {sub ? <Txt size={12} color={colors.textDim}>{sub}</Txt> : null}
      </View>
      <View style={styles.seg}>
        {options.map((o) => (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            style={[styles.segBtn, value === o.id && styles.segOn]}
            accessibilityLabel={label + ': ' + o.label}
          >
            <Txt weight="semibold" size={12} color={value === o.id ? '#fff' : colors.textDim}>{o.label}</Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function SettingsScreen({ navigation }) {`,
  ],
  [
    `  const { isAura, auraUntil, ghost } = useAura();`,
    `  const { isAura, auraUntil, ghost } = useAura();
  const { navStyle, setNavStyle } = useNavStyle();`,
  ],
  [
    `          {Platform.OS !== 'web' ? (
            <Row icon="pulse" label="App icon" tint={gradients.cool} onPress={() => navigation.navigate('AppIcon')} />
          ) : null}`,
    `          {Platform.OS !== 'web' ? (
            <Row icon="pulse" label="App icon" tint={gradients.cool} onPress={() => navigation.navigate('AppIcon')} />
          ) : null}
          <ChoiceRow
            icon="apps"
            tint={gradients.mint}
            label="Navigation style"
            sub="Auto uses a bottom bar on phones and a side rail on tablets"
            options={[{ id: 'auto', label: 'Auto' }, { id: 'bar', label: 'Bar' }, { id: 'rail', label: 'Rail' }]}
            value={navStyle}
            onChange={setNavStyle}
          />`,
  ],
  [
    `  rowIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});`,
    `  rowIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 12, padding: 3, gap: 2 },
  segBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  segOn: { backgroundColor: '#7B5CFF' },
});`,
  ],
];

function check(text, edits, name) {
  for (const [find] of edits) {
    const n = text.split(find).length - 1;
    if (n !== 1) {
      console.log('Stopped, nothing changed. This part of ' + name + ' looks different from what I expected:');
      console.log(find.split('\n')[0]);
      console.log('(found ' + n + ' times). Send me your ' + name + ' and I will fix it.');
      process.exit(1);
    }
  }
}
check(app, appEdits, 'App.js');
check(settings, settingsEdits, 'SettingsScreen.js');

fs.writeFileSync(files.app + '.backup', app);
fs.writeFileSync(files.settings + '.backup', settings);
for (const [f, r] of appEdits) app = app.replace(f, () => r);
for (const [f, r] of settingsEdits) settings = settings.replace(f, () => r);
fs.writeFileSync(files.app, app);
fs.writeFileSync(files.settings, settings);
console.log('Done. Bottom bar, side rail and the Navigation style setting are added.');
console.log('Backups: App.js.backup and SettingsScreen.js.backup');
