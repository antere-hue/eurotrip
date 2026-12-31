-- Desfaz a migracao_v14d.sql. Antes, voltar o W1, o W2, o W3 e o W6 aos snapshots. Nenhuma oferta muda.
-- Um período salvo fora de 9 a 15 dias volta para 9 a 15, e âncora fora dessa faixa sai.
begin;
create or replace view voos.v_hist_ancora_diario as
select o.rota, (o.coletado_em at time zone 'America/Sao_Paulo')::date as dia, min(o.preco_total) as preco_min
from voos.ofertas o
join voos.ancoras a on a.ativa and a.rota = o.rota and a.data_ida = o.data_ida and a.noites = o.noites
 and (o.coletado_em at time zone 'America/Sao_Paulo')::date >= a.desde
where o.valido and o.perna = 'rt'
group by 1, 2;
create or replace view voos.v_estatisticas_rota as
with h as (select * from voos.v_hist_ancora_diario where dia < (now() at time zone 'America/Sao_Paulo')::date)
select r.rota,
       percentile_cont(0.5)  within group (order by h.preco_min) as mediana,
       percentile_cont(0.25) within group (order by h.preco_min) as p25,
       min(h.preco_min) as minimo_ancoras,
       (select min(preco_total) from voos.ofertas x where x.valido and x.perna = 'rt' and x.rota = r.rota) as menor_ja_visto,
       count(h.dia) as dias_historico_valido
from (select distinct rota from voos.ancoras where ativa) r
left join h on h.rota = r.rota
group by r.rota;
create or replace view voos.v_variacao_24h as
with base as (
  select o.rota, o.preco_total, o.coletado_em
  from voos.ofertas o
  join voos.ancoras a on a.ativa and a.rota = o.rota and a.data_ida = o.data_ida and a.noites = o.noites
  where o.valido and o.perna = 'rt' and o.coletado_em >= now() - interval '48 hours'
)
select rota,
       min(preco_total) filter (where coletado_em >= now() - interval '24 hours') as melhor_24h,
       min(preco_total) filter (where coletado_em <  now() - interval '24 hours') as melhor_24h_antes,
       round(100.0 * (min(preco_total) filter (where coletado_em >= now() - interval '24 hours')
                    - min(preco_total) filter (where coletado_em <  now() - interval '24 hours'))
             / nullif(min(preco_total) filter (where coletado_em < now() - interval '24 hours'), 0), 1) as variacao_pct
from base group by rota;
drop function voos.estatisticas_do_periodo(date, date, integer);
drop function voos.serie_do_periodo(date, date, integer);
drop function voos.ancoras_do_periodo(date, date, integer);
drop trigger config_range_guardar_trg on voos.config_range;
drop function voos.config_range_guardar();
drop table voos.config_range_historico;
delete from voos.ancoras where noites not between 9 and 15;
update voos.config_range set noites_min = 9, noites_max = 15, atualizado_em = now()
  where id = 1 and (noites_min < 9 or noites_max > 15);
alter table voos.config_range drop constraint range_limites_ck;
alter table voos.config_range drop column dias_principal;
alter table voos.config_range add constraint range_limites_ck check (
  ida_de >= '2027-10-01' and ida_ate <= '2027-10-21' and ida_de <= ida_ate and
  noites_min >= 9 and noites_max <= 15 and noites_min <= noites_max);
alter table voos.ancoras drop constraint ancoras_noites_check;
alter table voos.ancoras add constraint ancoras_noites_check check (noites between 9 and 15);
commit;
