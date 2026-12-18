-- (02.12.2026, Supabase SQL Editor'den uygulandi) Ithalat maliyetinde kur kurali:
--  * Teslim alinana kadar dovizli tutarlar (fabrika fiyati, navlun, sigorta vb. dovizli masraflar) GUNCEL TCMB kuruyla
--    (ayarlar.doviz_kur, gunde iki kez guncellenir) TL'ye cevrilir. TL girilen masraflar (gumruk vergisi, ic nakliye...) TL kalir.
--  * Teslim alininca o gunun kuru cin_siparisler.kur'a yazilir ve TL maliyet sabitlenir; stoga dolar maliyeti
--    (TL maliyet / teslim kuru) da yazilir (stok_hareketleri.doviz_maliyet).
--  * Kar raporu: ithalattan gelen partiden satilan malin maliyeti = dolar maliyeti x SATIS (sevk) gunu kuru.
--    Gunluk kurlar tcmb_kurlar tablosunda birikir (ayarlar.doviz_kur her degistiginde yazilir).

-- 1) gunluk kur gecmisi
create or replace function private.tg_kur_gecmis() returns trigger language plpgsql security definer set search_path to '' as $$
declare t date; v_pb text; -- (18.12.2026) degisken adi 'pb' tcmb_kurlar.pb ile cakisiyordu (42702): kur 01.12'den beri yazilamiyordu
begin
  if new.doviz_kur is null or new.doviz_kur is not distinct from old.doviz_kur then return null; end if;
  begin t := to_date(new.doviz_kur ->> 'tarih', 'DD.MM.YYYY'); exception when others then t := null; end;
  if t is null then t := (now() at time zone 'Europe/Istanbul')::date; end if;
  foreach v_pb in array array['USD', 'EUR', 'GBP'] loop
    if nullif(new.doviz_kur ->> v_pb, '') is not null then
      insert into public.tcmb_kurlar as k (tarih, pb, kur, kaynak_tarih) values (t, v_pb, (new.doviz_kur ->> v_pb)::numeric, t)
      on conflict (tarih, pb) do update set kur = excluded.kur, kaynak_tarih = excluded.kaynak_tarih;
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists kur_gecmis on public.ayarlar;
create trigger kur_gecmis after update of doviz_kur on public.ayarlar for each row execute function private.tg_kur_gecmis();
-- bugunku kur gecmise yazilsin
insert into public.tcmb_kurlar (tarih, pb, kur, kaynak_tarih)
select to_date(a.doviz_kur ->> 'tarih', 'DD.MM.YYYY'), x.pb, (a.doviz_kur ->> x.pb)::numeric, to_date(a.doviz_kur ->> 'tarih', 'DD.MM.YYYY')
from public.ayarlar a, unnest(array['USD', 'EUR', 'GBP']) x(pb) where a.id = 1 and nullif(a.doviz_kur ->> x.pb, '') is not null
on conflict (tarih, pb) do nothing;

-- bir gunun kuru: o gun ya da oncesindeki en yakin kayit; yoksa en yakin sonraki; o da yoksa guncel kur
create or replace function public.kur_tarih(p_pb text, p_tarih date) returns numeric language sql stable set search_path to '' as $$
  select case when coalesce(p_pb, 'TRY') = 'TRY' then 1 else coalesce(
    (select k.kur from public.tcmb_kurlar k where k.pb = p_pb
      order by (k.tarih > coalesce(p_tarih, current_date)), abs(k.tarih - coalesce(p_tarih, current_date)) limit 1),
    (select nullif(a.doviz_kur ->> p_pb, '')::numeric from public.ayarlar a where a.id = 1)) end
$$;
revoke execute on function public.kur_tarih(text, date) from anon, public;
grant execute on function public.kur_tarih(text, date) to authenticated;

-- 2) siparisin maliyet kuru: teslimden once guncel kur, teslimde sabitlenen kur
create or replace function public.cin_kur(p_id bigint) returns numeric language sql stable set search_path to '' as $$
  select case when c.para_birimi = 'TRY' then 1
              when c.durum = 'Teslim Alındı' then coalesce(c.kur, (select nullif(a.doviz_kur ->> c.para_birimi, '')::numeric from public.ayarlar a where a.id = 1))
              else coalesce((select nullif(a.doviz_kur ->> c.para_birimi, '')::numeric from public.ayarlar a where a.id = 1), c.kur) end
  from public.cin_siparisler c where c.id = p_id
$$;
create or replace function public.cin_kur_kaynak(p_id bigint) returns text language sql stable set search_path to '' as $$
  select case when c.para_birimi = 'TRY' then 'TL'
              when c.durum = 'Teslim Alındı' and c.kur is not null then 'teslim'
              when (select a.doviz_kur ->> c.para_birimi from public.ayarlar a where a.id = 1) is not null then 'tcmb'
              else null end
  from public.cin_siparisler c where c.id = p_id
$$;
-- teslim alinirken kur girilmediyse o gunun kuru yazilir (TL maliyet sabitlenir)
create or replace function private.tg_cin_teslim_kur() returns trigger language plpgsql set search_path to '' as $$
begin
  if new.durum = 'Teslim Alındı' and old.durum is distinct from 'Teslim Alındı' and new.para_birimi <> 'TRY' and new.kur is null then
    new.kur := (select nullif(a.doviz_kur ->> new.para_birimi, '')::numeric from public.ayarlar a where a.id = 1);
  end if;
  return new;
end $$;
drop trigger if exists cin_teslim_kur on public.cin_siparisler;
create trigger cin_teslim_kur before update of durum on public.cin_siparisler for each row execute function private.tg_cin_teslim_kur();
-- teslim alinmamis siparislerde elle girilen kur artik kullanilmaz: temizlenir
update public.cin_siparisler set kur = null where durum not in ('Teslim Alındı', 'İptal') and kur is not null;

-- 3) cin_maliyet: siparisin para birimindeki masraflar siparisin kuruyla (teslimden once guncel, sonra sabit) cevrilir
do $$
declare d text := pg_get_functiondef('public.cin_maliyet(bigint)'::regprocedure); y text;
begin
  y := replace(d, 'declare v_kur numeric;', 'declare v_pb text; v_kur numeric;');
  y := replace(y, 'v_kur := public.cin_kur(p_id);', 'v_kur := public.cin_kur(p_id);
  select c.para_birimi into v_pb from public.cin_siparisler c where c.id = p_id;');
  y := replace(y, 'case when o.para_birimi = ''TRY'' then 1 else coalesce(o.odenen_kur, o.kur, v_kur) end',
    'case when o.para_birimi = ''TRY'' then 1 when o.para_birimi = v_pb then v_kur else coalesce((select nullif(a.doviz_kur ->> o.para_birimi, '''')::numeric from public.ayarlar a where a.id = 1), o.odenen_kur, o.kur, v_kur) end');
  if y = d or (length(y) - length(replace(y, 'when o.para_birimi = v_pb then v_kur', ''))) / length('when o.para_birimi = v_pb then v_kur') <> 2 then
    raise exception 'cin_maliyet beklenen metni icermiyor';
  end if;
  execute y;
end $$;

-- 4) stoga giriste dolar maliyeti: tam TL maliyet / teslim kuru
do $$
declare d text := pg_get_functiondef('public.cin_stok_senkron(bigint)'::regprocedure); y text;
begin
  y := replace(d, 'doviz_maliyet = case when c.para_birimi = ''TRY'' then null else r.birim_fiyat end',
                  'doviz_maliyet = case when c.para_birimi = ''TRY'' then null else round(r.birim_maliyet / nullif(r.kur, 0), 6) end');
  y := replace(y, 'case when c.para_birimi = ''TRY'' then null else r.birim_fiyat end,',
                  'case when c.para_birimi = ''TRY'' then null else round(r.birim_maliyet / nullif(r.kur, 0), 6) end,');
  if position('r.birim_fiyat' in y) > 0 then raise exception 'cin_stok_senkron beklenen metni icermiyor'; end if;
  execute y;
end $$;

-- 5) sevk edilmemis siparisin tahmini maliyeti: ithalat partileri dolar maliyeti x guncel kur
do $$
declare d text := pg_get_functiondef('public.siparis_maliyet(bigint)'::regprocedure); y text;
begin
  y := replace(d, 'q := q || h.miktar; c := c || h.birim_maliyet;
        if h.birim_maliyet is not null then v_son := h.birim_maliyet; end if;',
    'q := q || h.miktar;
        c := c || case when h.cin_kalem_id is not null and coalesce(h.para_birimi, ''TRY'') <> ''TRY'' and h.doviz_maliyet is not null
                       then round(h.doviz_maliyet * public.kur_tarih(h.para_birimi, current_date), 4) else h.birim_maliyet end;
        if c[array_length(c, 1)] is not null then v_son := c[array_length(c, 1)]; end if;');
  if y = d then raise exception 'siparis_maliyet beklenen metni icermiyor'; end if;
  execute y;
end $$;

-- 6) kar raporu: ithalat partisinden cikan malin maliyeti = dolar maliyeti x sevk gunu kuru
create or replace function public.kar_raporu(p_baslangic date default null, p_bitis date default null, p_yontem text default null)
returns table(siparis_id bigint, fis_no bigint, tarih date, cari_unvan text, fatura_tipi text, yontem text, urun_id bigint, urun_ad text,
              miktar numeric, satis_tutari numeric, maliyet numeric, kar numeric, maliyetsiz_miktar numeric)
language plpgsql stable set search_path to '' as $function$
declare
  v_vars text := coalesce((select maliyet_yontemi from public.ayarlar where id = 1), 'FIFO');
  v_yon text;
  v_urun bigint := -1;
  q numeric[]; c numeric[];
  dv numeric[]; dp text[]; -- ithalat partisinin dolar maliyeti ve para birimi (degilse null)
  -- stok eksiye dusen satislar: sonradan gelen alislarla eslesir
  d_i int[]; d_q numeric[];
  -- cikti satirlari
  o_row jsonb[] := '{}'; o_mal numeric[] := '{}'; o_eks numeric[] := '{}'; o_goster boolean[] := '{}';
  r record; kalan numeric; al numeric; idx int; v_maliyet numeric; v_eksik numeric; n int; gq numeric; v_dv numeric; v_bm numeric;
begin
  for r in
    select h.*, k.birim_fiyat * coalesce(s.iskonto_kat, 1) as birim_fiyat, s.fis_no as s_fis, s.fatura_tipi as s_tip, s.maliyet_yontemi as s_yon, s.nakliye_tip as s_ntip, s.nakliye_deger as s_ndeg, s.nakliye_tutar as s_ntut, s.ara_toplam as s_ara,
           cr.unvan as s_cari, u.ad as u_ad
    from public.stok_hareketleri h
    join public.urunler u on u.id = h.urun_id
    left join public.siparis_kalemleri k on k.id = h.kalem_id
    left join public.siparisler s on s.id = h.siparis_id
    left join public.cariler cr on cr.id = s.cari_id
    where (p_bitis is null or h.tarih <= p_bitis) and not (coalesce(s.durum, '') = 'İptal' and h.islem in ('Sevk', 'İade'))
    order by h.urun_id, h.tarih, (h.tur = 'Çıkış'), h.id
  loop
    if r.urun_id <> v_urun then v_urun := r.urun_id; q := '{}'; c := '{}'; dv := '{}'; dp := '{}'; d_i := '{}'; d_q := '{}'; end if;
    if r.tur = 'Giriş' then
      v_dv := case when r.cin_kalem_id is not null and coalesce(r.para_birimi, 'TRY') <> 'TRY' then r.doviz_maliyet end;
      gq := r.miktar;
      -- once bekleyen eksi stok satislarini kapat (en eskiden baslayarak)
      while gq > 0 and coalesce(array_length(d_q, 1), 0) > 0 loop
        al := least(gq, d_q[1]);
        if r.birim_maliyet is not null and d_i[1] > 0 then
          v_bm := case when v_dv is not null then coalesce(v_dv * public.kur_tarih(r.para_birimi, (o_row[d_i[1]]->>'tarih')::date), r.birim_maliyet) else r.birim_maliyet end;
          o_mal[d_i[1]] := o_mal[d_i[1]] + al * v_bm;
          o_eks[d_i[1]] := o_eks[d_i[1]] - al;
        end if;
        d_q[1] := d_q[1] - al; gq := gq - al;
        if d_q[1] <= 0 then d_i := d_i[2:]; d_q := d_q[2:]; end if;
      end loop;
      if gq > 0 then q := q || gq; c := c || r.birim_maliyet; dv := dv || v_dv; dp := dp || r.para_birimi; end if;
    else
      v_yon := coalesce(p_yontem, r.s_yon, v_vars);
      kalan := r.miktar; v_maliyet := 0; v_eksik := 0;
      while kalan > 0 and coalesce(array_length(q, 1), 0) > 0 loop
        idx := case when v_yon = 'LIFO' then array_length(q, 1) else 1 end;
        al := least(kalan, q[idx]);
        if c[idx] is null then v_eksik := v_eksik + al;
        elsif dv[idx] is not null then v_maliyet := v_maliyet + al * coalesce(dv[idx] * public.kur_tarih(dp[idx], r.tarih), c[idx]);
        else v_maliyet := v_maliyet + al * c[idx]; end if;
        q[idx] := q[idx] - al; kalan := kalan - al;
        if q[idx] <= 0 then
          if idx = array_length(q, 1) then q := q[1:idx-1]; c := c[1:idx-1]; dv := dv[1:idx-1]; dp := dp[1:idx-1];
          else q := q[1:idx-1] || q[idx+1:array_length(q,1)]; c := c[1:idx-1] || c[idx+1:array_length(c,1)];
               dv := dv[1:idx-1] || dv[idx+1:array_length(dv,1)]; dp := dp[1:idx-1] || dp[idx+1:array_length(dp,1)]; end if;
        end if;
      end loop;
      n := 0;
      if r.islem = 'Sevk' and r.kalem_id is not null then
        o_row := o_row || jsonb_build_object('siparis_id', r.siparis_id, 'fis_no', r.s_fis, 'tarih', r.tarih, 'cari', r.s_cari,
                   'tip', r.s_tip, 'yon', v_yon, 'urun_id', r.urun_id, 'urun', r.u_ad, 'miktar', r.miktar,
                   'satis', round(r.miktar * r.birim_fiyat - case when r.s_ntip = 'adet' then r.miktar * coalesce(r.s_ndeg, 0) when coalesce(r.s_ntut, 0) > 0 then r.miktar * r.birim_fiyat * r.s_ntut / nullif(r.s_ara, 0) else 0 end, 2));
        o_mal := o_mal || v_maliyet; o_eks := o_eks || (v_eksik + kalan);
        o_goster := o_goster || (p_baslangic is null or r.tarih >= p_baslangic);
        n := array_length(o_row, 1);
      end if;
      if kalan > 0 then d_i := d_i || n; d_q := d_q || kalan; end if;
    end if;
  end loop;

  for i in 1 .. coalesce(array_length(o_row, 1), 0) loop
    continue when not o_goster[i];
    siparis_id := (o_row[i]->>'siparis_id')::bigint; fis_no := (o_row[i]->>'fis_no')::bigint;
    tarih := (o_row[i]->>'tarih')::date; cari_unvan := o_row[i]->>'cari'; fatura_tipi := o_row[i]->>'tip';
    yontem := o_row[i]->>'yon'; urun_id := (o_row[i]->>'urun_id')::bigint; urun_ad := o_row[i]->>'urun';
    miktar := (o_row[i]->>'miktar')::numeric; satis_tutari := (o_row[i]->>'satis')::numeric;
    maliyet := round(o_mal[i], 2); kar := round(satis_tutari - o_mal[i], 2); maliyetsiz_miktar := o_eks[i];
    return next;
  end loop;
end $function$;
