-- Desfaz a migracao_v14c.sql. Antes, voltar o W1 ao snapshot. Âncora promovida com mais de 11 noites sai.
begin;
delete from voos.ancoras where noites > 11;
update voos.config_range set noites_max = 11, atualizado_em = now() where id = 1;
alter table voos.config_range alter column noites_max set default 11;
alter table voos.config_range drop constraint range_limites_ck;
alter table voos.config_range add constraint range_limites_ck check (
  ida_de >= '2027-10-01' and ida_ate <= '2027-10-21' and ida_de <= ida_ate and
  noites_min >= 9 and noites_max <= 11 and noites_min <= noites_max);
alter table voos.ancoras drop constraint ancoras_noites_check;
alter table voos.ancoras add constraint ancoras_noites_check check (noites between 9 and 11);
commit;
