-- Isbasi fatura PDF'leri: GIB'e gidip imzalanan faturanin PDF'i Isbasi'ndan indirilip burada saklanir
-- (Isbasi API e-posta gondermiyor; musteriye baglanti programdan gonderilir). Depo ozeldir, erisim imzali baglantiyla.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('faturalar', 'faturalar', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;
alter table public.isbasi_faturalar add column if not exists pdf_yol text;
