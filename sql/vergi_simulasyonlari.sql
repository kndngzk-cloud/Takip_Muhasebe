-- 18.12.2026: vergi simulatoru kayitlari (eviye / genel); ekrandaki hesap adi ve tarihiyle saklanir
create table if not exists public.vergi_simulasyonlari (
  id bigint generated always as identity primary key,
  tur text not null check (tur in ('eviye','genel')),
  ad text not null,
  veri jsonb not null,
  olusturan uuid default auth.uid(),
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
create index if not exists vergi_simulasyonlari_tur_idx on public.vergi_simulasyonlari (tur, guncelleme desc);
alter table public.vergi_simulasyonlari enable row level security;
create policy okuma on public.vergi_simulasyonlari for select to authenticated using (true);
create policy ekleme on public.vergi_simulasyonlari for insert to authenticated with check (true);
create policy guncelleme on public.vergi_simulasyonlari for update to authenticated using (true) with check (true);
create policy "admin silme" on public.vergi_simulasyonlari for delete to authenticated using ((select private.is_admin()));
grant select, insert, update, delete on public.vergi_simulasyonlari to authenticated;
