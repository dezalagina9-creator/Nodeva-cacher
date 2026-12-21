# Nodeva One — نوديفا ون
نظام واحد للمحلات والمولات والصيدليات والمطاعم: كاشير، مخازن وجرد، باركود، تقارير، موظفين وبصمة ورواتب، وللمطاعم: منيو QR، طلبات ومطبخ، توصيل بتتبّع على الخريطة.
مستقل تماماً عن الـ ERP وموقع الشركة. منطق العمل في `src/core` (62 اختبار: `npm test`).

- التطبيق: GitHub → Actions → `build-apk` / `build-exe` → Releases (ملفات `nodeva-one.apk` و `nodeva-one.exe`).
- صفحة العميل (QR): `order.html` بتتنشر لوحدها على GitHub Pages بـ workflow اسمه `pages` (Settings → Pages → Source: GitHub Actions، مرة واحدة).
- قاعدة البيانات: `sql/all-updates.sql` (كل التحديثات) أو `sql/schema.sql` ثم `patch-01..04`.
- الدخول: اسم مستخدم + كلمة سر (`user@CODE`)، من غير Google.
