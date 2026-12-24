import { createClient } from 'npm:@supabase/supabase-js@2.99.1';

import { accountEmail, authPassword } from './identity.js';

// This endpoint only provisions a new username. It never accepts a real
// email destination, role or callback and never returns a session.
const origin = 'https://anastasiya6789.github.io';
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'apikey, content-type',
  'Cache-Control': 'no-store',
};
const answer = (status: number) => Response.json({ ok: status === 201 }, { status, headers });
Deno.serve(async (req: Request) => {
  if (req.headers.get('origin') !== origin) return answer(403);
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return answer(405);
  try {
    // New publishable keys are opaque. Validate the project's API key here.
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}');
    const key = req.headers.get('apikey');
    if (!key || !Object.values(keys).includes(key)) return answer(401);
    if (
      !req.headers.get('content-type')?.startsWith('application/json') ||
      Number(req.headers.get('content-length')) > 65536
    )
      return answer(400);
    const input = await req.json().catch(() => null);
    if (
      !input ||
      typeof input.login !== 'string' ||
      !input.login.trim() ||
      typeof input.password !== 'string' ||
      Array.from(input.password).length < 6
    )
      return answer(400);
    const adminKey =
      JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default ||
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const server = createClient(Deno.env.get('SUPABASE_URL')!, adminKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const remote = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'shared';
    const client = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(remote + '|' + Math.floor(Date.now() / 3600000)),
    );
    const { data: available, error: limitError } = await server.rpc('reserve_signup', {
      client_id: Array.from(new Uint8Array(client)).join('.'),
    });
    if (limitError) return answer(503);
    if (!available) return answer(429);
    // .invalid is a reserved, non-deliverable domain. The identifier cannot
    // assert ownership of someone else's real email address.
    const email = await accountEmail(input.login);
    const { error } = await server.auth.admin.createUser({
      email,
      password: await authPassword(input.password, email),
      user_metadata: { display_login: input.login.trim() },
      email_confirm: true,
    });
    if (error)
      return answer(error.code === 'email_exists' || error.code === 'user_already_exists' ? 409 : 422);
    return answer(201);
  } catch {
    return answer(500);
  }
});
