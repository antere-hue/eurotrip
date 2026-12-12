# mutacoes.py — desfaz cada correção numa cópia descartável de workflows/ e confere que o teste dela falha.
# Uso: python3 workflows/src/mutacoes.py   (sai 0 só se todas as mutações forem pegas)
# '+' no fim do arquivo = edita e regenera os JSON (montar_w1.js, montar_w5.js, montar_w2.js e montar_w3.js) antes do teste; '=' = edita sem regenerar.
import shutil, subprocess, os, sys, tempfile
SRC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(tempfile.mkdtemp(prefix='mut_'), 'workflows')
MUT = [
 ('A1 extrai devolve a resposta crua', 'cota.js',
  "return { total_searches_left: left, this_month_usage: uso, plan_renewal_date: renova.slice(0, 10) };",
  "return Object.assign({}, resposta, { plan_renewal_date: renova.slice(0, 10) });", ['A1 —']),
 ('A1 ignora a Account API (só contagem própria)', 'cota.js',
  "    if (conta) {", "    if (false) {", ['10.1 #6']),
 ('A1 limiar da Account API errado (< em vez de <=)', 'cota.js',
  "travado: restantes <= cfg.cota_trava_restantes", "travado: restantes < cfg.cota_trava_restantes", ['10.1 #6']),
 ('A1 plano B não usa 200/225', 'cota.js',
  "aviso: u >= cfg.cota_aviso,", "aviso: u >= cfg.cota_trava,", ['10.1 #6']),
 ('A1 planejamento ignora a trava', 'planejamento.js',
  "    if (e.cota.travado) return sai(null, 'trava');", "", ['10.1 #6', 'A3 — dia simulado com a trava']),
 ('A2 desligado gasta o limite', 'alertas.js',
  "estado: ligado ? simulado : (estado || null),", "estado: simulado,", ['A2 — desligado: o limite']),
 ('A2 desligado grava o staticData', 'alertas.js',
  "gravar_estado: ligado && permitidos.length > 0,", "gravar_estado: permitidos.length > 0,", ['A2 — desligado: o limite']),
 ('A2 desligado envia', 'alertas.js',
  "if (ligado) for (const d of para)", "for (const d of para)", ['A2 — desligado: nada']),
 ('A2 desligado não decide', 'alertas.js',
  "(l.enviar ? permitidos : bloqueados).push(a);", "if (cfg.ENVIAR_ALERTAS === true) (l.enviar ? permitidos : bloqueados).push(a);", ['A2 — desligado: a decisão']),
 ('passo 8: config continua desligado', 'config.js+', "ENVIAR_ALERTAS: true,", "ENVIAR_ALERTAS: false,", ['A2 — passo 8']),
 ('A3 Aviasales de 2 em 2 horas', 'config.js', "intervalo_aviasales_horas: 1,", "intervalo_aviasales_horas: 2,", ['A3 — dia simulado: 24 horas']),
 ('A3 slot adaptativo nunca vira detalhe', 'planejamento.js',
  "if (esc.alvo) return sai(detalheUnico(esc.alvo, cfg), 'adaptativo_detalhe_unico'", "if (false) return sai(detalheUnico(esc.alvo, cfg), 'adaptativo_detalhe_unico'", ['A3 — dia simulado: 24 horas']),
 ('5.6 duas pernas: confirma com uma só', 'dois_bilhetes.js',
  "ida.confirmada === true && volta.confirmada === true", "ida.confirmada === true || volta.confirmada === true", ['5.6 — 2 bilhetes: confirmada']),
 # W1 (passo 5): '+' no fim do arquivo = edita montar_w1.js e regenera o JSON antes do teste; '=' = edita sem regenerar.
 ('W1 módulo editado sem regenerar o JSON', 'veredito.js=', "const Veredito", "// mudança\nconst Veredito", ['W1 — 22 completo']),
 ('W1 02b deixa a resposta crua passar', 'montar_w1.js+', "return [{ json: { conta, conta_lida: conta !== null } }];",
  "return [{ json: { conta, conta_lida: conta !== null, crua: $input.first().json } }];", ['W1 simulado — a resposta da Account API']),
 ('W1 hora sem SerpApi não segue para o Aviasales', 'montar_w1.js+', "liga('04_tem_busca_serpapi', '05f_pedidos_aviasales', 1);", "", ['W1 — cuidado 1']),
 ('W1 hora sem Aviasales não chega ao 07', 'montar_w1.js+', "liga('05g_tem_aviasales', '07_juntar', 1);", "", ['W1 — cuidado 1']),
 ('W1 retry nativo na SerpApi', 'montar_w1.js+', "serpapi('05a_buscar_serpapi', DX, L2);",
  "serpapi('05a_buscar_serpapi', DX, L2); nos[nos.length - 1].retryOnFail = true;", ['W1 — cuidado 2']),
 ('W1 07 esquece a falha da SerpApi', 'montar_w1.js+', "serpapi_falhou: serp.serpapi_falhou === true", "serpapi_falhou: false", ['W1 simulado — SerpApi falha duas vezes']),
 ('W1 08 engole erro de gravação', 'montar_w1.js+', "SQL_GRAVAR_BUSCAS, '={{ [ JSON.stringify($json.buscas) ] }}', { alwaysOutputData: true }",
  "SQL_GRAVAR_BUSCAS, '={{ [ JSON.stringify($json.buscas) ] }}', { alwaysOutputData: true, onError: 'continueRegularOutput' }", ['W1 — cuidado 3']),
 ('W1 11b acima do 12 (parada antes do alerta)', 'montar_w1.js+', "se('11b_serpapi_falhou', 0, L5 + 300", "se('11b_serpapi_falhou', 0, L5 - 300", ['W1 — cuidado 3']),
 ('W1 ofertas sem on conflict', 'montar_w1.js+', "on conflict do nothing", "", ['W1 — cuidado 4']),
 ('W1 credencial SerpApi trocada', 'montar_w1.js+', "id: 'aaoIxZBpn4dZnmNw'", "id: 'outraCredencial0'", ['W1 — configuração de 8.6']),
 ('W1 13 grava o limite com envio desligado', 'montar_w1.js+', "if (lim.gravar_estado) sd.limite_alerta", "if (true) sd.limite_alerta", ['W1 simulado — forte candidato']),
 # Passo 6b: decisão 44, W5 (decisão 43) e 02a chamando o W5 (6a.2).
 ('44: 05c volta a repetir "sem resultados"', 'montar_w1.js+', "const falhou = Boolean(r.error) && !semResultados;", "const falhou = Boolean(r.error);", ['decisão 44', '6b real — calendário type=2 sem resultados']),
 ('44: 06a volta a gravar "sem resultados" como erro', 'montar_w1.js+', "const semResultados = erro !== null && SEM_RESULTADOS.test(erro);", "const semResultados = false;", ['decisão 44', '6b real — calendário type=2 sem resultados']),
 ('44: regex só pega o calendário', 'montar_w1.js+', "const SEM_RESULTADOS = /hasn['’]t returned any results for this query/i;", "const SEM_RESULTADOS = /Calendar hasn['’]t returned any results for this query/i;", ['decisão 44']),
 ('W5 deixa a chave passar', 'w5_so_quatro_campos.js+', "const out = {};", "const out = { api_key: r.api_key };", ['W5 — resposta completa', 'W5 — vazio']),
 ('W5 aceita erro', 'w5_so_quatro_campos.js+', "if (!r.error) {", "if (true) {", ['W5 — vazio']),
 ('W5 passa a salvar execução de sucesso', 'montar_w5.js+', "saveDataSuccessExecution: 'none',", "saveDataSuccessExecution: 'all',", ['W5 — o JSON']),
 ('W5 JSON editado sem regenerar', 'w5_so_quatro_campos.js=', "const out = {};", "const out = {}; // mudança", ['W5 — o JSON']),
 ('02a volta a chamar a Account API direto', 'montar_w1.js+', "no('02a_ler_conta_serpapi', 'n8n-nodes-base.executeWorkflow', 1.2,", "no('02a_ler_conta_serpapi', 'n8n-nodes-base.executeWorkflow', 1.2, 3 * DX, L1, { url: 'https://serpapi.com/account.json' }); if (0) no('x', 'y', 1.2,", ['W1 — 02a chama o W5']),
 # Passo 7: decisões 47, 48 e 49.
 ('47 desfeita: sem_tarifa não bloqueia', 'alvo_detalhe.js+', "      if (d.status !== 'sem_tarifa') continue;", "      continue;", ['47 —', '47 e 49 — replay']),
 ('47 desfeita: prazo não cresce (sempre 2 dias)', 'alvo_detalhe.js+', "dias[Math.min(e.seguidos, dias.length) - 1]", "dias[0]", ['47 — último detalhe']),
 ('47 desfeita: ok não zera a contagem', 'alvo_detalhe.js+', "e.seguidos = 0; e.sem_tarifa_ate = null; e.ultimo_ok = t;", "e.ultimo_ok = t;", ['47 — um ok zera']),
 ('49 desfeita: ok recente volta a ser alvo', 'planejamento.js+', "const esc = escolher(cands, true);", "const esc = escolher(cands, false);", ['49 —', '47 e 49 — replay', '47 e 49 — W1']),
 ('49 vale às 01:00 também', 'planejamento.js+', "const esc = escolher(qualifica, false);", "const esc = escolher(qualifica, true);", ['49 —']),
 ('47 e 49: o 03 não passa os detalhes', 'montar_w1.js+', "agora: f.agora, detalhes_recentes: f.detalhes_recentes || [],", "agora: f.agora,", ['47 e 49 — W1']),
 ('48 desfeita: sem return_at', 'aviasales_query.js+', "    if (pedido.ida_e_volta) q.return_at = cfg.aviasales_mes_volta;", "", ['48 —']),
 ('48 no lugar errado: return_at em todas', 'aviasales_query.js+', "    if (pedido.ida_e_volta) q.return_at", "    if (true) q.return_at", ['48 — 05f']),
 ('46: Melhor por rota sem a opção de roteiro', 'ranking_resumo.js+', "const OPCAO = { 'GRU⇄FCO': 'opções 1 e 2' };", "const OPCAO = {};", ['W2 — 05', 'W2 real 08/12']),
 ('W2 janela das 7h começa às 7h', 'resumo.js+', "rotulo: '19h→7h', inicio: { data: ontem, hora: 19 }", "rotulo: '19h→7h', inicio: { data: dia, hora: 7 }", ['W2 — janela']),
 ('W2 forte novo não conta como mudança', 'resumo.js+', "return !(atual || []).some((o) => o.forte_candidato && fortesAntes.indexOf(chave(o)) < 0);", "return true;", ['W2 — 7.4']),
 ('W2 aviso vazio a cada resumo', 'montar_w2.js+', "if (m.marcar_aviso_vazio) estado.aviso_vazio_dia = r.data;", "", ['W2 — 7.4']),
 ('W2 resumo a quem não tem recebe_resumo', 'montar_w2.js+', "(m.tipo = 'resumo' and d.recebe_resumo)", "(m.tipo = 'resumo')", ['W2 — SQL']),
 ('W2 guarda execução com sucesso', 'montar_w2.js+', "saveDataSuccessExecution: 'none',", "saveDataSuccessExecution: 'all',", ['W2 — 8.4']),
 ('W2 módulo editado sem regenerar o JSON', 'ranking_resumo.js=', "const RankingResumo", "// mudança\nconst RankingResumo", ['W2 — 22 completo']),
 ('W2 sem busca ok manda mesmo assim', 'resumo.js+', "if (!s.buscas_ok_na_janela) return { acao: 'nada', para: null };", "", ['W2 — 7.4']),
 # Passo 8: Melhor por rota com as 48h e "a confirmar" no lugar dos traços.
 ('passo 8: Melhor por rota volta a usar só a janela', 'ranking_resumo.js+', "avaliar((dados.ofertas_48h || []).concat(dados.ofertas || []), ctx, cfg)", "avaliar(dados.ofertas || [], ctx, cfg)", ['W2 — passo 8: Melhor', 'W2 real 11/12']),
 ('passo 8: empate fica com a mais velha', 'ranking_resumo.js+', "Date.parse(c.oferta.criado_em) - Date.parse(a.oferta.criado_em)", "Date.parse(a.oferta.criado_em) - Date.parse(c.oferta.criado_em)", ['W2 — passo 8: Melhor']),
 ('passo 8: o 03 lê só 12h', 'montar_w2.js+', "r.criado_em >= t.fim - interval '48 hours'", "r.criado_em >= t.fim - interval '12 hours'", ['W2 — passo 8: Melhor']),
 ('passo 8: o 05 não passa as 48h', 'montar_w2.js+', "ofertas_48h: o.ofertas_48h || [], ", "", ['W2 — passo 8: Melhor']),
 ('passo 8: calendário volta a "cia — · escalas — · duração —"', 'mensagem.js+', "if (o.confirmada !== true && semDetalhe(o)) return", "if (false) return", ['W2 — passo 8: oferta', 'W2 real 11/12']),
 ('passo 8: Aviasales sem "a confirmar"', 'mensagem.js+', "(o.confirmada === true ? '' : ' · a confirmar')", "''", ['W2 — passo 8: oferta']),
 # Passo 9: o painel (W3) e a linha 📊 do W2.
 ('passo 9: a página escreve o token nos links das abas', 'painel.js+', "'<a href=\"?aba=' + a + '\"", "'<a href=\"?aba=' + a + '&token=' + (typeof TOKEN_PAGINA === 'undefined' ? 'x' : '') + '\"", ['W3 — as 5 abas']),
 ('passo 9: sem no-referrer', 'painel.js+', '<meta name="referrer" content="no-referrer">', '', ['W3 — as 5 abas']),
 ('passo 9: o 02b devolve o token', 'montar_w3.js+', "token: r.token, aba:", "token: q.token, aba:", ['10.1 #9 (W3)']),
 ('passo 9: a negação diz o motivo', 'montar_w3.js+', "respondWith: 'text', responseBody: 'Acesso negado',", "respondWith: 'text', responseBody: '={{ $json.motivo }}',", ['10.1 #9 (W3)']),
 ('passo 9: o W3 guarda a execução de erro', 'montar_w3.js+', "saveDataErrorExecution: 'none',", "saveDataErrorExecution: 'all',", ['W3 — nós da 7.5']),
 ('passo 9: sem retentativa', 'montar_w3.js+', "const tentativa = $runIndex + 1;", "const tentativa = 2;", ['W3 — leitura que falha']),
 ('passo 9: quando-comprar abre antes de 14 dias', 'painel.js+', "if (Number(d.dias_historico || 0) < cfg.dias_minimos_historico) return bloqueada('Quando comprar'", "if (false) return bloqueada('Quando comprar'", ['W3 — quando-comprar']),
 ('passo 9: o W2 usa token vencido', 'montar_w2.js+', "and (v.valido_ate is null or v.valido_ate > t.f)", "", ['W2 (passo 9)']),
 ('passo 9: o W2 nunca põe o link', 'montar_w2.js+', "const link_painel = r.painel_segredo ?", "const link_painel = false ?", ['W2 (passo 9)']),
 ('6b: fixture real com token', 'aviasales_prices_for_dates.json@', '"link": "/search/GRU0810FCO17101"', '"link": "/search/GRU0810FCO17101?t=CA1822"', ['invariantes — fixtures']),
]
ok = True
for nome, arq, de, para, esperados in MUT:
    shutil.rmtree(TMP, ignore_errors=True)
    shutil.copytree(SRC, TMP)
    regen = arq.endswith('+'); fixture = arq.endswith('@'); arq = arq.rstrip('+=@')
    f = os.path.join(TMP, 'fixtures' if fixture else 'src', arq)
    t = open(f).read()
    assert de in t, (nome, de)
    open(f, 'w').write(t.replace(de, para, 1))
    if regen:
        for m in ('montar_w1.js', 'montar_w5.js', 'montar_w2.js', 'montar_w3.js'):
            g = subprocess.run(['node', os.path.join(TMP, 'src', m)], capture_output=True, text=True)
            assert g.returncode == 0, (nome, g.stderr[-500:])
    r = subprocess.run(['node', os.path.join(TMP, 'src', 'test.js')], capture_output=True, text=True)
    falhou = [l[len('  falhou: '):] for l in r.stdout.splitlines() if l.startswith('  falhou: ')]
    pegos = all(any(x.startswith(e) for x in falhou) for e in esperados)
    ok = ok and r.returncode == 1 and pegos
    print(('PEGO ' if (r.returncode == 1 and pegos) else 'NÃO PEGO ') + nome + ' → ' + '; '.join(x[:60] for x in falhou))
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if ok else 1)
