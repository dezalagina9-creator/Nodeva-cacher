// تسجيل الدخول باسم المستخدم: الاسم ← الإيميل جوّه السيرفر بس (الإيميل مبيرجعش للمتصفح)، ثم بنرجّع الجلسة.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };
const bad = () => new Response(JSON.stringify({ error: 'bad_credentials' }), { status: 401, headers: cors });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    const { username, password } = await req.json();
    const u = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(u) || typeof password !== 'string' || password.length < 6 || password.length > 200) return bad();
    const url = Deno.env.get('SUPABASE_URL')!; const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: p } = await admin.from('profiles').select('email,is_active').eq('username', u).maybeSingle();
    if (!p?.email || p.is_active === false) return bad();
    const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
    const { data, error } = await anon.auth.signInWithPassword({ email: p.email, password });
    if (error || !data.session) return bad();
    return new Response(JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token, email: p.email }), { headers: cors });
  } catch { return bad(); }
});
