-- Desfaz a migracao_hoteis.sql. APAGA o histórico de hotéis. A fonte só é desligada: voos.buscas aponta para ela.
begin;
drop table voos.hotel_precos;
drop table voos.hotel_faixas;
update voos.fontes set ativo = false, motivo_inativa = 'pesquisa de hotéis desfeita' where id = 'serpapi_hotels';
commit;
