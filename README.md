# نو ديفا كاشير (Nodeva Cashier)
نظام كاشير مستقل تماماً عن الـ ERP. منطق العمل في `src/core` (36 اختبار: `npm test`).
- `sql/schema.sql` ثم `sql/patch-01.sql`: قاعدة البيانات + الصلاحيات (RLS) + دوال التقارير.
- الواجهة: دخول، كاشير (ورديات/مرتجع/دفع مقسّم/أوفلاين)، تقارير، أصناف، إدارة الشركات والمستخدمين.
- التطبيق: GitHub → Actions → build-apk → ملف `nodeva-cashier.apk` في Releases.
## أول تشغيل
1. شغّل `schema.sql` ثم `patch-01.sql` في Supabase. اقفل «Confirm email» من Authentication → Providers → Email.
2. اعمل مستخدم من Authentication → Add user، واجعله سوبر أدمن بالسطر الأخير في `patch-01.sql`.
3. افتح التطبيق، الصق رابط المشروع والمفتاح العام (anon)، ادخل بحساب السوبر أدمن.
