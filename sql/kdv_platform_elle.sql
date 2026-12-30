-- KDV hesabina pazaryeri komisyon/kargo faturalarinin KDV'si ve program disi faturalar (kdv_elle) eklenir.
-- Supabase > SQL Editor'e yapistirip Run deyin. Birden fazla calistirmak zararsizdir.

-- 1) Program disinda kesilen / alinan faturalarin KDV'si (elle)
create table if not exists public.kdv_elle (
  id bigint generated always as identity primary key,
  tarih date not null,
  tur text not null check (tur in ('Hesaplanan', 'İndirilecek')), -- Hesaplanan: kestigimiz fatura, İndirilecek: bize kesilen fatura
  kdv numeric(14,2) not null check (kdv > 0),
  aciklama text,
  olusturma timestamptz not null default now()
);
alter table public.kdv_elle enable row level security;
drop policy if exists okuma on public.kdv_elle;
drop policy if exists ekleme on public.kdv_elle;
drop policy if exists guncelleme on public.kdv_elle;
drop policy if exists silme on public.kdv_elle;
create policy okuma on public.kdv_elle for select to authenticated using ((select private.is_admin()));
create policy ekleme on public.kdv_elle for insert to authenticated with check ((select private.is_admin()));
create policy guncelleme on public.kdv_elle for update to authenticated using ((select private.is_admin()));
create policy silme on public.kdv_elle for delete to authenticated using ((select private.is_admin()));

-- 2) KDV hesabi (yeni sutunlar: platform, elle_hesaplanan, elle_indirilecek)
drop function if exists public.kdv_tarihte(date);
create function public.kdv_tarihte(p date default null)
returns table(devir_tarih date, devir numeric, satis numeric, alis numeric, gider numeric, ithalat numeric, platform numeric, elle_hesaplanan numeric, elle_indirilecek numeric, odenen numeric, net numeric)
language plpgsql stable set search_path to '' as $$
declare d record; v_p date := coalesce(p, (now() at time zone 'Europe/Istanbul')::date);
begin
  select * into d from public.kdv_devir k where k.donem_sonu <= v_p order by k.donem_sonu desc limit 1;
  if d.id is null then
    devir_tarih := null; devir := 0; satis := 0; alis := 0; gider := 0; ithalat := 0; platform := 0; elle_hesaplanan := 0; elle_indirilecek := 0; odenen := 0; net := 0; return next; return;
  end if;
  devir_tarih := d.donem_sonu; devir := d.tutar;
  -- hesaplanan KDV: sevk edilmis faturali satislar (pazaryeri ve site siparisleri dahil) - iptaller
  select coalesce(sum(case when e.islem = 'Satış' then e.kdv_tutari else -e.kdv_tutari end), 0) into satis
    from public.v_cari_ekstre e
   where e.tarih > d.donem_sonu and e.tarih <= v_p and e.islem in ('Satış', 'İptal') and not coalesce(e.sevk_bekliyor, false);
  -- yurt ici faturali alislar (ithalat haric)
  select coalesce(sum(h.miktar * h.birim_maliyet * coalesce(h.kdv_orani, 0) / 100), 0) into alis
    from public.stok_hareketleri h
   where h.tarih > d.donem_sonu and h.tarih <= v_p and h.tur = 'Giriş' and h.islem = 'Alış' and h.fatura_tipi = 'R' and h.cin_kalem_id is null and h.birim_maliyet is not null;
  -- faturali giderler (tutar KDV dahil, %20)
  select coalesce(sum(o.tutar_tl * 20 / 120), 0) into gider
    from public.v_odeme_takvimi o
   where o.odendi and o.faturali and o.yon = 'Ödeme' and o.cin_siparis_id is null and o.gider_kategori is not null and o.gider_kategori <> 'KDV ödemesi'
     and o.odeme_tarihi > d.donem_sonu and o.odeme_tarihi <= v_p;
  -- ithalatta odenen KDV'nin indirilebilir kismi
  select coalesce(sum(public.kdv_indirilebilir(o.aciklama, o.tutar_tl)), 0) into ithalat
    from public.v_odeme_takvimi o
   where o.odendi and o.kategori = 'İthalat KDV' and o.odeme_tarihi > d.donem_sonu and o.odeme_tarihi <= v_p;
  -- pazaryerlerinin bize kestigi komisyon ve kargo faturalari (tutarlar KDV dahil, %20)
  select coalesce(sum((coalesce(ps.komisyon, 0) + coalesce(ps.kargo_kesinti, ps.kargo_tahmin, 0)) * 20 / 120), 0) into platform
    from public.platform_siparisler ps
   where ps.durum = 'Aktarıldı' and ps.iade_durum is null
     and (ps.tarih at time zone 'Europe/Istanbul')::date > d.donem_sonu and (ps.tarih at time zone 'Europe/Istanbul')::date <= v_p;
  -- program disinda kesilen / alinan faturalar
  select coalesce(sum(e.kdv) filter (where e.tur = 'Hesaplanan'), 0), coalesce(sum(e.kdv) filter (where e.tur = 'İndirilecek'), 0)
    into elle_hesaplanan, elle_indirilecek
    from public.kdv_elle e where e.tarih > d.donem_sonu and e.tarih <= v_p;
  -- vergi dairesine odenen KDV
  select coalesce(sum(o.tutar_tl), 0) into odenen
    from public.v_odeme_takvimi o
   where o.odendi and o.gider_kategori = 'KDV ödemesi' and o.odeme_tarihi > d.donem_sonu and o.odeme_tarihi <= v_p;
  satis := round(satis, 2); alis := round(alis, 2); gider := round(gider, 2); ithalat := round(ithalat, 2); platform := round(platform, 2); odenen := round(odenen, 2);
  net := round(devir + alis + gider + ithalat + platform + elle_indirilecek + odenen - satis - elle_hesaplanan, 2);
  return next;
end $$;

-- 3) 30.11'den bugune gunluk sermaye kayitlarindaki KDV yeniden hesaplanir
update public.sermaye_gunluk g
   set toplam = g.toplam - g.kdv + (select k.net from public.kdv_tarihte(g.tarih) k),
       kdv = (select k.net from public.kdv_tarihte(g.tarih) k)
 where g.tarih >= '2026-11-30';

-- 4) Kontrol: bugunku KDV durumu
select * from public.kdv_tarihte(null);
