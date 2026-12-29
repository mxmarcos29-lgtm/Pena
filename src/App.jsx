import { useCallback, useEffect, useRef, useState } from 'react'
import ChapterEditor from './Editor.jsx'
import { RightPanel } from './Panels.jsx'
import { Library, Characters, CharacterPage, History } from './Views.jsx'
import { ExportDialog, SettingsDialog } from './Export.jsx'
import { maps, useMap, useLocal, wsReady, showExamples, createChapter, chaptersOf, moveChapter, putItem, historyByDay, today } from './lib/store.js'
import { onSyncState, cloud } from './lib/sync.js'
import { fmt, TAGS } from './lib/text.js'
import { Icon, Menu, Toasts, Tips, Sheet, Back, Skeleton, leave } from './ui.jsx'
import { QuickOpen, EditorLook } from './Extras.jsx'
import { GoalRing, GoalEditor, GoalSummary } from './Goals.jsx'
import { LibraryColumn, FilteredList } from './Columns.jsx'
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
    setToasts((t) => [...t.filter((x) => x.text !== text), { id, text, action }].slice(-3))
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

  // Primeiro uso: mostra um livro e um caderno de exemplo (dá uma chance à nuvem antes)
  useEffect(() => {
    let off = null, on = true
    wsReady.then(() => {
      // Já tem textos neste aparelho: abre na hora, sem esperar a nuvem
      if (!maps.books.isEmpty) { setLoaded(true); return }
      const open = () => {
        if (!on) return
        on = false; off?.(); clearTimeout(t)
        const id = showExamples()
        if (id && !bookId) setBookId(id)
        setLoaded(true)
      }
      const t = setTimeout(open, 8000)
      off = onSyncState((s) => { if (s.mode === 'local' || s.mode === 'sem-login' || cloud.isConfirmed('ws')) setTimeout(open, 0) })
    })
    return () => { on = false; off?.() }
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
    let id
    try { id = await splitChapter(editor, c, `${c.title} (continuação)`) } catch (e) { toast('Não deu para dividir: ' + e.message); return }
    if (!id) { toast('Coloque o cursor onde o novo capítulo deve começar'); return }
    toast('Capítulo dividido'); openChapter(id)
  }
  const glue = async (c, next) => {
    if (!editor) return
    try { await glueNext(editor, c, next) } catch (e) { toast('Não juntei: ' + e.message); return }
    toast(`“${next.title}” foi juntado a este capítulo`)
  }
  const openCharacter = (id, o = {}) => {
    setCharId(id); setTab('personagem')
    if (wide) { setPanelOpen(true); return }
    // No celular, tocar num nome não cobre o texto: aparece só um atalho para a ficha
    if (o.fromText) { const c = maps.characters.get(id); if (!c || c.deleted) { toast('A ficha deste personagem foi excluída'); return } toast(c.name, { label: 'Abrir ficha', on: () => setSheet(true) }); return }
    if (!o.quiet) setSheet(true)
  }
  const openCharPage = (id) => { setPageChar(id); setView('character'); setSheet(false); setDrawer(false) }

  // sem capítulo aberto: abre o primeiro
  useEffect(() => { if (view === 'editor' && book && !chapter && list.length) setChapterId(list[0].id) }, [view, book?.id, chapter, list.length])

  const bookWords = list.reduce((s, c) => s + (c.words || 0), 0)
  const days = historyByDay(history)
  const todayWords = days[today()]?.words || 0
  const syncLabel = !sync.online ? (sync.pending ? `Offline · ${sync.pending} para sincronizar` : 'Offline · salvo no aparelho')
    : sync.mode === 'nuvem' ? (sync.error ? 'Salvo no aparelho · nuvem fora do ar, tentando de novo' : sync.pending ? 'Sincronizando…' : sync.downloading ? `Baixando ${sync.downloading} ${sync.downloading === 1 ? 'texto' : 'textos'}…` : 'Sincronizado')
    : sync.mode === 'local' ? 'Salvo só neste aparelho' : sync.mode === 'sem-login' ? 'Entre para sincronizar' : 'Conectando…'
  const syncClass = !sync.online ? 'off' : sync.error ? 'err' : sync.mode === 'nuvem' ? (sync.pending || sync.downloading ? 'busy' : 'ok') : 'local'
  const syncIcon = { off: 'cloud-off', err: 'cloud-err', busy: 'cloud-busy', ok: 'cloud-ok', local: 'cloud-off' }[syncClass]

  const three = wide && cols === 3 && view !== 'library'
  const inBook = book && view !== 'library' && view !== 'history'
  const goHistory = () => { setView('history'); setDrawer(false) }
  const sidebar = book && (
    <Sidebar book={book} books={books} list={list} chapter={chapter} chapters={chapters} characters={characters}
      onChapter={openChapter} onBook={openBook} onLibrary={() => { setView('library'); setDrawer(false) }} view={view} wide={wide}
      onCharacters={() => { setView('characters'); setDrawer(false) }} onHistory={goHistory} toast={toast}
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
        {!wide && inBook && <button className="icon-btn" aria-label="Capítulos" onClick={() => setDrawer(true)}><Icon n="menu" /></button>}
        <button className="brand" onClick={() => setView('library')} aria-label="Ir para a biblioteca"><span className="logo">P</span>{wide && <span>Pena</span>}</button>
        {inBook && <div className="crumbs"><span>{book.title}</span>{wide && inEditor && <><Icon n="next" s={14} /><b>{chapter.title}</b></>}</div>}
        <div className="grow" />
        <button className={'sync ' + syncClass} title={syncLabel} aria-label={'Sincronização: ' + syncLabel} onClick={() => setDialog('settings')}>{wide && syncClass !== 'ok' && <span>{syncLabel}</span>}<Icon n={syncIcon} /></button>
        <button className="icon-btn" aria-label="Busca rápida" data-tip="Buscar (Ctrl/⌘ + K)" onClick={() => setQuick(true)}><Icon n="search" /></button>
        {inEditor && <EditorLook cols={wide ? cols : null} setCols={setCols} look={look} setLook={setLook} typewriter={typewriter} setTypewriter={setTypewriter} focusMode={focusMode} setFocusMode={setFocusMode} />}
        {inEditor && <button className={'icon-btn' + ((wide ? panelOpen : sheet) ? ' on' : '')} aria-label="Painel de ferramentas" aria-expanded={wide ? panelOpen : sheet} data-tip="Ferramentas" onClick={() => (wide ? setPanelOpen(!panelOpen) : setSheet(!sheet))}><Icon n="panel" /></button>}
        {!wide && inBook
          ? <Menu label="Mais opções" items={[{ label: 'Exportar livro', on: () => setDialog('export') }, { label: 'Ajustes e backup', on: () => setDialog('settings') }]} />
          : <button className="icon-btn" aria-label="Ajustes e backup" data-tip="Ajustes" onClick={() => setDialog('settings')}><Icon n="gear" /></button>}
        {wide && inBook && <button className="btn primary" onClick={() => setDialog('export')}><Icon n="download" s={16} />Exportar</button>}
      </header>

      <div className="body">
        {three && !focusMode && <LibraryColumn books={books} chapters={chapters} keywords={keywords} bookId={bookId} filter={colFilter} setFilter={setColFilter} onBook={openBook} onLibraryView={() => setView('library')} />}
        {wide && view !== 'library' && !focusMode && (sidebar || (three && colFilter)) && (
          <nav className="sidebar" aria-label="Estrutura do livro">
            {three && colFilter
              ? <FilteredList filter={colFilter} books={books} chapters={chapters} keywords={keywords} current={chapter?.id} preview={look.preview !== false}
                  onOpen={(c) => { setBookId(c.bookId); openChapter(c.id) }} onClear={() => setColFilter(null)} />
              : sidebar}
          </nav>
        )}
        {!wide && drawer && (
          <Sheet kind="sidebar drawer" label="Estrutura do livro" onClose={() => setDrawer(false)}>{sidebar}</Sheet>
        )}
        <main className="main">
          {!loaded && <Skeleton view={view} />}
          {loaded && view === 'library' && <Library books={books} chapters={chapters} history={history} settings={settings} onOpenBook={openBook} toast={toast} needLogin={sync.mode === 'sem-login'} onLogin={() => setDialog('settings')} onHistory={goHistory} wide={wide} />}
          {loaded && view === 'editor' && !book && <div className="view"><p className="muted">Nenhum livro aberto.</p><button className="btn" onClick={() => setView('library')}>Escolher um livro</button></div>}
          {loaded && view === 'editor' && book && !chapter && <div className="view"><p className="muted">Este {book.kind} ainda não tem {book.kind === 'caderno' ? 'notas' : 'capítulos'}.</p><button className="btn primary" onClick={() => openChapter(createChapter(book.id))}>{book.kind === 'caderno' ? 'Criar nota' : 'Criar capítulo'}</button></div>}
          {loaded && inEditor && (
            <ChapterEditor key={chapter.id} chapter={chapter} book={book} characters={characters} onEditor={setEditor} onStats={setStats}
              onOpenCharacter={openCharacter} focusMode={focusMode} typewriter={typewriter} jump={jump} onJumped={() => setJump(null)} toast={toast} look={look} revision={revision} />
          )}
          {loaded && view === 'characters' && book && <Characters book={book} characters={characters} chapters={chapters} onOpen={openCharPage} />}
          {loaded && view === 'character' && book && characters[pageChar] && <CharacterPage c={characters[pageChar]} book={book} chapters={chapters} onBack={() => setView('characters')} onOpenChapter={openChapter} toast={toast} />}
          {loaded && view === 'history' && <History history={history} books={books} chapters={chapters} settings={settings} toast={toast} onOpenBook={openBook} onBack={wide && !book ? () => setView('library') : null} />}
        </main>
        {wide && panelOpen && !focusMode && panel}
        {!wide && sheet && panel && <Sheet kind="bottom-sheet" label="Ferramentas" onClose={() => setSheet(false)}>{panel}</Sheet>}
      </div>

      {inEditor && (
        <footer className="status">
          <span><b>{fmt(stats?.words ?? chapter.words)}</b> {(stats?.words ?? chapter.words) === 1 ? 'palavra' : 'palavras'}{wide ? ' no capítulo' : ''}</span>
          <span><b>{fmt(bookWords)}</b> no {book.kind}</span>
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
      <Toasts list={toasts} onDone={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
      <Tips />
    </div>
  )
}

function Sidebar({ compact, wide, view, book, books, list: fullList, chapter, chapters, characters, onChapter, onBook, onLibrary, onCharacters, onHistory, toast, keywords, preview, setPreview, canEdit, onSplit, onGlue }) {
  const [kwFilter, setKwFilter] = useState(null)
  const list = kwFilter ? fullList.filter((c) => (c.keywords || []).includes(kwFilter)) : fullList
  const usedKw = [...new Set(fullList.flatMap((c) => c.keywords || []))].map((id) => keywords[id]).filter(Boolean)
  const [renaming, setRenaming] = useState(null) // o nome é trocado na própria linha, sem abrir janela
  const [goalOpen, setGoalOpen] = useState(false)
  useEffect(() => { setGoalOpen(false); setRenaming(null) }, [book.id])
  const nChars = Object.values(characters).filter((c) => c.bookId === book.id && !c.deleted).length
  const tagTotals = {}
  const allTags = []
  for (const c of fullList) {
    for (const [k, v] of Object.entries(c.tags || {})) tagTotals[k] = (tagTotals[k] || 0) + v
    for (const t of c.tagList || []) allTags.push({ ...t, chapterId: c.id, chapterTitle: c.title })
  }
  const usedTags = TAGS.filter((t) => tagTotals[t.kind])
  const [tagFilter, setTagFilter] = useState(null)
  const deleted = Object.values(chapters).filter((c) => c.bookId === book.id && c.deleted)
  const others = Object.values(books).filter((b) => !b.deleted && !b.archived && b.id !== book.id)
  const unit = book.kind === 'caderno' ? 'nota' : 'capítulo'
  const words = fullList.reduce((s, c) => s + (c.words || 0), 0)
  const saveGoal = (goal) => { putItem(maps.books, book.id, { goal }); setGoalOpen(false) }
  const trash = (c, wrap) => leave(wrap?.closest('.ch-row'), () => {
    putItem(maps.chapters, c.id, { deleted: true })
    toast(`“${c.title}” foi para a lixeira`, { label: 'Desfazer', on: () => putItem(maps.chapters, c.id, { deleted: false }) })
  })
  return (
    <div className="side-inner">
      <div className="side-book">
        {!compact && <Back to="Biblioteca" on={onLibrary} />}
        <div className="row between">
          <div className="side-title">{book.title}</div>
          <Menu label={'Opções do ' + book.kind} icon="down" items={[{ label: book.goal ? 'Editar meta' : 'Definir meta', on: () => setGoalOpen(true) }, ...others.map((b) => ({ label: 'Abrir ' + b.title, on: () => onBook(b.id) }))]} />
        </div>
        {goalOpen
          ? <GoalEditor goal={book.goal} words={words} startOpen onCancel={() => setGoalOpen(false)} onSave={saveGoal} />
          : book.goal && <button className="side-goal" aria-label={'Meta do ' + book.kind} onClick={() => setGoalOpen(true)}><GoalSummary goal={book.goal} words={words} /></button>}
      </div>
      <div className="side-sec">
        <div className="side-label row between"><span>{book.kind === 'caderno' ? 'Notas' : 'Capítulos'}</span>
          <span className="grow" />
          <button className={'icon-btn' + (preview ? ' on' : '')} aria-label="Mostrar prévia do texto" aria-pressed={preview} data-tip={preview ? 'Esconder prévia' : 'Mostrar prévia'} onClick={() => setPreview(!preview)}><Icon n="list" s={16} /></button>
          <button className="icon-btn" aria-label={(unit === 'nota' ? 'Nova ' : 'Novo ') + unit} data-tip={(unit === 'nota' ? 'Nova ' : 'Novo ') + unit} onClick={() => onChapter(createChapter(book.id, book.kind === 'caderno' ? `Nota ${list.length + 1}` : undefined))}><Icon n="plus" s={16} /></button>
        </div>
        {usedKw.length > 0 && (
          <div className="chips kw-filter">
            {usedKw.map((k) => <button key={k.id} className={'kw' + (kwFilter === k.id ? ' on' : '')} aria-pressed={kwFilter === k.id} style={{ '--kw': k.color }} onClick={() => setKwFilter(kwFilter === k.id ? null : k.id)}>{k.name}</button>)}
          </div>
        )}
        {list.map((c, i) => (
          <div key={c.id} className={'ch-row' + (chapter?.id === c.id && view === 'editor' ? ' on' : '') + (preview ? ' with-preview' : '')}>
            {renaming === c.id
              ? <Rename title={c.title} onDone={(v) => { setRenaming(null); if (v) putItem(maps.chapters, c.id, { title: v }) }} />
              : <button className="ch-open" aria-current={chapter?.id === c.id && view === 'editor' ? 'page' : undefined} onClick={() => onChapter(c.id)}>
                  <span className="ch-top">
                    <span className="ch-name">{c.title}</span>
                    <span className="ch-num">{c.goal && <GoalRing goal={c.goal} words={c.words || 0} size={16} />}{fmt(c.words)}</span>
                  </span>
                  {STATUS[c.status] && c.status !== 'rascunho' && <span className="ch-sub">{STATUS[c.status]}</span>}
                  {preview && c.preview && <span className="ch-prev">{c.preview}</span>}
                  {(c.keywords || []).length > 0 && <span className="ch-kws">{(c.keywords || []).map((id) => keywords[id]).filter(Boolean).map((k) => <span key={k.id} className="kw-dot" style={{ '--kw': k.color }}>{k.name}</span>)}</span>}
                </button>}
            <Menu label={'Opções de ' + c.title} items={[
              { label: 'Renomear', on: () => setRenaming(c.id) },
              !kwFilter && i > 0 && { label: 'Mover para cima', on: () => moveChapter(book.id, c.id, -1) },
              !kwFilter && i < fullList.length - 1 && { label: 'Mover para baixo', on: () => moveChapter(book.id, c.id, 1) },
              chapter?.id === c.id && canEdit && { label: 'Dividir no cursor', on: () => onSplit(c) },
              chapter?.id === c.id && canEdit && fullList[fullList.indexOf(c) + 1] && { label: `Juntar com “${fullList[fullList.indexOf(c) + 1].title}”`, on: () => onGlue(c, fullList[fullList.indexOf(c) + 1]) },
              ...Object.entries(STATUS).filter(([k]) => k !== c.status).map(([k, l]) => ({ label: 'Marcar como ' + l.toLowerCase(), on: () => putItem(maps.chapters, c.id, { status: k }) })),
              { label: 'Mover para a lixeira', danger: true, on: (wrap) => trash(c, wrap) },
            ]} />
          </div>
        ))}
      </div>
      {wide && (
        <div className="side-sec">
          {book.kind === 'livro' && <button className={'side-link' + (view === 'characters' || view === 'character' ? ' on' : '')} onClick={onCharacters}><span className="grow">Personagens</span>{nChars > 0 && <span className="ch-num">{nChars}</span>}<Icon n="next" s={16} className="go" /></button>}
          <button className={'side-link' + (view === 'history' ? ' on' : '')} onClick={onHistory}><span className="grow">Histórico</span><Icon n="next" s={16} className="go" /></button>
        </div>
      )}
      {usedTags.length > 0 && (
        <div className="side-sec">
          <div className="side-label">Marcações</div>
          <div className="chips">
            {usedTags.map((t) => <button key={t.kind} className={`pill chip-${t.kind}` + (tagFilter === t.kind ? ' on' : '')} aria-pressed={tagFilter === t.kind} onClick={() => setTagFilter(tagFilter === t.kind ? null : t.kind)}>{t.label} {tagTotals[t.kind]}</button>)}
          </div>
          {tagFilter && (
            <div className="tag-list">
              {allTags.filter((t) => t.kind === tagFilter).map((t, i) => (
                <button key={i} className="tag-jump" onClick={() => onChapter(t.chapterId, t.pos)}><span className="tiny muted">{t.chapterTitle}</span><span>{t.text}</span></button>
              ))}
            </div>
          )}
        </div>
      )}
      {deleted.length > 0 && (
        <details className="side-sec trash"><summary>Lixeira ({deleted.length})</summary>
          {deleted.map((c) => <div key={c.id} className="row between"><span className="clip">{c.title}</span><button className="btn small" onClick={() => putItem(maps.chapters, c.id, { deleted: false })}>Restaurar</button></div>)}
        </details>
      )}
    </div>
  )
}

function Rename({ title, onDone }) {
  const [v, setV] = useState(title)
  const over = useRef(false)
  const end = (x) => { if (over.current) return; over.current = true; onDone(x.trim()) }
  return <input className="ch-rename" autoFocus aria-label="Título" value={v} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} onBlur={() => end(v)}
    onKeyDown={(e) => { if (e.key === 'Enter') end(v); if (e.key === 'Escape') { e.stopPropagation(); end('') } }} />
}
