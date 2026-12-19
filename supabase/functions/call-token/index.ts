// Supabase Edge Function "call-token": gives a signed-in chat member a pass to join one call.
// Needs these Edge Function secrets: LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AccessToken } from 'npm:livekit-server-sdk@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data: userData } = await admin.auth.getUser(jwt);
  const user = userData?.user;
  if (!user) return json({ error: 'Not signed in' }, 401);

  const { callId } = await req.json().catch(() => ({}));
  if (!callId) return json({ error: 'Missing call' }, 400);

  const { data: call } = await admin.from('calls').select('id, chat_id, status').eq('id', callId).maybeSingle();
  if (!call || !['ringing', 'active'].includes(call.status)) return json({ error: 'This call has already ended' }, 404);

  const { data: member } = await admin
    .from('chat_members').select('user_id').eq('chat_id', call.chat_id).eq('user_id', user.id).maybeSingle();
  if (!member) return json({ error: 'Not allowed' }, 403);

  const { data: profile } = await admin.from('profiles').select('display_name').eq('id', user.id).single();

  const token = new AccessToken(Deno.env.get('LIVEKIT_API_KEY')!, Deno.env.get('LIVEKIT_API_SECRET')!, {
    identity: user.id,
    name: profile?.display_name ?? 'Pulse user',
    ttl: '2h',
  });
  token.addGrant({ roomJoin: true, room: `call-${call.id}`, canPublish: true, canSubscribe: true });

  return json({ token: await token.toJwt(), url: Deno.env.get('LIVEKIT_URL') });
});
