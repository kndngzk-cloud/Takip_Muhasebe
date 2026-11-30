-- (Supabase'e gtip_kayitlari migration'i ile uygulandi) Ithalat > GTIP / vergi oranlari: stokta kaydi olmayan urunler icin
-- elle girilen GTIP (HS) kodu, vergi oranlari, gozetim bilgisi. Stok urunlerinin bilgisi urunler.gumruk'te durur.
create table if not exists public.gtip_kayitlari (
  id bigint generated always as identity primary key,
  urun_adi text not null,
  grup text,             -- urun grubu (stok urunlerindeki kategori gibi)
  gtip text,
  gv numeric, igv numeric, kdv numeric, otv numeric,
  gozetim boolean not null default false,
  gozetim_usd_kg numeric,
  gozetim_birim text default 'kg',
  antidamping text,
  mense text default 'Çin',
  belgeler text,
  notlar text,
  olusturan uuid default auth.uid(),
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
alter table public.gtip_kayitlari enable row level security;
create policy okuma on public.gtip_kayitlari for select to authenticated using (true);
create policy ekleme on public.gtip_kayitlari for insert to authenticated with check (true);
create policy guncelleme on public.gtip_kayitlari for update to authenticated using (true) with check (true);
create policy silme on public.gtip_kayitlari for delete to authenticated using (true);
revoke all on public.gtip_kayitlari from anon;
grant select, insert, update, delete on public.gtip_kayitlari to authenticated;
