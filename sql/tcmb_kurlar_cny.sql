-- 20.12.2026: tcmb_kurlar_pb_check CNY eklendi (yuan kurlari saklanamiyordu).
alter table public.tcmb_kurlar drop constraint if exists tcmb_kurlar_pb_check;
alter table public.tcmb_kurlar add constraint tcmb_kurlar_pb_check check (pb = any (array['USD','EUR','GBP','CNY']));
