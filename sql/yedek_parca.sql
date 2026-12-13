-- 13.12.2026: Siparisler > Yedek parca gonderimleri (ucretli / ucretsiz, Bekliyor / Sevk Edildi)
create table if not exists public.yedek_parca (
  id bigint generated always as identity primary key,
  tarih date not null default (now() at time zone 'Europe/Istanbul')::date,
  cari_id bigint references public.cariler(id) on delete set null,
  musteri text not null,
  yetkili text, telefon text, eposta text, sehir text, ilce text, adres text,
  parca text not null,
  adet numeric not null default 1,
  urun_ilgili text,
  ucretli boolean not null default false,
  tutar numeric,
  durum text not null default 'Bekliyor' check (durum in ('Bekliyor','Sevk Edildi')),
  sevk_tarihi date, kargo text, takip_no text,
  notlar text,
  olusturan uuid default auth.uid(),
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
create index if not exists yedek_parca_durum_idx on public.yedek_parca (durum, tarih);
create index if not exists yedek_parca_cari_idx on public.yedek_parca (cari_id);
alter table public.yedek_parca enable row level security;
create policy okuma on public.yedek_parca for select to authenticated using (true);
create policy ekleme on public.yedek_parca for insert to authenticated with check (true);
create policy guncelleme on public.yedek_parca for update to authenticated using (true) with check (true);
create policy "admin silme" on public.yedek_parca for delete to authenticated using ((select private.is_admin()));
grant select, insert, update, delete on public.yedek_parca to authenticated;
alter table public.yedek_parca add column if not exists kargo_odeme text check (kargo_odeme in ('Alıcı ödemeli','Peşin')); -- 13.12.2026
