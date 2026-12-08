-- Fatura e-postasi (Brevo): Isbasi API faturayi e-postalamadigi icin imzalanan faturanin PDF'i Brevo ile musteriye gonderilir.
-- Brevo ayarlari entegrasyonlar.platform='Brevo' satirinda (api_key, gonderen_eposta, gonderen_ad); aktif = otomatik gonderim.
alter table public.entegrasyonlar drop constraint if exists entegrasyonlar_platform_check;
alter table public.entegrasyonlar add constraint entegrasyonlar_platform_check
  check (platform = any (array['PayTR','PayTR 2','Trendyol','Hepsiburada','Koçtaş','N11','gradde.com.tr','eviyeshop.com','İşbaşı','Brevo']));
alter table public.isbasi_faturalar add column if not exists eposta_durum text;   -- Gönderildi / Hata / Adres yok
alter table public.isbasi_faturalar add column if not exists eposta_adres text;
alter table public.isbasi_faturalar add column if not exists eposta_zaman timestamptz;
alter table public.isbasi_faturalar add column if not exists eposta_hata text;

-- 5 dakikada bir: imzalanan ve henuz e-postalanmamis faturalari gonder (Brevo 'Otomatik' acik olmali)
select cron.schedule('fatura-eposta', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://zxlbtpimbygbagwouwmc.supabase.co/functions/v1/isbasi-fatura',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('token', (select deger from public.sistem_ayar where anahtar = 'yedek_token'), 'eylem', 'oto_eposta'),
    timeout_milliseconds := 150000
  );
$$);
