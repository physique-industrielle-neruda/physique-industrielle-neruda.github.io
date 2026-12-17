/* ================= Durées prévues / durées réelles (17/12/2026) =================
   Onglet « Durées » du Tableau de bord (compte professeur, PC, lecture seule) : pour recaler les durées indicatives l'an prochain.
   Aucune donnée nouvelle : séances cochées, réponses « Où t'es-tu arrêté ? », corrigés débloqués, dates des pièces en ligne, devoirs.
   Principe, pour chaque élève :
   - entre deux positions connues (réponses en fin de séance), on connaît le temps de classe passé et les pièces avancées ;
   - on retire ce qui a été fait à la maison (devoir coché « Fait » / « En partie », pièce en ligne terminée hors séance) ;
   - séance où l'élève est absent : ignorée ; séance sans réponse ou sans avancée : son temps passe à la période suivante ;
   - quand une période couvre plusieurs pièces, son temps est réparti entre elles ; la répartition est affinée en croisant
     les périodes de tous les élèves (une pièce toujours présente dans les périodes lentes reçoit plus de temps).
   Le temps réel comprend donc la mise en route, l'attente et la vérification : c'est du temps de classe, pas du temps de calcul pur. */
import { etat, toMs, absentA, devoirId, tpDansJauge } from "./rythme.js?v=20261217a";
const APRES = 15 * 60e3, AVANT = 10 * 60e3;
const papier = x => !!x.corrige;

export function periodes(ch, src){
  const r = src.r || {}, id = devoirId(ch.verrou.id), dev = (src.mp || {})[id] || {}, L0 = dev.liste || {}, tpJ = tpDansJauge(ch);
  const reel = etat(ch, src);
  /* Réponse rattachée à sa séance, même donnée plus tard ; devoirs « Fait » retirés ici (comptés à part, « maison ») */
  const liste = {}; Object.keys(L0).forEach(t => { liste[t] = { ...L0[t], at: +t }; });
  const s2 = { ...src, r: { ...r, maison: {} }, mp: { ...(src.mp || {}), [id]: { ...dev, liste } } };
  const S = reel.seances.filter(s => s.h > 0 && !absentA(r, s.t));
  const enClasse = t => S.some(s => t >= (s.deb || s.t - s.h * 3600e3) - AVANT && t <= s.t + APRES);
  const devoirs = new Map((reel.maison || []).map(m => [m.t, m]));
  const utiles = reel.items.filter(x => (!x.tp || tpJ) && x.duree > 0);
  const rang = new Map(reel.items.map((x, i) => [x.num, i]));
  const p = new Map(utiles.map(x => [x.num, 0])), out = []; let h = 0, dom = new Map(), maison = 0, fini = false;
  S.forEach((s, k) => {
    if (fini) return;
    h += s.h;
    const connu = (L0[s.t] && (L0[s.t].arret || L0[s.t].tpArret)) || (r.arretProf && r.arretProf[s.t]);
    if (connu) {
      const E = etat(ch, { ...s2, now: s.t + 1000 }), d = [], ar = (r.arretProf && r.arretProf[s.t]) || (L0[s.t] && (L0[s.t].arret || L0[s.t].tpArret)) || {};
      const posA = ar.num && rang.has(ar.num) ? rang.get(ar.num) : -1;
      utiles.forEach(x => {
        const y = E.items.find(z => z.num === x.num), av = p.get(x.num);
        let v = Math.max(av, y.t && y.t <= s.t + APRES ? 1 : y.decl || 0);
        /* Pièce papier finie pendant cette séance mais vérifiée à la suivante (TP d'un dossier à ordre libre) : l'élève est déjà
           plus loin, et la pièce était commencée ou son corrigé a été débloqué dès le début de la séance suivante */
        if (v < 1 && papier(x) && y.t && posA > rang.get(x.num) && (av > 0 || (S[k + 1] && y.t <= (S[k + 1].deb || S[k + 1].t - S[k + 1].h * 3600e3) + 40 * 60e3))) v = 1;
        if (v - av < 1e-6) return;
        let m = 0;   // part faite à la maison
        if (!papier(x)) m = y.t && !enClasse(y.t) ? v - av : 0;
        else m = Math.min(v - av, dom.get(x.num) || 0);
        maison += m * x.duree; p.set(x.num, v);
        if (v - av - m > 1e-6) d.push({ num: x.num, part: v - av - m });
      });
      dom = new Map();
      /* Dossier terminé pendant cette séance : le temps qui suit la dernière pièce n'est pas du travail du dossier.
         On s'arrête à la date de la dernière pièce en ligne ; si elle est inconnue, la période n'est pas utilisée. */
      const tout = utiles.every(x => x.horsEss || p.get(x.num) >= 1 - 1e-6);
      if (tout && d.length) { const ds = reel.items.filter(x => !papier(x) && x.t && x.t <= s.t && x.t >= (s.deb || s.t - s.h * 3600e3)).map(x => x.t);
        h = ds.length && !papier(utiles[utiles.length - 1]) ? h - (s.t - Math.max(...ds)) / 3600e3 : 0; }
      if (d.length && h > 0.05) out.push({ h, d });
      if (d.length) h = 0;
      if (tout) { fini = true; }
    }
    /* Devoir donné à la fin de cette séance et fait avant la suivante */
    const m = devoirs.get(s.t), c = m && (m.statut === "fait" ? 1 : m.statut === "partiel" ? 0.5 : 0);
    if (c) (m.taches || []).forEach(y => { if (!y.num || y.prep || !p.has(y.num)) return;
      const x = utiles.find(z => z.num === y.num); if (!papier(x)) return;
      let v = 1 - p.get(y.num);
      if (y.qs && y.qs.length && x.parties) { const M = {}; let tot = 0;
        x.parties.forEach(q => { const n = (q.questions || []).length || 1; tot += +q.min || 0; (q.questions && q.questions.length ? q.questions : [q.id + "1"]).forEach(z => M[z] = (+q.min || 0) / n); });
        if (tot) v = Math.min(v, y.qs.reduce((a, z) => a + (M[z] || 0), 0) / tot); }
      dom.set(y.num, Math.max(dom.get(y.num) || 0, 0) + v * c); });
  });
  return { P: out, faits: new Set([...p].filter(y => y[1] > 0).map(y => y[0])), maison, seances: S.length, sansSuite: h };
}
const mediane = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

/* eleves = [{ uid, nom, src }] → { pieces, total } (durées en heures) */
export function analyser(ch, eleves){
  const tpJ = tpDansJauge(ch), items = ch.rythme.items.filter(x => (!x.tp || tpJ) && x.duree > 0), D = new Map(items.map(x => [x.num, +x.duree]));
  const E = eleves.map(e => ({ ...e, ...periodes(ch, e.src) })).filter(e => e.P.length);
  const toutes = E.flatMap(e => e.P), H = toutes.reduce((a, x) => a + x.h, 0);
  const prevu = toutes.reduce((a, x) => a + x.d.reduce((b, y) => b + y.part * D.get(y.num), 0), 0);
  const kMoy = prevu ? H / prevu : 1, K = new Map(items.map(x => [x.num, kMoy]));
  /* Répartition affinée : poids = durée prévue × coefficient de la pièce ; LAMBDA ramène vers le rythme moyen quand il y a peu de données */
  const LAMBDA = 0.5;
  const partager = (x, f) => { const w = x.d.map(y => y.part * D.get(y.num) * K.get(y.num)), s = w.reduce((a, b) => a + b, 0); x.d.forEach((y, i) => f(y, x.h * w[i] / s)); };
  for (let n = 0; n < 60; n++) {
    const T = new Map(), W = new Map();
    toutes.forEach(x => partager(x, (y, t) => { T.set(y.num, (T.get(y.num) || 0) + t); W.set(y.num, (W.get(y.num) || 0) + y.part * D.get(y.num)); }));
    items.forEach(i => { const l = LAMBDA * D.get(i.num); if (W.has(i.num)) K.set(i.num, (T.get(i.num) + l * kMoy) / (W.get(i.num) + l)); });
  }
  const parP = new Map(items.map(x => [x.num, []]));
  E.forEach(e => { const T = {}, W = {}, seul = {};
    e.P.forEach(x => { const tot = x.d.reduce((a, y) => a + y.part * D.get(y.num), 0);
      partager(x, (y, t) => { T[y.num] = (T[y.num] || 0) + t; W[y.num] = (W[y.num] || 0) + y.part; seul[y.num] = (seul[y.num] || 0) + y.part * y.part * D.get(y.num) / tot; }); });
    Object.keys(T).forEach(n => { if (W[n] >= 0.75) parP.get(n).push({ nom: e.nom, h: T[n] / W[n], net: seul[n] / W[n] }); }); });
  const pieces = items.map(x => { const L = parP.get(x.num), h = L.map(y => y.h), med = mediane(h), n = L.length, net = n ? L.reduce((a, y) => a + y.net, 0) / n : 0;
    /* Fiabilité : nombre d'élèves, et part du temps des périodes que la pièce occupe (pièce courte noyée dans une séance = peu fiable) */
    /* Pièces de moins de 30 min : jamais de mesure affichée (essais du 17/12/2026 : erreurs du simple au triple) */
    const commence = E.some(e => e.P.some(y => y.d.some(z => z.num === x.num))) || E.some(e => e.faits.has(x.num));
    const fiab = !n ? "" : x.duree < 0.5 - 1e-6 || net < 0.3 ? "courte" : n >= Math.max(4, eleves.length / 2) && net >= 0.38 ? "bonne" : "faible";
    const r5 = med == null ? null : Math.max(5, Math.round(med * 12) * 5) / 60, ec = med == null ? null : med / x.duree - 1;
    const change = fiab === "bonne" && papier(x) && Math.abs(ec) >= 0.2 && Math.abs(med - x.duree) >= 5 / 60 - 1e-9 && Math.round(r5 * 60) !== Math.round(x.duree * 60);
    return { num: x.num, titre: x.titre, prevu: +x.duree, commence, n, med, min: n ? Math.min(...h) : null, max: n ? Math.max(...h) : null, net, fiab, ecart: ec, propose: change ? r5 : null, detail: L }; });
  const vues = pieces.filter(x => x.med != null);
  return { pieces, n: E.length, coef: prevu ? kMoy : null, heures: H, prevuH: prevu, prevuVues: vues.reduce((a, x) => a + x.prevu, 0), reelVues: vues.reduce((a, x) => a + x.med, 0),
    maison: E.map(e => ({ nom: e.nom, h: e.maison })), eleves: E.map(e => { const pr = e.P.reduce((a, x) => a + x.d.reduce((b, y) => b + y.part * D.get(y.num), 0), 0), t = e.P.reduce((a, x) => a + x.h, 0); return { nom: e.nom, h: t, prevu: pr, maison: e.maison, coef: pr ? t / pr : null }; }) };
}
