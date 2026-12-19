-- 19.12.2026 · Cariye fiyat listesi baglama (ozel fiyatlarla birlikte)
-- Ayni urunde ozel fiyat ile bagli liste fiyati farkli olamaz: uc yerde engellenir (ozel fiyat kaydi, liste baglama, liste fiyati degisikligi).
-- Supabase > SQL Editor'de tamamini bir kerede calistirin. Mevcut verilere dokunmaz.

alter table public.cariler add column if not exists fiyat_liste_id bigint references public.fiyat_listeleri(id) on delete set null;
alter table public.cariler add column if not exists fiyat_liste_secenek text;

-- listedeki fiyat, KDV haric (liste KDV dahilse ayarlardaki KDV oraniyla ayrilir)
create or replace function private.liste_fiyat_kdvsiz(p_liste_id bigint, p_secenek text, p_urun_id bigint)
returns table (fiyat numeric, para_birimi text, secenek_ad text)
language sql stable security definer set search_path = '' as $$
  select case when l.kdv_dahil then round((k.fiyatlar->>p_secenek)::numeric / (1 + coalesce((select a.kdv_orani from public.ayarlar a where a.id = 1), 0.20)), 4)
              else (k.fiyatlar->>p_secenek)::numeric end,
         coalesce(l.para_birimi, 'TRY'),
         (select e->>'ad' from jsonb_array_elements(l.secenekler) e where e->>'k' = p_secenek limit 1)
    from public.fiyat_listeleri l join public.fiyat_listesi_kalemleri k on k.liste_id = l.id
   where l.id = p_liste_id and k.urun_id = p_urun_id and nullif(k.fiyatlar->>p_secenek, '') is not null
   limit 1
$$;

create or replace function private.fiyat_cakisiyor(a numeric, apb text, b numeric, bpb text) returns boolean
language sql immutable as $$ select coalesce(apb, 'TRY') <> coalesce(bpb, 'TRY') or abs(coalesce(a, 0) - coalesce(b, 0)) > 0.005 $$;

-- 1) ozel fiyat eklenir / degisirse: bagli listede ayni urun farkli fiyattaysa engelle
create or replace function private.tg_mf_liste_kontrol() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record; lf record; u text;
begin
  select id, unvan, fiyat_liste_id, fiyat_liste_secenek into c from public.cariler where id = new.cari_id;
  if c.fiyat_liste_id is null or c.fiyat_liste_secenek is null then return new; end if;
  select * into lf from private.liste_fiyat_kdvsiz(c.fiyat_liste_id, c.fiyat_liste_secenek, new.urun_id);
  if found and private.fiyat_cakisiyor(new.fiyat, new.para_birimi, lf.fiyat, lf.para_birimi) then
    select ad into u from public.urunler where id = new.urun_id;
    raise exception 'FIYAT_CAKISMA: % ürünü bu carinin bağlı fiyat listesinde % % (KDV hariç). Özel fiyat liste fiyatından farklı olamaz; ya özel fiyatı liste fiyatıyla aynı girin ya da listeyi değiştirin.',
      u, to_char(lf.fiyat, 'FM999G999G990D00'), lf.para_birimi;
  end if;
  return new;
end $$;
drop trigger if exists mf_liste_kontrol on public.musteri_fiyatlari;
create trigger mf_liste_kontrol before insert or update on public.musteri_fiyatlari for each row execute function private.tg_mf_liste_kontrol();

-- 2) cariye liste baglanir / secenek degisirse: ozel fiyatlarla cakisan urun varsa engelle
create or replace function private.tg_cari_liste_kontrol() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ls text; n int;
begin
  if new.fiyat_liste_id is null then new.fiyat_liste_secenek := null; return new; end if;
  if new.fiyat_liste_secenek is null then raise exception 'Fiyat listesinin hangi fiyat sütununun kullanılacağını seçin'; end if;
  if tg_op = 'UPDATE' and new.fiyat_liste_id is not distinct from old.fiyat_liste_id and new.fiyat_liste_secenek is not distinct from old.fiyat_liste_secenek then return new; end if;
  select string_agg(format('%s (özel %s %s · liste %s %s)', u.ad, to_char(m.fiyat, 'FM999G999G990D00'), m.para_birimi, to_char(lf.fiyat, 'FM999G999G990D00'), lf.para_birimi), '; '), count(*)
    into ls, n
    from public.musteri_fiyatlari m join public.urunler u on u.id = m.urun_id
    cross join lateral private.liste_fiyat_kdvsiz(new.fiyat_liste_id, new.fiyat_liste_secenek, m.urun_id) lf
   where m.cari_id = new.id and private.fiyat_cakisiyor(m.fiyat, m.para_birimi, lf.fiyat, lf.para_birimi);
  if n > 0 then
    raise exception 'FIYAT_CAKISMA: Bu listede müşterinin özel fiyatıyla farklı fiyatlı % ürün var: %. Önce bu ürünlerin özel fiyatını silin ya da liste fiyatıyla aynı yapın.', n, ls;
  end if;
  return new;
end $$;
drop trigger if exists cari_liste_kontrol on public.cariler;
create trigger cari_liste_kontrol before insert or update of fiyat_liste_id, fiyat_liste_secenek on public.cariler for each row execute function private.tg_cari_liste_kontrol();

-- 3) liste fiyati degisirse: bu listeye bagli bir caride ayni urunun farkli ozel fiyati varsa engelle
create or replace function private.tg_liste_kalem_kontrol() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ls text; n int;
begin
  select string_agg(format('%s (özel %s %s · liste %s %s)', c.unvan, to_char(m.fiyat, 'FM999G999G990D00'), m.para_birimi, to_char(lf.fiyat, 'FM999G999G990D00'), lf.para_birimi), '; '), count(*)
    into ls, n
    from public.cariler c join public.musteri_fiyatlari m on m.cari_id = c.id and m.urun_id = new.urun_id
    cross join lateral private.liste_fiyat_kdvsiz(new.liste_id, c.fiyat_liste_secenek, new.urun_id) lf
   where c.fiyat_liste_id = new.liste_id and private.fiyat_cakisiyor(m.fiyat, m.para_birimi, lf.fiyat, lf.para_birimi);
  if n > 0 then
    raise exception 'FIYAT_CAKISMA: Bu listeye bağlı % caride aynı ürünün farklı özel fiyatı var: %. Önce o carilerdeki özel fiyatı silin ya da aynı yapın.', n, ls;
  end if;
  return null;
end $$;
drop trigger if exists liste_kalem_kontrol on public.fiyat_listesi_kalemleri;
create trigger liste_kalem_kontrol after insert or update on public.fiyat_listesi_kalemleri for each row execute function private.tg_liste_kalem_kontrol();

-- musterinin gecerli fiyatlari: ozel fiyatlar + bagli listedeki (ozel fiyati olmayan) urunler
create or replace view public.v_cari_fiyatlari with (security_invoker = on) as
  select m.cari_id, m.urun_id, m.fiyat, m.para_birimi, m.odeme_kosulu, 'ozel'::text as kaynak
    from public.musteri_fiyatlari m
  union all
  select c.id, k.urun_id,
         case when l.kdv_dahil then round((k.fiyatlar->>c.fiyat_liste_secenek)::numeric / (1 + coalesce((select a.kdv_orani from public.ayarlar a where a.id = 1), 0.20)), 4)
              else (k.fiyatlar->>c.fiyat_liste_secenek)::numeric end,
         coalesce(l.para_birimi, 'TRY'),
         l.ad || coalesce(' · ' || (select e->>'ad' from jsonb_array_elements(l.secenekler) e where e->>'k' = c.fiyat_liste_secenek limit 1), ''),
         'liste'::text
    from public.cariler c
    join public.fiyat_listeleri l on l.id = c.fiyat_liste_id
    join public.fiyat_listesi_kalemleri k on k.liste_id = l.id
   where c.fiyat_liste_secenek is not null and nullif(k.fiyatlar->>c.fiyat_liste_secenek, '') is not null
     and not exists (select 1 from public.musteri_fiyatlari m2 where m2.cari_id = c.id and m2.urun_id = k.urun_id);
grant select on public.v_cari_fiyatlari to authenticated;

notify pgrst, 'reload schema';
