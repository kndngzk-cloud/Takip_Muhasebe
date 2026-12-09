-- 09.12.2026: LAMA / GRADDE adim 3: kartla odeme linkleri ve bayi portali
-- Supabase > SQL Editor > New query: bu metnin tamamini yapistirip Run deyin.
-- Odeme linki hangi gruba odeme alir (bayi portalinda musteri secer; yonetici linkinde secilir). Eski linkler GRADDE.
alter table public.odeme_linkleri add column if not exists hesap_grubu text not null default 'GRADDE';
alter table public.odeme_linkleri drop constraint if exists odeme_linkleri_hesap_grubu_chk;
alter table public.odeme_linkleri add constraint odeme_linkleri_hesap_grubu_chk check (hesap_grubu in ('GRADDE','LAMA'));

-- PayTR link odemesi: tahsilat linkin grubuna yazilir (degisen tek yer: cari_hareketler insert'inde hesap_grubu)
CREATE OR REPLACE FUNCTION public.paytr_link_odendi(p_callback_id text, p_merchant_oid text, p_tutar numeric, p_toplam numeric, p_odeme_tipi text, p_ham jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.odeme_link_odemeleri; l public.odeme_linkleri; v_m int; v_p bigint; v_h bigint; v_an timestamp := (now() at time zone 'Europe/Istanbul');
  v_odenen numeric; v_toplam numeric; v_cari numeric; v_not text;
begin
  select * into o from public.odeme_link_odemeleri where callback_id = p_callback_id for update;
  if not found then raise exception 'Link ödemesi bulunamadı: %', p_callback_id; end if;
  if o.durum = 'Ödendi' then return jsonb_build_object('tekrar', true, 'makbuz_no', o.makbuz_no); end if;
  select * into l from public.odeme_linkleri where id = o.link_id;
  v_odenen := round(coalesce(p_tutar, o.odenecek, o.tutar), 2);
  v_toplam := round(coalesce(p_toplam, v_odenen), 2);
  v_cari := round(o.tutar, 2);
  if coalesce(o.odenecek, 0) > 0 and abs(v_odenen - o.odenecek) > 0.01 then v_cari := round(o.tutar * v_odenen / o.odenecek, 2); end if;
  if l.komisyon = 'Cariden' and v_odenen > v_cari + 0.005 then
    v_not := ' · karttan ' || translate(to_char(v_odenen, 'FM999G999G990D00'), ',.', '.,') || ' TL çekildi, %'
      || translate(to_char(round((v_odenen - v_cari) / v_odenen * 100, 2), 'FM990D00'), '.', ',') || ' komisyon (' || translate(to_char(v_odenen - v_cari, 'FM999G999G990D00'), ',.', '.,') || ' TL) cariden düşüldü';
  elsif v_toplam > v_cari + 0.005 then
    v_not := ' · karttan ' || translate(to_char(v_toplam, 'FM999G999G990D00'), ',.', '.,') || ' TL çekildi (komisyon müşteriden)';
  else v_not := ''; end if;
  v_m := nextval('public.makbuz_no_seq');
  insert into public.paytr_islemler (hesap, dis_ref, islem_tipi, islem_tarihi, islem_zamani, siparis_no, islem_tutari, odeme_tutari, para_birimi, odeme_tipi, ham,
                                     durum, cari_id, fatura_tipi, makbuz_no, eslesme_zamani)
  values ('PayTR', 'link:' || p_merchant_oid, 'Satış', v_an::date, to_char(v_an, 'DD.MM.YYYY HH24:MI'), p_merchant_oid, v_odenen, v_toplam, 'TRY', p_odeme_tipi, p_ham,
          'Cari', l.cari_id, l.fatura_tipi, v_m, now())
  on conflict (dis_ref) do nothing
  returning id into v_p;
  if v_p is null then raise exception 'Bu PayTR ödemesi zaten kayıtlı: %', p_merchant_oid; end if;
  insert into public.cari_hareketler (tarih, cari_id, islem, fatura_tipi, hesap_grubu, alacak, borc, para_birimi, kur, odeme_sekli, belge_no, aciklama, olusturan)
  values (v_an::date, l.cari_id, 'Tahsilat', l.fatura_tipi, coalesce(l.hesap_grubu, 'GRADDE'), v_cari, 0, 'TRY', 1, 'Kredi kartı', 'Makbuz ' || v_m,
          'PayTR ödeme linki · sipariş ' || p_merchant_oid
            || case when coalesce(o.taksit, 0) > 1 then ' · ' || o.taksit || ' taksit' else '' end
            || v_not,
          l.olusturan)
  returning id into v_h;
  update public.paytr_islemler set cari_hareket_id = v_h where id = v_p;
  update public.odeme_link_odemeleri set durum = 'Ödendi', merchant_oid = p_merchant_oid, toplam = v_toplam, odeme_zamani = now(),
         tutar = v_cari, paytr_islem_id = v_p, cari_hareket_id = v_h, makbuz_no = v_m where id = o.id;
  return jsonb_build_object('makbuz_no', v_m, 'cari_hareket_id', v_h, 'paytr_islem_id', v_p);
end $function$;
