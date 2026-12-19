import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { unregisterPush } from '../lib/push';
import { unregisterWebPush } from '../lib/webPush';
import { savedAccounts, rememberSession, forgetAccount, markNeedsLogin, MAX_ACCOUNTS } from '../lib/accounts';

const AuthContext = createContext(null);

// The "enter your code" step is saved on the phone, so it's still there if you leave Pulse to
// check your email and Android closes the app in the meantime.
const PENDING_KEY = 'pulse.pendingCode.v1';
const PENDING_FOR_MS = 60 * 60 * 1000; // codes last an hour
const notConfirmed = (e) => /email not confirmed/i.test(e?.message ?? '');

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  // { kind: 'signup' | 'login', email, at } while waiting for an emailed code.
  const [pendingCode, setPendingCodeState] = useState(null);
  const setPendingCode = useCallback((p) => {
    setPendingCodeState(p);
    if (p) AsyncStorage.setItem(PENDING_KEY, JSON.stringify(p)).catch(() => {});
    else AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
  }, []);
  useEffect(() => {
    AsyncStorage.getItem(PENDING_KEY)
      .then((raw) => {
        const p = raw ? JSON.parse(raw) : null;
        if (p?.email && Date.now() - (p.at ?? 0) < PENDING_FOR_MS) setPendingCodeState(p);
        else if (raw) AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
      })
      .catch(() => {});
  }, []);
  const [profile, setProfile] = useState(undefined); // undefined = loading, null = failed

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;

  const refreshProfile = useCallback(async () => {
    if (!uid) return setProfile(undefined);
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile(error ? null : data);
  }, [uid]);

  useEffect(() => {
    setProfile(undefined);
    refreshProfile();
  }, [refreshProfile]);

  // True while someone has entered the right password but not yet the emailed code.
  const [awaitingCode, setAwaitingCode] = useState(false);

  const sendLoginCode = async (email) => {
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (error) throw error;
  };

  // Step 1: check the password, then email a 6-digit code. You're not let in until step 2.
  const signIn = async (email, password) => {
    const e = email.trim();
    setAwaitingCode(true);
    const { error } = await supabase.auth.signInWithPassword({ email: e, password });
    if (error) {
      setAwaitingCode(false);
      // Signed up before but never entered the code: send a fresh one and finish now.
      if (notConfirmed(error)) {
        await resendSignupCode(e);
        setPendingCode({ kind: 'signup', email: e, at: Date.now() });
        return { email: e, confirmSignup: true };
      }
      throw error;
    }
    // Review accounts (e.g. Google Play's) are let straight in. The list lives in Supabase.
    const { data: skip } = await supabase.rpc('skip_login_code');
    if (skip === true) {
      setAwaitingCode(false);
      return { email: e, skipped: true };
    }
    await supabase.auth.signOut({ scope: 'local' }); // only this phone; other devices stay logged in
    try {
      await sendLoginCode(e);
    } catch (err) {
      setAwaitingCode(false);
      throw err;
    }
    setPendingCode({ kind: 'login', email: e, at: Date.now() });
    return { email: e };
  };

  // Step 2: the code from the email.
  const verifyLoginCode = async (email, code) => {
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    if (error) throw error;
    setPendingCode(null);
    setAwaitingCode(false);
  };

  const cancelLogin = () => {
    setPendingCode(null);
    setAwaitingCode(false);
  };

  // New accounts confirm their email with a code.
  const verifySignupCode = async (email, code) => {
    let { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    if (error) ({ error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'signup' }));
    if (error) throw error;
    setPendingCode(null);
  };

  async function resendSignupCode(email) {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
    if (error) throw error;
  }

  // "I signed up before but never entered the code": email a fresh code for that address.
  const finishSignup = async (email) => {
    const e = email.trim();
    await resendSignupCode(e);
    setPendingCode({ kind: 'signup', email: e, at: Date.now() });
    return e;
  };

  const signUp = async ({ email, password, username, displayName }) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username, display_name: displayName.trim() } },
    });
    if (error) throw error;
    // Supabase answers "ok" without sending anything when the email already has a confirmed account.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('User already registered');
    }
    const needsConfirmation = !data.session;
    if (needsConfirmation) setPendingCode({ kind: 'signup', email: email.trim(), at: Date.now() });
    return { needsConfirmation };
  };

  // ---------- Forgot password ----------
  // 1. Email a 6-digit reset code. (Says nothing about whether the email has an account.)
  const sendResetCode = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) throw error;
  };

  // 2. Check the code. This logs you in behind the scenes, but the app keeps showing the
  //    reset screens (awaitingCode) until you've chosen a new password.
  const verifyResetCode = async (email, code) => {
    setAwaitingCode(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
    if (error) {
      setAwaitingCode(false);
      throw error;
    }
  };

  // 3. Save the new password, and you're in.
  const saveNewPassword = async (password) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    setAwaitingCode(false);
  };

  // Gave up halfway: make sure nobody is left half-logged-in on this device.
  const cancelReset = async () => {
    const { data } = await supabase.auth.getSession();
    if (data?.session) await supabase.auth.signOut({ scope: 'local' });
    setAwaitingCode(false);
  };

  // ---------- Switching accounts ----------
  // True while you're logging in to (or creating) another account; the app shows the login screens.
  const [addingAccount, setAddingAccount] = useState(false);

  // Fully logged in: nothing is waiting for a code any more.
  useEffect(() => {
    if (session && !awaitingCode && !addingAccount && pendingCode) setPendingCode(null);
  }, [session?.user?.id, awaitingCode, addingAccount, pendingCode]);
  const previousAccount = useRef(null);
  const [accounts, setAccounts] = useState([]);
  const reloadAccounts = useCallback(() => savedAccounts().then(setAccounts), []);
  useEffect(() => {
    reloadAccounts();
  }, []);

  // Remember whoever is logged in (and their latest login tokens) on this device.
  useEffect(() => {
    if (!session || awaitingCode || addingAccount || !profile) return;
    rememberSession(session, profile).then(reloadAccounts);
  }, [session?.access_token, profile?.username, profile?.avatar_url, profile?.display_name, awaitingCode, addingAccount]);

  // Finished logging in to the new account.
  useEffect(() => {
    if (addingAccount && session && !awaitingCode && session.user.id !== previousAccount.current) setAddingAccount(false);
  }, [addingAccount, session, awaitingCode]);

  // saveCurrent: false when the current login was just ended (logging out, or a cancelled add).
  const switchAccount = async (id, { saveCurrent = true } = {}) => {
    if (id === session?.user?.id && saveCurrent) return;
    const target = (await savedAccounts()).find((a) => a.id === id);
    if (!target?.refresh_token) throw new Error('Log in to that account again to add it back.');
    if (saveCurrent && session && profile) await rememberSession(session, profile);
    const { error } = await supabase.auth.setSession({ access_token: target.access_token, refresh_token: target.refresh_token });
    if (error) {
      await markNeedsLogin(id);
      reloadAccounts();
      throw new Error('That account was logged out. Log in to it again to add it back.');
    }
    setAddingAccount(false);
  };

  const addAccount = async () => {
    const list = await savedAccounts();
    if (list.length >= MAX_ACCOUNTS && !list.some((a) => !a.refresh_token)) {
      throw new Error(`You can keep up to ${MAX_ACCOUNTS} accounts on this device. Remove one first.`);
    }
    if (session && profile) await rememberSession(session, profile);
    previousAccount.current = session?.user?.id ?? null;
    setAddingAccount(true);
  };

  const cancelAddAccount = async () => {
    setAwaitingCode(false);
    const prev = previousAccount.current;
    const { data } = await supabase.auth.getSession();
    if (prev && data?.session?.user?.id !== prev) {
      try {
        await switchAccount(prev, { saveCurrent: false });
      } catch {}
    }
    setAddingAccount(false);
  };

  const removeAccount = async (id) => {
    await forgetAccount(id);
    reloadAccounts();
  };

  // Log out of this account. If other accounts are saved here, you land in the most recent one.
  const signOut = async () => {
    const me = session?.user?.id;
    await unregisterPush();
    await unregisterWebPush();
    await supabase.auth.signOut();
    if (me) await forgetAccount(me);
    const next = (await savedAccounts()).find((a) => a.id !== me && a.refresh_token);
    if (next) {
      try {
        await switchAccount(next.id, { saveCurrent: false });
      } catch {}
    }
    reloadAccounts();
  };

  return (
    <AuthContext.Provider
      value={{
        session, loading, profile, refreshProfile, signIn, signUp, signOut,
        awaitingCode, sendLoginCode, verifyLoginCode, cancelLogin, verifySignupCode, resendSignupCode,
        pendingCode, setPendingCode, finishSignup,
        sendResetCode, verifyResetCode, saveNewPassword, cancelReset,
        accounts, reloadAccounts, switchAccount, addAccount, cancelAddAccount, removeAccount, addingAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
