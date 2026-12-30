# Pena — app de escrita de livros

Um código só, quatro apps: **Windows e Mac** (Tauri) e **Android e iPhone** (Capacitor).
Também roda como página dentro do Claude (artifact).

## Baixar os apps

Cada atualização enviada para a branch `main` gera os instaladores sozinha.
No GitHub, abra **Actions**, clique na execução mais recente (com o ✓ verde) e baixe em **Artifacts**:

| Arquivo | Sistema | Como instalar |
|---|---|---|
| `pena-windows` | Windows | Abra o `.exe`. Se aparecer "O Windows protegeu o computador", clique em **Mais informações › Executar assim mesmo** (o app ainda não tem certificado pago). |
| `pena-mac` | Mac | Abra o `.dmg` e arraste o Pena para Aplicativos. Na primeira vez, clique com o botão direito no app › **Abrir** (ainda sem assinatura da Apple). |
| `pena-android` | Android | Passe o `Pena.apk` para o celular e abra. Permita "instalar apps desconhecidos" quando pedir. As próximas versões instalam por cima, sem perder nada. |
| `pena-iphone-simulador` | iPhone | Só confere que o app compila. Para instalar num iPhone, veja abaixo. |

### iPhone

A Apple só deixa instalar apps no iPhone por dois caminhos:

1. **Conta Apple Developer (US$ 99/ano)**: com ela, o GitHub Actions passa a gerar o app assinado e envia para o **TestFlight**. Você instala pelo app TestFlight, como um app da loja. É o caminho para vender na App Store também.
2. **Um Mac com Xcode (grátis)**: rode `npm run ios`, conecte o iPhone e aperte ▶ no Xcode. Com conta gratuita, o app expira a cada 7 dias.

Até lá, a versão web (artifact) funciona no iPhone pelo navegador.

## Sincronização (Firebase)

- Os textos ficam **sempre salvos no aparelho** e funcionam sem internet.
- Com login (Ajustes › Conta), cada capítulo vai para o Firestore em `users/{seu id}/docs`.
- Edições feitas offline em aparelhos diferentes **se juntam** (Yjs), sem uma apagar a outra.
- Antes de enviar, o app confere o que está na nuvem e junta com o que há no aparelho; ele nunca grava por cima sem conferir.
- Capítulos muito grandes são divididos em partes (o Firestore aceita até 1 MB por registro).
- Todos os capítulos são baixados em segundo plano, para ler e escrever sem internet.
- Cada conta tem o seu espaço no aparelho: entrar com outra conta não mistura os textos.
- A configuração do projeto fica em `firebase.config.json`. Ela não é secreta: quem protege os dados são as **regras do Firestore**, que deixam cada conta ler só os próprios documentos.

## Trazer os textos da versão do Claude

1. Na versão do Claude: ⚙ › Ajustes › **Baixar backup completo**.
2. No app novo: ⚙ › Ajustes › **Importar backup**. O backup é juntado ao que já existe; nada é apagado.

## Assinatura do Android

O APK é assinado com uma chave fixa guardada nos segredos do repositório (`ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
**Guarde uma cópia da chave (`pena.keystore`) e da senha fora do GitHub.** Sem ela, não dá para atualizar o app depois de publicado na Play Store.

## Rodar no computador (desenvolvimento)

No Windows, com o [Node.js](https://nodejs.org) instalado, dê dois cliques em `Abrir Pena.bat`: ele prepara tudo e abre o Pena no navegador. Os textos desse modo ficam no navegador, separados dos do app instalado; para ver os mesmos nos dois, entre com a sua conta em Ajustes.

```bash
npm install
npm run dev        # navegador, em http://localhost:5173
npm run pc         # app de PC (precisa do Rust instalado)
npm run android    # abre no Android Studio
npm run ios        # abre no Xcode (só no Mac)
```

## O que o app faz

- Biblioteca de livros e cadernos; capítulos com prévia, status, palavras-chave, notas, lixeira, dividir e juntar
- Editor com estilos de parágrafo, diálogo automático ("- " vira travessão), recuo com Tab, Markdown
- Marcações manuais (Ideia, Provisório, Revisar, Pesquisar), fichas de personagem com marcação no texto
- Sinônimos offline, revisão de português offline, palavras repetidas
- Contadores, histórico, metas opcionais com prazo, versões automáticas
- Exportação em PDF com formatos prontos, texto (.md) e backup
- Modo escuro, foco, máquina de escrever, modo página, 2 ou 3 colunas

## Estrutura

```
src/                 o app (React + TipTap + Yjs)
src/lib/sync.js      sincronização (banco do Claude ou Firebase)
src/lib/firebase.js  login e Firestore
src/lib/platform.js  salvar arquivos e abrir links em cada sistema
src-tauri/           app de PC (Windows e Mac)
android/, ios/       apps de celular (Capacitor)
.github/workflows/   compilação automática dos quatro apps
tests/               testes do fluxo de escrita (Playwright)
```

## Testes

Com o app compilado (`npm run build && npx vite preview --port 4173`), rode os arquivos de `tests/` (Python + Playwright):

- `r1_nuvem.py`: sincronização contra uma nuvem simulada com os limites reais (dois aparelhos, offline, capítulo gigante)
- `r2_escrita.py`: fluxo de escrita, versões, backup, exportação, duas abas
- `r4_contas.py`: troca de conta no mesmo aparelho (usa `npx vite --port 5173`)
- `teste_*.py`: diálogo, estilos, metas, revisão, teclado de celular, capítulo longo, restaurar versão

## Direitos

© 2026 Marcos Cardoso. Todos os direitos reservados. O código está visível, mas não há licença de uso, cópia ou distribuição.

## Licenças de terceiros

Sinônimos: MyThes pt-BR do LibreOffice (BSD). Fontes: Inter, Literata, IBM Plex Mono e Crimson Text (SIL OFL).
Bibliotecas: React, TipTap, Yjs, pdfmake, Firebase, Tauri, Capacitor (MIT/Apache).
