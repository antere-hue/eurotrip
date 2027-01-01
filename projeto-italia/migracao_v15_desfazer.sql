-- Desfaz a migracao_v15.sql. Antes, voltar os workflows aos snapshots. Nenhuma oferta muda.
-- As âncoras se acertam sozinhas na rodada seguinte do W1.
begin;
create or replace function voos.ancoras_do_periodo(p_ida_de date, p_ida_ate date, p_dias integer)
returns table (rota text, data_ida date, noites smallint, desde date) language sql stable as $f$
  with fixas as (
    select distinct r.rota, d.data_ida
    from unnest(array['GRU⇄FCO', 'GRU→FCO / NAP→GRU', 'GRU→FCO / BRI→GRU', 'GRU→FCO / BDS→GRU']) as r(rota),
         unnest(array[p_ida_de, p_ida_de + ((p_ida_ate - p_ida_de) / 2), p_ida_ate]) as d(data_ida)
  )
  select f.rota, f.data_ida, p_dias::smallint, null::date from fixas f
  union all
  select a.rota, a.data_ida, a.noites, a.desde
  from voos.ancoras a
  where a.ativa and a.tipo = 'promovida' and a.noites = p_dias and a.data_ida between p_ida_de and p_ida_ate
    and not exists (select 1 from fixas f where f.rota = a.rota and f.data_ida = a.data_ida)
$f$;
delete from voos.custos_roteiro where roteiro = 'milao_capri';
alter table voos.custos_roteiro drop constraint custos_roteiro_roteiro_check;
alter table voos.custos_roteiro add constraint custos_roteiro_roteiro_check check (roteiro in ('roma_sul', 'roma_veneza_florenca'));
update voos.config_range set dias_principal = 10, atualizado_em = now() where id = 1 and dias_principal = 14 and 10 between noites_min and noites_max;
commit;
