-- Nodeva Cashier — تحديث 3: بيانات أجهزة البصمة (تُضاف من شاشة الأجهزة)
alter table att_devices add column if not exists model text;
alter table att_devices add column if not exists ip_address text;
alter table att_devices add column if not exists port int;
alter table att_devices add column if not exists comm_key text;
alter table att_devices add column if not exists location text;
alter table att_devices add column if not exists notes text;
alter table att_devices add column if not exists is_active boolean not null default true;
