-- Perakende sipariste cift tahsilat olmasin. siparisler.perakende_odeme: 'Alındı' = otomatik tahsilat, 'Linkle' = para gelene kadar tahsilat yok.
-- Siparise bagli gercek tahsilat kadar otomatik tahsilat azalir; gercek tahsilat silinirse geri gelir.
alter table public.siparisler add column if not exists perakende_odeme text;
alter table public.siparisler drop constraint if exists siparisler_perakende_odeme_chk;
alter table public.siparisler add constraint siparisler_perakende_odeme_chk check (perakende_odeme in ('Alındı','Linkle'));
update public.siparisler s set perakende_odeme = 'Alındı'
 where perakende_odeme is null and exists (select 1 from public.cari_hareketler h where h.siparis_id = s.id and h.islem = 'Tahsilat' and h.otomatik);

create or replace function private.perakende_esitle(p_siparis_id bigint) returns void
language plpgsql security definer set search_path to '' as $$
declare s public.siparisler; v_satis numeric; v_gercek numeric; v_hedef numeric := 0; v_id bigint; v_dv numeric;
begin
  select * into s from public.siparisler where id = p_siparis_id for update;
  if not found or s.perakende_odeme is null or s.durum = 'İptal' then return; end if;
  select coalesce(sum(borc), 0) into v_satis from public.cari_hareketler where siparis_id = s.id and islem = 'Satış' and otomatik;
  select coalesce(sum(alacak), 0) into v_gercek from public.cari_hareketler where siparis_id = s.id and islem = 'Tahsilat' and not otomatik;
  if s.perakende_odeme = 'Alındı' then v_hedef := greatest(v_satis - v_gercek, 0); end if;
  select id into v_id from public.cari_hareketler where siparis_id = s.id and islem = 'Tahsilat' and otomatik order by id limit 1;
  if v_hedef <= 0.005 then
    if v_id is not null then delete from public.cari_hareketler where siparis_id = s.id and islem = 'Tahsilat' and otomatik; end if;
    return;
  end if;
  v_dv := case when coalesce(s.para_birimi, 'TRY') <> 'TRY' and s.kur > 0 then v_hedef / s.kur end;
  if v_id is not null then
    update public.cari_hareketler set tarih = s.tarih, fatura_tipi = s.fatura_tipi, alacak = v_hedef, doviz_tutar = v_dv where id = v_id;
  else
    insert into public.cari_hareketler (tarih, cari_id, islem, fatura_tipi, belge_no, alacak, odeme_sekli, aciklama, siparis_id, otomatik, para_birimi, kur, doviz_tutar, olusturan)
    values (s.tarih, s.cari_id, 'Tahsilat', s.fatura_tipi, 'Fiş ' || s.fis_no, v_hedef, coalesce(s.gonderim_sekli, 'Perakende'),
            'Perakende satış - otomatik tahsilat', s.id, true, coalesce(s.para_birimi, 'TRY'), coalesce(s.kur, 1), v_dv, s.olusturan);
  end if;
end $$;

create or replace function private.perakende_adaylar(p_cari_id bigint, p_tip text, p_tarih date)
returns table (siparis_id bigint, fis_no bigint, tarih date, genel_toplam numeric, odeme text, acik numeric)
language sql stable security definer set search_path to '' as $$
  select x.id, x.fis_no, x.tarih, x.genel_toplam, x.perakende_odeme, x.acik from (
    select s.*, (select coalesce(sum(h.borc), 0) from public.cari_hareketler h where h.siparis_id = s.id and h.islem = 'Satış' and h.otomatik)
              - (select coalesce(sum(h.alacak), 0) from public.cari_hareketler h where h.siparis_id = s.id and h.islem = 'Tahsilat' and not h.otomatik) as acik
      from public.siparisler s join public.cariler c on c.id = s.cari_id
     where s.cari_id = p_cari_id and c.tip = 'Perakende' and s.fatura_tipi = p_tip and s.durum <> 'İptal' and s.perakende_odeme is not null
       and (s.perakende_odeme = 'Linkle' or s.tarih >= p_tarih - 30)
       and not exists (select 1 from public.platform_siparisler p where p.siparis_id = s.id)) x
   where x.acik > 0.005
$$;

create or replace function private.siparis_tek_grup(p_siparis_id bigint) returns text
language sql stable security definer set search_path to '' as $$
  select case when count(distinct hesap_grubu) = 1 then max(hesap_grubu) end from public.siparis_kalemleri where siparis_id = p_siparis_id and tutar > 0
$$;

create or replace function private.tg_perakende_bagla() returns trigger
language plpgsql security definer set search_path to '' as $$
declare v_id bigint; v_odeme text; v_n int;
begin
  if new.otomatik or new.islem <> 'Tahsilat' or new.siparis_id is not null or coalesce(new.alacak, 0) <= 0 or coalesce(new.para_birimi, 'TRY') <> 'TRY' then return new; end if;
  if not exists (select 1 from public.cariler where id = new.cari_id and tip = 'Perakende') then return new; end if;
  foreach v_odeme in array array['Linkle','Alındı'] loop
    if v_odeme = 'Alındı' and coalesce(new.aciklama, '') not ilike 'PayTR%' then exit; end if;
    select count(*), min(a.siparis_id) into v_n, v_id from private.perakende_adaylar(new.cari_id, new.fatura_tipi, new.tarih) a where a.odeme = v_odeme;
    if v_n = 0 then continue; end if;
    -- odeme 'Alındı' siparisten buyukse baska bir sey icin olabilir: sorulur
    if v_odeme = 'Alındı' and v_n = 1 and not exists (select 1 from private.perakende_adaylar(new.cari_id, new.fatura_tipi, new.tarih) a where a.siparis_id = v_id and new.alacak <= a.acik + 0.01) then v_id := null; end if;
    if v_n > 1 then
      select case when count(*) = 1 then min(a.siparis_id) end into v_id from private.perakende_adaylar(new.cari_id, new.fatura_tipi, new.tarih) a
       where a.odeme = v_odeme and abs(a.acik - new.alacak) < 0.01;
    end if;
    if v_id is not null then
      new.siparis_id := v_id;
      new.hesap_grubu := coalesce(private.siparis_tek_grup(v_id), new.hesap_grubu);
    end if;
    exit;
  end loop;
  return new;
end $$;
drop trigger if exists perakende_bagla on public.cari_hareketler;
create trigger perakende_bagla before insert on public.cari_hareketler for each row execute function private.tg_perakende_bagla();

create or replace function private.tg_perakende_esitle() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if tg_op <> 'INSERT' and not old.otomatik and old.islem = 'Tahsilat' and old.siparis_id is not null then perform private.perakende_esitle(old.siparis_id); end if;
  if tg_op <> 'DELETE' and not new.otomatik and new.islem = 'Tahsilat' and new.siparis_id is not null
     and (tg_op = 'INSERT' or new.siparis_id is distinct from old.siparis_id) then perform private.perakende_esitle(new.siparis_id); end if;
  return null;
end $$;
drop trigger if exists perakende_esitle on public.cari_hareketler;
create trigger perakende_esitle after insert or delete or update of alacak, siparis_id, islem on public.cari_hareketler for each row execute function private.tg_perakende_esitle();

create or replace function public.siparis_odeme(p_siparis_id bigint, p_odeme text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s public.siparisler; v_tip text; v_h bigint; v_n int; v_t numeric;
begin
  if auth.uid() is null or not exists (select 1 from public.profiller where id = auth.uid()) then raise exception 'Yetkisiz'; end if;
  if p_odeme is null or p_odeme not in ('Alındı','Linkle') then raise exception 'Ödeme seçimi geçersiz.'; end if;
  select * into s from public.siparisler where id = p_siparis_id for update;
  if not found then raise exception 'Sipariş bulunamadı.'; end if;
  if s.durum = 'İptal' then raise exception 'İptal edilmiş sipariş düzenlenemez.'; end if;
  select tip into v_tip from public.cariler where id = s.cari_id;
  if s.perakende_odeme is null then raise exception 'Bu seçim sadece perakende siparişlerde var.'; end if;
  if p_odeme = 'Linkle' and exists (select 1 from public.platform_siparisler where siparis_id = s.id) then raise exception 'Platform siparişinde ödeme platformdan gelir.'; end if;
  update public.siparisler set perakende_odeme = p_odeme where id = s.id;
  if v_tip = 'Perakende' and not exists (select 1 from public.platform_siparisler where siparis_id = s.id)
     and not exists (select 1 from public.cari_hareketler where siparis_id = s.id and islem = 'Tahsilat' and not otomatik) then
    select count(*), min(h.id), min(h.alacak) into v_n, v_h, v_t from public.cari_hareketler h
     where h.cari_id = s.cari_id and h.islem = 'Tahsilat' and not h.otomatik and h.siparis_id is null and h.fatura_tipi = s.fatura_tipi
       and h.aciklama ilike 'PayTR%' and h.kaynak is distinct from 'siparissiz' and h.tarih >= s.tarih - 30;
    if v_n = 1 and v_t <= s.genel_toplam + 0.01 then
      update public.cari_hareketler set siparis_id = s.id, hesap_grubu = coalesce(private.siparis_tek_grup(s.id), hesap_grubu) where id = v_h;
    else v_h := null; end if;
  end if;
  perform private.perakende_esitle(s.id);
  return jsonb_build_object('baglanan', v_h, 'kalan', (select coalesce(sum(borc - alacak), 0) from public.cari_hareketler where siparis_id = s.id));
end $$;

create or replace function public.perakende_bagsiz(p_cari_id bigint) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiller where id = auth.uid()) then raise exception 'Yetkisiz'; end if;
  return (select coalesce(jsonb_agg(x order by x->>'tarih'), '[]'::jsonb) from (
    select jsonb_build_object('id', h.id, 'tarih', h.tarih, 'tutar', h.alacak, 'fatura_tipi', h.fatura_tipi, 'belge_no', h.belge_no,
      'adaylar', (select jsonb_agg(to_jsonb(a) order by a.tarih desc) from private.perakende_adaylar(h.cari_id, h.fatura_tipi, h.tarih) a)) as x
      from public.cari_hareketler h join public.cariler c on c.id = h.cari_id
     where h.cari_id = p_cari_id and c.tip = 'Perakende' and h.islem = 'Tahsilat' and not h.otomatik and h.siparis_id is null
       and h.aciklama ilike 'PayTR%' and h.kaynak is distinct from 'siparissiz') y
   where x->'adaylar' <> 'null'::jsonb);
end $$;

create or replace function public.perakende_tahsilat_bagla(p_hareket_id bigint, p_siparis_id bigint) returns void
language plpgsql security definer set search_path to '' as $$
declare h public.cari_hareketler;
begin
  if auth.uid() is null or not exists (select 1 from public.profiller where id = auth.uid()) then raise exception 'Yetkisiz'; end if;
  select * into h from public.cari_hareketler where id = p_hareket_id for update;
  if not found or h.otomatik or h.islem <> 'Tahsilat' or h.siparis_id is not null then raise exception 'Bu tahsilat siparişe bağlanamaz.'; end if;
  if not exists (select 1 from public.cariler where id = h.cari_id and tip = 'Perakende') then raise exception 'Bu işlem sadece perakende carilerde var.'; end if;
  if p_siparis_id is null then update public.cari_hareketler set kaynak = 'siparissiz' where id = h.id and kaynak is null; return; end if;
  if not exists (select 1 from private.perakende_adaylar(h.cari_id, h.fatura_tipi, h.tarih) a where a.siparis_id = p_siparis_id) then raise exception 'Bu sipariş seçilemez (iptal, başka hesap ya da ödemesi tamam).'; end if;
  update public.cari_hareketler set siparis_id = p_siparis_id, hesap_grubu = coalesce(private.siparis_tek_grup(p_siparis_id), hesap_grubu) where id = h.id;
end $$;

revoke all on function private.perakende_esitle(bigint), private.perakende_adaylar(bigint, text, date), private.siparis_tek_grup(bigint), private.tg_perakende_bagla(), private.tg_perakende_esitle() from public, anon;
grant execute on function private.perakende_esitle(bigint) to authenticated, service_role;
revoke all on function public.siparis_odeme(bigint, text), public.perakende_bagsiz(bigint), public.perakende_tahsilat_bagla(bigint, bigint) from public, anon;
grant execute on function public.siparis_odeme(bigint, text), public.perakende_bagsiz(bigint), public.perakende_tahsilat_bagla(bigint, bigint) to authenticated, service_role;

do $do$
declare d text; y text;
begin
  d := pg_get_functiondef('public.siparis_kaydet(bigint,jsonb,text,text,date,numeric,text,text,text)'::regprocedure);
  if d not like '%perakende_odeme%' then
    y := replace(d, 'if v_cari.tip = ''Perakende'' then', 'if v_cari.tip = ''Perakende'' then
      update public.siparisler set perakende_odeme = ''Alındı'' where id = v_sip.id;');
    if y = d then raise exception 'siparis_kaydet degistirilemedi'; end if; execute y;
  end if;
  d := pg_get_functiondef('public.siparis_guncelle(bigint,jsonb,text,text,date,numeric,text,text,text)'::regprocedure);
  if d not like '%perakende_esitle%' then
    y := regexp_replace(d, 'update public\.cari_hareketler set\s+tarih = v_sip\.tarih, fatura_tipi = v_sip\.fatura_tipi, alacak = v_sip\.genel_toplam\s+where siparis_id = v_sip\.id and islem = ''Tahsilat'' and otomatik;', 'perform private.perakende_esitle(v_sip.id);');
    if y = d then raise exception 'siparis_guncelle degistirilemedi'; end if; execute y;
  end if;
  d := pg_get_functiondef('public.siparis_iskonto(bigint,text,numeric)'::regprocedure);
  if d not like '%perakende_esitle%' then
    y := replace(d, 'update public.cari_hareketler set alacak = s.genel_toplam where siparis_id = s.id and islem = ''Tahsilat'' and otomatik;', 'perform private.perakende_esitle(s.id);');
    if y = d then raise exception 'siparis_iskonto degistirilemedi'; end if; execute y;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'v_siparisler' and column_name = 'perakende_odeme') then
    d := pg_get_viewdef('public.v_siparisler'::regclass);
    y := replace(d, ' AS hesap_kalan', ' AS hesap_kalan, s.perakende_odeme');
    if y = d then raise exception 'v_siparisler degistirilemedi'; end if;
    execute 'create or replace view public.v_siparisler with (security_invoker = true) as ' || y;
  end if;
end $do$;

-- TESTLER: ic blok her durumda geri alinir; biri tutmazsa migration da geri alinir
do $t$
declare o text := ''; c bigint; ct bigint; s1 bigint; s2 bigint; h bigint; r jsonb; u bigint; k jsonb; b0 numeric; b1 numeric; n0 bigint; n1 bigint;
begin
  begin
    execute 'create sequence public.tmp_fis_test start 900001';
    execute 'alter table public.siparisler alter column fis_no set default nextval(''public.tmp_fis_test'')';
    perform set_config('request.jwt.claims', '{"sub":"' || (select id from public.profiller limit 1) || '","role":"authenticated"}', true);
    select id into u from public.urunler order by id limit 1;
    k := jsonb_build_array(jsonb_build_object('urun_id',u,'miktar',1,'birim_fiyat',1000));
    select sum(borc-alacak), count(*) into b0, n0 from public.cari_hareketler;
    perform private.perakende_esitle(id) from public.siparisler where perakende_odeme is not null;
    select sum(borc-alacak), count(*) into b1, n1 from public.cari_hareketler;
    if b0 <> b1 or n0 <> n1 then o := o || 'T0 '; end if;
    insert into public.cariler(unvan,tip) values ('TEST PER','Perakende') returning id into c;
    insert into public.cariler(unvan,tip) values ('TEST TOP','Toptan') returning id into ct;
    r := public.siparis_kaydet(c,k,'R',null,current_date,0.2); s1 := (r->>'id')::bigint;
    if (select hesap_kalan from public.v_siparisler where id=s1) <> 0 then o := o || 'T1 '; end if;
    insert into public.cari_hareketler(tarih,cari_id,islem,fatura_tipi,alacak,odeme_sekli,aciklama) values (current_date,c,'Tahsilat','R',1200,'Kredi kartı','PayTR ödeme linki · test') returning id into h;
    if (select siparis_id from public.cari_hareketler where id=h) is distinct from s1 or exists(select 1 from public.cari_hareketler where siparis_id=s1 and otomatik and islem='Tahsilat') or (select sum(borc-alacak) from public.cari_hareketler where cari_id=c) <> 0 then o := o || 'T2 '; end if;
    perform public.siparis_guncelle(s1, jsonb_build_array(jsonb_build_object('urun_id',u,'miktar',2,'birim_fiyat',1000)),'R',null,current_date,0.2);
    if (select coalesce(sum(alacak),0) from public.cari_hareketler where siparis_id=s1 and otomatik) <> 1200 or (select sum(borc-alacak) from public.cari_hareketler where cari_id=c) <> 0 then o := o || 'T3 '; end if;
    perform public.siparis_iskonto(s1,'%',50);
    if (select sum(borc-alacak) from public.cari_hareketler where cari_id=c) <> 0 then o := o || 'T3b '; end if;
    delete from public.cari_hareketler where id=h;
    if (select coalesce(sum(alacak),0) from public.cari_hareketler where siparis_id=s1 and otomatik) <> 1200 or (select sum(borc-alacak) from public.cari_hareketler where cari_id=c) <> 0 then o := o || 'T4 '; end if;
    r := public.siparis_kaydet(c,k,'R',null,current_date,0.2); s2 := (r->>'id')::bigint;
    r := public.siparis_odeme(s2,'Linkle');
    if (r->>'kalan')::numeric <> 1200 then o := o || 'T5 '; end if;
    perform public.siparis_guncelle(s2,k,'R',null,current_date,0.2);
    if (select hesap_kalan from public.v_siparisler where id=s2) <> 1200 then o := o || 'T5b '; end if;
    insert into public.cari_hareketler(tarih,cari_id,islem,fatura_tipi,alacak,odeme_sekli,aciklama) values (current_date,c,'Tahsilat','R',500,'Kredi kartı','PayTR ödeme linki · test');
    insert into public.cari_hareketler(tarih,cari_id,islem,fatura_tipi,alacak,odeme_sekli) values (current_date,c,'Tahsilat','R',700,'Havale / EFT');
    if (select hesap_kalan from public.v_siparisler where id=s2) <> 0 or (select coalesce(sum(alacak),0) from public.cari_hareketler where siparis_id=s1 and otomatik) <> 1200 then o := o || 'T6 '; end if;
    perform public.siparis_iptal(s2);
    if (select sum(borc-alacak) from public.cari_hareketler where cari_id=c) <> -1200 then o := o || 'T7 '; end if;
    r := public.siparis_kaydet(c,k,'R',null,current_date,0.2); s2 := (r->>'id')::bigint;
    insert into public.cari_hareketler(tarih,cari_id,islem,fatura_tipi,alacak,odeme_sekli,aciklama) values (current_date,c,'Tahsilat','R',1200,'Kredi kartı','PayTR kart tahsilatı') returning id into h;
    r := public.perakende_bagsiz(c);
    if (select siparis_id from public.cari_hareketler where id=h) is not null or jsonb_array_length(r->0->'adaylar') <> 2 then o := o || 'T8 '; end if;
    perform public.perakende_tahsilat_bagla(h,s2);
    if (select hesap_kalan from public.v_siparisler where id=s2) <> 0 or jsonb_array_length(public.perakende_bagsiz(c)) <> 0 then o := o || 'T8b '; end if;
    r := public.siparis_kaydet(ct,k,'R',null,current_date,0.2);
    insert into public.cari_hareketler(tarih,cari_id,islem,fatura_tipi,alacak,odeme_sekli,aciklama) values (current_date,ct,'Tahsilat','R',1200,'Kredi kartı','PayTR ödeme linki') returning id into h;
    if (select siparis_id from public.cari_hareketler where id=h) is not null or (select sum(borc-alacak) from public.cari_hareketler where cari_id=ct) <> 0 then o := o || 'T9 '; end if;
    insert into public.cariler(unvan,tip) values ('TEST PER2','Perakende') returning id into c;
    insert into public.cari_hareketler(tarih,cari_id,islem,fatura_tipi,alacak,odeme_sekli,aciklama) values (current_date,c,'Tahsilat','R',1200,'Kredi kartı','PayTR ödeme linki');
    r := public.siparis_kaydet(c,k,'R',null,current_date,0.2); r := public.siparis_odeme((r->>'id')::bigint,'Alındı');
    if (select sum(borc-alacak) from public.cari_hareketler where cari_id=c) <> 0 or r->>'baglanan' is null then o := o || 'T10 '; end if;
    raise exception using errcode = 'TT001', message = 'SONUC:' || o;
  exception when sqlstate 'TT001' then
    if sqlerrm <> 'SONUC:' then raise exception 'Basarisiz testler %', sqlerrm; end if;
  end;
end $t$;
notify pgrst, 'reload schema';
