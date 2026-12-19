// Supabase Edge Function: permanently deletes the signed-in user's account and files.
// Create it in the dashboard: Edge Functions → Deploy a new function → Via Editor,
// name it exactly "delete-account", paste this file, and click Deploy.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) return json({ error: 'Not signed in' }, 401);

  // 1. Profile photos
  const { data: avatars } = await admin.storage.from('avatars').list(user.id);
  if (avatars?.length) {
    await admin.storage.from('avatars').remove(avatars.map((f) => `${user.id}/${f.name}`));
  }

  // 2. Photos, videos, snaps and video previews they sent
  const { data: media } = await admin
    .from('messages')
    .select('image_path, thumb_path')
    .eq('sender_id', user.id);
  // Time-capsule photos are stored separately until opened.
  const { data: capsules } = await admin
    .from('capsules')
    .select('image_path, messages!inner(sender_id)')
    .eq('messages.sender_id', user.id)
    .not('image_path', 'is', null);
  const paths = [
    ...(media ?? []).flatMap((m) => [m.image_path, m.thumb_path]),
    ...(capsules ?? []).map((c) => c.image_path),
  ].filter(Boolean) as string[];
  for (let i = 0; i < paths.length; i += 100) {
    await admin.storage.from('media').remove(paths.slice(i, i + 100));
  }

  // Their stickers
  const { data: stickerFiles } = await admin.storage.from('stickers').list(user.id, { limit: 1000 });
  if (stickerFiles?.length) {
    await admin.storage.from('stickers').remove(stickerFiles.map((f) => `${user.id}/${f.name}`));
  }

  // 3. Their moments (24-hour posts)
  const { data: momentFiles } = await admin.storage.from('moments').list(user.id, { limit: 1000 });
  if (momentFiles?.length) {
    await admin.storage.from('moments').remove(momentFiles.map((f) => `${user.id}/${f.name}`));
  }

  // 4. The account itself. Profile, messages, chat memberships and blocks are removed by cascade.
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: error.message }, 500);

  return json({ ok: true });
});
