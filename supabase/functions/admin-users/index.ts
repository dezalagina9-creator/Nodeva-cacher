// إدارة المستخدمين من السوبر أدمن: تغيير كلمة سر، حذف مستخدم. لازم المتصل يكون super_admin.
import { createClient } from 'jsr:@supabase/supabase-js@2';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'content-type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!; const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const jwt = (req.headers.get('authorization') || '').replace('Bearer ', ''); const { data: u } = await admin.auth.getUser(jwt); if (!u.user) return json({ error: 'غير مسموح' }, 401);
  const { data: p } = await admin.from('profiles').select('role,is_active').eq('user_id', u.user.id).single(); if (p?.role !== 'super_admin' || !p.is_active) return json({ error: 'للسوبر أدمن فقط' }, 403);
  const { action, user_id, password } = await req.json();
  if (action === 'reset_password') { if (!password || String(password).length < 6) return json({ error: 'كلمة السر 6 حروف على الأقل' }, 400); const { error } = await admin.auth.admin.updateUserById(user_id, { password }); return error ? json({ error: error.message }, 400) : json({ ok: true }); }
  if (action === 'delete_user') { if (user_id === u.user.id) return json({ error: 'لا يمكن حذف نفسك' }, 400); const { error } = await admin.auth.admin.deleteUser(user_id); return error ? json({ error: error.message }, 400) : json({ ok: true }); }
  return json({ error: 'أمر غير معروف' }, 400);
});
