-- 23.12.2026: Siparissiz (serbest) fatura: orn. Hepsiburada fatura talepleri. siparis_id bos, cari_id dolu; satirlar serbest jsonb'de.
alter table public.isbasi_faturalar alter column siparis_id drop not null;
alter table public.isbasi_faturalar add column if not exists cari_id bigint references public.cariler(id) on delete set null;
alter table public.isbasi_faturalar add column if not exists serbest jsonb;
alter table public.isbasi_faturalar add column if not exists cari_hareket_id bigint references public.cari_hareketler(id) on delete set null;
create index if not exists isbasi_faturalar_cari_idx on public.isbasi_faturalar(cari_id);
