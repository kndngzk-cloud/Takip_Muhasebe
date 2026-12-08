-- 08.12.2026: cari kartinda vergi dairesi (Isbasi faturasina taxOffice olarak gider)
alter table public.cariler add column if not exists vergi_dairesi text;
-- v_cariler gorunumu ayni tanimla, sonuna c.vergi_dairesi eklenerek yeniden olusturuldu (security_invoker = on)
