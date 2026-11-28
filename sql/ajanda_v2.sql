-- NOTLAR & HATIRLATMALAR v2: zengin metin, ekler (fotograf / dosya / cizim), elle siralama, bildirimden tamamla / ertele.
alter table public.ajanda add column if not exists icerik_html text;                       -- bicimli metin (kalin, baslik, liste, onay kutulari)
alter table public.ajanda add column if not exists ekler jsonb not null default '[]'::jsonb; -- [{yol, ad, tur, boyut, cizim}]
alter table public.ajanda add column if not exists sira double precision;                    -- elle siralama (buyuk = ustte)
alter table public.ajanda add column if not exists islem_token uuid not null default gen_random_uuid(); -- bildirimdeki butonlar icin
update public.ajanda set sira = extract(epoch from olusturma) * 1000 where sira is null;

-- ekler: ozel depo; herkes yalniz kendi klasorune (kullanici_id/...) erisir
insert into storage.buckets (id, name, public, file_size_limit) values ('ajanda', 'ajanda', false, 26214400) on conflict (id) do nothing;
drop policy if exists "ajanda kendi okuma" on storage.objects;
drop policy if exists "ajanda kendi yukleme" on storage.objects;
drop policy if exists "ajanda kendi guncelleme" on storage.objects;
drop policy if exists "ajanda kendi silme" on storage.objects;
create policy "ajanda kendi okuma" on storage.objects for select to authenticated using (bucket_id = 'ajanda' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ajanda kendi yukleme" on storage.objects for insert to authenticated with check (bucket_id = 'ajanda' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ajanda kendi guncelleme" on storage.objects for update to authenticated using (bucket_id = 'ajanda' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ajanda kendi silme" on storage.objects for delete to authenticated using (bucket_id = 'ajanda' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- kisiye bildirim: ek veri (bildirimdeki butonlar)
drop function if exists private.bildir_kisi(uuid, text, text, text, text);
create or replace function private.bildir_kisi(p_kime uuid, p_baslik text, p_metin text, p_url text default '#/', p_etiket text default null, p_veri jsonb default null)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform net.http_post(
    url := 'https://zxlbtpimbygbagwouwmc.supabase.co/functions/v1/bildirim',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp4bGJ0cGltYnlnYmFnd291d21jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyMzc2OTEsImV4cCI6MjEwODgxMzY5MX0.nOWOKUALuxXzbSxsh8P2Uxpfsnf13RF7Unamm52yJdw'),
    body := jsonb_build_object('token', (select deger from public.sistem_ayar where anahtar = 'yedek_token'), 'konu', 'hatirlatma', 'kime', p_kime,
              'baslik', left(p_baslik, 120), 'metin', left(coalesce(p_metin, ''), 380), 'url', p_url, 'etiket', p_etiket, 'veri', p_veri),
    timeout_milliseconds := 20000);
exception when others then null;
end $$;
revoke all on function private.bildir_kisi(uuid, text, text, text, text, jsonb) from public, anon, authenticated;

create or replace function private.ajanda_hatirlat() returns integer language plpgsql security definer set search_path to '' as $$
declare r record; n integer := 0; v_zaman text;
begin
  for r in
    select a.id, a.kullanici_id, a.baslik, a.icerik, a.hatirlat, a.once_dk, a.oncelik, a.liste, a.islem_token, c.unvan
      from public.ajanda a left join public.cariler c on c.id = a.cari_id
     where a.hatirlat is not null and not a.tamam and not a.arsiv and a.silindi is null
       and a.hatirlat - make_interval(mins => a.once_dk) <= now() and a.hatirlat > now() - interval '2 days'
       and (a.bildirildi is null or a.bildirildi < a.hatirlat)
     order by a.hatirlat limit 200
     for update of a skip locked
  loop
    v_zaman := to_char(r.hatirlat at time zone 'Europe/Istanbul', 'DD.MM HH24:MI');
    perform private.bildir_kisi(r.kullanici_id,
      case when r.oncelik = 3 then '❗ ' else '⏰ ' end || coalesce(nullif(trim(r.baslik), ''), left(coalesce(r.icerik, 'Hatırlatma'), 80)),
      concat_ws(' · ', case when r.once_dk > 0 then v_zaman || ' (' || case when r.once_dk >= 1440 then (r.once_dk / 1440) || ' gün' when r.once_dk >= 60 then (r.once_dk / 60) || ' saat' else r.once_dk || ' dk' end || ' sonra)' else v_zaman end,
        r.unvan, nullif(left(coalesce(r.icerik, ''), 200), ''),
        case when jsonb_array_length(r.liste) > 0 then (select count(*) filter (where (x->>'ok')::boolean) from jsonb_array_elements(r.liste) x) || '/' || jsonb_array_length(r.liste) || ' tamam' end),
      '#/ajanda?id=' || r.id, 'ajanda-' || r.id,
      jsonb_build_object('ajanda', jsonb_build_object('id', r.id, 'token', r.islem_token, 'url', 'https://zxlbtpimbygbagwouwmc.supabase.co/functions/v1/ajanda-islem')));
    update public.ajanda set bildirildi = r.hatirlat where id = r.id;
    n := n + 1;
  end loop;
  delete from public.ajanda where silindi < now() - interval '30 days';
  return n;
end $$;
revoke all on function private.ajanda_hatirlat() from public, anon, authenticated;
