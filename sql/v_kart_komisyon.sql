-- Kart / PayTR komisyonu: her PayTR cekiminin kesintisi ve bize kalan kismi (musteriye yansitilan haric)
create or replace view public.v_kart_komisyon with (security_invoker = true) as
with b as (
  select p.*, ps.siparis_id as ps_siparis_id, ps.platform as ps_platform, o.id as olo_id, l.komisyon as l_komisyon,
    coalesce(o.hizmet_bedeli, case when h.id is not null then greatest(p.islem_tutari - h.alacak, 0) end, 0) as mus
  from public.paytr_islemler p
  left join public.platform_siparisler ps on ps.id = p.platform_siparis_id
  left join lateral (select x.* from public.odeme_link_odemeleri x where x.merchant_oid = p.siparis_no order by x.id desc limit 1) o on true
  left join public.odeme_linkleri l on l.id = o.link_id
  left join public.cari_hareketler h on h.id = p.cari_hareket_id
  where p.islem_tipi in ('Satış', 'İade'))
select id, hesap, islem_tarihi as tarih, islem_tipi, islem_tutari,
  coalesce(kesinti_tutari, 0) * case when islem_tipi = 'İade' then -1 else 1 end as kesinti,
  mus as musteri_odedi, l_komisyon as link_komisyon,
  greatest(coalesce(kesinti_tutari, 0) - mus, 0) * case when islem_tipi = 'İade' then -1 else 1 end as bize_kalan,
  coalesce(siparis_id, ps_siparis_id) as siparis_id, ps_platform as platform,
  case when coalesce(siparis_id, ps_siparis_id) is not null then 'Sipariş' when olo_id is not null then 'Ödeme linki' when cari_id is not null then 'Cari tahsilatı' else 'Diğer' end as kaynak,
  cari_id
from b;
grant select on public.v_kart_komisyon to authenticated;
