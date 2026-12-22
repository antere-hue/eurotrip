-- migracao_v14_conferir.sql — só leitura. Rodar ANTES (guardar a saída da parte A) e DEPOIS da migração.
-- Prova que nenhum dado coletado se perdeu e que o histórico migrado ficou sinalizado.

-- A. Impressão do histórico: tem de ser idêntica antes e depois
select count(*) as ofertas, sum(preco_total) as soma_precos, min(id) as primeiro_id, max(id) as ultimo_id,
       md5(string_agg(id || ':' || preco_total || ':' || rota || ':' || perna, ',' order by id)) as impressao
from voos.ofertas;
select count(*) as buscas, md5(string_agg(id || ':' || fonte || ':' || status, ',' order by id)) as impressao from voos.buscas;

-- B. Só depois: todo registro migrado tem carimbo, fonte, confirmação e câmbio sinalizado
select formato_versao, cambio_status, count(*) as n,
       count(*) filter (where coletado_em is null)         as sem_carimbo,
       count(*) filter (where fonte_coleta is null)        as sem_fonte,
       count(*) filter (where perna = 'rt' and (aeroporto_ida_origem is null or aeroporto_volta_origem is null)) as rt_sem_aeroporto
from voos.ofertas group by 1,2 order by 1,2;

-- C. Só depois: objetos novos
select table_name from information_schema.tables where table_schema = 'voos' order by 1;
select rota, mediana, p25, menor_ja_visto, dias_historico_valido from voos.v_estatisticas_rota order by rota;
select * from voos.v_cota_fontes_mes order by provedor;
