/* ================= TP tournants (15/12/2026, d'abord « Onduleur, gradateur et alternateur », 2ET) =================
   Catalogue : rythme.tournants = ["TP 1", "TP 2", "TP 3", "TP 4"]. Chaque TP compte pour deux pièces dans la jauge et la note :
   « TP n – préparation » (1 h) et « TP n » (manipulation et compte rendu, 3 h).
   - L'élève choisit une fois son demi-groupe et le TP qu'il fait en premier ; le site en déduit toute sa rotation
     (premier, suivant…, en boucle). Le professeur peut corriger dans son appli (r.tournant = { groupe, premier }, prioritaire).
   - Le professeur coche « TP fait » par demi-groupe après les 3 h : séance { t, h: 4, tp: true, g: "1" | "2" } (3 h de TP + l'heure
     hebdomadaire). Le TP fait par l'élève = rang de la séance dans son demi-groupe : tous les postes tournent en même temps.
   - L'heure hebdomadaire (parfois avec un collègue) : finir le compte rendu, puis préparer le TP suivant. Rien à cocher pour le
     collègue : le travail est écrit sur le compte de l'élève, qui met à jour où il en est. Ce qui reste = devoir à la maison.
     Compte rendu et préparation finis : point de cours, exemples, exercice d'un TP déjà fait.
   - Pas de faux retard : le dernier TP coché n'est attendu qu'à la séance suivante. Pas de frein.
   Firestore : pointsdecours/<uid>__tournant:<dossier> { type: "tournant", groupe, premier, etats: { <pièce>: { fini, q, min, at } } }
               pointsdecours/<uid>__devoir:<dossier>   (même format que devoirs.js, une entrée par séance de TP). */
const ms = x => x == null ? null : typeof x === "number" ? x : x.toMillis ? x.toMillis() : null;
export const tournantId = chapId => "tournant:" + chapId;
export const PREP = " – préparation";
export const estPrep = n => String(n || "").endsWith(PREP);
export const baseTP = n => String(n || "").replace(PREP, "");
export const pourGroupe = (s, g) => !s.g || s.g === g;   // sans demi-groupe choisi : aucune séance de demi-groupe ne compte

/* Rotation de l'élève : ordre des TP, TP faits (séances de TP cochées pour son demi-groupe), TP suivant */
export function tournant(ch, mp, r){
  const R = ch && ch.rythme; if (!R || !R.tournants) return null;
  const chapId = ch.verrou ? ch.verrou.id : ch.titre, d = (mp || {})[tournantId(chapId)] || {}, p = (r && r.tournant) || {};
  const L = R.tournants, groupe = p.groupe || d.groupe || null, premier = L.includes(p.premier) ? p.premier : L.includes(d.premier) ? d.premier : null;
  const i = premier ? L.indexOf(premier) : 0, ordre = L.slice(i).concat(L.slice(0, i));
  const seances = ((r && r.seances) || []).filter(s => s.tp && pourGroupe(s, groupe)).map(s => ms(s.t)).filter(Boolean).sort((a, b) => a - b);
  const n = premier && groupe ? Math.min(seances.length, ordre.length) : 0;
  return { groupe, premier, choisi: !!(groupe && premier), ordre, seances, n, faits: ordre.slice(0, n), dernier: n ? ordre[n - 1] : null,
    suivant: ordre[n] || null, etats: d.etats || {} };
}
/* Pièces du dossier dans l'ordre de la rotation : chaque pièce suit le dernier TP rencontré ; animation et parcours à la fin */
export function ordonnerItems(items, T){
  const blocs = new Map(T.ordre.map(x => [x, []])), fin = []; let cur = null;
  items.forEach(x => { if (x.tp) cur = baseTP(x.num); if (x.anim || x.parcours || !blocs.has(cur)) fin.push(x); else blocs.get(cur).push(x); });
  return T.ordre.flatMap(k => blocs.get(k)).concat(fin);
}
/* Part déclarée (0 à 1) de chaque préparation et compte rendu à l'instant t. Garde-fou : expire après deux séances sans vérification. */
export function declareTournant(items, T, t, presents){
  const out = new Map();
  items.forEach(x => { if (!x.tp || (x.t && x.t <= t)) return;
    const k = T.faits.indexOf(baseTP(x.num)); if (!estPrep(x.num) && k < 0) return;
    /* TP déjà fait en classe : sa préparation était forcément finie (visa avant la manipulation) */
    const e = estPrep(x.num) && k >= 0 ? { fini: true, at: T.seances[k] } : T.etats[x.num]; if (!e || !(e.at <= t)) return;
    if (presents.filter(p => p > e.at + 60e3 && p <= t).length >= 2) return;
    const tot = x.duree * 60, v = e.fini ? 1 : Math.max(0, Math.min(1, (tot - (+e.min || tot)) / tot));
    if (v > 0) out.set(x, v); });
  return out;
}
/* Travail de la semaine : 1) finir les comptes rendus ; 2) préparer le TP suivant ; sinon 3) point de cours, exemples, exercice */
export function travail(e, absent){
  const T = e.tournant, it = n => e.items.find(x => x.num === n), out = [];
  const abs = k => !!(absent && absent(T.seances[k]));
  T.faits.forEach((n, k) => { const x = it(n), s = T.etats[n] || {}; if (!x || x.fait || s.fini || abs(k)) return;
    out.push({ num: n, titre: x.titre, min: +s.min || 30, complet: true, tp: true, quoi: (s.q ? "reprends à la question " + s.q + " et " : "") + "finis ton compte rendu" }); });
  if (T.suivant) { const n = T.suivant + PREP, x = it(n), s = T.etats[n] || {};
    if (x && !x.fait && !s.fini) out.push({ num: n, titre: x.titre, min: +s.min || 60, complet: true, tp: true, quoi: (s.min && s.min < 60 ? "finis" : "fais") + " la préparation avant la prochaine séance de TP" }); }
  if (out.length) return { type: "travail", taches: out, min: out.reduce((a, y) => a + y.min, 0) };
  let tot = 0, cur = null;
  for (const x of e.items) {
    if (x.tp) { cur = baseTP(x.num); continue; }
    if (x.fait || x.parcours || x.anim || !T.faits.includes(cur) || abs(T.faits.indexOf(cur))) continue;
    if (x.pdc && !(it(cur) || {}).fait) continue;   // s'ouvre avec le corrigé du compte rendu
    const m = Math.max(5, Math.round(x.duree * 12) * 5);
    if (tot && tot + m > 30) break;
    out.push({ num: x.num, titre: x.titre, min: m, complet: true, quoi: x.pdc ? "construis-le en ligne (bouton « Vérifier »)" : x.exemple ? "lis la partie du cours, fais l'exemple, puis écris ton résultat en ligne pour ouvrir sa correction" : "fais l'exercice en entier" });
    tot += m; if (tot >= 20) break;
  }
  if (out.length) return { type: "travail", taches: out, min: tot };
  const an = e.items.find(x => x.anim && !x.fait);
  if (an && !T.suivant) return { type: "travail", min: 25, taches: [{ num: an.num, titre: an.titre, min: 25, complet: false, quoi: "avance l'animation pendant 25 min (elle reprend là où tu t'es arrêté)" }] };
  return { type: "attente", min: 20, taches: [{ quoi: "Tu es à jour : révise avec les cartes de révision du dossier (rubrique « Réviser »).", min: 20, complet: false }] };
}

/* Étape « Ce que tu fais maintenant » : la même que le travail de la semaine */
export function etapeGuide(e, L, absent){
  const y = travail(e, absent).taches[0], i = y && y.num ? L.findIndex(x => x.num === y.num) : -1;
  return i >= 0 ? i : L.findIndex(x => !x.fait && !(x.decl >= 1));
}

/* ================= Site (index.html), branché par devoirs.js ================= */
export function creerTournants(ctx){
  const { db, doc, setDoc, serverTimestamp, esc, toast } = ctx;
  let ouvert = false; const reporte = new Set();
  const gerer = ch => !!(ch && ch.rythme && ch.rythme.tournants);
  const rDe = ch => (ctx.S().rythme || {})[ctx.chapIdDe(ch)] || null;
  const etat = ch => ctx.etatEleve(ch);
  const titreTP = (ch, n) => { const x = ch.rythme.items.find(y => y.num === n); return x ? x.titre : n; };
  const jour = t => new Date(t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const texte = t => (t.num ? (t.titre || t.num) + " : " : "") + t.quoi;
  const absent = ch => t => !!((rDe(ch) || {}).absences || {})[t];
  const actifs = () => { const S = ctx.S(); if (!ctx.eleveRev() || !S.mpCharge || S.demo || !ctx.CAT()) return [];
    return ctx.CAT().classes.filter(c => !S.site || c.id === S.site).flatMap(c => c.chapitres.map(ch => ({ c, ch })))
      .filter(({ ch }) => gerer(ch) && ctx.rythmeDe(ch) && ctx.chapOK(ch) && rDe(ch)); };
  const docT = ch => ctx.MP()[tournantId(ctx.chapIdDe(ch))] || {};
  const docD = ch => ctx.MP()["devoir:" + ctx.chapIdDe(ch)] || {};

  async function ecrire(c, ch, id, type, data, total){
    const S = ctx.S(), v = { uid: S.user.uid, pdc: id, type, site: c.id, chap: ctx.chapIdDe(ch), titre: (type === "devoir" ? "Travail à la maison – " : "Rotation des TP – ") + ch.titre, activite: "",
      nom: S.nom, classe: S.groupe || "", etape: total || 0, total: 0, erreurs: 0, termine: false, ...data, date: serverTimestamp() };
    ctx.MP()[id] = { ...v, date: Date.now() };
    await setDoc(doc(db, "pointsdecours", S.user.uid + "__" + id), v);
  }
  /* Enregistre l'état puis le devoir de la dernière séance (recalculé) */
  async function enregistrer(c, ch, data){
    const chapId = ctx.chapIdDe(ch), a = docT(ch);
    const n = { groupe: a.groupe || "", premier: a.premier || "", etats: a.etats || {}, ...data };
    await ecrire(c, ch, tournantId(chapId), "tournant", n);
    const e = etat(ch); if (!e || !e.tournant || !e.tournant.n) return;
    const t = e.tournant.seances[e.tournant.n - 1], liste = docD(ch).liste || {}, dv = travail(e, absent(ch));
    if (e.tournant.seances.length > e.tournant.n) return;
    const ent = { taches: dv.taches, min: dv.min, type: dv.type === "travail" && absent(ch)(t) ? "rattrapage" : dv.type, at: (liste[t] && ms(liste[t].at)) || Date.now(), maj: Date.now() };
    await ecrire(c, ch, "devoir:" + chapId, "devoir", { liste: { ...liste, [t]: ent } }, Object.keys(liste).length + (liste[t] ? 0 : 1));
  }
  const monte = () => { const ov = document.createElement("div"); ov.className = "dv-ov"; document.body.appendChild(ov); document.body.style.overflow = "hidden"; ouvert = true;
    return { ov, fermer: () => { ov.remove(); document.body.style.overflow = ""; ouvert = false; ctx.render(); } }; };
  const puces = (attr, L, val) => `<div class="dv-et">${L.map(([k, l]) => `<button type="button" data-${attr}="${esc(k)}" aria-pressed="${String(val) === String(k)}">${esc(l)}</button>`).join("")}</div>`;

  /* Fenêtre 1 : demi-groupe et premier TP */
  function fenetreChoix(c, ch){
    const { ov, fermer } = monte(), a = docT(ch); let g = a.groupe || "", p = a.premier || "";
    const dessine = () => {
      const L = ch.rythme.tournants, i = L.indexOf(p), ordre = i >= 0 ? L.slice(i).concat(L.slice(0, i)) : [];
      ov.innerHTML = `<div class="dv-box" role="dialog" aria-modal="true" aria-label="Ma rotation de TP"><h2>🔁 Ma rotation de TP</h2>
        <p class="dv-sous">${esc(ch.titre)}. Les groupes tournent sur ${L.length} TP. Indique ton demi-groupe et le TP que tu fais en premier : le site te dira ensuite quel TP préparer.</p>
        <label>Mon demi-groupe</label>${puces("g", [["1", "Demi-groupe 1"], ["2", "Demi-groupe 2"]], g)}
        <label>Mon premier TP (celui donné par le professeur)</label>${puces("p", L.map(x => [x, titreTP(ch, x)]), p)}
        ${ordre.length ? `<div class="dv-prev"><b>Ma rotation</b><p style="margin:6px 0 0">${ordre.map(esc).join(" → ")}</p></div>` : ""}
        <div class="dv-btns"><button type="button" class="dv-plus">Plus tard</button><button type="button" class="dv-ok"${g && p ? "" : " disabled"}>Valider</button></div></div>`;
      ov.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { g = b.dataset.g; dessine(); });
      ov.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { p = b.dataset.p; dessine(); });
      ov.querySelector(".dv-plus").onclick = () => { reporte.add("choix" + ch.titre); fermer(); };
      ov.querySelector(".dv-ok").onclick = async ev => { ev.target.disabled = true;
        try { await enregistrer(c, ch, { groupe: g, premier: p }); toast("C'est noté : ta rotation est dans le dossier."); } catch(_) { toast("Enregistrement impossible, vérifie ta connexion."); }
        fermer(); };
    };
    dessine();
  }
  /* Fenêtre 2 : où en es-tu ? (après un TP, puis après l'heure de préparation) */
  function fenetreEtat(c, ch, t){
    const e0 = etat(ch); if (!e0 || !e0.tournant) return;
    const T = e0.tournant, { ov, fermer } = monte(), et = JSON.parse(JSON.stringify(T.etats || {})), touche = new Set(), vu = n => (e0.items.find(x => x.num === n) || {}).fait;
    const crs = T.faits.filter((n, k) => !vu(n) && !absent(ch)(T.seances[k])), pr = T.suivant && !vu(T.suivant + PREP) ? T.suivant + PREP : null;
    const dessine = () => {
      const bloc = (n, prep) => { const s = et[n] || {}, fini = !!s.fini, pas = prep && !s.fini && !s.min;
        return `<label>${esc(prep ? "Préparation du " + baseTP(n) : "Compte rendu du " + n)} <span class="dv-d">${esc(titreTP(ch, baseTP(n)).replace(/^TP \d+\s*–\s*/, ""))}</span></label>
          ${puces("f", (prep ? [[n + "|pas", "Pas commencée"]] : []).concat([[n + "|non", prep ? "Commencée" : "Pas fini"], [n + "|oui", prep ? "Finie" : "Fini"]]), n + "|" + (fini ? "oui" : pas ? "pas" : "non"))}
          ${fini || pas ? "" : `<label style="font-weight:400">Il te reste environ</label>${puces("m", [15, 30, 45, 60].map(m => [n + "|" + m, m === 60 ? "1 h" : m + " min"]), n + "|" + (s.min || 30))}`}`; };
      const dv = travail({ ...e0, tournant: { ...T, etats: et } }, absent(ch));
      ov.innerHTML = `<div class="dv-box" role="dialog" aria-modal="true" aria-label="Où en es-tu dans tes TP ?"><h2>🧪 Où en es-tu dans tes TP ?</h2>
        <p class="dv-sous">${esc(ch.titre)}${t ? " · TP du " + esc(jour(t)) : ""}. Ta réponse fait avancer ta jauge (en clair, jusqu'à la vérification) et met à jour ton travail. Ton compte rendu est individuel, même en binôme.</p>
        ${crs.map(n => bloc(n, false)).join("")}${pr ? bloc(pr, true) : ""}
        <div class="dv-prev"><b>${dv.type === "travail" ? "Ton travail avant le prochain TP" : "Rien d'obligatoire"}</b><ul>${dv.taches.map(y => `<li>${esc(texte(y))} <span class="dv-d">(≈ ${y.min} min)</span></li>`).join("")}</ul></div>
        <p class="dv-sous">Commence pendant l'heure de préparation de la semaine. Ce qui n'est pas fini se termine à la maison.</p>
        <div class="dv-btns"><button type="button" class="dv-plus">Plus tard</button><button type="button" class="dv-ok">Valider</button></div></div>`;
      ov.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { const [n, v] = b.dataset.f.split("|"); touche.add(n);
        et[n] = v === "oui" ? { fini: true } : v === "pas" ? {} : { min: (et[n] || {}).min || 30 }; dessine(); });
      ov.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { const [n, v] = b.dataset.m.split("|"); touche.add(n); et[n] = { min: +v }; dessine(); });
      ov.querySelector(".dv-plus").onclick = () => { if (t) reporte.add(ch.titre + t); fermer(); toast("D'accord : la question reviendra à ta prochaine connexion."); };
      ov.querySelector(".dv-ok").onclick = async ev => { ev.target.disabled = true; const at = Date.now();
        crs.forEach(n => { if (!et[n] || !et[n].at && !touche.has(n)) { et[n] = { min: 30, ...(et[n] || {}) }; touche.add(n); } });
        touche.forEach(n => { et[n] = { ...et[n], at }; });
        try { await enregistrer(c, ch, { etats: et }); toast("C'est noté : ton travail est dans « Mes TP »."); } catch(_) { toast("Enregistrement impossible, vérifie ta connexion."); }
        fermer(); };
    };
    dessine();
  }
  function verifier(){
    if (ouvert) return true;
    for (const { c, ch } of actifs()) {
      const e = etat(ch); if (!e || !e.tournant) continue; const T = e.tournant;
      if (!T.choisi) { if (reporte.has("choix" + ch.titre)) continue; fenetreChoix(c, ch); return true; }
      const t = T.seances[T.seances.length - 1];
      if (!t || T.seances.length > T.n || Date.now() - t > 8 * 864e5 || (docD(ch).liste || {})[t] || reporte.has(ch.titre + t)) continue;
      fenetreEtat(c, ch, t); return true;
    }
    return false;
  }
  /* Encadré « Mes TP » dans la jauge (lu aussi par le collègue pendant l'heure de préparation) */
  function bloc(c, ch, e){
    if (!ctx.eleveRev() || !e || !e.tournant) return "";
    const T = e.tournant;
    if (!T.choisi) return `<div class="dv-bloc"><b>🔁 Mes TP</b><p class="dv-d">Indique ton demi-groupe et ton premier TP pour connaître ta rotation.</p><button type="button" class="dv-lien" data-tr-choix>➜ Choisir ma rotation</button></div>`;
    const t = T.n ? T.seances[T.n - 1] : null, dv = travail(e, absent(ch)), manque = t && T.seances.length <= T.n && !(docD(ch).liste || {})[t], M = ctx.MAISON;
    const ratés = T.faits.filter((n, k) => absent(ch)(T.seances[k]) && !(e.items.find(x => x.num === n) || {}).fait);
    let h = `<div class="dv-bloc"><div class="dv-h"><b>🔁 Mes TP</b><span class="dv-d">demi-groupe ${esc(T.groupe)}</span></div>
      <p style="margin:6px 0">${T.ordre.map((n, i) => i < T.n ? `${esc(n)} ✓` : i === T.n ? `<b style="color:#C55A11">${esc(n)}</b>` : esc(n)).join(" → ")}</p>
      ${T.suivant ? `<p style="margin:4px 0"><b>Prochain TP : ${esc(titreTP(ch, T.suivant))}</b></p>` : `<p style="margin:4px 0"><b>Tu as fait tous les TP.</b></p>`}
      <p style="margin:8px 0 0"><b>📝 À faire avant le prochain TP</b></p><ul>${dv.taches.map(y => `<li>${esc(texte(y))} <span class="dv-d">(≈ ${y.min} min)</span></li>`).join("")}</ul>
      <p class="dv-d">Pendant l'heure de préparation de la semaine, dans cet ordre. Ce qui n'est pas fini se termine à la maison et sera vérifié au prochain TP.</p>`;
    if (ratés.length) h += `<p class="dv-d">Absent au ${esc(ratés.join(", "))} : vois avec ton professeur quand le rattraper.</p>`;
    h += `<button type="button" class="dv-lien" data-tr-etat>➜ ${manque ? "Dire où j'en suis après le TP" : "J'ai avancé : mettre à jour où j'en suis"}</button>`;
    if (manque && !absent(ch)(t)) h += `<p class="dv-d" style="color:#C0392B">Sans réponse avant le prochain TP, ce travail compte comme non fait.</p>`;
    if (!T.n) h += ` · <button type="button" class="dv-lien" data-tr-choix>modifier ma rotation</button>`;
    const vus = (e.maison || []).filter(x => x.evaluable && x.suiv && M[x.statut]).slice(-4);
    if (vus.length) h += `<p class="dv-d">Derniers devoirs : ${vus.map(x => `<span class="dv-st" style="color:${M[x.statut].couleur};background:${M[x.statut].fond}">${esc(new Date(x.t).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" }))} · ${esc(M[x.statut].lib)}</span>`).join(" ")}</p>`;
    return h + `</div>`;
  }
  function brancher(box, c, ch){
    const a = box.querySelector("[data-tr-choix]"); if (a) a.onclick = () => ctx.S().demo ? toast("Démonstration : rien n'est enregistré.") : fenetreChoix(c, ch);
    const b = box.querySelector("[data-tr-etat]"); if (b) b.onclick = () => { if (ctx.S().demo) return toast("Démonstration : rien n'est enregistré."); const e = etat(ch), T = e && e.tournant; fenetreEtat(c, ch, T && T.n ? T.seances[T.n - 1] : null); };
  }
  /* 15/12/2026 : demande du corrigé envoyée → la préparation ou le compte rendu est déclaré fini */
  const finir = (c, ch, num) => enregistrer(c, ch, { etats: { ...(docT(ch).etats || {}), [num]: { fini: true, at: Date.now() } } });
  return { gerer, verifier, bloc, brancher, finir };
}
