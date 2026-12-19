import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// How the main tabs (Chats, Moments, Syncs) are laid out: 'auto', 'bar' (bottom bar) or 'rail' (side rail).
const KEY = 'pulse.navStyle.v1';
const Ctx = createContext({ navStyle: 'auto', setNavStyle: () => {} });

export function NavStyleProvider({ children }) {
  const [navStyle, setStyle] = useState('auto');
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === 'auto' || v === 'bar' || v === 'rail') setStyle(v);
      })
      .catch(() => {});
  }, []);
  const setNavStyle = useCallback((v) => {
    setStyle(v);
    AsyncStorage.setItem(KEY, v).catch(() => {});
  }, []);
  const value = useMemo(() => ({ navStyle, setNavStyle }), [navStyle, setNavStyle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useNavStyle = () => useContext(Ctx);
