-- 09.12.2026: Programin kendi ekraninda (index.html) olusan donma ve hatalar istemci_hatalari'na yazilir (sayfa = 'program').
-- Oturum acmis kullanici sadece kayit ekleyebilir; okumayi yine sadece yonetici yapar.
drop policy if exists istemci_hatalari_ekle on public.istemci_hatalari;
create policy istemci_hatalari_ekle on public.istemci_hatalari for insert to authenticated with check (sayfa = 'program');
grant insert on public.istemci_hatalari to authenticated;
grant usage, select on sequence public.istemci_hatalari_id_seq to authenticated;
