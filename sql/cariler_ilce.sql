-- 08.12.2026: cari kartinda ilce (Isbasi buyuksehirlerde "Merkez" ilceyi reddediyor)
alter table public.cariler add column if not exists ilce text;
-- v_cariler: c.vergi_dairesi'nden sonra c.ilce eklendi (security_invoker = on)
