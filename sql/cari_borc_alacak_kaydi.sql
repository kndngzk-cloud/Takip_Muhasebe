-- (05.12.2026) Cariye elle borc / alacak kaydi: 'Düzeltme' yerine kendi adiyla gorunen iki yeni islem turu.
alter table public.cari_hareketler drop constraint cari_hareketler_islem_check;
alter table public.cari_hareketler add constraint cari_hareketler_islem_check
  check (islem = any (array['Satış', 'Tahsilat', 'İptal', 'Düzeltme', 'Açılış', 'Alış', 'Ödeme', 'Borç kaydı', 'Alacak kaydı']));
-- bildirim: elle girilen borc / alacak kayitlari da bildirilsin
do $$
declare d text := pg_get_functiondef('private.tg_bld_cari()'::regprocedure); y text;
begin
  y := replace(d, 'new.islem in (''Açılış'', ''Düzeltme'', ''Satış'')', 'new.islem in (''Açılış'', ''Düzeltme'', ''Satış'', ''Borç kaydı'', ''Alacak kaydı'')');
  if y = d then raise exception 'tg_bld_cari beklenen metni icermiyor'; end if;
  execute y;
end $$;
