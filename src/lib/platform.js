// Onde o app está rodando e como salvar arquivos/abrir links em cada lugar:
// artifact do Claude, navegador comum, app de PC (Tauri) ou app de celular (Capacitor).

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
export const isCapacitor = typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.()
export const isClaude = typeof window !== 'undefined' && !isTauri && !isCapacitor && typeof window.claude?.use === 'function'
export const isNative = isTauri || isCapacitor
export const platformName = isTauri ? 'pc' : isCapacitor ? (window.Capacitor.getPlatform?.() || 'celular') : isClaude ? 'claude' : 'web'

const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }

// Salva um arquivo gerado pelo app (PDF, backup, texto). Devolve false se a pessoa cancelou.
export async function saveFile(filename, blob) {
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const { writeFile } = await import('@tauri-apps/plugin-fs')
    const ext = filename.split('.').pop()
    const path = await save({ defaultPath: filename, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
    if (!path) return false
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()))
    return true
  }
  if (isCapacitor) {
    // No celular: grava o arquivo e abre o "compartilhar" (salvar em Arquivos, Drive, WhatsApp…)
    const { Filesystem, Directory } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const res = await Filesystem.writeFile({ path: filename, data: toB64(new Uint8Array(await blob.arrayBuffer())), directory: Directory.Cache })
    try { await Share.share({ title: filename, url: res.uri, dialogTitle: 'Salvar ou enviar' }) } catch (e) { if (!/cancel/i.test(String(e?.message))) throw e; return false }
    return true
  }
  if (isClaude) {
    const dl = await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 3000))])
    if (dl) {
      try { await dl.save({ filename, data: blob }); return true } catch {
        await dl.save({ filename, data: new Uint8Array(await blob.arrayBuffer()) }); return true
      }
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return true
}

// Links externos (Dicio, Michaelis…) abrem no navegador do sistema
export function setupPlatform() {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.platform = platformName
  if (isTauri) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href^="http"]')
      if (!a) return
      e.preventDefault()
      import('@tauri-apps/plugin-opener').then(({ openUrl }) => openUrl(a.href))
    })
  }
  if (isCapacitor) {
    // Botão "voltar" do Android: fecha janelas abertas ou volta para a biblioteca antes de sair
    import('@capacitor/app').then(({ App }) => {
      App.addListener('backButton', () => {
        const ev = new CustomEvent('escrita:back', { cancelable: true })
        if (window.dispatchEvent(ev)) App.minimizeApp?.().catch(() => App.exitApp())
      })
    })
  }
}
