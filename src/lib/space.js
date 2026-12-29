// Cada conta tem o seu espaço no aparelho. Sem isso, entrar com outra conta no mesmo computador
// juntaria os textos das duas pessoas (e enviaria os de uma para a nuvem da outra).
const get = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const set = (k, v) => { try { localStorage.setItem(k, v) } catch {} }

export const SPACE = get('escrita.space') || ''
export const dbName = (name) => 'escrita:' + (SPACE ? SPACE + ':' : '') + name
export const spaceKey = (k) => 'escrita.' + k + (SPACE ? ':' + SPACE : '')

// Chamado ao entrar na conta. Devolve true se este espaço é (ou passou a ser) dela.
// Se o espaço já é de outra conta, troca de espaço e recarrega o app.
export function claimSpace(uid) {
  const owner = get('escrita.owner:' + SPACE)
  if (!owner) {
    // Espaço ainda sem dono (textos escritos antes de entrar). Mas se a conta já tem um espaço aqui, volta para ele.
    const known = get('escrita.spaceOf:' + uid)
    if (known != null && known !== SPACE) return go(known)
    set('escrita.owner:' + SPACE, uid); set('escrita.spaceOf:' + uid, SPACE)
    return true
  }
  if (owner === uid) return true
  return go(get('escrita.spaceOf:' + uid) ?? uid)
}
function go(space) { set('escrita.space', space); location.reload(); return false }
