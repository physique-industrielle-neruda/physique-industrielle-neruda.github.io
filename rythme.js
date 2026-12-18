/* Rythme individuel du dossier, jauge et note d'investissement (25/11/2026, prototype BTS CIRA « Amplification »).
   Partagé par le site (index.html) et l'appli professeur (prof.html).
   - Durée du dossier = somme des durées indicatives (catalogue : chapitre.rythme.items) + marge (1 h).
   - Temps écoulé = séances cochées par le professeur (« J'ai cours », 1 h ou 2 h), enregistrées dans
     deblocages/rythme_<dossier>_<uid> (un document par élève : seances, evalDate, attitude, ajust).
   - Travail fait : corrigé débloqué (activités, TP, exercices), correction de l'exemple ouverte (une partie du cours
     par exemple, « Correction des exemples » → pointsdecours « exemples:<dossier> »), animation terminée,
     point de cours en ligne terminé (25/11/2026 : compte aussi dans le critère « Cours »), parcours avant l'évaluation terminé.
   - TP (04/12/2026, remplace la règle du 25/11 « TP hors jauge ») : les TP comptent dans la jauge COMME UNE ACTIVITÉ.
     Durée du dossier = activités, cours, exercices, animation, parcours ET TP (+ marge) ; une séance « J'ai TP » (tp: true)
     compte dans le temps écoulé ; le TP compte comme fait quand son corrigé est débloqué, et entre-temps ce que l'élève
     déclare en fin de TP (« Fin de TP : où en es-tu ? », devoirs.js) compte en clair : fini = tout, « il me reste x min »
     = durée − x. Même garde-fou que les activités (le déclaré expire après deux séances sans vérification).
     Seulement en CIRA et CIM (activités et TP alternent) ; en ET les TP restent hors jauge comme avant (tpDansJauge).
   - Frein : plus d'1 h d'avance sur le temps écoulé -> la suite (hors TP et cours) attend la prochaine séance.
   - Note /20 (25/11/2026 : critère « attitude » supprimé, la note ne porte que sur le travail) :
     corrigés 10, cours 2, animation 3, régularité 5 (dossier avec points de cours en ligne : corrigés 9, cours 3)
     + ajustement du professeur, arrêtée à la fin du jour de l'évaluation. Les coups de pouce ne comptent jamais.
   - Chemin essentiel (25/11/2026) : le professeur l'ouvre à un élève en retard (r.essentiel = date). Les pièces
     marquées « horsEss » (catalogue) deviennent facultatives : la jauge et la régularité (séances suivantes) ne
     portent plus que sur le chemin essentiel. La note d'investissement continue de compter tout le dossier. */
import { tournant, ordonnerItems, declareTournant, pourGroupe } from "./tournants.js?v=20261217a";   // 15/12/2026 : TP tournants (rythme.tournants)
export const toMs = x => x == null ? null : typeof x === "number" ? x : x.toMillis ? x.toMillis() : x instanceof Date ? x.getTime() : (typeof x === "string" ? Date.parse(x) : null);
export const BAREME = { corriges: 10, cours: 2, anim: 3, regularite: 5 };
/* 25/11/2026 : dossier avec points de cours en ligne → corrigés 7, cours 3 (exemples + points de cours) */
export const BAREME_PDC = { corriges: 9, cours: 3, anim: 3, regularite: 5 };
/* 27/11/2026 : dossier avec travail à la maison (rythme.devoirs) → critère « Maison » /2, pris sur la régularité (5 → 3).
   02/12/2026 : les alternants sont notés comme les autres (maison sur 2, régularité sur 3). Seul un élève coché « hors note »
   dans l'appli (cas particulier, réglage du professeur) a son travail à la maison hors note, régularité sur 5. */
export const baremeDe = (ch, sansMaison) => { const b = ch && ch.rythme && ch.rythme.items.some(x => x.pdc) ? BAREME_PDC : BAREME;
  return ch && ch.rythme && ch.rythme.devoirs && !sansMaison ? { ...b, regularite: b.regularite - 2, maison: 2 } : b; };
export const CLASSES_APPRENTIS = [];   // 02/12/2026 : plus d'exception par classe
export function estApprenti(ch, classe, login, r){
  if (r && r.apprenti != null) return !!r.apprenti;   // réglage du professeur, élève par élève
  const R = (ch && ch.rythme) || {};
  return CLASSES_APPRENTIS.includes(classe);   // 02/12/2026 : plus d'exception pour les alternants ni pour les élèves des deux classes
}
export const devoirId = chapId => "devoir:" + chapId;
/* Absences (27/11/2026) : r.absences = { <séance t>: true }, posé par le professeur après « J'ai cours »
   (l'appli propose « absent ? » pour chaque élève sans aucune trace de travail sur le site pendant la séance).
   Effets : la séance ne compte pas dans sa régularité ; sa jauge continue (la date d'évaluation ne bouge pas) ;
   le devoir de cette séance devient un rattrapage non compté, et le devoir précédent se vérifie à sa séance suivante où il est présent. */
export const TOL = 0.25;   // 03/12/2026 : jusqu'à 15 min de retard = « Dans les temps » (jauge et régularité)
export const absentA = (r, t) => !!(r && r.absences && r.absences[t]);
/* 18/12/2026 : absence NON JUSTIFIÉE (r.absences[t] === "nj", choix par défaut dans la fenêtre « Absents » ; true = justifiée).
   - Comme toute absence : la séance compte dans le temps écoulé (jauge), pas dans la régularité ; l'évaluation ne bouge pas.
   - Différence : le devoir de cette séance reste un vrai devoir (vérifié, compté dans « Maison »), et il comprend le rattrapage
     du cours manqué (durée réelle de la séance) EN PLUS du devoir habituel de 20 à 30 min, au-delà du plafond.
   - Rattrapage de 60 min au plus par devoir : le reste passe au devoir suivant (champ rattr = { <séance manquée>: minutes } du devoir).
   - Sans réponse à « Où t'es-tu arrêté ? » avant le cours suivant : « pas fait (sans réponse) », comme un présent.
   - Absence justifiée : inchangé (rattrapage de 20 à 30 min, non compté). TP tournants : inchangé. */
export const absentNJ = (r, t) => !!(r && r.absences && r.absences[t] === "nj");
export const RATTR_MAX = 60;
export function rattrapageDu(r, liste, t){
  const L = ((r && r.seances) || []).map(s => ({ t: toMs(s.t), h: +s.h || 0, tp: !!s.tp })).filter(s => s.t && !s.tp && s.t <= t + 60e3 && absentNJ(r, s.t)).sort((a, b) => a.t - b.t);
  if (!L.length) return { min: 0, rattr: {}, total: 0 };
  const donne = {};
  Object.keys(liste || {}).map(Number).forEach(x => { if (!(x > 0) || Math.abs(x - t) <= 60e3) return;
    Object.entries((liste[x] && liste[x].rattr) || {}).forEach(([k, m]) => { donne[k] = (donne[k] || 0) + (+m || 0); }); });
  let reste = RATTR_MAX, total = 0; const rattr = {};
  L.forEach(s => { const du = Math.max(5, Math.round(s.h * 60 / 5) * 5), d = Math.max(0, du - (donne[s.t] || 0)), m = Math.min(d, reste);
    total += d; if (m > 0) { rattr[s.t] = m; reste -= m; } });
  return { min: RATTR_MAX - reste, rattr, total };   // total : tout ce qui reste à rattraper (au-delà de ce devoir : devoir suivant)
}
export const rattrMin = d => Object.values((d && d.rattr) || {}).reduce((a, m) => a + (+m || 0), 0);
export const FENETRE_AVANT = 10 * 60e3;   // marge avant le début de la séance
/* Présent pendant la séance (t = fin, h heures) si au moins une trace de travail tombe dans la séance */
export function traceDansSeance(t, h, traces){
  const debut = t - (+h || 1) * 3600e3 - FENETRE_AVANT;
  return traces.some(x => x && x >= debut && x <= t + 5 * 60e3);
}
const finJourMs = t => { const d = new Date(t); d.setHours(23, 59, 59, 999); return d.getTime(); };
/* Travail à la maison (27/11/2026) : statut de chaque devoir donné en fin de séance.
   Le devoir de la séance t se vérifie à la séance de cours suivante (jusqu'à la fin de ce jour-là).
   Automatique quand chaque tâche correspond à une pièce entière suivie par le site (corrigé débloqué, point de cours terminé,
   correction d'exemple ouverte) ; sinon « à vérifier » jusqu'à ce que le professeur choisisse fait / en partie / pas fait.
   Devoirs « avance » (facultatif) et « attente » (rien de nouveau) : jamais comptés. */
/* 10/12/2026 : le professeur vérifie lui-même tout devoir qui porte sur une pièce papier (activité, TP, exercice), même
   « termine l'activité » : sinon une activité finie en classe avant son passage comptait « fait ». Dans l'appli, « Fait »
   débloque alors le corrigé de la pièce terminée. Les devoirs en ligne (point de cours, correction d'exemple…) restent
   automatiques, mais seulement s'ils sont faits AVANT le début de la séance de vérification.
   Ne s'applique qu'aux devoirs vérifiés à partir de la mise en place (les anciens gardent leur statut). */
export const VERIF_PROF_DEPUIS = Date.parse("2026-12-10T15:30:00+01:00");
export const tachePapier = (items, y) => { const it = y && y.num ? items.find(z => z.num === y.num) : null; return !!(it && it.corrige); };
/* 18/12/2026 : tâche faite en ligne (point de cours, exemple, animation) : toujours vérifiée par le site, jamais à la main,
   même « avance l'animation pendant 25 min » (complet: false). */
export const tacheEnLigne = (items, y) => { const it = y && y.num ? items.find(z => z.num === y.num) : null; return !!(it && !it.corrige && (it.pdc || it.exemple || it.anim)); };
/* Tâche en ligne faite à temps : pièce terminée avant la limite ; animation « avance » : au moins une réponse donnée entre le devoir et la limite */
function enLigneFaite(items, y, t, lim){
  const it = items.find(z => z.num === y.num); if (!it) return false;
  if (it.t && it.t <= lim) return true;
  if (it.anim && y.complet === false) return Object.values(it.reps || {}).some(a => a && a.at && a.at > t && a.at <= lim)
    || (!Object.values(it.reps || {}).some(a => a && a.at) && it.date && it.date > t && it.date <= lim);   // réponses d'avant le 18/12 : date de la dernière
  return false;
}
export function devoirAVerifier(items, x){
  if ((x.taches || []).some(y => !y.prep && !tacheEnLigne(items, y) && (!y.num || !y.complet))) return true;   // 14/12/2026 : complément de révision (prep) jamais vérifié
  return (!x.suiv || x.suiv >= VERIF_PROF_DEPUIS) && (x.taches || []).filter(y => !y.prep).some(y => tachePapier(items, y));
}
export function statutsMaison(items, devDoc, r, seancesCours, now){
  const hDe = new Map(seancesCours.map(s => [s.t, +s.h || 1]));
  const debDe = new Map(seancesCours.filter(s => s.deb && s.deb < s.t).map(s => [s.t, s.deb]));   // 17/12/2026 : 2 × 1 h dans la journée, début du premier cours
  const liste = (devDoc && devDoc.liste) || {}, prof = (r && r.maison) || {}, perso = (r && r.devoirProf) || {};
  const ts = seancesCours.filter(s => !absentA(r, s.t)).map(s => s.t);   // vérification à la séance suivante où l'élève est présent
  /* 27/11/2026 : séance de cours où l'élève était présent sans répondre à « Où t'es-tu arrêté ? » → devoir « pas fait (sans réponse) »
     dès que le professeur coche la séance de cours suivante (une réponse donnée après compte de même) ; modifiable par le professeur. */
  const tous = seancesCours.map(s => s.t).sort((a, b) => a - b);
  const limiteRep = t => tous.find(x => x > t + 60e3) || null;
  const cles = new Set(Object.keys(liste).map(Number).filter(t => t > 0));
  tous.forEach(t => { if ((!absentA(r, t) || absentNJ(r, t)) && !perso[t]) cles.add(t); });   // 18/12/2026 : absent non justifié = attendu comme un présent
  return [...cles].sort((a, b) => a - b).map(t => {
    const sansRep = !liste[t] && !perso[t], lr = limiteRep(t);
    const tard = !sansRep && !perso[t] && lr && (toMs(liste[t].at) || 0) > lr;
    const d = sansRep ? { type: "travail", taches: [], min: 0, sansReponse: true } : { ...liste[t] }, p = perso[t];
    if (p) { d.taches = [{ quoi: p.quoi, min: +p.min || 20, prof: true }]; d.min = +p.min || 20; d.type = "travail"; }
    const nj = absentNJ(r, t);   // 18/12/2026 : absence non justifiée → vrai devoir, vérifié et compté
    if (nj && d.type === "rattrapage") d.type = "travail";
    const abs = !nj && (absentA(r, t) || d.type === "rattrapage");
    if (abs && d.type === "travail") d.type = "rattrapage";
    const suiv = ts.find(x => x > t + 60e3), evaluable = d.type === "travail";
    let statut = "attente";
    if (!evaluable) statut = abs ? "rattrapage" : "libre";
    else if (prof[t]) {
      statut = prof[t];
      /* 18/12/2026 : devoir mixte (papier + en ligne) : ton choix porte sur le papier ; si la partie en ligne n'est pas faite à temps, « Fait » devient « En partie » */
      if (statut === "fait" && suiv && suiv >= VERIF_PROF_DEPUIS) {
        const lim = debDe.get(suiv) || suiv - hDe.get(suiv) * 3600e3, enl = (d.taches || []).filter(x => !x.prep && tacheEnLigne(items, x));
        if (enl.length && !enl.every(x => enLigneFaite(items, x, t, lim))) statut = "partiel";
      }
    }
    else if (sansRep || tard) statut = lr ? "sansrep" : "attente";
    else if (suiv) {
      const fin = finJourMs(suiv), tch = (d.taches || []).filter(x => !x.prep);   // 08/12/2026 : préparation de TP annoncée, jamais vérifiée
      const nouv = suiv >= VERIF_PROF_DEPUIS, lim = nouv ? (debDe.get(suiv) || suiv - hDe.get(suiv) * 3600e3) : fin;   // 10/12/2026 : en ligne, avant le début du cours
      if (tch.some(x => (!x.num || !x.complet) && !(nouv && tacheEnLigne(items, x))) || (nouv && tch.some(x => tachePapier(items, x)))) statut = "verifier";
      else { const ok = tch.filter(x => nouv ? enLigneFaite(items, x, t, lim) : (() => { const it = items.find(y => y.num === x.num); return it && it.t && it.t <= lim; })()).length;
        statut = ok === tch.length ? "fait" : ok ? "partiel" : "non"; }
    }
    return { t, suiv: suiv || ((sansRep || tard) ? lr : null), ...d, statut, evaluable };
  });
}
export const MAISON = { fait: { lib: "Fait", pts: 1, couleur: "#3F7A3A", fond: "#E6F1E3" }, partiel: { lib: "En partie", pts: 0.5, couleur: "#C55A11", fond: "#FBE5D6" },
  non: { lib: "Pas fait", pts: 0, couleur: "#C0392B", fond: "#FBE5E1" }, sansrep: { lib: "Pas fait (sans réponse)", pts: 0, couleur: "#C0392B", fond: "#FBE5E1" }, verifier: { lib: "À vérifier", couleur: "#2E75B6", fond: "#DEEAF6" },
  attente: { lib: "Pour la prochaine séance", couleur: "#5A6577", fond: "#EEF1F5" }, rattrapage: { lib: "Rattrapage (absence justifiée)", couleur: "#5A6577", fond: "#EEF1F5" }, libre: { lib: "Non compté", couleur: "#5A6577", fond: "#EEF1F5" } };
export const exemplesId = chapId => "exemples:" + chapId;
export const rythmeDocId = (chapId, uid) => "rythme_" + chapId + "_" + uid;
export const rythmeDoc = chapId => "rythme:" + chapId;
export function heures(h){
  const m = Math.round(Math.max(0, h) * 60), hh = Math.floor(m / 60), mm = m % 60;
  return hh ? hh + " h" + (mm ? " " + String(mm).padStart(2, "0") : "") : mm + " min";
}
export function finJour(iso){ if (!iso) return Infinity; const d = new Date(iso + "T23:59:59"); return isNaN(d) ? Infinity : d.getTime(); }

/* src = { corrAt: {corrigeId: ms}, mp: {pdc: doc pointsdecours}, r: doc rythme (seances, evalDate, ajust, essentiel, maison, devoirProf, apprenti), now, apprenti } */
/* 27/11/2026 : travail DÉCLARÉ en fin de cours (« Où t'es-tu arrêté ? », devoirs.js) — compté dans la jauge ET dans la régularité,
   jamais dans les autres critères de la note (corrigés, cours, animation : vérifié seulement).
   Seules les pièces « papier » (activités, exercices hors TP) peuvent être déclarées : le reste est suivi par le site.
   Pièces avant celle déclarée = faites (attendent la vérification) ; activité en cours = questions avant la question déclarée ;
   exercice « commencé » = moitié ; « fini » ou « j'attends la vérification » = entier. Remplacé par le vérifié dès le corrigé débloqué.
   Garde-fou : le déclaré d'une pièce expire s'il n'est toujours pas vérifié après deux séances de cours où l'élève est présent
   (comptées après la première déclaration de cette pièce). */
function declarations(devDoc){
  const liste = (devDoc && devDoc.liste) || {};
  return Object.keys(liste).map(Number).filter(t => t > 0 && liste[t] && liste[t].arret)
    .map(t => ({ t, at: toMs(liste[t].at) || t, arret: liste[t].arret })).sort((a, b) => a.at - b.at);
}
/* 03/12/2026 : devoir sur une partie d'activité (« fais les questions A1 à A5 ») coché « Fait » par le professeur :
   la position de l'élève avance d'elle-même à la question suivante (A6), comme s'il l'avait déclarée juste après.
   Une réponse plus récente de l'élève à « Où t'es-tu arrêté ? » reste prioritaire. */
function declarationsProf(items, devDoc, r){
  const liste = (devDoc && devDoc.liste) || {}, prof = (r && r.maison) || {}, out = [];
  Object.keys(liste).map(Number).forEach(t => { const d = liste[t];
    if (!(t > 0) || !d || prof[t] !== "fait") return;
    (d.taches || []).forEach(y => {
      if (!y.num || y.complet !== false || !y.qs || !y.qs.length) return;
      const it = items.find(x => x.num === y.num); if (!it || !it.parties) return;
      const qs = []; it.parties.forEach(p => (p.questions && p.questions.length ? p.questions : [p.id + "1"]).forEach(q => qs.push(q)));
      const i = qs.indexOf(y.qs[y.qs.length - 1]); if (i < 0) return;
      out.push({ t, at: (toMs(d.at) || t) + 1, arret: { num: y.num, q: i + 1 < qs.length ? qs[i + 1] : "fini" }, prof: true, valide: true });
    }); });
  /* 14/12/2026 : position corrigée par le professeur (r.arretProf = { <séance t>: arret }), prioritaire sur la réponse de l'élève
     à cette séance (erreur de clic, ex. Yann P., 2CIM). Une réponse plus récente de l'élève reste prioritaire. */
  const ap = (r && r.arretProf) || {};
  Object.keys(ap).map(Number).forEach(t => { if (!(t > 0) || !ap[t] || !ap[t].num) return;
    const d = liste[t]; out.push({ t, at: ((d && toMs(d.at)) || t) + 2, arret: ap[t], prof: true }); });
  return out;
}
/* 04/12/2026 : tpJ = TP dans la jauge (CIRA, CIM) → le TP est une pièce « papier » comme une activité (parties, questions) */
function partsDecl(items, d, ess, T, tpJ){
  const fait = x => !!(x.t && x.t <= T);
  const papier = x => !!(x.corrige && (!x.tp || tpJ) && !x.parcours && !(ess && x.horsEss));
  const L = items.filter(x => (!x.tp || tpJ) && !x.parcours && !(ess && x.horsEss));
  let arret = d.arret || {};
  /* 04/12/2026 : arrêt sur un TP (CIRA, CIM) : tout ce qui précède le TP est fait ; la pièce suivante n'est pas commencée.
     La part du TP lui-même est comptée à part (declareTP, réponse tpArret). */
  if (arret.tp) { const iT = items.findIndex(x => x.num === arret.num), nx = items.slice(iT + 1).find(x => L.includes(x));
    arret = nx ? { num: nx.num, etat: "pas" } : { attente: true }; }
  let iA = arret.num ? L.findIndex(x => x.num === arret.num) : -1, etatA = arret;
  if (iA < 0 && arret.attente) { iA = L.findIndex(x => papier(x) && !fait(x)); etatA = { etat: "fini" }; }
  const part = new Map(); if (iA < 0) return part;
  L.forEach((x, k) => { if (fait(x) || !papier(x) || k > iA) return;
    if (k < iA) { if (x.tp && items.ordreLibre) return; part.set(x, 1); return; }   // 08/12/2026 : ordre libre → un TP n'est jamais déduit d'une position plus loin (voir declareA)
    if (x.parties && etatA.q) {
      if (etatA.q === "fini") { part.set(x, 1); return; }
      const qs = []; x.parties.forEach(p => { const q = p.questions && p.questions.length ? p.questions : [p.id + "1"]; q.forEach(y => qs.push({ q: y, min: (+p.min || 0) / q.length })); });
      const tot = qs.reduce((a, y) => a + y.min, 0), i = qs.findIndex(y => y.q === etatA.q);
      if (tot > 0 && i > 0) part.set(x, qs.slice(0, i).reduce((a, y) => a + y.min, 0) / tot);
    }
    else if (etatA.etat === "fini") part.set(x, 1);
    else if (etatA.etat === "commence") part.set(x, 0.5);
  });
  return part;
}
/* Déclaré valable à l'instant T : Map pièce → part (0 à 1). presents = fins des séances de cours où l'élève était présent. */
function declareA(items, decls, ess, T, presents, tpJ){
  const avant = decls.filter(d => d.at <= T); if (!avant.length) return new Map();
  const part = partsDecl(items, avant[avant.length - 1], ess, T, tpJ), out = new Map();
  /* 08/12/2026 (ordre libre, Acides, bases et pH CIRA) : un TP placé avant la position déclarée ne compte comme fait
     que si l'élève l'a lui-même déclaré à une séance précédente (il l'a donc commencé puis dépassé). */
  const parLui = x => avant.find(d => d.arret && d.arret.num === x.num);
  if (items.ordreLibre) { const der = avant[avant.length - 1].arret || {}, iA = der.num ? items.findIndex(x => x.num === der.num) : -1;
    items.forEach((x, k) => { if (!x.tp || (x.t && x.t <= T) || part.has(x) || (ess && x.horsEss)) return;
      if (iA >= 0 && k < iA && parLui(x)) part.set(x, 1); }); }
  part.forEach((v, x) => {
    const prem = avant.find(d => partsDecl(items, d, ess, T, tpJ).get(x) > 0) || parLui(x);
    const n = presents.filter(t => t > prem.t + 60e3 && t <= T).length;
    if (n < 2) out.set(x, v);
  });
  return out;
}
/* 16/12/2026 : avance dans une activité gardée même si l'élève répond ensuite sur une autre pièce (ex. A1 à A4 cochées « Fait »,
   puis « Point de cours – TP 2 » après un TP : le devoir et la jauge repartaient de A1).
   - positions : dernière position connue dans chaque activité (déclarée par l'élève ou cochée « Fait ») → départ du devoir (devoirs.js) ;
   - valideA : part cochée « Fait » par le professeur → jauge et régularité, sans expiration (c'est vérifié). */
function positions(items, decls){
  items.forEach(x => { if (x.tp || !x.parties) return;
    const d = decls.filter(y => y.arret && y.arret.num === x.num && y.arret.q).pop();
    if (d) x.pos = { q: d.arret.q, t: d.t }; });
}
function valideA(items, decls, ess, T, tpJ){
  const out = new Map();
  decls.filter(d => d.valide && d.at <= T).forEach(d => { const x = items.find(y => y.num === d.arret.num); if (!x) return;
    const v = partsDecl(items, d, ess, T, tpJ).get(x) || 0; if (v > (out.get(x) || 0)) out.set(x, v); });
  return out;
}
/* TP dans la jauge (04/12/2026) */
/* Règle (04/12/2026) : seulement en CIRA et en CIM, où activités et TP alternent. En ET (2ET : dossiers de TP en demi-groupes),
   les TP restent hors jauge. rythme.tpSepares force aussi « hors jauge » ; rythme.tpEnJauge le force « dans la jauge ». */
export const tpDansJauge = ch => { const R = (ch && ch.rythme) || {}, id = String((ch && ch.verrou && ch.verrou.id) || "");
  if (R.tpEnJauge) return true; if (R.tpSepares) return false; return /^(cira|cim)-/.test(id); };
export const dureeJauge = (ch, x) => x.tp && !tpDansJauge(ch) ? 0 : x.duree;
/* Part déclarée de chaque TP à l'instant T (réponses « Fin de TP »), garde-fou de deux séances où l'élève est présent */
function declareTP(items, devDoc, T, presents){
  const liste = (devDoc && devDoc.liste) || {}, out = new Map();
  const ents = Object.keys(liste).map(Number).filter(t => t > 0 && liste[t] && liste[t].tpArret)
    .map(t => ({ t, at: toMs(liste[t].at) || t, a: liste[t].tpArret })).filter(d => d.at <= T).sort((a, b) => a.at - b.at);
  items.forEach(x => { if (!x.tp || (x.t && x.t <= T)) return;
    const mes = ents.filter(d => d.a.num === x.num); if (!mes.length) return;
    const d = mes[mes.length - 1], n = presents.filter(t => t > d.t + 60e3 && t <= T).length; if (n >= 2) return;
    const tot = x.duree * 60, v = d.a.fini ? 1 : Math.max(0, Math.min(1, (tot - (+d.a.min || 0)) / tot));
    if (v > 0) out.set(x, v); });
  return out;
}
/* 07/12/2026 : chemin personnel d'un élève (ex. apprenti qui manque des séances : DUMAIS Léo, 2CIM, Discrétisation).
   catalogue : chapitre.rythme.perso = [{ qui: "DUMAIS", depuis: "2026-12-14", horsEss: [num…], maison: [num…], feuille: {…} }].
   Pour cet élève (reconnu par son nom), le chemin essentiel est ouvert d'office à la date « depuis » : ses pièces « horsEss »
   remplacent celles du catalogue (facultatives pour lui, hors jauge et hors régularité) et les pièces « maison » sont à faire chez lui.
   La note d'investissement compte toujours tout le dossier. Le papier ne change pas. */
const normNom = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
export function persoDe(ch, nom){
  const L = (ch && ch.rythme && ch.rythme.perso) || [], n = normNom(nom);
  if (!n) return null;
  return L.find(p => p && p.qui && n.split(/[\s.\-_]+/).includes(normNom(p.qui))) || null;
}
export function etat(ch, src){
  const R = ch.rythme, chapId = ch.verrou ? ch.verrou.id : ch.titre, now = src.now || Date.now();
  const r = src.r || {}, corrAt = src.corrAt || {}, mp = src.mp || {};
  const T0 = tournant(ch, mp, r);   // 15/12/2026 : rotation des TP de l'élève (null dans les autres dossiers)
  const items = (T0 ? ordonnerItems(R.items, T0) : R.items).map(it => {
    let t = null, part = 0;
    if (it.corrige) { t = toMs(corrAt[it.corrige]); part = t ? 1 : 0; }
    else if (it.exemple) { const v = mp[exemplesId(chapId)], vu = v && v.vus && v.vus[it.exemple]; if (vu) { t = toMs(vu) || now; part = 1; } }
    else if (it.anim) {
      const v = mp["anim:" + chapId], rep = (v && v.reponses) || {};
      const n = Object.values(rep).filter(x => x.ok || x.t >= 2).length, tot = it.questions || 1;
      part = Math.min(1, n / tot); if (part >= 1) t = toMs(v.date) || now;
      return { ...it, t, part, fait: !!t, reps: rep, date: v ? toMs(v.date) : null };   // 18/12/2026 : pour vérifier « avance l'animation »
    }
    else if (it.pdc) { const v = mp[it.pdc]; if (v && v.termine) { t = toMs(v.date) || now; part = 1; } }   // point de cours en ligne terminé (25/11/2026)
    else if (it.parcours) { const v = mp["parcours:" + it.parcours]; if (v && v.fini) { t = toMs(v.date) || now; part = 1; } }
    return { ...it, t, part, fait: !!t };
  });
  items.ordreLibre = !!R.ordreLibre;   // 08/12/2026 : ordre du dossier choisi par le professeur
  const P = persoDe(ch, src.nom);   // 07/12/2026 : chemin personnel
  if (P) items.forEach(x => { x.horsEss = (P.horsEss || []).includes(x.num); x.maison = (P.maison || []).includes(x.num) || undefined; });
  const tpJ = tpDansJauge(ch), horsJ = x => x.tp && !tpJ;   // 04/12/2026 : TP dans la jauge (sauf rythme.tpSepares)
  const contenuTout = items.reduce((s, x) => s + (horsJ(x) ? 0 : x.duree), 0), marge = R.marge ?? 1, total = contenuTout + marge;
  const contenuEss = items.reduce((s, x) => s + (horsJ(x) || x.horsEss ? 0 : x.duree), 0);
  const essDepuis = toMs(r.essentiel) || (P && P.depuis ? toMs(P.depuis + "T00:00:00") : null), ess = !!essDepuis && contenuEss < contenuTout;
  const ecart = contenuTout - contenuEss;   // temps gagné par le chemin essentiel
  const contenu = ess ? contenuEss : contenuTout;
  const limite = finJour(r.evalDate);
  const toutes = (r.seances || []).filter(s => !T0 || pourGroupe(s, T0.groupe)).map(s => ({ t: toMs(s.t), h: +s.h || 0, tp: !!s.tp, ...(s.deb ? { deb: toMs(s.deb) } : {}), ...(s.suivante ? { suivante: s.suivante } : {}) })).filter(s => s.t).sort((a, b) => a.t - b.t);
  const seances = toutes.filter(s => tpJ || !s.tp);   // 04/12/2026 : séances de TP dans le temps écoulé (sauf rythme.tpSepares)
  const seancesCours = T0 ? toutes.filter(s => s.tp).map(s => ({ ...s, h: 3 })) : toutes.filter(s => !s.tp);   // devoirs du dossier, absences : séances de cours seulement
  const ecoule = seances.reduce((s, x) => s + x.h, 0);
  const faitA = (t, e = ess) => items.reduce((s, x) => s + (!horsJ(x) && !(e && x.horsEss) && x.t && x.t <= t ? x.duree : 0), 0);
  const verifie = faitA(now);
  /* Jauge = vérifié + déclaré en fin de cours ; régularité et note = vérifié seulement */
  const decls = ch.rythme.devoirs && !T0 ? declarations(mp[devoirId(chapId)]).concat(declarationsProf(R.items, mp[devoirId(chapId)], r)).sort((a, b) => a.at - b.at) : [];
  const presents = seances.filter(s => !absentA(r, s.t)).map(s => s.t);
  const devD = ch.rythme.devoirs && tpJ && !T0 ? mp[devoirId(chapId)] : null;   // déclarations de fin de TP (04/12/2026)
  const declTot = (T, e) => { if (T0) return declareTournant(items, T0, T, presents); const m = decls.length ? declareA(items, decls, e, T, presents, tpJ) : new Map();
    if (decls.length) valideA(items, decls, e, T, tpJ).forEach((v, x) => { if (v > (m.get(x) || 0)) m.set(x, v); });   // 16/12/2026
    if (devD) declareTP(items, devD, T, presents).forEach((v, x) => m.set(x, v)); return m; };
  const declH = (T, e = ess) => { let h = 0; declTot(T, e).forEach((v, x) => { h += v * x.duree; }); return h; };
  positions(items, decls);   // 16/12/2026
  const decNow = declTot(now, ess);
  items.forEach(x => { x.decl = decNow.get(x) || 0; });
  const declare = items.reduce((s, x) => s + x.decl * x.duree, 0);
  const fait = verifie + declare;
  /* Temps de cours « attendu » : sur le chemin essentiel, l'élève dispose du temps gagné (pièces facultatives) */
  const attendu = (cum, e = ess) => e ? Math.min(Math.max(0, cum - ecart), contenuEss) : Math.min(cum, contenuTout);
  /* TP tournants : le dernier TP coché n'est attendu qu'à la séance suivante (le temps de finir et de faire vérifier) : pas de faux retard */
  const derTP = T0 && seances.length && seances[seances.length - 1].tp ? seances[seances.length - 1].h : 0;
  const retardBrut = attendu(ecoule) - fait, retard = derTP && retardBrut > 0 ? Math.max(0, attendu(ecoule - derTP) - fait) : retardBrut;
  const deuxTiers = ecoule >= (2 / 3) * total - 1e-6;   // alerte aux deux tiers du dossier
  /* 03/12/2026 : tolérance de 15 min (TOL) avant « Léger retard », pour ne pas inquiéter les élèves pour quelques minutes */
  const statut = retard < -1e-6 ? "avance" : retard <= TOL + 1e-6 ? "vert" : retard <= 1 ? "orange" : "rouge";
  const avance = fait - (ess ? attendu(ecoule) : ecoule);
  /* 08/12/2026 : frein désactivable par classe et par dossier depuis l'appli prof (r.sansFrein) */
  /* 12/12/2026 : pas de frein dans un dossier qui a un dossier d'approfondissement (ch.appro, d'abord « Sources… » 2ET) */
  const frein = !T0 && !ess && !r.sansFrein && !ch.appro && avance >= marge && ecoule < contenu;
  const reste = Math.max(0, contenu - fait), resteCours = Math.max(0, total - ecoule);
  /* Régularité : à chaque séance, l'élève est-il à jour avant la séance suivante ? (vert 1, orange 0,5, rouge 0) */
  const scores = []; let cum = 0;
  const sv = seances.filter(s => s.t <= limite);
  sv.forEach((s, k) => { cum += s.h; const tn = k + 1 < sv.length ? sv[k + 1].t : Math.min(now, limite);
    if (derTP && k === sv.length - 1 && now <= limite) return;   // TP tournants : le dernier TP se juge à la séance suivante
    if (absentA(r, s.t)) return;   // absent à cette séance : elle ne compte pas dans sa régularité
    const e = ess && s.t >= essDepuis, rr = attendu(cum, e) - faitA(tn, e) - declH(tn, e); scores.push(rr <= TOL + 1e-6 ? 1 : rr <= 1 ? 0.5 : 0); });
  const corr = items.filter(x => x.corrige), avant = x => x.t && x.t <= limite;
  const B = baremeDe(ch, !!src.apprenti);
  /* Maison (27/11/2026) : moyenne des devoirs vérifiés avant la fin du jour de l'évaluation (fait 1, en partie ½, pas fait 0) */
  const maison = ch.rythme.devoirs ? statutsMaison(items, mp[devoirId(chapId)], r, seancesCours, now) : [];
  const mv = maison.filter(x => x.evaluable && MAISON[x.statut] && MAISON[x.statut].pts != null && x.t <= limite);
  const anim = items.find(x => x.anim), exs = items.filter(x => x.exemple || x.pdc);   // critère « Cours » : exemples + points de cours en ligne
  const pts = {
    corriges: corr.length ? B.corriges * corr.filter(avant).length / corr.length : B.corriges,
    cours: exs.length ? B.cours * exs.filter(avant).length / exs.length : B.cours,
    anim: anim ? B.anim * anim.part : B.anim,
    regularite: scores.length ? B.regularite * scores.reduce((a, b) => a + b, 0) / scores.length : B.regularite
  };
  if (B.maison) pts.maison = mv.length ? B.maison * mv.reduce((a, x) => a + MAISON[x.statut].pts, 0) / mv.length : B.maison;
  const brut = Object.values(pts).reduce((a, b) => a + b, 0) + (+r.ajust || 0);
  const note = Math.max(0, Math.min(20, Math.round(brut * 2) / 2));
  const absences = seancesCours.filter(s => absentA(r, s.t)).map(s => s.t);
  return { tournant: T0, perso: P, bareme: B, maison, absences, apprenti: !!src.apprenti, toutes, items, contenu, contenuTout, contenuEss, ess, deuxTiers, marge, total, ecoule, fait, verifie, declare, arret: decls.length ? decls[decls.length - 1].arret : null, arretAt: decls.length ? decls[decls.length - 1].at : null, retard, statut, avance, frein, reste, resteCours, seances, scores, pts, note, limite, evalDate: r.evalDate || "" };
}
export const STATUTS = {
  avance: { lib: "En avance",      couleur: "#2E75B6", fond: "#DEEAF6" },
  vert:   { lib: "Dans les temps", couleur: "#3F7A3A", fond: "#E6F1E3" },
  orange: { lib: "Léger retard",   couleur: "#C55A11", fond: "#FBE5D6" },
  rouge:  { lib: "Retard important", couleur: "#C0392B", fond: "#FBE5E1" }
};
/* Élément du rythme correspondant à un document du site (énoncé d'activité, de TP, d'exercice, animation) */
export function itemDuDoc(ch, num, d){
  if (!ch || !ch.rythme) return null;
  if (d && d.type === "Animation") return ch.rythme.items.find(x => x.anim) || null;
  return num ? ch.rythme.items.find(x => x.num === num) || null : null;
}

/* ================= Mini-oral et tutorat (25/11/2026 : Amplification, Statique des fluides, Sources) =================
   Mini-oral : une fois par dossier et par élève, à la fin d'une activité (jamais un TP). L'appli répartit la classe
   (r.oralIdx = rang de l'activité) ; si le corrigé de cette activité est débloqué sans oral, il passe à l'activité suivante.
   Le professeur note r.oral = { niveau: "clair" | "partiel" | "reprendre", act, date }.
   Tutorat (à l'essai) : r.tutorats = [dates], un élève en avance explique une notion à un camarade.
   Les deux alimentent la compétence COM du profil (jamais la note d'investissement). */
export const ORAL_NIVEAUX = { clair: { lib: "Clair", pts: 3 }, partiel: { lib: "Partiel", pts: 1.5 }, reprendre: { lib: "À reprendre", pts: 0 } };
export const oralActs = ch => ch && ch.rythme && ch.rythme.oral ? ch.rythme.items.filter(x => x.corrige && !x.tp && /^activit/i.test(x.num.normalize("NFKD").replace(/[̀-ͯ]/g, ""))) : [];
export function oralCible(ch, r, corrAt){
  const acts = oralActs(ch); r = r || {}; corrAt = corrAt || {};
  if (!acts.length) return null;
  if (r.oral && r.oral.niveau) return { fait: true, niveau: r.oral.niveau, act: r.oral.act };
  if (r.oralIdx == null) return null;
  const i0 = Math.max(0, Math.min(acts.length - 1, +r.oralIdx));
  for (let k = i0; k < acts.length; k++) if (!corrAt[acts[k].corrige]) return { num: acts[k].num, titre: acts[k].titre, corrige: acts[k].corrige, report: k > i0 };
  return { libre: true, report: true };   // toutes les activités corrigées sans oral : à faire avant l'évaluation
}
/* Scores COM pour le profil de compétences : mini-oral (3 / 1,5 / 0) et tutorats (3 chacun, 2 au plus) */
export function comDe(r){
  if (!r) return [];
  const out = [];
  if (r.oral && ORAL_NIVEAUX[r.oral.niveau]) out.push(ORAL_NIVEAUX[r.oral.niveau].pts);
  (r.tutorats || []).slice(0, 2).forEach(() => out.push(3));
  return out;
}

/* ================= Prévisionnel du dossier (25/11/2026) =================
   À partir du déblocage du dossier, on fait défiler les séances de COURS de la classe lues sur Pronote (jamais les TP,
   ni les cours annulés, ni les absences de classe) jusqu'à couvrir la durée du dossier (travail en autonomie + marge).
   L'évaluation est prévue à la séance de cours suivante. seances = [{ t: début en ms, h: heures, type: "cours" | "tp" }].
   La date saisie par le professeur (evalDate) reste prioritaire. */
/* 27/11/2026 : un créneau Pronote de x h dure x h − 10 min de travail réel (1 h → 50 min, 2 h → 1 h 50) */
export const dureeReelle = h => Math.max(0, (+h || 0) - 1 / 6);
export function prevision(ch, seances, debut){
  const R = ch && ch.rythme; if (!R || !debut || !seances || R.tournants) return null;   // TP tournants : pas de prévisionnel sur les séances de cours
  /* 04/12/2026 : TP compris, sauf quand la classe a des créneaux de TP à part dans Pronote (2ET) ou rythme.tpSepares */
  const tpAPart = !tpDansJauge(ch) || seances.some(s => s.type === "tp");
  const total = R.items.reduce((s, x) => s + (x.tp && tpAPart ? 0 : x.duree), 0) + (R.marge ?? 1);
  const cours = seances.filter(s => s.type !== "tp" && s.t > debut).sort((a, b) => a.t - b.t);
  let cum = 0, i = 0;
  for (; i < cours.length && cum < total - 1e-6; i++) cum += dureeReelle(cours[i].h);
  if (cum < total - 1e-6) return { total, seances: cours, fin: null, eval: null, n: cours.length };
  const evalS = cours[i] || null;
  return { total, seances: cours.slice(0, i), fin: cours[i - 1].t, eval: evalS ? evalS.t : null, n: i };
}

/* 08/12/2026 : ordre du dossier choisi par le professeur dans son appli (catalogue : rythme.ordreLibre, pour l'instant
   seulement « Acides, bases et pH » en CIRA). L'ordre est enregistré dans le document rythme de chaque élève
   (champ « ordre » = liste des pièces, vide = ordre du dossier papier). On réordonne ch.rythme.items SUR PLACE :
   jauge, devoirs, « Où t'es-tu arrêté ? », bulle d'étape, rappels et avertissements suivent tous cet ordre.
   Les durées, la note d'investissement et la date d'évaluation ne changent pas ; le dossier papier non plus.
   Un point de cours en ligne reste toujours collé à son activité ou à son TP (blocs). */
export const ordreCatalogue = ch => { const R = ch && ch.rythme; if (!R) return [];
  if (!R.itemsCatalogue) R.itemsCatalogue = R.items.slice(); return R.itemsCatalogue; };
export function blocsOrdre(ch){
  const base = ordreCatalogue(ch), blocs = [], de = new Map();
  base.forEach(x => { const src = x.pdc ? String(x.num).replace(/^Point de cours\s*[–-]\s*/, "") : null;
    const b = src && de.get(src); if (b) { b.push(x); de.set(x.num, b); return; }
    const nb = [x]; blocs.push(nb); de.set(x.num, nb); });
  const pos = new Map(ch.rythme.items.map((x, i) => [x.num, i]));
  return blocs.sort((a, b) => (pos.has(a[0].num) ? pos.get(a[0].num) : 1e3) - (pos.has(b[0].num) ? pos.get(b[0].num) : 1e3));
}
export function appliquerOrdre(ch, ordre){
  const R = ch && ch.rythme; if (!R || !R.ordreLibre) return false;
  const base = ordreCatalogue(ch);
  let L = base;
  if (Array.isArray(ordre) && ordre.length) {
    const pos = new Map(ordre.map((n, i) => [n, i])), cle = x => pos.has(x.num) ? pos.get(x.num) : ordre.length + base.indexOf(x);
    L = base.slice().sort((a, b) => cle(a) - cle(b));
  }
  R.ordrePerso = L.some((x, i) => x !== base[i]);
  if (L.length === R.items.length && L.every((x, i) => x === R.items[i])) return false;
  R.items.length = 0; L.forEach(x => R.items.push(x));
  return true;
}
