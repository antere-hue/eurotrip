-- prova_v14d.sql — teste 30 e 31 da especificação, no Postgres local com a semente e a migracao_v14d.sql. Cada linha falha com erro.
\set ON_ERROR_STOP 1
create temp table antes as select md5(string_agg(o::text, '|' order by o.id)) as h from voos.ofertas o;
create temp table serie10 as select * from voos.v_hist_ancora_diario;
create temp table est10 as select * from voos.v_estatisticas_rota;
do $f$ begin
  assert (select dias_historico_valido from est10 where rota = 'GRU⇄FCO') = 23, 'histórico de 10 dias';
end $f$;
update voos.config_range set noites_min = 12, noites_max = 14, dias_principal = 12, atualizado_em = now() where id = 1;
do $f$ begin
  assert (select dias_historico_valido from voos.v_estatisticas_rota where rota = 'GRU⇄FCO') = 2, '31: 12 dias conta da primeira coleta, não de hoje';
  assert (select mediana from voos.v_estatisticas_rota where rota = 'GRU⇄FCO') < (select mediana from est10 where rota = 'GRU⇄FCO') - 500, '31: só ofertas de 12 dias';
  assert (select count(*) from voos.config_range_historico where noites_min = 9 and noites_max = 15 and dias_principal = 10) = 1, 'guardou o período anterior';
end $f$;
update voos.config_range set noites_min = 9, noites_max = 15, dias_principal = 10, atualizado_em = now() where id = 1;
update voos.config_range set atualizado_em = now() where id = 1;
do $f$ begin
  assert not exists (select * from voos.v_hist_ancora_diario except select * from serie10) and not exists (select * from serie10 except select * from voos.v_hist_ancora_diario), '30: histórico de 10 dias volta inteiro';
  assert not exists (select * from voos.v_estatisticas_rota except select * from est10), '30: estatística de 10 dias volta igual';
  assert (select h from antes) = (select md5(string_agg(o::text, '|' order by o.id)) from voos.ofertas o), '30: nenhuma oferta muda';
  assert (select count(*) from voos.config_range_historico) = 2, 'gravar o mesmo período não cria registro';
end $f$;
do $f$ declare q text; begin
  foreach q in array array['noites_min = 2', 'noites_max = 31', 'dias_principal = 16', 'noites_min = 14, noites_max = 12', 'ida_ate = ''2027-10-22''', 'ida_de = ''2027-10-21'', ida_ate = ''2027-10-01'''] loop
    begin
      execute 'update voos.config_range set ' || q || ' where id = 1';
      raise exception 'o banco aceitou %', q;
    exception when check_violation then null;
    end;
  end loop;
end $f$;
delete from voos.config_range_historico;
select 'prova_v14d: ok' as resultado;
