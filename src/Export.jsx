import { useState } from 'react'
import { PRESETS, buildPdf } from './lib/pdf.js'
import { chapterJSON, chapterDoc, ensureChapter, versionDocFor } from './lib/docs.js'
import { toMarkdown } from './lib/texto-puro.js'
import { chaptersOf, maps, wsDoc, setSetting, Y } from './lib/store.js'
import { analyze } from './lib/text.js'
import { Modal } from './ui.jsx'

import { saveFile as platformSave, isNative } from './lib/platform.js'
import { account } from './lib/sync.js'
export async function saveFile(filename, blob) { return platformSave(filename, blob) }
const safeName = (s) => (s || 'livro').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, ' ') || 'livro'

export function ExportDialog({ book, chapters, settings, onClose, toast }) {
  const list = chaptersOf(chapters, book.id)
  const [preset, setPreset] = useState(PRESETS[0].id)
  const p = PRESETS.find((x) => x.id === preset)
  const [opt, setOpt] = useState({ titlePage: true, toc: book.kind === 'livro', oddPage: false, author: settings.author || '' })
  const [sel, setSel] = useState(() => Object.fromEntries(list.map((c) => [c.id, true])))
  const [busy, setBusy] = useState('')
  const showTags = opt.showTags ?? !!p.showTags
  const chosen = list.filter((c) => sel[c.id])
  const words = chosen.reduce((s, c) => s + (c.words || 0), 0)
  const perPage = { livro: 280, bolso: 220, manuscrito: 250, revisao: 330 }[preset]

  const run = async () => {
    try {
      setBusy('Preparando capítulos…')
      if (opt.author !== (settings.author || '')) setSetting('author', opt.author)
      const chs = []
      for (const c of chosen) {
        const json = await chapterJSON(c.id)
        chs.push({ title: c.title, json, tagList: showTags ? (c.tagList || []) : [] })
      }
      setBusy('Montando o PDF…')
      const blob = await buildPdf({ book, chapters: chs, preset: p, opt: { ...opt, showTags } })
      setBusy('Salvando…')
      const ok = await saveFile(`${safeName(book.title)}.pdf`, blob)
      if (ok) { toast('PDF pronto'); onClose() } else setBusy('')
    } catch (e) {
      console.error(e)
      setBusy(''); toast('Não consegui gerar o PDF: ' + (e?.message || e))
    }
  }
  const exportText = async (kind) => {
    try {
      setBusy('Preparando capítulos…')
      const out = [`# ${book.title}`]
      if (opt.author) out.push(opt.author)
      for (const c of chosen) out.push(`## ${c.title}`, toMarkdown(await chapterJSON(c.id)))
      const ok = await saveFile(`${safeName(book.title)}.${kind}`, new Blob([out.join('\n\n') + '\n'], { type: 'text/plain;charset=utf-8' }))
      if (ok) toast('Arquivo salvo')
    } catch (e) { toast('Não consegui exportar: ' + (e?.message || e)) } finally { setBusy('') }
  }
  return (
    <Modal title="Exportar" onClose={onClose} wide>
      <div className="export">
        <div className="export-opts">
          <div className="label">Formato pronto</div>
          {PRESETS.map((x) => (
            <label key={x.id} className={'preset' + (preset === x.id ? ' on' : '')}>
              <input type="radio" name="preset" checked={preset === x.id} onChange={() => { setPreset(x.id); setOpt((o) => ({ ...o, showTags: undefined })) }} />
              <span><b>{x.name}</b><span className="small muted block">{x.desc}</span></span>
            </label>
          ))}
          <div className="label">Incluir</div>
          <div className="checks">
            <label><input type="checkbox" checked={opt.titlePage} onChange={(e) => setOpt({ ...opt, titlePage: e.target.checked })} /> Folha de rosto</label>
            <label><input type="checkbox" checked={opt.toc} onChange={(e) => setOpt({ ...opt, toc: e.target.checked })} /> Sumário</label>
            {p.chapterBreak && <label><input type="checkbox" checked={opt.oddPage} onChange={(e) => setOpt({ ...opt, oddPage: e.target.checked })} /> Capítulo em página ímpar</label>}
            <label><input type="checkbox" checked={showTags} onChange={(e) => setOpt({ ...opt, showTags: e.target.checked })} /> Marcações (Ideia, Revisar…)</label>
          </div>
          <label className="field"><span>Nome do autor</span><input value={opt.author} onChange={(e) => setOpt({ ...opt, author: e.target.value })} placeholder="Como vai aparecer no livro" /></label>
          <details>
            <summary>Capítulos · {chosen.length} de {list.length}</summary>
            <div className="checks">{list.map((c) => <label key={c.id}><input type="checkbox" checked={!!sel[c.id]} onChange={(e) => setSel({ ...sel, [c.id]: e.target.checked })} /> {c.title}</label>)}</div>
          </details>
        </div>
        <div className="export-preview">
          <div className={'sheet sheet-' + preset}>
            <div className="sheet-kicker">CAPÍTULO 1</div>
            <div className="sheet-title">{chosen[0]?.title || 'Capítulo'}</div>
            <div className="sheet-text">{Array.from({ length: preset === 'manuscrito' ? 7 : 14 }).map((_, i) => <i key={i} style={{ width: i % 5 === 4 ? '55%' : '100%' }} />)}</div>
            <div className="sheet-num">1</div>
          </div>
          <div className="small muted center">{p.name} · cerca de {Math.max(1, Math.round(words / perPage))} {Math.round(words / perPage) > 1 ? "páginas" : "página"}</div>
          <div className="row end">
            <button className="btn" disabled={!!busy || !chosen.length} onClick={() => exportText('md')}>Texto (.md)</button>
            <button className="btn primary" disabled={!!busy || !chosen.length} onClick={run}>{busy || 'Exportar PDF'}</button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// ---------- Ajustes: tema, autor, sincronização, backup ----------
export const APP_VERSION = '1.1 (29/12/2026)'

export function SettingsDialog({ settings, sync, theme, setTheme, onClose, toast }) {
  const [busy, setBusy] = useState('')
  const backup = async () => {
    setBusy('Juntando tudo…')
    try {
      const data = { app: 'pena', v: 2, at: new Date().toISOString(), ws: toB64local(Y.encodeStateAsUpdate(wsDoc)), chapters: {}, versions: {} }
      const missing = []
      for (const [id, c] of Object.entries(maps.chapters.toJSON())) {
        try { data.chapters[id] = toB64local(Y.encodeStateAsUpdate((await ensureChapter(id)).ydoc)) } catch { missing.push(c.title) }
        const v = await versionDocFor(id)
        if (v.getArray('list').length) data.versions[id] = toB64local(Y.encodeStateAsUpdate(v))
      }
      // um backup incompleto precisa avisar que está incompleto
      if (missing.length) { toast(`Backup não feito: ${missing.length === 1 ? `“${missing[0]}” ainda não foi baixado` : `${missing.length} capítulos ainda não foram baixados`} neste aparelho. Conecte à internet e tente de novo.`); return }
      const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      if (await saveFile(`backup-pena-${day}.json`, new Blob([JSON.stringify(data)], { type: 'application/json' }))) toast('Backup salvo')
    } catch (e) { toast('Não consegui fazer o backup: ' + (e?.message || e)) } finally { setBusy('') }
  }
  const restore = async (file) => {
    setBusy('Importando…')
    try {
      let data
      try { data = JSON.parse(await file.text()) } catch { throw new Error('o arquivo não é um backup do app') }
      if (!['pena', 'escrita'].includes(data.app) || !data.ws) throw new Error('o arquivo não é um backup do app')
      // confere tudo antes de mexer nos dados
      const check = (b) => { const t = new Y.Doc(); Y.applyUpdate(t, fromB64local(b)); t.destroy() }
      try { check(data.ws); Object.values(data.chapters || {}).forEach(check); Object.values(data.versions || {}).forEach(check) } catch { throw new Error('o arquivo está danificado') }
      for (const [id, u] of Object.entries(data.chapters || {})) { const d = chapterDoc(id); await d.ready; Y.applyUpdate(d.ydoc, fromB64local(u)) }
      for (const [id, u] of Object.entries(data.versions || {})) Y.applyUpdate(await versionDocFor(id), fromB64local(u))
      Y.applyUpdate(wsDoc, fromB64local(data.ws))
      toast('Backup mesclado com seus dados')
    } catch (e) { toast('Não deu para importar: ' + e.message) } finally { setBusy('') }
  }
  return (
    <Modal title="Ajustes" onClose={onClose}>
      <div className="form">
        <div className="label">Aparência neste aparelho</div>
        <div className="chips">{[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, l]) => <button key={k} className={'pill' + (theme === k ? ' on' : '')} onClick={() => setTheme(k)}>{l}</button>)}</div>
        <div className="label">Conta e sincronização</div>
        {account.available() ? <AccountBox sync={sync} toast={toast} /> : (
          <p className="small">{sync.mode === 'nuvem' ? 'Ligada: seus textos ficam salvos neste aparelho e são enviados para a nuvem da sua conta. Edições feitas offline em aparelhos diferentes se juntam sem perder texto.' : sync.mode === 'local' ? 'Só neste aparelho: a nuvem não está disponível aqui. Faça backups.' : 'Conectando…'}</p>
        )}
        <div className="label">Backup</div>
        <div className="row wrap">
          <button className="btn" disabled={!!busy} onClick={backup}>{busy || 'Baixar backup completo'}</button>
          <label className="btn">Importar backup<input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f) }} /></label>
        </div>
        <p className="tiny muted">O backup leva livros, capítulos, fichas, histórico e versões. Importar junta com o que já existe; não apaga nada.</p>
        <div className="label">Atalhos</div>
        <table className="keys"><tbody>
          <tr><td>Alt + 1 / 2 / 3 / 4</td><td>Ideia / Provisório / Revisar / Pesquisar</td></tr>
          <tr><td>Alt + 0</td><td>Tirar marcação</td></tr>
          <tr><td>"- " no começo</td><td>Fala com travessão (Diálogo). Enter volta para narração</td></tr>
          <tr><td>Tab / Shift + Tab</td><td>Recuo da primeira linha</td></tr>
          <tr><td>Alt + Shift + 0…5</td><td>Estilo do parágrafo</td></tr>
          <tr><td>Ctrl/⌘ + K</td><td>Busca rápida</td></tr>
          <tr><td>Ctrl/⌘ + B, I, U</td><td>Negrito, itálico, sublinhado</td></tr>
          <tr><td>Ctrl/⌘ + Z</td><td>Desfazer</td></tr>
        </tbody></table>
        <p className="tiny muted">Sinônimos: MyThes pt-BR (LibreOffice, licença BSD). Fonte do PDF: Crimson Text (OFL).</p>
        <p className="tiny muted">Versão {APP_VERSION}. Se algo não mudou depois de uma atualização, recarregue a página.</p>
      </div>
    </Modal>
  )
}
const toB64local = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
const fromB64local = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u }
export { analyze }

// Entrar / criar conta (apps de PC e celular, com Firebase)
export function AccountBox({ sync, toast }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = async (fn, okMsg) => {
    setBusy(true); setErr('')
    try { await fn(); if (okMsg) toast(okMsg) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  if (sync.mode === 'nuvem' && sync.account) {
    return (
      <div className="stack tight">
        <p className="small">Conectado como <b>{sync.account}</b>. Seus textos ficam no aparelho e vão para a nuvem; edições offline em aparelhos diferentes se juntam sem perder texto.</p>
        <div className="row"><button className="btn" onClick={() => run(() => account.signOut(), 'Você saiu da conta')}>Sair da conta</button></div>
        <p className="tiny muted">Ao sair, os textos continuam neste aparelho, mas param de sincronizar.</p>
      </div>
    )
  }
  return (
    <form className="stack tight" onSubmit={(e) => { e.preventDefault(); run(() => account.signIn(email, pw), 'Pronto, sincronizando') }}>
      <p className="small">Entre para sincronizar seus textos entre o PC e o celular. Sem conta, eles ficam só neste aparelho.</p>
      <label className="field"><span>E-mail</span><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field"><span>Senha</span><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      {err && <p className="warn small">{err}</p>}
      <div className="row wrap">
        <button className="btn primary" type="submit" disabled={busy}>Entrar</button>
        <button className="btn" type="button" disabled={busy} onClick={() => run(() => account.signUp(email, pw), 'Conta criada, sincronizando')}>Criar conta</button>
        <button className="btn ghost" type="button" disabled={busy || !email} onClick={() => run(() => account.reset(email), 'Enviamos um e-mail para trocar a senha')}>Esqueci a senha</button>
      </div>
    </form>
  )
}
