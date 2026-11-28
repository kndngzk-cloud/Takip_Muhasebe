-- NOTLAR & HATIRLATMALAR (ajanda): her kullanicinin kendine ozel notlari / hatirlatmalari.
-- Hatirlatma zamani gelince o kullanicinin cihazlarina anlik bildirim gider (cron her dakika: private.ajanda_hatirlat).
create table if not exists public.ajanda (
  id bigserial primary key,
  kullanici_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  baslik text,
  icerik text,
  liste jsonb not null default '[]'::jsonb,          -- yapilacaklar: [{m: "metin", ok: false}]
  renk text,                                          -- kart rengi (sari, mavi, yesil, ...)
  etiketler text[] not null default '{}',
  sabit boolean not null default false,               -- en uste sabitle
  oncelik smallint not null default 0,                -- 0 yok, 1 dusuk, 2 orta, 3 yuksek
  hatirlat timestamptz,                               -- hatirlatma zamani
  once_dk integer not null default 0,                 -- kac dakika once bildirilsin
  tekrar text check (tekrar in ('gun', 'hafta_ici', 'hafta', 'ay', 'yil')),
  bildirildi timestamptz,                             -- bildirimi gonderilen hatirlatma zamani (ayni hatirlatma iki kez gitmesin)
  tamam boolean not null default false,
  tamam_zaman timestamptz,
  cari_id bigint references public.cariler(id) on delete set null,
  arsiv boolean not null default false,
  silindi timestamptz,                                -- cop kutusu (30 gun sonra kalici silinir)
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now()
);
create index if not exists ajanda_kul_idx on public.ajanda (kullanici_id);
create index if not exists ajanda_hatirlat_idx on public.ajanda (hatirlat) where not tamam and silindi is null and not arsiv;
create index if not exists ajanda_cari_idx on public.ajanda (cari_id);
alter table public.ajanda enable row level security;
drop policy if exists kendi on public.ajanda;
create policy kendi on public.ajanda for all to authenticated using (kullanici_id = (select auth.uid())) with check (kullanici_id = (select auth.uid()));
revoke all on public.ajanda from anon;
grant select, insert, update, delete on public.ajanda to authenticated;
grant usage, select on sequence public.ajanda_id_seq to authenticated;

-- belirli bir kullanicinin cihazlarina bildirim (bildirim fonksiyonu: body.kime)
create or replace function private.bildir_kisi(p_kime uuid, p_baslik text, p_metin text, p_url text default '#/', p_etiket text default null)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform net.http_post(
    url := 'https://zxlbtpimbygbagwouwmc.supabase.co/functions/v1/bildirim',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp4bGJ0cGltYnlnYmFnd291d21jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyMzc2OTEsImV4cCI6MjEwODgxMzY5MX0.nOWOKUALuxXzbSxsh8P2Uxpfsnf13RF7Unamm52yJdw'),
    body := jsonb_build_object('token', (select deger from public.sistem_ayar where anahtar = 'yedek_token'), 'konu', 'hatirlatma', 'kime', p_kime,
              'baslik', left(p_baslik, 120), 'metin', left(coalesce(p_metin, ''), 380), 'url', p_url, 'etiket', p_etiket),
    timeout_milliseconds := 20000);
exception when others then null;
end $$;

-- zamani gelen hatirlatmalari bildirir (cron her dakika). 2 gunden eski kacirilmislar bildirilmez (programda "geciken" gorunur).
create or replace function private.ajanda_hatirlat() returns integer language plpgsql security definer set search_path to '' as $$
declare r record; n integer := 0; v_zaman text;
begin
  for r in
    select a.id, a.kullanici_id, a.baslik, a.icerik, a.hatirlat, a.once_dk, a.oncelik, a.liste, c.unvan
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
      '#/ajanda?id=' || r.id, 'ajanda-' || r.id);
    update public.ajanda set bildirildi = r.hatirlat where id = r.id;
    n := n + 1;
  end loop;
  -- cop kutusunda 30 gunu gecenleri kalici sil
  delete from public.ajanda where silindi < now() - interval '30 days';
  return n;
end $$;
revoke all on function private.ajanda_hatirlat() from public, anon, authenticated;

select cron.unschedule('ajanda-hatirlat') where exists (select 1 from cron.job where jobname = 'ajanda-hatirlat');
select cron.schedule('ajanda-hatirlat', '* * * * *', 'select private.ajanda_hatirlat()');
