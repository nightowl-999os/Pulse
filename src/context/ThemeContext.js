import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyAppTheme, findAppTheme } from '../theme';

// Remembers your app theme on this phone (the key is versioned so old data never confuses it).
const KEY = 'pulse:v1:appTheme';
const ThemeContext = createContext({ themeKey: 'pulse', version: 0, ready: true, setTheme: () => {} });

export function ThemeProvider({ children }) {
  const [themeKey, setThemeKey] = useState('pulse');
  const [version, setVersion] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(KEY);
        if (saved) {
          applyAppTheme(saved);
          setThemeKey(findAppTheme(saved).key);
        }
      } catch {}
      setReady(true);
    })();
  }, []);

  // Changing the theme recolours the shared colours, then bumps `version` so the app redraws.
  const setTheme = useCallback((key) => {
    const th = applyAppTheme(key);
    setThemeKey(th.key);
    setVersion((v) => v + 1);
    AsyncStorage.setItem(KEY, th.key).catch(() => {});
  }, []);

  return <ThemeContext.Provider value={{ themeKey, version, ready, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useAppTheme = () => useContext(ThemeContext);
