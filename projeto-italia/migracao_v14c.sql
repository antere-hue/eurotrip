-- migracao_v14c.sql — viagens de até 15 dias na pesquisa base (pedido de 24/12/2026).
-- Só alarga duas travas e o range da coleta. Nenhuma linha de histórico muda; as 12 âncoras seguem em 10 noites.
-- Rodar ANTES de gravar o W1 novo: o 11e pode promover uma âncora de 15 noites, que a trava antiga recusaria.
-- O W1 antigo continua funcionando com o range novo (o código dele corta em 11).
begin;
alter table voos.ancoras drop constraint ancoras_noites_check;
alter table voos.ancoras add constraint ancoras_noites_check check (noites between 9 and 15);
alter table voos.config_range drop constraint range_limites_ck;
alter table voos.config_range add constraint range_limites_ck check (
  ida_de >= '2027-10-01' and ida_ate <= '2027-10-21' and ida_de <= ida_ate and
  noites_min >= 9 and noites_max <= 15 and noites_min <= noites_max);
alter table voos.config_range alter column noites_max set default 15;
update voos.config_range set noites_max = 15, atualizado_em = now() where id = 1;
commit;
