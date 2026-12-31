-- migracao_v15.sql — Milão a Capri e a duração de 14 dias (seção 15 da especificação).
-- Nenhuma linha de voos.buscas, voos.ofertas ou voos.ancoras muda. O período anterior fica em voos.config_range_historico.
-- Rodar ANTES de gravar o W1, o W3, o W2 e o W6.
-- Sem cifrão seguido de aspa, & ou crase: o nó Postgres do n8n passa a consulta por um replace do JavaScript.
begin;

-- 1. As 6 rotas das âncoras: as 4 de antes e as 2 por Milão (as mesmas do config_extra.js).
create or replace function voos.ancoras_do_periodo(p_ida_de date, p_ida_ate date, p_dias integer)
returns table (rota text, data_ida date, noites smallint, desde date) language sql stable as $f$
  with fixas as (
    select distinct r.rota, d.data_ida
    from unnest(array['GRU⇄FCO', 'GRU→FCO / NAP→GRU', 'GRU→MXP / NAP→GRU', 'GRU→MXP / FCO→GRU', 'GRU→FCO / BRI→GRU', 'GRU→FCO / BDS→GRU']) as r(rota),
         unnest(array[p_ida_de, p_ida_de + ((p_ida_ate - p_ida_de) / 2), p_ida_ate]) as d(data_ida)
  )
  select f.rota, f.data_ida, p_dias::smallint, null::date from fixas f
  union all
  select a.rota, a.data_ida, a.noites, a.desde
  from voos.ancoras a
  where a.ativa and a.tipo = 'promovida' and a.noites = p_dias and a.data_ida between p_ida_de and p_ida_ate
    and not exists (select 1 from fixas f where f.rota = a.rota and f.data_ida = a.data_ida)
$f$;

-- 2. Trens e deslocamentos do roteiro novo, em euros para 2. Estimativas, editáveis na tela do painel.
alter table voos.custos_roteiro drop constraint custos_roteiro_roteiro_check;
alter table voos.custos_roteiro add constraint custos_roteiro_roteiro_check check (roteiro in ('roma_sul', 'roma_veneza_florenca', 'milao_capri'));
insert into voos.custos_roteiro (roteiro, item, aeroporto, valor_eur_2, fonte_valor) values
 ('milao_capri', 'Trem Milão → Veneza', null, 60, 'estimativa inicial, a conferir na Trenitalia/Italo'),
 ('milao_capri', 'Trem Veneza → Florença', null, 70, 'estimativa inicial, a conferir na Trenitalia/Italo'),
 ('milao_capri', 'Trem Florença → Roma', null, 80, 'estimativa inicial, a conferir na Trenitalia/Italo'),
 ('milao_capri', 'Trem Roma → Nápoles e trem até Sorrento', null, 80, 'estimativa inicial, a conferir na Trenitalia/Italo'),
 ('milao_capri', 'Ferry Sorrento ⇄ Capri', null, 90, 'estimativa inicial, a conferir'),
 ('milao_capri', 'De Sorrento ao aeroporto de volta', 'NAP', 60, 'estimativa inicial, a conferir'),
 ('milao_capri', 'De Sorrento ao aeroporto de volta', 'FCO', 110, 'estimativa inicial, a conferir');

-- 3. A duração principal passa a 14 dias. A faixa de saída e a de 9 a 15 dias continuam.
update voos.config_range set dias_principal = 14, noites_min = least(noites_min, 14), noites_max = greatest(noites_max, 14), atualizado_em = now() where id = 1;

commit;
