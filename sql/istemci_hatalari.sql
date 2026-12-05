-- Musteri ekranlarinda (bayi portali, odeme sayfasi) olusan hatalar. b2b edge function'i (islem: "hata") yazar.
-- Sessiz kalan sorunlar (or. iPhone'da makbuz indirilememesi) musteri soylemeden gorunsun diye.
create table if not exists public.istemci_hatalari (
  id bigserial primary key,
  zaman timestamptz not null default now(),
  sayfa text,          -- bayi / odeme
  kaynak text,         -- or. makbuz/paylas, window.onerror
  mesaj text,
  yigin text,
  ua text,
  adres text,
  cari_id integer,
  kullanici text
);
create index if not exists istemci_hatalari_zaman on public.istemci_hatalari (zaman desc);
alter table public.istemci_hatalari enable row level security;
drop policy if exists istemci_hatalari_admin on public.istemci_hatalari;
create policy istemci_hatalari_admin on public.istemci_hatalari for select to authenticated using (private.is_admin());
