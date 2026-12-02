// bagagem.js — lê os textos de "extensions" da SerpApi e diz se a bagagem despachada está incluída (4.3, v9).
// Fica fora do veredito.js porque quem usa é o normalizador do W1 (06a), na hora de gravar a oferta; o veredito só
// lê o campo bagagem_despachada já gravado.
// A SerpApi não tem campo de bagagem: só frases soltas. Regra: "nao_incluida" só quando o texto prova que é paga;
// "incluida" quando prova que está incluída; sem texto sobre bagagem, "nao_informada" (passa no ranking).
// Os padrões são suposições sobre frases em inglês e em português; o passo 6 troca por frases reais observadas.

const Bagagem = (function () {
  const PAGA = [
    /checked bag(?:gage)?s?\s+(?:for a fee|fee)/i,
    /fee for (?:a |the )?checked bag/i,
    /bagagem despachada\s+(?:paga|cobrada|por (?:uma )?taxa|mediante taxa)/i,
    /taxa (?:de|para) bagagem despachada/i,
  ];
  const INCLUIDA = [
    /\b(?:one|two|\d+)\s+(?:free\s+)?checked bags?\b/i,
    /checked bag(?:gage)?s?\s+included/i,
    /bagagem despachada\s+inclu[ií]da/i,
    /\d+\s+bagage(?:m|ns) despachada(?:s)?\s+(?:gr[aá]tis|inclu[ií]da)/i,
  ];

  function ler(extensions) {
    const textos = (Array.isArray(extensions) ? extensions : []).map((t) => String(t));
    // Prova de exclusão vence: na dúvida entre "incluída" e "paga", não recomendar tarifa que vai custar mais.
    if (textos.some((t) => PAGA.some((re) => re.test(t)))) return 'nao_incluida';
    if (textos.some((t) => INCLUIDA.some((re) => re.test(t)))) return 'incluida';
    return 'nao_informada';
  }

  return { ler };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Bagagem;
