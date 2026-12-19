// Supabase Edge Function "web-push": sends browser notifications for the Pulse web version.
// It's only called by the "send-push" function (never by the app), so phone notifications keep
// working even if something here goes wrong.
//
// Create it: Edge Functions → Deploy a new function → Via Editor → name it exactly "web-push" →
// paste this file → Deploy. Then turn OFF "Verify JWT" (send-push proves itself with a secret).
//
// Secrets it needs (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY   – from `npx web-push generate-vapid-keys` (also goes in the app's config.js)
//   VAPID_PRIVATE_KEY  – from the same command. Keep it secret: never put it in the app.
//   VAPID_SUBJECT      – mailto:your@email.com
//   PUSH_WEBHOOK_SECRET – already set for send-push; reused here.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return json({ error: 'Forbidden' }, 403);

  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return json({ skipped: 'VAPID keys not set' });
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:support@rivuxlabs.com', pub, priv);

  // { userIds: string[], note: { title, body, url, tag, call } }
  const { userIds, note } = await req.json().catch(() => ({}));
  if (!Array.isArray(userIds) || !userIds.length || !note?.title) return json({ skipped: 'nothing to send' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: subs } = await db.from('web_push_subscriptions').select('endpoint, p256dh, auth').in('user_id', userIds);
  if (!subs?.length) return json({ skipped: 'no browsers' });

  const payload = JSON.stringify(note);
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: note.call ? 40 : 60 * 60 * 24, urgency: 'high' }
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number })?.statusCode;
        // The browser unsubscribed or the subscription expired: forget it.
        if (code === 404 || code === 410) await db.from('web_push_subscriptions').delete().eq('endpoint', s.endpoint);
        else console.error('web push failed', code, (e as Error)?.message);
      }
    })
  );
  return json({ sent });
});
