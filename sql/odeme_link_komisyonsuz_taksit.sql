-- 22.12.2026: odeme linki / bayi portali: belli bir taksite kadar komisyonu firma oder, sonrasi linkin kuralina gore (Müşteri / Cariden).
alter table public.odeme_linkleri add column if not exists komisyonsuz_taksit int not null default 0;
alter table public.odeme_linkleri drop constraint if exists odeme_linkleri_komisyonsuz_taksit_check;
alter table public.odeme_linkleri add constraint odeme_linkleri_komisyonsuz_taksit_check check (komisyonsuz_taksit between 0 and 12);
comment on column public.odeme_linkleri.komisyonsuz_taksit is 'Komisyon Müşteri/Cariden iken: bu taksit sayisina kadar (dahil) komisyonu firma oder (musteriye/cariye yansimaz). 0 = hepsi kurala tabi.';
