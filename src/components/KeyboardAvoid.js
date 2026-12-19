import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, KeyboardAvoidingView, Keyboard, Platform, Dimensions } from 'react-native';

// React Native's KeyboardAvoidingView only knows where it sits inside its parent, not on the
// screen. Under a header that means the keyboard still covers the bottom of the screen by about
// the header's height. This one measures where it really starts on screen and tells
// KeyboardAvoidingView, so the message box always sits right on top of the keyboard.
export default function KeyboardAvoid({ style, children, ...rest }) {
  const ref = useRef(null);
  const [offset, setOffset] = useState(0);

  const measure = useCallback(() => {
    ref.current?.measureInWindow?.((x, y) => {
      if (Number.isFinite(y)) setOffset((o) => (Math.abs(o - y) > 1 ? y : o));
    });
  }, []);

  // Measure again whenever the keyboard opens (the header can change size).
  useEffect(() => {
    const sub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', measure);
    return () => sub.remove();
  }, [measure]);

  if (Platform.OS === 'web') return <KeyboardAvoidingView style={style} {...rest}>{children}</KeyboardAvoidingView>;

  // The outer View is what gets measured; the keyboard box inside fills it.
  return (
    <View ref={ref} onLayout={measure} collapsable={false} style={[{ flex: 1 }, style]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={offset} {...rest}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

// True while the keyboard is up, so screens can drop the extra space kept for the phone's nav bar.
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

// How many pixels the keyboard covers the bottom of `ref`.
// Absolute bars ignore KeyboardAvoidingView padding, so they use this to lift themselves.
export function useKeyboardOverlap(ref) {
  const [overlap, setOverlap] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;

    const onShow = (e) => {
      const keyboardHeight = e.endCoordinates?.height ?? 0;
      const node = ref?.current;
      if (!node || !keyboardHeight) {
        setOverlap(0);
        return;
      }
      node.measureInWindow?.((x, y, w, h) => {
        const screenH = Dimensions.get('window').height;
        setOverlap(Math.max(0, y + h - (screenH - keyboardHeight)));
      });
    };
    const onHide = () => setOverlap(0);
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', onShow);
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', onHide);
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ref]);

  return overlap;
}
