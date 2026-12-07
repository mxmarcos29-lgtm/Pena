// Revisão offline em português: regras simples que funcionam sem internet.
// Cada regra recebe o texto de um parágrafo e devolve trechos com mensagem e sugestão.
// Para algo mais completo (gramática de verdade), dá para ligar o LanguageTool quando o app tiver hospedagem própria.

const W = '\\p{L}'
const re = (s, f = 'giu') => new RegExp(s, f)

// [procurar, sugestão, explicação, tipo]
const TROCAS = [
  ['mas porém', 'mas', 'Redundância: “mas” e “porém” dizem a mesma coisa.', 'estilo'],
  ['mas contudo', 'mas', 'Redundância.', 'estilo'],
  ['subir para cima', 'subir', 'Redundância.', 'estilo'],
  ['subiu para cima', 'subiu', 'Redundância.', 'estilo'],
  ['descer para baixo', 'descer', 'Redundância.', 'estilo'],
  ['desceu para baixo', 'desceu', 'Redundância.', 'estilo'],
  ['entrar para dentro', 'entrar', 'Redundância.', 'estilo'],
  ['entrou para dentro', 'entrou', 'Redundância.', 'estilo'],
  ['sair para fora', 'sair', 'Redundância.', 'estilo'],
  ['saiu para fora', 'saiu', 'Redundância.', 'estilo'],
  ['elo de ligação', 'elo', 'Redundância.', 'estilo'],
  ['encarar de frente', 'encarar', 'Redundância.', 'estilo'],
  ['repetir de novo', 'repetir', 'Redundância.', 'estilo'],
  ['repetiu de novo', 'repetiu', 'Redundância.', 'estilo'],
  ['surpresa inesperada', 'surpresa', 'Redundância.', 'estilo'],
  ['ganhar grátis', 'ganhar', 'Redundância.', 'estilo'],
  ['a nível de', 'em termos de', 'Expressão condenada pela norma; prefira “em termos de” ou “no âmbito de”.', 'gramatica'],
  ['a grosso modo', 'grosso modo', 'A expressão latina não leva “a”.', 'gramatica'],
  ['afim de', 'a fim de', '“A fim de” (com a finalidade de) é separado; “afim” quer dizer semelhante.', 'gramatica'],
  ['concerteza', 'com certeza', 'Escreve-se separado.', 'ortografia'],
  ['derrepente', 'de repente', 'Escreve-se separado.', 'ortografia'],
  ['de repende', 'de repente', 'Grafia.', 'ortografia'],
  ['seje', 'seja', 'A forma é “seja”.', 'ortografia'],
  ['esteje', 'esteja', 'A forma é “esteja”.', 'ortografia'],
  ['menas', 'menos', '“Menos” não varia.', 'gramatica'],
  ['houveram', 'houve', 'No sentido de “existir”, “haver” não vai para o plural.', 'gramatica'],
  ['haviam muitas', 'havia muitas', 'No sentido de “existir”, “haver” não vai para o plural.', 'gramatica'],
  ['haviam muitos', 'havia muitos', 'No sentido de “existir”, “haver” não vai para o plural.', 'gramatica'],
  ['fazem (\\d+|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|muitos|vários) anos', 'faz $1 anos', 'Indicando tempo, “fazer” fica no singular.', 'gramatica'],
  ['há (\\d+|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|muitos|vários|alguns) (anos|dias|meses|semanas|horas|minutos) atrás', 'há $1 $2', '“Há” já indica passado; “atrás” sobra.', 'estilo'],
  ['para mim fazer', 'para eu fazer', 'Antes de verbo, use “eu”.', 'gramatica'],
  ['para mim ver', 'para eu ver', 'Antes de verbo, use “eu”.', 'gramatica'],
  ['para mim ir', 'para eu ir', 'Antes de verbo, use “eu”.', 'gramatica'],
  ['entre eu e', 'entre mim e', 'Depois de preposição, use “mim”.', 'gramatica'],
  ['a partir de agora em diante', 'de agora em diante', 'Redundância.', 'estilo'],
  ['de menor', 'menor de idade', 'Linguagem informal (ok em diálogo).', 'estilo'],
  ['ao meu ver', 'a meu ver', 'A forma consagrada é “a meu ver”.', 'gramatica'],
  ['em vez de que', 'em vez de', 'Construção estranha.', 'estilo'],
  ['onde que', 'onde', 'O “que” sobra.', 'estilo'],
]
const TROCAS_RE = TROCAS.map(([f, s, m, k]) => [re(`(?<![${W}])${f}(?![${W}])`), s, m, k])

const STOP = new Set('a o as os um uma de do da dos das em no na nos nas por para com e ou que se não mais ele ela eles elas eu me te lhe seu sua ao à era foi tinha como mas já muito quando'.split(' '))

export function checkText(text) {
  const out = []
  const add = (from, to, msg, sug, kind, rule) => out.push({ from, to, msg, sug, kind, rule, text: text.slice(from, to) })
  let m
  // palavra repetida em seguida: "o o", "que que"
  for (m of text.matchAll(re(`(?<![${W}])([${W}]+)\\s+\\1(?![${W}])`))) {
    if (/^(ha|lá|tá|né|blá|bem|não)$/i.test(m[1])) continue
    add(m.index, m.index + m[0].length, 'Palavra repetida em seguida.', [m[1]], 'ortografia', 'rep')
  }
  for (m of text.matchAll(/ {2,}/g)) add(m.index, m.index + m[0].length, 'Espaço duplo.', [' '], 'espaco', 'esp2')
  for (m of text.matchAll(/ +([,.;:!?…])/g)) add(m.index, m.index + m[0].length, 'Espaço antes da pontuação.', [m[1]], 'espaco', 'espp')
  for (m of text.matchAll(re(`([,;:])(?=[${W}])`))) add(m.index, m.index + 1, 'Falta espaço depois da pontuação.', [m[1] + ' '], 'espaco', 'espd')
  for (m of text.matchAll(re(`(?<![${W}.])([${W}]{3,})([.!?])(?=\\p{Lu})`))) add(m.index + m[1].length, m.index + m[0].length, 'Falta espaço depois do ponto.', [m[2] + ' '], 'espaco', 'espd2')
  // diálogo com hífen: "- Oi" -> "— Oi"
  for (m of text.matchAll(/(^|[.!?…]\s+)(-{1,2}) (?=\p{L})/gu)) { const i = m.index + m[1].length; add(i, i + m[2].length, 'No diálogo, use travessão (—).', ['—'], 'estilo', 'trav') }
  for (m of text.matchAll(/\.\.\./g)) add(m.index, m.index + 3, 'Reticências: o caractere próprio (…) não quebra no fim da linha.', ['…'], 'estilo', 'retic')
  for (const [r, sug, msg, kind] of TROCAS_RE) {
    for (m of text.matchAll(r)) {
      const s = m[0].replace(r, sug)
      const cap = m[0][0] !== m[0][0].toLowerCase() ? s[0].toUpperCase() + s.slice(1) : s
      add(m.index, m.index + m[0].length, msg, [cap], kind, 'troca')
    }
  }
  // frases muito longas e excesso de advérbios em -mente
  for (m of text.matchAll(/[^.!?…]+[.!?…]*/g)) {
    const words = m[0].match(re(`[${W}]+`)) || []
    if (words.length > 45) add(m.index + (m[0].length - m[0].trimStart().length), m.index + m[0].trimEnd().length, `Frase longa (${words.length} palavras). Vale dividir?`, null, 'estilo', 'longa')
    const ments = [...m[0].matchAll(re(`(?<![${W}])[${W}]{3,}mente(?![${W}])`))]
    if (ments.length >= 3) for (const a of ments) add(m.index + a.index, m.index + a.index + a[0].length, 'Muitos advérbios em -mente na mesma frase.', null, 'estilo', 'mente')
  }
  // mesma palavra muito perto (eco)
  const toks = [...text.matchAll(re(`[${W}]{5,}`))]
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i][0].toLowerCase()
    if (STOP.has(w)) continue
    for (let j = i + 1; j < Math.min(toks.length, i + 9); j++) {
      if (toks[j][0].toLowerCase() === w) { add(toks[j].index, toks[j].index + toks[j][0].length, `“${toks[j][0]}” se repete logo antes. Que tal um sinônimo?`, null, 'eco', 'eco'); break }
    }
  }
  // remove sobreposições (fica a primeira)
  out.sort((a, b) => a.from - b.from || b.to - a.to)
  const res = []
  let end = -1
  for (const o of out) { if (o.from >= end) { res.push(o); end = o.to } }
  return res
}

export const KIND_LABEL = { ortografia: 'Grafia', gramatica: 'Gramática', estilo: 'Estilo', espaco: 'Espaços', eco: 'Repetição' }
