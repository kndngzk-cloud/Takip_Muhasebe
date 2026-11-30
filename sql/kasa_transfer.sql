-- (Supabase'e kasa_transfer migration'i ile uygulandi) Kasalar / hesaplar arasi para aktarimi (virman).
-- Kaynaktan cikis + hedefe giris iki kasa hareketi olarak tek islemde; bakiyeler kasa_bakiye tetikleyicisiyle degisir.
alter table public.kasa_hareketleri add column if not exists transfer_grup uuid;
create index if not exists kasa_hareketleri_transfer_idx on public.kasa_hareketleri (transfer_grup) where transfer_grup is not null;

create or replace function public.kasa_transfer(p_kaynak bigint, p_hedef bigint, p_tutar numeric, p_hedef_tutar numeric default null, p_tarih date default null, p_aciklama text default null)
returns uuid language plpgsql set search_path to '' as $$
declare k public.kasa; h public.kasa; g uuid := gen_random_uuid(); ht numeric; ac text;
begin
  if auth.uid() is null then raise exception 'Giriş yapın.'; end if;
  if p_kaynak = p_hedef then raise exception 'Gönderen ve alan hesap aynı olamaz.'; end if;
  if coalesce(p_tutar, 0) <= 0 then raise exception 'Aktarılacak tutarı girin.'; end if;
  select * into k from public.kasa where id = p_kaynak for update;
  select * into h from public.kasa where id = p_hedef for update;
  if k.id is null or h.id is null then raise exception 'Hesap bulunamadı.'; end if;
  ht := case when k.para_birimi = h.para_birimi then p_tutar else p_hedef_tutar end;
  if coalesce(ht, 0) <= 0 then raise exception 'Farklı para biriminde: alan hesaba geçecek tutarı girin.'; end if;
  ac := nullif(trim(p_aciklama), '');
  insert into public.kasa_hareketleri (kasa_id, tarih, tutar, aciklama, kaynak, transfer_grup)
  values (k.id, coalesce(p_tarih, (now() at time zone 'Europe/Istanbul')::date), -round(p_tutar, 2), 'Aktarım → ' || h.ad || coalesce(' · ' || ac, ''), 'transfer', g),
         (h.id, coalesce(p_tarih, (now() at time zone 'Europe/Istanbul')::date), round(ht, 2), 'Aktarım ← ' || k.ad || coalesce(' · ' || ac, ''), 'transfer', g);
  return g;
end $$;
revoke execute on function public.kasa_transfer(bigint, bigint, numeric, numeric, date, text) from anon, public;
grant execute on function public.kasa_transfer(bigint, bigint, numeric, numeric, date, text) to authenticated;

create or replace function public.kasa_transfer_geri_al(p_grup uuid)
returns void language plpgsql set search_path to '' as $$
begin
  if auth.uid() is null then raise exception 'Giriş yapın.'; end if;
  delete from public.kasa_hareketleri where transfer_grup = p_grup and kaynak = 'transfer';
  if not found then raise exception 'Aktarım bulunamadı.'; end if;
end $$;
revoke execute on function public.kasa_transfer_geri_al(uuid) from anon, public;
grant execute on function public.kasa_transfer_geri_al(uuid) to authenticated;
