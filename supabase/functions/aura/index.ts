// Supabase Edge Function: keeps Pulse Aura memberships in step with Google Play (through RevenueCat).
// Create it in the dashboard: Edge Functions → Deploy a new function → Via Editor,
// name it exactly "aura", paste this file, and click Deploy.
// Then in its Details, turn OFF "Verify JWT" (this function checks sign-ins itself, and
// RevenueCat's webhook doesn't send a Supabase sign-in).
//
// Secrets it needs (Edge Functions → Secrets):
//   REVENUECAT_SECRET_KEY  – RevenueCat → Project settings → API keys → Secret API key (starts with sk_)
//   AURA_WEBHOOK_SECRET    – any long random text; paste the same text into RevenueCat's webhook
//                            "Authorization header value" as:  Bearer <that text>
//
// Three ways in:
//   1. The app, right after a purchase or "Restore": sends the user's Supabase sign-in.
//   2. RevenueCat's webhook, on renewals, cancellations and expiries.
//   3. The app asking for invite rewards ({ claim: 'referral' }): every 3 friends who joined with
//      your invite link = 1 free week of Aura (up to 8), given through RevenueCat. Needs 023_referrals.sql.
// Either way we ask RevenueCat directly for the truth and save aura_until on the profile.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ENTITLEMENT = 'aura';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const PER_REWARD = 3;
const MAX_REWARDS = 8;

// Give free weeks of Aura for invites that haven't been rewarded yet. Returns how many weeks were added.
async function claimReferrals(admin: ReturnType<typeof createClient>, userId: string): Promise<number> {
  const { count: joined } = await admin.from('invite_joins').select('*', { count: 'exact', head: true }).eq('inviter_id', userId);
  const earned = Math.min(Math.floor((joined ?? 0) / PER_REWARD), MAX_REWARDS);
  const { data: done } = await admin.from('referral_rewards').select('milestone').eq('user_id', userId);
  const have = new Set((done ?? []).map((r: { milestone: number }) => r.milestone));
  const todo: number[] = [];
  for (let m = 1; m <= earned; m++) if (!have.has(m)) todo.push(m);
  if (!todo.length) return 0;

  // Claim the milestones first (the primary key stops the same week being given twice).
  const { data: claimed, error } = await admin
    .from('referral_rewards')
    .upsert(todo.map((milestone) => ({ user_id: userId, milestone })), { onConflict: 'user_id,milestone', ignoreDuplicates: true })
    .select('milestone');
  if (error) throw error;
  const weeks = claimed?.length ?? 0;
  if (!weeks) return 0;

  try {
    // Add the weeks on top of whatever Aura they already have.
    const current = await auraUntil(userId);
    const from = Math.max(Date.now(), current ? new Date(current).getTime() : 0);
    if (current && new Date(current).getFullYear() >= 2999) return weeks; // already lifetime
    const key = Deno.env.get('REVENUECAT_SECRET_KEY');
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}/entitlements/${ENTITLEMENT}/promotional`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ end_time_ms: from + weeks * WEEK_MS }),
      }
    );
    if (!res.ok) throw new Error(`RevenueCat said ${res.status}: ${await res.text()}`);
    return weeks;
  } catch (e) {
    // Couldn't give it: free the milestones so the next try works.
    await admin.from('referral_rewards').delete().eq('user_id', userId).in('milestone', (claimed ?? []).map((r: { milestone: number }) => r.milestone));
    throw e;
  }
}

// Ask RevenueCat when this person's Aura runs out. null = not a member.
async function auraUntil(userId: string): Promise<string | null> {
  const key = Deno.env.get('REVENUECAT_SECRET_KEY');
  if (!key) throw new Error('REVENUECAT_SECRET_KEY is not set');
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`RevenueCat said ${res.status}`);
  const body = await res.json();
  const ent = body?.subscriber?.entitlements?.[ENTITLEMENT];
  if (!ent) return null;
  // No expiry date means a lifetime purchase.
  if (!ent.expires_date) return '2999-01-01T00:00:00Z';
  return new Date(ent.expires_date).getTime() > Date.now() ? ent.expires_date : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const auth = req.headers.get('Authorization') ?? '';
  const webhookSecret = Deno.env.get('AURA_WEBHOOK_SECRET');

  // Work out whose membership to refresh.
  const ids: string[] = [];
  if (webhookSecret && auth === `Bearer ${webhookSecret}`) {
    const body = await req.json().catch(() => ({}));
    const ev = body?.event ?? {};
    if (ev.type === 'TEST') return json({ ok: true, test: true });
    for (const id of [ev.app_user_id, ev.original_app_user_id, ...(ev.aliases ?? []), ...(ev.transferred_from ?? []), ...(ev.transferred_to ?? [])]) {
      if (typeof id === 'string' && UUID.test(id) && !ids.includes(id)) ids.push(id);
    }
    if (!ids.length) return json({ ok: true, skipped: 'no Pulse user in this event' });
  } else {
    const token = auth.replace('Bearer ', '');
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) return json({ error: 'Not signed in' }, 401);
    ids.push(data.user.id);
    const body = await req.json().catch(() => ({}));
    if (body?.claim === 'referral') {
      try {
        const weeks = await claimReferrals(admin, data.user.id);
        const until = await auraUntil(data.user.id);
        await admin.from('profiles').update({ aura_until: until }).eq('id', data.user.id);
        return json({ ok: true, weeks, aura_until: until });
      } catch (e) {
        console.error(e);
        return json({ error: String((e as Error)?.message ?? e) }, 500);
      }
    }
  }

  try {
    const results: Record<string, string | null> = {};
    for (const id of ids) {
      const until = await auraUntil(id);
      const { error } = await admin.from('profiles').update({ aura_until: until }).eq('id', id);
      if (error) throw error;
      results[id] = until;
    }
    return json({ ok: true, aura_until: results[ids[0]] ?? null });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
