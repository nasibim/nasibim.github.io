// Тонкая обёртка над Firebase. Всё общение с базой и входом идёт через этот файл.
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, sendPasswordResetEmail, sendEmailVerification
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore, doc, collection, getDoc, setDoc, updateDoc, addDoc, deleteDoc,
  onSnapshot, query, where, serverTimestamp, writeBatch, getDocs
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

let app, auth, db, cfg;

export function init(config) {
  cfg = config;
  app = initializeApp(config);
  auth = getAuth(app);
  // Офлайн-режим: данные хранятся на телефоне, записи без интернета отправятся, когда связь вернётся
  try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
  catch (e) { db = getFirestore(app); }
}

// ---------- Вход ----------
export const onAuth = (cb) => onAuthStateChanged(auth, cb);
export const signUp = (email, pass) => createUserWithEmailAndPassword(auth, email, pass).then(r => r.user);
export const signIn = (email, pass) => signInWithEmailAndPassword(auth, email, pass).then(r => r.user);
export const logOut = () => signOut(auth);
export const resetPassword = (email, lang) => { auth.languageCode = lang; return sendPasswordResetEmail(auth, email); };
export const verifyEmail = (user, lang) => { auth.languageCode = lang; return sendEmailVerification(user); };

// Админ создаёт аккаунт для члена команды. Делается через отдельный экземпляр
// Firebase, чтобы сам админ не вышел из своего аккаунта. Пароль случайный —
// человеку сразу уходит письмо «Сбросить пароль», и он задаёт свой.
export async function createAccountFor(email, lang) {
  const tmp = initializeApp(cfg, 'create-' + Date.now());
  try {
    const a = getAuth(tmp);
    const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%&*?'];
    const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
    let pass = sets.map(x => x[rnd(x.length)]).join('');
    const all = sets.join('');
    while (pass.length < 24) pass += all[rnd(all.length)];
    const r = await createUserWithEmailAndPassword(a, email, pass);
    a.languageCode = lang;
    await sendPasswordResetEmail(a, email);
    await signOut(a);
    return r.user.uid;
  } finally {
    await deleteApp(tmp);
  }
}

// ---------- База ----------
const ref = (path) => doc(db, ...path.split('/'));
const col = (path) => collection(db, ...path.split('/'));
const withId = (s) => ({ id: s.id, ...s.data() });

export const now = () => serverTimestamp();
export const get = async (path) => { const s = await getDoc(ref(path)); return s.exists() ? withId(s) : null; };
// Без интернета запись сразу применяется локально, но ответ сервера придёт только после
// восстановления связи. Чтобы сайт не «зависал», в офлайне не ждём сервер.
const w = (p) => { if (navigator.onLine) return p; p.catch(e => console.error('offline write failed', e)); return Promise.resolve(); };
export const set = (path, data, merge = false) => w(setDoc(ref(path), data, { merge }));
export const update = (path, data) => w(updateDoc(ref(path), data));
export const add = (path, data) => { const r = doc(col(path)); return w(setDoc(r, data)).then(() => r.id); };
export const remove = (path) => w(deleteDoc(ref(path)));
export const newId = (path) => doc(col(path)).id;

// Несколько записей одной операцией: [{op:'set'|'update'|'delete', path, data}]
export async function batch(ops) {
  const b = writeBatch(db);
  for (const o of ops) {
    if (o.op === 'set') b.set(ref(o.path), o.data);
    else if (o.op === 'update') b.update(ref(o.path), o.data);
    else if (o.op === 'delete') b.delete(ref(o.path));
  }
  await w(b.commit());
}

// Подписки: возвращают функцию отписки
export const listCol = async (path) => (await getDocs(col(path))).docs.map(withId);
export const watchDoc = (path, cb, onErr) =>
  onSnapshot(ref(path), s => cb(s.exists() ? withId(s) : null), e => onErr && onErr(e));
export const watchCol = (path, cb, onErr, whereField, whereVal) => {
  const q = whereField ? query(col(path), where(whereField, '==', whereVal)) : col(path);
  return onSnapshot(q, s => cb(s.docs.map(withId)), e => onErr && onErr(e));
};
