-- 14.12.2026: Isbasi API'si calismazken fatura Isbasi'nin kendi ekraninda kesilir; programda "kesildi" isaretlenir.
-- isbasi_faturalar'a durum 'Kesildi', tur 'Elle (İşbaşı)', isbasi_id bos, gib_durum / eposta_durum 'Elle' (otomatik e-posta cron'u atlar)
create or replace function public.fatura_elle_kesildi(p_siparis_id bigint, p_fatura_no text default null, p_tarih date default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_s record;
begin
  if not private.is_admin() then raise exception 'Sadece yönetici'; end if;
  select id, genel_toplam, fatura_tipi, durum into v_s from siparisler where id = p_siparis_id;
  if v_s.id is null then raise exception 'Sipariş bulunamadı'; end if;
  if exists (select 1 from isbasi_faturalar where siparis_id = p_siparis_id and ortam = 'canli' and durum = 'Kesildi') then
    raise exception 'Bu siparişin faturası zaten kesilmiş görünüyor';
  end if;
  insert into isbasi_faturalar (siparis_id, ortam, durum, tur, tutar, fatura_no, gib_durum, eposta_durum, olusturma)
  values (p_siparis_id, 'canli', 'Kesildi', 'Elle (İşbaşı)', v_s.genel_toplam, nullif(trim(p_fatura_no), ''), 'Elle', 'Elle',
          coalesce(p_tarih::timestamp + time '12:00', now()))
  returning id into v_id;
  return v_id;
end $$;
create or replace function public.fatura_elle_geri_al(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not private.is_admin() then raise exception 'Sadece yönetici'; end if;
  delete from isbasi_faturalar where id = p_id and tur = 'Elle (İşbaşı)' and isbasi_id is null;
  if not found then raise exception 'Sadece elle işaretlenen kayıt geri alınabilir'; end if;
end $$;
revoke all on function public.fatura_elle_kesildi(bigint, text, date) from public, anon;
revoke all on function public.fatura_elle_geri_al(bigint) from public, anon;
grant execute on function public.fatura_elle_kesildi(bigint, text, date) to authenticated;
grant execute on function public.fatura_elle_geri_al(bigint) to authenticated;
