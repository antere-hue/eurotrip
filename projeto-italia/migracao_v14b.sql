-- migracao_v14b.sql — correção de 14/12/2026, aplicada logo depois da migracao_v14.sql.
-- A coluna nova voos.ofertas.fonte colidia com "select o.*, b.fonte" das consultas da v13 (W1 02_ler_fila,
-- W2 03_ler_ofertas_janela, W3 04a): duas colunas "fonte" na mesma CTE deixam a referência ambígua.
-- Renomeia para fonte_coleta e refaz o gatilho com o nome novo. As views seguem a coluna pelo número.
begin;
alter table voos.ofertas rename column fonte to fonte_coleta;
create or replace function voos.ofertas_completar() returns trigger language plpgsql as $f$
declare v_dia date := (coalesce(new.coletado_em, new.encontrado_em, now()) at time zone 'America/Sao_Paulo')::date;
        v_anterior boolean;
begin
  new.coletado_em := coalesce(new.coletado_em, new.encontrado_em, now());
  if new.fonte_coleta is null then select b.fonte into new.fonte_coleta from voos.buscas b where b.id = new.busca_id; end if;
  if new.confirmacao is null or (new.confirmacao = 'vitrine' and new.confirmada) then
    new.confirmacao := case when new.confirmada then 'detalhe' else 'vitrine' end;
  end if;
  if new.aeroporto_ida_origem is null and new.aeroporto_volta_destino is null then
    if new.rota = 'GRU⇄FCO' then
      new.aeroporto_ida_origem := 'GRU'; new.aeroporto_ida_destino := 'FCO'; new.aeroporto_volta_origem := 'FCO'; new.aeroporto_volta_destino := 'GRU';
    elsif new.perna = 'volta' then
      new.aeroporto_volta_origem := split_part(new.rota, '→', 1); new.aeroporto_volta_destino := split_part(new.rota, '→', 2);
    else
      new.aeroporto_ida_origem := split_part(split_part(new.rota, ' / ', 1), '→', 1);
      new.aeroporto_ida_destino := split_part(split_part(new.rota, ' / ', 1), '→', 2);
      if new.perna = 'rt' then
        new.aeroporto_volta_origem := split_part(split_part(new.rota, ' / ', 2), '→', 1);
        new.aeroporto_volta_destino := split_part(split_part(new.rota, ' / ', 2), '→', 2);
      end if;
    end if;
  end if;
  if new.usd_brl is null and new.eur_brl is null then
    select max(cotacao_venda) filter (where moeda = 'USD'), max(cotacao_venda) filter (where moeda = 'EUR'),
           bool_or(c.boletim_de <> v_dia)
      into new.usd_brl, new.eur_brl, v_anterior
      from voos.cambio_diario c where c.dia = v_dia;
    new.cambio_status := case when new.usd_brl is null or new.eur_brl is null then 'pendente'
                              when v_anterior then 'boletim_anterior' else 'ok' end;
  end if;
  return new;
end $f$;
commit;
