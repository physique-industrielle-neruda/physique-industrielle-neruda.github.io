/* ================= Compte de démonstration : base de données simulée (02/12/2026) =================
   Remplace Firebase (Auth + Firestore) pour la démonstration : tout reste dans la mémoire de l'onglet.
   - creerStore() : la base partagée, créée par index.html (compte julien.m) ;
   - le reste (initializeApp, getAuth, getFirestore, doc, setDoc, onSnapshot…) imite l'API Firebase
     pour l'appli professeur de démonstration (prof-demo.html, chargée dans un cadre d'index.html).
   Rien n'est jamais envoyé à Firebase : aucune donnée d'élève n'est lue ni écrite. */

export const demoTs = ms => ({ toDate: () => new Date(ms), toMillis: () => ms, seconds: Math.floor(ms / 1000) });
const SERVEUR = "__serverTimestamp__";
const estObjet = v => v && typeof v === "object" && !Array.isArray(v) && typeof v.toMillis !== "function" && v !== SERVEUR;
function resoudre(v){
  if (v === SERVEUR) return demoTs(Date.now());
  if (Array.isArray(v)) return v.map(resoudre);
  if (estObjet(v)) { const o = {}; for (const k in v) o[k] = resoudre(v[k]); return o; }
  return v;
}
function fusionner(a, b){
  const o = estObjet(a) ? { ...a } : {};
  for (const k in b) {
    if (k.includes(".")) { const [h, ...r] = k.split("."); o[h] = fusionner(o[h], { [r.join(".")]: b[k] }); continue; }
    o[k] = estObjet(b[k]) && estObjet(o[k]) ? fusionner(o[k], b[k]) : b[k];
  }
  return o;
}

export function creerStore(){
  const docs = new Map(), abos = new Set();
  let attente = null;
  const avertir = cols => { cols.forEach(c => (attente = attente || new Set()).add(c));
    if (avertir.t) return; avertir.t = setTimeout(() => { avertir.t = null; const cs = attente; attente = null;
      abos.forEach(a => { if (cs.has(a.col)) { try { a.cb(); } catch(e) { abos.delete(a); } } }); }, 0); };
  const S = {
    get: chemin => docs.get(chemin),
    set(chemin, v, opts){ const r = resoudre(v); docs.set(chemin, opts && opts.merge ? fusionner(docs.get(chemin), r) : r); avertir([chemin.split("/")[0]]); },
    del(chemin){ if (docs.delete(chemin)) avertir([chemin.split("/")[0]]); },
    liste(col){ const out = []; docs.forEach((v, k) => { const [c, id] = k.split("/"); if (c === col) out.push([id, v]); }); return out; },
    ecouter(col, cb){ const a = { col, cb }; abos.add(a); return () => abos.delete(a); },
    vider(){ docs.clear(); abos.clear(); },
    taille: () => docs.size
  };
  return S;
}

/* ---------- Imitation de l'API Firebase (appli professeur de démonstration) ---------- */
const store = () => { const w = (() => { try { return window.parent && window.parent.DEMO_STORE ? window.parent : window; } catch(_) { return window; } })();
  if (!w.DEMO_STORE) w.DEMO_STORE = creerStore(); return w.DEMO_STORE; };
const PROF_DEMO = { uid: "prof-demo", email: "prof@physique-neruda.firebaseapp.com" };

export const initializeApp = () => ({ demo: true });
export const getAuth = () => ({ currentUser: null, _cb: [] });
export const setPersistence = async () => {};
export const browserLocalPersistence = "local", browserSessionPersistence = "session";
export function onAuthStateChanged(auth, cb){ auth._cb.push(cb); setTimeout(() => { auth.currentUser = PROF_DEMO; cb(PROF_DEMO); }, 0); return () => {}; }
export async function signInWithEmailAndPassword(auth, email){ const u = { uid: "demo-" + email, email }; auth.currentUser = u; (auth._cb || []).forEach(cb => cb(u)); return { user: u }; }
export async function createUserWithEmailAndPassword(auth, email){ return signInWithEmailAndPassword(auth, email); }
export async function signOut(auth){ /* démonstration : on reste connecté (rien à protéger, rien d'enregistré) */
  if (auth && auth._cb && auth.currentUser && auth.currentUser.uid === PROF_DEMO.uid) { setTimeout(() => auth._cb.forEach(cb => cb(PROF_DEMO)), 0); return; }
  if (auth) auth.currentUser = null; }

export const getFirestore = () => ({ demo: true });
export const serverTimestamp = () => SERVEUR;
export const doc = (db, col, id) => id === undefined ? { path: col, id: col.split("/")[1] } : { path: col + "/" + id, id, col };
export const collection = (db, col) => ({ col, filtres: [] });
export const where = (champ, op, val) => ({ champ, op, val });
export const query = (ref, ...f) => ({ col: ref.col, filtres: (ref.filtres || []).concat(f) });
const passe = (v, f) => f.every(x => x.op === "==" ? v[x.champ] === x.val : x.op === "in" ? (x.val || []).includes(v[x.champ]) : x.op === "!=" ? v[x.champ] !== x.val : true);
const docSnap = (id, v) => ({ id, exists: () => v !== undefined, data: () => v, get: k => v ? v[k] : undefined });
function snapDe(q){
  const ds = store().liste(q.col).filter(([, v]) => passe(v, q.filtres)).map(([id, v]) => docSnap(id, v));
  return { docs: ds, size: ds.length, empty: !ds.length, forEach: f => ds.forEach(f) };
}
export async function getDoc(ref){ return docSnap(ref.id, store().get(ref.path)); }
export async function getDocs(q){ return snapDe(q); }
export async function setDoc(ref, v, opts){ store().set(ref.path, v, opts); }
export async function updateDoc(ref, v){ if (store().get(ref.path) === undefined) { const e = new Error("not-found"); e.code = "not-found"; throw e; } store().set(ref.path, v, { merge: true }); }
export async function deleteDoc(ref){ store().del(ref.path); }
export function writeBatch(){ const ops = [];
  return { set: (r, v, o) => ops.push(() => store().set(r.path, v, o)), update: (r, v) => ops.push(() => store().set(r.path, v, { merge: true })),
    delete: r => ops.push(() => store().del(r.path)), commit: async () => ops.forEach(f => f()) }; }
export function onSnapshot(q, cb){
  if (q.path) { const col = q.path.split("/")[0], f = () => cb(docSnap(q.id, store().get(q.path))); setTimeout(f, 0); return store().ecouter(col, f); }
  const f = () => cb(snapDe(q)); setTimeout(f, 0); return store().ecouter(q.col, f);
}
