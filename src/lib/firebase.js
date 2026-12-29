// Nuvem própria (apps de PC e celular): Firebase Auth (e-mail e senha) + Firestore.
// Cada documento Yjs fica em users/{uid}/docs/{nome} como bytes. As regras do Firestore
// garantem que cada pessoa só lê e grava os próprios documentos.
import config from '../../firebase.config.json'
import { initializeApp } from 'firebase/app'
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut as fbSignOut,
} from 'firebase/auth'
import { getFirestore, doc, getDocFromServer, setDoc, onSnapshot, runTransaction, Bytes } from 'firebase/firestore'

export const configured = !!(config && config.apiKey && config.projectId)
let app, auth, db
if (configured) {
  app = initializeApp(config)
  // initializeAuth (em vez de getAuth) funciona dentro dos apps de celular sem travar
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  auth.languageCode = 'pt'
  db = getFirestore(app)
}

const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
const fromB64 = (b) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u }

// Firestore guarda bytes (campo b); o sincronizador trabalha com base64 (campo u)
const unpackDoc = (d) => { if (!d) return undefined; const { b, ...rest } = d; return b ? { ...rest, u: toB64(b.toUint8Array()) } : rest }
const packDoc = ({ u, ...rest }) => (u ? { ...rest, b: Bytes.fromUint8Array(fromB64(u)) } : rest)
const wrap = (snap) => ({ exists: snap.exists(), data: () => unpackDoc(snap.data()), metadata: { fromCache: snap.metadata?.fromCache } })

export function collectionFor(uid) {
  return {
    doc(name) {
      const ref = doc(db, 'users', uid, 'docs', name)
      return {
        get: async () => wrap(await getDocFromServer(ref)),
        set: (data) => setDoc(ref, packDoc(data)),
        // grava só se ninguém gravou desde a leitura (senão o sincronizador lê, junta e tenta de novo)
        swap: (prev, data) => runTransaction(db, async (tx) => {
          const cur = await tx.get(ref)
          if ((cur.exists() ? cur.data().id ?? null : null) !== (prev?.id ?? null)) return false
          tx.set(ref, packDoc(data))
          return true
        }),
        onSnapshot: (cb, err) => onSnapshot(ref, (s) => { if (!s.metadata.hasPendingWrites) cb(wrap(s)) }, err),
      }
    },
  }
}

export function onUser(cb) { return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null)) }

const MSG = {
  'auth/invalid-email': 'E-mail inválido.',
  'auth/missing-password': 'Digite a senha.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Use "Entrar".',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'Não existe conta com esse e-mail.',
  'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
  'auth/network-request-failed': 'Sem internet. Conecte-se para entrar.',
}
const friendly = (e) => new Error(MSG[e?.code] || e?.message || 'Não deu certo.')

export async function signIn(email, password) { try { await signInWithEmailAndPassword(auth, email.trim(), password) } catch (e) { throw friendly(e) } }
export async function signUp(email, password) { try { await createUserWithEmailAndPassword(auth, email.trim(), password) } catch (e) { throw friendly(e) } }
export async function resetPassword(email) { try { await sendPasswordResetEmail(auth, email.trim()) } catch (e) { throw friendly(e) } }
export async function signOut() { await fbSignOut(auth) }
