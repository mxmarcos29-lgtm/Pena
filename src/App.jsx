import { useCallback, useEffect, useRef, useState } from 'react'
import ChapterEditor from './Editor.jsx'
import { RightPanel } from './Panels.jsx'
import { Library, Characters, CharacterPage, History, streakOf } from './Views.jsx'
import { ExportDialog, SettingsDialog } from './Export.jsx'
import { maps, useMap, useLocal, wsReady, createBook, createChapter, chaptersOf, moveChapter, putItem, historyByDay, today } from './lib/store.js'
import { onSyncState } from './lib/sync.js'
import { fmt, readingTime, TAGS, tagLabel } from './lib/text.js'
import { Icon, Menu, Ask, Toasts } from './ui.jsx'
import { QuickOpen, EditorLook } from './Extras.jsx'
import { GoalRing, GoalEditor, GoalSummary } from './Goals.jsx'
import { LibraryColumn, FilteredList } from './Columns.jsx'
import { Modal } from './ui.jsx'
import { splitChapter, glueNext } from './lib/docs.js'

const STATUS = { rascunho: 'Rascunho', revisao: 'Em revisão', pronto: 'Pronto' }

function useWide() {
  const q = '(min-width: 900px)'
  const [w, setW] = useState(() => window.matchMedia(q).matches)
  useEffect(() => { const m = window.matchMedia(q); const h = () => setW(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h) }, [])
  return w
}

export default function App() {
  const books = useMap(maps.books)
  const chapters = useMap(maps.chapters)
  const characters = useMap(maps.characters)
  const history = useMap(maps.history)
  const settings = useMap(maps.settings)
  const keywords = useMap(maps.keywords)
  const wide = useWide()
  const [loaded, setLoaded] = useState(false)
  const [view, setView] = useLocal('view', 'library')
  const [bookId, setBookId] = useLocal('book', null)
  const [chapterId, setChapterId] = useLocal('chapter', null)
  const [charId, setCharId] = useState(null)
  const [pageChar, setPageChar] = useState(null)
  const [tab, setTab] = useLocal('tab', 'sinonimos')
  const [panelOpen, setPanelOpen] = useLocal('panel', true)
  const [sheet, setSheet] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [typewriter, setTypewriter] = useLocal('typewriter', false)
  const [look, setLook] = useLocal('look', {})
  const [quick, setQuick] = useState(false)
  const [revision, setRevision] = useState(false)
  const [cols, setCols] = useLocal('cols', 2)
  const [colFilter, setColFilter] = useState(null)
  const [theme, setTheme] = useLocal('theme', 'auto')
  const [editor, setEditor] = useState(null)
  const [stats, setStats] = useState(null)
  const [sync, setSync] = useState({ mode: 'iniciando', pending: 0 })
  const [dialog, setDialog] = useState(null)
  const [jump, setJump] = useState(null)
  const [toasts, setToasts] = useState([])
  const [typing, setTyping] = useState(false)
  // só esconde a navegação de baixo quando o teclado do celular está aberto (tela de toque)
  const coarse = (() => { try { return window.matchMedia('(pointer: coarse)').matches } catch { return false } })()
  useEffect(() => {
    const on = (e) => setTyping(!!e.target.closest?.('.manuscript, .chapter-title'))
    const off = () => setTimeout(() => setTyping(!!document.activeElement?.closest?.('.manuscript, .chapter-title')), 50)
    document.addEventListener('focusin', on); document.addEventListener('focusout', off)
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off) }
  }, [])

  const toast = useCallback((text, action) => {
    const id = Math.random()
    setToasts((t) => [...t.filter((x) => x.text !== text), { id, text, action }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 4500 : 3200)
  }, [])

  useEffect(() => onSyncState(setSync), [])
  // Botão "voltar" do Android: fecha o que estiver aberto, depois volta para a biblioteca
  const backRef = useRef(null)
  backRef.current = () => {
    if (quick) { setQuick(false); return true }
    if (dialog) { setDialog(null); return true }
    if (sheet) { setSheet(false); return true }
    if (drawer) { setDrawer(false); return true }
    if (view !== 'library') { setView('library'); return true }
    return false
  }
  useEffect(() => {
    const h = (e) => { if (backRef.current()) e.preventDefault() }
    window.addEventListener('escrita:back', h)
    return () => window.removeEventListener('escrita:back', h)
  }, [])
  useEffect(() => {
    const r = document.documentElement
    const apply = () => {
      const viewer = r.getAttribute('data-theme')
      const dark = theme === 'dark' || (theme === 'auto' && (viewer ? viewer === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches))
      r.dataset.mode = dark ? 'dark' : 'light'
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', apply)
    const mo = new MutationObserver(apply); mo.observe(r, { attributes: true, attributeFilter: ['data-theme'] })
    return () => { mq.removeEventListener('change', apply); mo.disconnect() }
  }, [theme])

  // Primeiro uso: cria um livro e um caderno (espera a nuvem para não duplicar)
  useEffect(() => {
    wsReady.then(() => {
      // Já tem textos neste aparelho: abre na hora, sem esperar a nuvem
      if (Object.keys(maps.books.toJSON()).length > 0) { setLoaded(true); return }
      let done = false
      const seed = () => {
        if (done) return
        done = true
        if (Object.keys(maps.books.toJSON()).length === 0) {
          // ids fixos: se dois aparelhos criarem o livro inicial, eles viram um só ao sincronizar
          createBook({ title: 'Ideias soltas', kind: 'caderno', id: 'inicial-caderno', chapterId: 'inicial-nota' })
          const id = createBook({ title: 'Meu livro', kind: 'livro', id: 'inicial-livro', chapterId: 'inicial-cap1' })
          setBookId(id)
        }
        setLoaded(true)
      }
      const off = onSyncState((s) => {
        if (s.mode === 'local' || s.mode === 'sem-login') { seed(); setTimeout(() => off && off(), 0) }
        if (s.mode === 'nuvem' && s.lastSync) { seed(); setTimeout(() => off && off(), 0) }
      })
      setTimeout(seed, 8000)
    })
  }, [])

  const book = bookId && books[bookId] && !books[bookId].deleted ? books[bookId] : null
  const list = book ? chaptersOf(chapters, book.id) : []
  const chapter = chapterId && chapters[chapterId] && !chapters[chapterId].deleted && chapters[chapterId].bookId === bookId ? chapters[chapterId] : null

  const openBook = (id) => {
    setBookId(id)
    const l = chaptersOf(maps.chapters.toJSON(), id)
    const last = l.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0]
    setChapterId(last ? last.id : null)
    setView('editor'); setDrawer(false)
  }
  const openChapter = (id, pos) => { setChapterId(id); setView('editor'); setDrawer(false); if (pos != null) setJump(pos) }

  // Atalhos: busca rápida e tamanho do texto
  useEffect(() => {
    const k = (e) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); setQuick(true) }
      if (mod && view === 'editor' && (e.key === '=' || e.key === '+')) { e.preventDefault(); setLook((l) => ({ ...l, size: Math.min(28, (l.size || 19) + 1) })) }
      if (mod && view === 'editor' && e.key === '-') { e.preventDefault(); setLook((l) => ({ ...l, size: Math.max(14, (l.size || 19) - 1) })) }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [view])

  const split = async (c) => {
    if (!editor) return
    const id = await splitChapter(editor, c, `${c.title} (continuação)`)
    if (!id) { toast('Coloque o cursor onde o novo capítulo deve começar'); return }
    toast('Capítulo dividido'); openChapter(id)
  }
  const glue = async (c, next) => {
    if (!editor) return
    await glueNext(editor, c, next)
    toast(`“${next.title}” foi juntado a este. Ele ficou na lixeira, e a versão anterior foi salva.`)
  }
  const openCharacter = (id, o = {}) => {
    setCharId(id); setTab('personagem')
    if (wide) { setPanelOpen(true); return }
    // No celular, tocar num nome não cobre o texto: aparece só um atalho para a ficha
    if (o.fromText) { const c = maps.characters.get(id); toast(c ? c.name : 'Personagem', { label: 'Abrir ficha', on: () => setSheet(true) }); return }
    if (!o.quiet) setSheet(true)
  }
  const openCharPage = (id) => { setPageChar(id); setView('character'); setSheet(false); setDrawer(false) }

  // sem capítulo aberto: abre o primeiro
  useEffect(() => { if (view === 'editor' && book && !chapter && list.length) setChapterId(list[0].id) }, [view, book?.id, chapter, list.length])

  const bookWords = list.reduce((s, c) => s + (c.words || 0), 0)
  const days = historyByDay(history)
  const todayWords = days[today()]?.words || 0
  const syncLabel = !sync.online ? (sync.pending ? `Offline · ${sync.pending} para sincronizar` : 'Offline · salvo no aparelho')
    : sync.mode === 'nuvem' ? (sync.pending ? 'Sincronizando…' : sync.error ? 'Erro ao sincronizar, tentando de novo' : 'Sincronizado')
    : sync.mode === 'local' ? 'Salvo só neste aparelho' : sync.mode === 'sem-login' ? 'Entre para sincronizar' : 'Conectando…'
  const syncClass = !sync.online ? 'off' : sync.error ? 'err' : sync.mode === 'nuvem' ? (sync.pending ? 'busy' : 'ok') : 'local'

  const three = wide && cols === 3 && view !== 'library'
  const sidebar = book && (
    <Sidebar book={book} books={books} list={list} chapter={chapter} chapters={chapters} characters={characters}
      onChapter={openChapter} onBook={openBook} onLibrary={() => { setView('library'); setDrawer(false) }}
      onCharacters={() => { setView('characters'); setDrawer(false) }} todayWords={todayWords} settings={settings} streak={streakOf(days)} toast={toast}
      compact={three} keywords={keywords} preview={look.preview !== false} setPreview={(v) => setLook({ ...look, preview: v })} canEdit={!!editor} onSplit={split} onGlue={glue} />
  )
  const inEditor = view === 'editor' && book && chapter
  const panel = inEditor && (
    <RightPanel tab={tab} setTab={setTab} editor={editor} stats={stats} chapter={chapter} book={book} characters={characters} keywords={keywords}
      charId={charId} setCharId={setCharId} toast={toast} onOpenCharacterPage={openCharPage} revision={revision} setRevision={setRevision} onClose={wide ? null : () => setSheet(false)} />
  )

  return (
    <div className={'app' + (focusMode ? ' is-focus' : '') + (wide ? ' wide' : ' narrow')}>
      <header className="topbar">
        {!wide && book && view !== 'library' && <button className="icon-btn" aria-label="Capítulos" onClick={() => setDrawer(true)}><Icon n="menu" /></button>}
        <button className="brand" onClick={() => setView('library')} aria-label="Ir para a biblioteca"><span className="logo">E</span>{wide && <span>Escrita</span>}</button>
        {wide && book && view !== 'library' && (
          <div className="crumbs"><span>{book.title}</span>{inEditor && <><span className="slash">/</span><b>{chapter.title}</b></>}</div>
        )}
        {!wide && inEditor && <div className="crumbs grow center"><b>{chapter.title}</b></div>}
        <div className="grow" />
        <button className={'sync ' + syncClass} title={syncLabel} onClick={() => setDialog('settings')}><span className="dot" />{wide && syncLabel}</button>
        <button className="icon-btn" aria-label="Busca rápida" title="Buscar (Ctrl/⌘ + K)" onClick={() => setQuick(true)}><Icon n="search" /></button>
        {inEditor && <EditorLook cols={wide ? cols : null} setCols={setCols} look={look} setLook={setLook} typewriter={typewriter} setTypewriter={setTypewriter} focusMode={focusMode} setFocusMode={setFocusMode} />}
        {inEditor && <button className={'icon-btn' + ((wide ? panelOpen : sheet) ? ' on' : '')} aria-label="Painel de ferramentas" title="Dicionário, personagem, marcações, versões" onClick={() => (wide ? setPanelOpen(!panelOpen) : setSheet(!sheet))}><Icon n="panel" /></button>}
        <button className="icon-btn hide-narrow" aria-label="Alternar modo escuro" title="Modo escuro" onClick={() => setTheme(document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark')}><Icon n={theme === 'dark' || (theme === 'auto' && document.documentElement.dataset.mode === 'dark') ? 'sun' : 'moon'} /></button>
        <Menu label="Mais opções" icon="gear" items={[
          { label: 'Ajustes e backup', on: () => setDialog('settings') },
          !wide && book && view !== 'library' && { label: 'Exportar PDF', on: () => setDialog('export') },
        ]} />
        {book && view !== 'library' && <button className="btn primary hide-narrow" onClick={() => setDialog('export')}><Icon n="download" s={16} /> Exportar</button>}
      </header>

      <div className="body">
        {three && !focusMode && <LibraryColumn books={books} chapters={chapters} keywords={keywords} bookId={bookId} filter={colFilter} setFilter={setColFilter} onBook={openBook} onLibraryView={() => setView('library')} />}
        {wide && view !== 'library' && !focusMode && (
          <nav className="sidebar" aria-label="Estrutura do livro">
            {three && colFilter
              ? <FilteredList filter={colFilter} books={books} chapters={chapters} keywords={keywords} current={chapter?.id} preview={look.preview !== false}
                  onOpen={(c) => { setBookId(c.bookId); openChapter(c.id) }} onClear={() => setColFilter(null)} />
              : sidebar}
          </nav>
        )}
        {!wide && drawer && (
          <div className="drawer-bg" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
            <nav className="sidebar drawer" aria-label="Estrutura do livro">{sidebar}</nav>
          </div>
        )}
        <main className="main">
          {!loaded && <div className="view"><p className="muted">Abrindo seus textos…</p></div>}
          {loaded && view === 'library' && <Library books={books} chapters={chapters} history={history} settings={settings} onOpenBook={openBook} toast={toast} needLogin={sync.mode === 'sem-login'} onLogin={() => setDialog('settings')} />}
          {loaded && view === 'editor' && !book && <div className="view"><p className="muted">Escolha um livro na biblioteca.</p><button className="btn" onClick={() => setView('library')}>Ir para a biblioteca</button></div>}
          {loaded && view === 'editor' && book && !chapter && <div className="view"><p className="muted">Este {book.kind} ainda não tem {book.kind === 'caderno' ? 'notas' : 'capítulos'}.</p><button className="btn primary" onClick={() => openChapter(createChapter(book.id))}>Criar o primeiro</button></div>}
          {loaded && inEditor && (
            <ChapterEditor key={chapter.id} chapter={chapter} book={book} characters={characters} onEditor={setEditor} onStats={setStats}
              onOpenCharacter={openCharacter} focusMode={focusMode} typewriter={typewriter} jump={jump} onJumped={() => setJump(null)} toast={toast} look={look} revision={revision} />
          )}
          {loaded && view === 'characters' && book && <Characters book={book} characters={characters} chapters={chapters} onOpen={openCharPage} />}
          {loaded && view === 'character' && book && characters[pageChar] && <CharacterPage c={characters[pageChar]} book={book} chapters={chapters} onBack={() => setView('characters')} onOpenChapter={openChapter} />}
          {loaded && view === 'history' && <History history={history} books={books} chapters={chapters} settings={settings} />}
        </main>
        {wide && panelOpen && !focusMode && panel}
        {!wide && sheet && panel && <div className="sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && setSheet(false)}><div className="bottom-sheet">{panel}</div></div>}
      </div>

      {inEditor && (
        <footer className="status">
          <span><b>{fmt(stats?.words ?? chapter.words)}</b> palavras{wide ? ' no capítulo' : ''}</span>
          {wide && <span>{fmt(stats?.chars ?? chapter.chars)} caracteres</span>}
          <span><b>{fmt(bookWords)}</b> no {book.kind}</span>
          {wide && <span>{readingTime(stats?.words ?? chapter.words)} de leitura</span>}
          <span className="grow" />
          <span>Hoje: <b>+{fmt(todayWords)}</b>{settings.dailyGoal ? ` / ${fmt(settings.dailyGoal)}` : ''}</span>
        </footer>
      )}

      {!wide && !focusMode && !(typing && view === 'editor' && coarse) && (
        <nav className="bottom-nav" aria-label="Navegação principal">
          <button className={view === 'library' ? 'on' : ''} onClick={() => setView('library')}><Icon n="book" />Biblioteca</button>
          <button className={view === 'editor' ? 'on' : ''} onClick={() => (book ? setView('editor') : setView('library'))}><Icon n="pen" />Escrever</button>
          <button className={view === 'characters' || view === 'character' ? 'on' : ''} onClick={() => (book ? setView('characters') : toast('Abra um livro primeiro'))}><Icon n="user" />Personagens</button>
          <button className={view === 'history' ? 'on' : ''} onClick={() => setView('history')}><Icon n="chart" />Histórico</button>
        </nav>
      )}

      {dialog === 'export' && book && <ExportDialog book={book} chapters={chapters} settings={settings} onClose={() => setDialog(null)} toast={toast} />}
      {dialog === 'settings' && <SettingsDialog settings={settings} sync={sync} theme={theme} setTheme={setTheme} onClose={() => setDialog(null)} toast={toast} />}
      {quick && <QuickOpen books={books} chapters={chapters} characters={characters} onClose={() => setQuick(false)}
        onBook={(id) => openBook(id)}
        onChapter={(bid, cid, pos) => { setBookId(bid); openChapter(cid, pos) }}
        onCharacter={(bid, id) => { setBookId(bid); openCharPage(id) }} />}
      {focusMode && <button className="focus-exit" onClick={() => setFocusMode(false)}>Sair do modo foco</button>}
      <Toasts list={toasts} />
    </div>
  )
}

function Sidebar({ compact, book, books, list: fullList, chapter, chapters, characters, onChapter, onBook, onLibrary, onCharacters, todayWords, settings, streak, toast, keywords, preview, setPreview, canEdit, onSplit, onGlue }) {
  const [kwFilter, setKwFilter] = useState(null)
  const list = kwFilter ? fullList.filter((c) => (c.keywords || []).includes(kwFilter)) : fullList
  const usedKw = [...new Set(fullList.flatMap((c) => c.keywords || []))].map((id) => keywords[id]).filter(Boolean)
  const [ask, setAsk] = useState(null)
  const nChars = Object.values(characters).filter((c) => c.bookId === book.id && !c.deleted).length
  const tagTotals = {}
  const allTags = []
  for (const c of fullList) {
    for (const [k, v] of Object.entries(c.tags || {})) tagTotals[k] = (tagTotals[k] || 0) + v
    for (const t of c.tagList || []) allTags.push({ ...t, chapterId: c.id, chapterTitle: c.title })
  }
  const [tagFilter, setTagFilter] = useState(null)
  const deleted = Object.values(chapters).filter((c) => c.bookId === book.id && c.deleted)
  const others = Object.values(books).filter((b) => !b.deleted && !b.archived && b.id !== book.id)
  const unit = book.kind === 'caderno' ? 'nota' : 'capítulo'
  return (
    <div className="side-inner">
      <div className="side-book">
        {!compact && <button className="link-btn" onClick={onLibrary}>← Biblioteca</button>}
        <div className="row between">
          <div className="side-title">{book.title}</div>
          <Menu label="Opções do livro" icon="down" items={[{ label: book.goal ? 'Editar meta do livro' : 'Definir meta do livro', on: () => setAsk({ goal: true }) }, ...others.map((b) => ({ label: 'Abrir ' + b.title, on: () => onBook(b.id) }))]} />
        </div>
        {book.goal && <button className="side-goal" onClick={() => setAsk({ goal: true })}><GoalSummary goal={book.goal} words={fullList.reduce((s, c) => s + (c.words || 0), 0)} /></button>}
      </div>
      <div className="side-sec">
        <div className="side-label row between"><span>{book.kind === 'caderno' ? 'Notas' : 'Manuscrito'}</span>
          <span className="grow" />
          <button className={'icon-btn sm' + (preview ? ' on' : '')} aria-label="Mostrar prévia do texto" title="Mostrar prévia do texto" onClick={() => setPreview(!preview)}><Icon n="list" s={15} /></button>
          <button className="icon-btn sm" aria-label={'Novo ' + unit} title={'Novo ' + unit} onClick={() => onChapter(createChapter(book.id, book.kind === 'caderno' ? `Nota ${list.length + 1}` : undefined))}><Icon n="plus" s={16} /></button>
        </div>
        {usedKw.length > 0 && (
          <div className="chips kw-filter">
            {usedKw.map((k) => <button key={k.id} className={'kw' + (kwFilter === k.id ? ' on' : '')} style={{ '--kw': k.color }} onClick={() => setKwFilter(kwFilter === k.id ? null : k.id)}>{k.name}</button>)}
          </div>
        )}
        {list.map((c, i) => (
          <div key={c.id} className={'ch-row' + (chapter?.id === c.id ? ' on' : '') + (preview ? ' with-preview' : '')}>
            <button className="ch-open" onClick={() => onChapter(c.id)}>
              <span className="ch-top">
                <span className="ch-name">{c.title}{c.status !== 'rascunho' && <span className={'st st-' + c.status}>{STATUS[c.status]}</span>}</span>
                <span className="ch-num">{c.goal && <GoalRing goal={c.goal} words={c.words || 0} size={15} />}{fmt(c.words)}</span>
              </span>
              {preview && <span className="ch-prev">{c.preview || 'Vazio'}</span>}
              {(c.keywords || []).length > 0 && <span className="ch-kws">{(c.keywords || []).map((id) => keywords[id]).filter(Boolean).map((k) => <span key={k.id} className="kw-dot" style={{ '--kw': k.color }}>{k.name}</span>)}</span>}
            </button>
            <Menu label={'Opções de ' + c.title} items={[
              { label: 'Renomear', on: () => setAsk({ rename: c }) },
              !kwFilter && i > 0 && { label: 'Mover para cima', on: () => moveChapter(book.id, c.id, -1) },
              !kwFilter && i < fullList.length - 1 && { label: 'Mover para baixo', on: () => moveChapter(book.id, c.id, 1) },
              chapter?.id === c.id && canEdit && { label: 'Dividir no cursor', on: () => onSplit(c) },
              chapter?.id === c.id && canEdit && fullList[fullList.indexOf(c) + 1] && { label: `Juntar com “${fullList[fullList.indexOf(c) + 1].title}”`, on: () => onGlue(c, fullList[fullList.indexOf(c) + 1]) },
              ...Object.entries(STATUS).filter(([k]) => k !== c.status).map(([k, l]) => ({ label: 'Marcar como ' + l.toLowerCase(), on: () => putItem(maps.chapters, c.id, { status: k }) })),
              { label: 'Mover para a lixeira', danger: true, on: () => { putItem(maps.chapters, c.id, { deleted: true }); toast(`“${c.title}” foi para a lixeira`) } },
            ]} />
          </div>
        ))}
      </div>
      {book.kind === 'livro' && (
        <div className="side-sec">
          <div className="side-label">Mundo</div>
          <button className="side-link" onClick={onCharacters}><span>Personagens</span><span className="ch-num">{nChars}</span></button>
        </div>
      )}
      <div className="side-sec">
        <div className="side-label">Marcações {book.kind === 'caderno' ? 'do caderno' : 'do livro'}</div>
        <div className="chips">
          {TAGS.map((t) => <button key={t.kind} className={`pill chip-${t.kind}` + (tagFilter === t.kind ? ' on' : '')} onClick={() => setTagFilter(tagFilter === t.kind ? null : t.kind)}>{t.label} · {tagTotals[t.kind] || 0}</button>)}
        </div>
        {tagFilter && (
          <div className="tag-list">
            {allTags.filter((t) => t.kind === tagFilter).map((t, i) => (
              <button key={i} className="tag-jump" onClick={() => onChapter(t.chapterId, t.pos)}><span className="tiny muted">{t.chapterTitle}</span><span>{t.text}</span></button>
            ))}
            {!allTags.some((t) => t.kind === tagFilter) && <p className="tiny muted">Nenhuma marcação “{tagLabel(tagFilter)}”.</p>}
          </div>
        )}
      </div>
      {deleted.length > 0 && (
        <details className="side-sec trash"><summary className="side-label">Lixeira · {deleted.length}</summary>
          {deleted.map((c) => <div key={c.id} className="row between small"><span>{c.title}</span><button className="btn small" onClick={() => putItem(maps.chapters, c.id, { deleted: false })}>Restaurar</button></div>)}
        </details>
      )}
      <div className="grow" />
      <div className="side-today">
        <div className="small"><b>Hoje</b></div>
        <div className="today-num sm">+{fmt(todayWords)} <span>palavras</span></div>
        <div className="tiny muted">{settings.dailyGoal ? `meta ${fmt(settings.dailyGoal)} · ` : ''}{streak > 0 ? `${streak} ${streak === 1 ? 'dia' : 'dias'} seguido${streak === 1 ? '' : 's'}` : 'escreva hoje para começar a sequência'}</div>
      </div>
      {ask?.rename && <Ask title="Renomear" label="Título" initial={ask.rename.title} onClose={() => setAsk(null)} onOk={(v) => v.trim() && putItem(maps.chapters, ask.rename.id, { title: v.trim() })} />}
      {ask?.goal && <Modal title={'Meta de ' + book.title} onClose={() => setAsk(null)}><GoalEditor goal={book.goal} words={fullList.reduce((s, c) => s + (c.words || 0), 0)} onSave={(goal) => { putItem(maps.books, book.id, { goal }); setAsk(null) }} /></Modal>}
    </div>
  )
}
