/* ================= Travail à la maison : cahier de textes individuel (27/11/2026) =================
   Dossiers de la nouvelle méthode (catalogue : rythme.devoirs = true).
   - En fin de cours, le professeur coche « J'ai cours » dans son appli (séance enregistrée dans deblocages/rythme_<dossier>_<uid>).
   - Chez chaque élève, le site ouvre aussitôt (ou à la connexion suivante) la fenêtre « Où t'es-tu arrêté ? » :
     la pièce en cours (activité, exercice…) et, pour une activité, la prochaine question à faire (A1, A2… B5).
   - Le site calcule le devoir (14/12/2026 : 20 min au moins, 30 min au plus, tous les dossiers) à partir des durées indicatives du dossier
     (parties A, B… d'une activité, réparties sur leurs questions) et l'affiche avec sa durée dans « Mon travail à faire ».
   - Enregistrement : pointsdecours/<uid>__devoir:<dossier>  { type: "devoir", liste: { <séance t>: { arret, taches, min, type, at } } }.
     La partie déclarée ne fait JAMAIS avancer la jauge (seul le travail vérifié compte).
   - Vérification et note : rythme.js (statutsMaison, critère « Maison »). Pronote garde la trace collective et l'annonce de l'évaluation. */
import { toMs, heures, devoirId, absentA, absentNJ, rattrapageDu, rattrMin, tpDansJauge } from "./rythme.js?v=20261218b";

/* 14/12/2026 : devoir de 20 à 30 min (cible 25). En dessous de 20 min, complément de révision (jamais vérifié). */
export const MIN = 20, BUDGET = 25, MAX = 30;
const LIM = { min: MIN, budget: BUDGET, max: MAX };
const tacheRev = min => ({ quoi: "Révise : relis la partie de « L'essentiel du dossier » déjà vue et refais un exemple de tête, ou fais des cartes de révision (rubrique « Réviser »).", min, complet: true, prep: true, rev: true });
const arrondi = m => Math.max(5, Math.round(m / 5) * 5);
export const estActivite = x => !!(x && x.corrige && !x.tp && /^Activit/i.test(x.num));
const estPapier = x => !!(x && x.corrige && !x.tp);   // activité ou exercice : vérifié par le professeur

/* Dernière séance de cours (hors TP) cochée par le professeur */
export function derniereSeance(r){
  const s = ((r && r.seances) || []).map(x => ({ t: toMs(x.t), h: +x.h || 0, tp: !!x.tp })).filter(x => x.t && !x.tp).sort((a, b) => a.t - b.t);
  return s.length ? s[s.length - 1] : null;
}
/* 04/12/2026 : dernière séance de TP cochée (avec le TP en cours, num) */
export function derniereSeanceTP(r){
  const s = ((r && r.seances) || []).map(x => ({ t: toMs(x.t), h: +x.h || 0, tp: !!x.tp, num: x.num || null })).filter(x => x.t && x.tp).sort((a, b) => a.t - b.t);
  return s.length ? s[s.length - 1] : null;
}
/* Séance de TP du même créneau qu'une séance de cours (créneau partagé « Passer en TP ») */
export function tpDuCreneau(r, tCours){
  return ((r && r.seances) || []).map(x => ({ t: toMs(x.t), h: +x.h || 0, tp: !!x.tp, num: x.num || null })).find(x => x.tp && x.t > tCours && x.t - tCours < 3 * 3600e3) || null;
}
/* Pièces encore à faire (hors TP, hors parcours, hors pièces facultatives du chemin essentiel) */
export function aFaire(e, ch){ return e.items.filter(x => !x.fait && (!x.tp || (ch && tpDansJauge(ch))) && !x.parcours && !(e.ess && x.horsEss)); }

/* Questions d'une activité dans l'ordre, avec la durée de chacune (durée de la partie répartie sur ses questions) */
function questions(x){
  const out = [];
  (x.parties || []).forEach(p => { const n = (p.questions || []).length || 1;
    (p.questions && p.questions.length ? p.questions : [p.id + "1"]).forEach(q => out.push({ q, partie: p.id, min: p.min / n })); });
  return out;
}
export function resteActivite(x, q){
  const qs = questions(x), i = Math.max(0, qs.findIndex(y => y.q === q));
  return { min: qs.slice(i).reduce((s, y) => s + y.min, 0), qs: qs.slice(i) };
}
/* 16/12/2026 : question proposée d'office dans « Où t'es-tu arrêté ? » : la dernière position connue, sinon la première */
const depart = x => x.pos && x.pos.q !== "fini" && questions(x).some(y => y.q === x.pos.q) ? x.pos.q : questions(x)[0].q;
/* 16/12/2026 : devoir déjà enregistré qui redonne des questions déjà faites avant cette séance (ancien défaut) */
export function redonne(e, der){
  return (der.taches || []).some(t => { const x = !t.prof && t.qs && t.qs.length && !t.tp ? e.items.find(y => y.num === t.num) : null;
    if (!x || !x.pos || !(x.pos.t < der.t) || x.fait) return false;
    if (x.pos.q === "fini") return true;
    const L = questions(x).map(y => y.q); return L.indexOf(t.qs[0]) < L.indexOf(x.pos.q); });
}
/* Même devoir, recalculé comme le jour où il a été donné : les pièces en ligne du devoir faites depuis y restent */
export function refaire(ch, e, der){
  const nums = new Set((der.taches || []).filter(t => t.num && !t.prep).map(t => t.num));
  return calculer(ch, { ...e, items: e.items.map(x => nums.has(x.num) && !x.corrige && x.t && x.t >= der.t ? { ...x, fait: false, t: null, part: 0 } : x) }, der.arret || {}, rattrMin(der));
}
const plage = qs => qs.length === 1 ? "la question " + qs[0].q : "les questions " + qs[0].q + " à " + qs[qs.length - 1].q;

/* Texte d'une tâche */
function tache(x, min, extra){
  const t = { num: x.num, titre: x.titre, min: arrondi(min), complet: true, ...(extra || {}) };
  const nom = x.tp ? "le TP" : "l'activité";
  if (x.parties) t.quoi = extra && extra.qs ? (extra.complet ? "reprends à la question " + extra.qs[0].q + " et termine " + nom : "fais " + plage(extra.qs)) : x.tp ? "fais tout le TP" : "fais toute l'activité";
  else if (x.corrige) t.quoi = extra && extra.commence ? "termine l'exercice" : "fais l'exercice en entier";
  else if (x.pdc) t.quoi = "construis-le en ligne (bouton « Vérifier »)";
  else if (x.exemple) t.quoi = "lis la partie du cours, fais l'exemple, puis écris ton résultat en ligne pour ouvrir sa correction";
  else if (x.anim) t.quoi = extra && extra.complet === false ? "avance l'animation pendant " + arrondi(min) + " min (elle reprend là où tu t'es arrêté)" : "termine l'animation";
  if (t.qs) t.qs = t.qs.map(y => y.q);
  return t;
}

/* Calcul du devoir.
   arret = { num: pièce en cours, q: prochaine question (activité) ou "fini", etat: "pas" | "commence" | "fini" (autres pièces) }
         ou { attente: true } = « j'ai fini ce que j'avais commencé, j'attends la vérification du professeur ». */
/* 08/12/2026 : pièce annoncée par le professeur pour la séance suivante (séance.suivante, dossiers à ordre libre).
   Si c'est un TP pas encore fait : devoir commun à TOUTE la classe de le lire avant de venir (sinon déséquilibre entre binômes),
   ajouté au devoir habituel, hors jauge, jamais vérifié ; 14/12/2026 : le devoir habituel est réduit d'autant (total 20 à 30 min). */
const tachePrep = x => ({ num: x.num, titre: x.titre, min: 10, complet: true, prep: true,
  quoi: "prépare-le pour la prochaine séance : lis la situation déclenchante, l'énoncé et les questions de la partie A (le TP se fait en classe)" + (x.prep ? " ; " + x.prep : "") });   // 10/12/2026 : x.prep = complément du catalogue (ex. un outil à voir)
function annonce(e){
  const s = (e.toutes || []).filter(x => x.t).sort((a, b) => a.t - b.t), der = s[s.length - 1];
  const x = der && der.suivante ? e.items.find(y => y.num === der.suivante) : null;
  return x && x.tp && !x.fait ? x : null;
}
/* 18/12/2026 : plus = minutes de rattrapage d'une absence non justifiée, ajoutées au devoir habituel (au-delà du plafond de 30 min) */
export function calculer(ch, e, arret, plus){
  const A = annonce(e), L0 = plus > 0 ? { min: MIN + plus, budget: BUDGET + plus, max: MAX + plus } : LIM;
  if (!A || (arret && arret.tp && arret.num === A.num)) return calculer0(ch, e, arret, L0);
  /* Devoir habituel calculé SANS le TP annoncé (ni son point de cours) : l'élève qui a fini continue la boucle
     (point de cours, exemples…) ; la lecture du TP s'ajoute pour tout le monde, hors jauge et jamais vérifiée. */
  const sansTP = e.items.filter(y => y !== A && !(y.pdc && String(y.num).replace(/^Point de cours\s*[–-]\s*/, "") === A.num));
  const r0 = calculer0(ch, { ...e, items: sansTP }, arret, { min: L0.min - 10, budget: L0.budget - 10, max: L0.max - 10 });
  return { ...r0, min: (r0.min || 0) + 10, taches: (r0.taches || []).concat([tachePrep(A)]) };
}
function calculer0(ch, e, arret, L){
  arret = arret || {}; L = L || LIM;
  const tpJ = tpDansJauge(ch), estPapier = x => !!(x && x.corrige && (!x.tp || tpJ));   // 04/12/2026 : TP = pièce papier en CIRA/CIM
  /* 04/12/2026 : arrêt sur un TP (CIRA, CIM) : s'il reste une partie, le devoir est de finir le TP ;
     s'il est fini, on repart de la pièce qui suit le TP (souvent son point de cours, qui attend le corrigé). */
  if (arret.tp) {
    const x = e.items.find(y => y.num === arret.num);
    if (x && !arret.fini) return { type: "travail", min: arrondi(+arret.min || 30), taches: [tacheTP(x, arret.q || "", arrondi(+arret.min || 30))] };
    const iT = e.items.findIndex(y => y.num === arret.num), nx = e.items.slice(iT + 1).find(y => !y.tp && !y.parcours && !(e.ess && y.horsEss));
    arret = nx ? { num: nx.num, etat: "pas" } : { attente: true };
  }
  /* 11/12/2026 : seul le frein (actif) arrête l'élève en avance. Frein retiré (CIRA, Acides, bases et pH) : l'élève en avance
     continue sa boucle (point de cours, exemples…) au lieu de n'avoir que du facultatif. */
  if (e.frein)
    return { type: "avance", min: L.min, taches: [{ quoi: "Facultatif : tu es en avance. Fais les cartes de révision du dossier (rubrique « Réviser ») ou un « Côté terrain ★ ».", min: L.min, complet: false }] };
  const items = e.items.filter(x => (!x.tp || tpJ) && !x.parcours && !(e.ess && x.horsEss));
  const iA = arret.num ? items.findIndex(x => x.num === arret.num) : -1;
  const taches = []; let tot = 0, attente = false, bloque = null, premierPapier = true, saute = false, horsBoucle = false;
  /* 14/12/2026 : le devoir ne s'appuie jamais sur ce que le professeur doit encore vérifier : activité ou TP en attente de
     vérification → on saute le reste de sa boucle (point de cours, exemples, exercices) jusqu'à l'activité ou au TP suivant. */
  const debutBoucle = y => !!(y && (y.tp || estActivite(y)));
  for (let k = 0; k < items.length; k++) {
    const x = items[k];
    if (horsBoucle) { if (debutBoucle(x)) horsBoucle = false; else { if (!x.fait) bloque = bloque || x; continue; } }
    if (x.fait) continue;
    if (x.pdc) {   // le point de cours s'ouvre avec le corrigé de son activité ou de son TP
      const src = e.items.find(y => y.num === x.num.replace(/^Point de cours\s*[–-]\s*/, ""));
      /* 14/12/2026 : point de cours qui attend le corrigé : on le saute et l'élève continue (exemple, exercice, activité suivante) */
      if (src && !src.fait) { bloque = x; if (iA > k) saute = true; continue; }
    }
    /* Boucle dont le point de cours attend un corrigé : on saute jusqu'à la pièce déclarée par l'élève */
    if (saute && k < iA) continue;
    saute = false;
    let reste = x.duree * 60, extra = null;
    if (estPapier(x)) {
      const avant = iA >= 0 ? k < iA : arret.attente && premierPapier;
      premierPapier = false;
      if (avant) { attente = true; if (debutBoucle(x)) horsBoucle = true; continue; }   // déjà fait, attend la vérification
      if (k === iA) {
        if (x.parties && arret.q) {
          if (arret.q === "fini") { attente = true; if (debutBoucle(x)) horsBoucle = true; continue; }
          const r = resteActivite(x, arret.q); reste = r.min; extra = { qs: r.qs, complet: true };
        } else if (arret.etat === "fini") { attente = true; if (debutBoucle(x)) horsBoucle = true; continue; }
        else if (arret.etat === "commence") { reste = reste / 2; extra = { commence: true }; }
      } else if (!x.tp && x.parties && x.pos) {
        /* 16/12/2026 : activité déjà avancée avant (déclarée ou cochée « Fait »), l'élève ayant répondu depuis sur une autre pièce :
           on repart de la question où il en était, jamais de A1 */
        if (x.pos.q === "fini") { attente = true; if (debutBoucle(x)) horsBoucle = true; continue; }
        const r = resteActivite(x, x.pos.q); reste = r.min; if (x.pos.q !== questions(x)[0].q) extra = { qs: r.qs, complet: true };
      }
      /* Activité pas commencée ou reprise : la suite (point de cours) ne s'ouvrira qu'avec le corrigé */
    } else if (x.anim) reste = x.duree * 60 * (1 - (x.part || 0));
    /* 04/12/2026 : TP pas encore commencé : il se fait en classe (mesures), rien à en faire à la maison */
    if (x.tp && k !== iA) { if (taches.length) break;
      return { type: "attente", min: L.min, taches: [{ ...tachePrep(x), complet: false }, tacheRev(L.min - 10)] }; }
    /* 04/12/2026 : TP commencé en classe (mesures faites) : le devoir est de finir tout le TP, pas seulement 15 min */
    if (x.tp && x.parties && k === iA && !taches.length) {
      const r = extra && extra.qs ? extra.qs : questions(x), m = r.reduce((a, y) => a + y.min, 0);
      taches.push({ num: x.num, titre: x.titre, min: arrondi(m), complet: true, tp: true, qs: r.map(y => y.q),
        quoi: (r.length && extra && extra.qs ? "reprends à la question " + r[0].q + " et " : "") + "termine le TP (mesures déjà faites ; Excel possible chez toi)" });
      tot += m; break;
    }
    if (tot >= L.min) break;
    const dispo = L.max - tot;
    if (reste <= dispo + 1e-6) { const t = tache(x, reste, extra); taches.push(t); tot += reste;
      /* 18/12/2026 : devoir avec rattrapage (absence non justifiée) : après une activité, on passe à l'activité suivante
         (sa boucle attend le corrigé) au lieu de s'arrêter, tant que le temps du rattrapage n'est pas rempli */
      if (estPapier(x)) { if (L.max > MAX && tot < L.min) { if (debutBoucle(x)) horsBoucle = true; continue; } break; }
      continue; }
    if (x.parties) {   // activité trop longue : on coupe sur les questions, sans dépasser le maximum (30 min)
      const qs = extra && extra.qs ? extra.qs : questions(x), pris = []; let m = 0;
      for (const y of qs) { if (pris.length && tot + m + y.min > L.max + 1e-6) break; pris.push(y); m += y.min; }
      taches.push(tache(x, m, { qs: pris, complet: pris.length === qs.length })); tot += m; break;
    }
    if (x.anim) { const m = Math.max(L.budget - tot, 5); taches.push(tache(x, m, { complet: false })); tot += m; break; }
    if (!taches.length) { taches.push(tache(x, reste, extra)); tot += reste; }
    break;
  }
  if (taches.length) { const s = arrondi(tot);   // 14/12/2026 : jamais moins de 20 min (complément de révision)
    if (s < L.min) { taches.push(tacheRev(L.min - s)); return { type: "travail", min: L.min, taches }; }
    return { type: "travail", min: s, taches }; }
  if (attente || bloque) return { type: "attente", min: L.min, taches: [{ quoi: "Rien de nouveau à commencer : ton travail attend la vérification du professeur. Relis la partie de « L'essentiel du dossier » déjà vue et refais un exemple de tête, puis fais des cartes de révision (rubrique « Réviser »).", min: L.min, complet: false }] };
  return { type: "avance", min: L.min, taches: [{ quoi: "Tout est fait : révise avec les cartes de révision du dossier (rubrique « Réviser »).", min: L.min, complet: false }] };
}
/* Tâche de fin de TP (04/12/2026) : complet false → toujours « À vérifier » par le professeur */
export const tacheTP = (x, q, min) => ({ num: x.num, titre: x.titre, tp: true, complet: false, min,
  quoi: (q ? "reprends à la question " + q + " et " : "") + "termine ton compte rendu (mesures déjà faites ; Excel possible chez toi)" });
export const texteTache = t => (t.num ? (t.titre || t.num) + " : " : "") + t.quoi;

/* ================= Branchement sur le site (index.html) ================= */
export const DEVOIRS_CSS = `
.dv-ov{position:fixed;inset:0;background:rgba(15,25,40,.5);display:flex;align-items:center;justify-content:center;z-index:120;padding:14px}
.dv-box{background:var(--surface,#fff);color:var(--ink,#18212F);border-radius:12px;max-width:520px;width:100%;max-height:92dvh;overflow:auto;padding:18px 18px 14px;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.dv-box h2{margin:0 0 4px;font-size:1.15rem;color:#1F3864}.dv-box .dv-sous{margin:0 0 12px;color:var(--muted,#5A6577);font-size:.92rem}
.dv-box label{display:block;font-weight:700;margin:10px 0 4px}.dv-box select{width:100%;font:inherit;padding:9px 10px;border:1px solid var(--grid,#D8E0EA);border-radius:8px;background:var(--surface,#fff);color:inherit}
.dv-et{display:flex;flex-wrap:wrap;gap:6px}.dv-et button{font:inherit;padding:7px 12px;border-radius:999px;border:1px solid var(--grid,#D8E0EA);background:var(--surface,#fff);color:inherit;cursor:pointer}
.dv-et button[aria-pressed="true"]{background:#1F3864;color:#fff;border-color:#1F3864}
.dv-prev{margin:14px 0 6px;padding:10px 12px;border-radius:10px;background:#FFF2CC;border:1px solid #E8C35A}
.dv-prev b{color:#C55A11}.dv-prev ul,.dv-bloc ul{margin:6px 0 0;padding-left:18px}.dv-prev li,.dv-bloc li{margin:3px 0}
.dv-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}
.dv-btns button{font:inherit;font-weight:700;padding:9px 16px;border-radius:8px;border:0;cursor:pointer}
.dv-ok{background:#1F3864;color:#fff}.dv-ok:disabled{opacity:.5}.dv-plus{background:transparent;color:var(--muted,#5A6577)}
.dv-bloc{margin:10px 0 2px;padding:10px 12px;border-radius:10px;background:#FFF8E1;border:1px solid #EBD38A}
.dv-bloc .dv-h{display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap}
.dv-bloc .dv-d{font-size:.85rem;color:var(--muted,#5A6577)}.dv-bloc .linkbtn,.dv-lien{background:none;border:0;padding:0;color:#2E75B6;text-decoration:underline;cursor:pointer;font:inherit;font-size:.88rem}
.dv-st{font-size:.8rem;font-weight:700;padding:1px 8px;border-radius:999px}`;

/* 17/12/2026 : « Je me suis trompé : modifier » sert à corriger une erreur de clic, pas à redire où l'on en est au cours suivant
   (Noa, CIRA : réponse de mardi changée le jeudi en début de cours → devoir recalculé avec le travail en train d'être fait en classe).
   Réponse modifiable jusqu'à 3 h après la séance, ou 30 min après la première réponse si elle a été donnée plus tard.
   Une première réponse reste toujours possible ; le professeur peut corriger la position dans son appli. */
export const MODIF_SEANCE = 3 * 3600e3, MODIF_REPONSE = 30 * 60e3;
export const modifiable = (t, rep, now = Date.now()) => !rep || now <= Math.max(+t + MODIF_SEANCE, (toMs(rep.premier) || toMs(rep.at) || 0) + MODIF_REPONSE);
const MSG_FERME = "Cette réponse ne peut plus être modifiée. Tu indiqueras où tu en es à la fin du prochain cours.";

export function creerDevoirs(ctx){
  /* ctx : { db, doc, setDoc, serverTimestamp, S, MP, CAT, esc, toast, render, etatEleve, chapIdDe, rythmeDe, chapOK, eleveRev, MAISON, statuts } */
  const { db, doc, setDoc, serverTimestamp, esc, toast } = ctx;
  let ouvert = false; const reporte = new Set();
  const actifs = () => {
    const S = ctx.S(); if (!ctx.eleveRev() || (!S.mpCharge && !S.demo) || !ctx.CAT()) return [];
    return ctx.CAT().classes.filter(c => !S.site || c.id === S.site).flatMap(c => c.chapitres.map(ch => ({ c, ch })))
      .filter(({ ch }) => ch.rythme && ch.rythme.devoirs && !ch.rythme.tournants && ctx.rythmeDe(ch) && ctx.chapOK(ch) && S.rythme[ctx.chapIdDe(ch)]);
  };
  const docDe = ch => ctx.MP()[devoirId(ctx.chapIdDe(ch))] || null;
  const reponse = (ch, t) => { const d = docDe(ch); return d && d.liste && d.liste[t]; };
  /* Appelé après chaque affichage : fenêtre si une séance vient d'être cochée sans réponse */
  const TOUR = ctx.tour || null;   // 15/12/2026 : dossiers à TP tournants (tournants.js)
  function verifier(){
    if (!ouvert && !ctx.S().demo && TOUR && TOUR.verifier()) return;
    if (ouvert || ctx.S().demo) return;   // compte de démonstration : pas d'ouverture automatique, lien dans l'encadré
    /* 04/12/2026 : fin de TP d'abord (« Où en es-tu dans le TP ? »), puis la fin de cours du dossier */
    for (const { c, ch } of actifs()) {
      const r = ctx.S().rythme[ctx.chapIdDe(ch)], s = derniereSeanceTP(r);
      if (!s || Date.now() - s.t > 5 * 864e5 || reponse(ch, s.t) || reporte.has(ch.titre + s.t) || !tpDe(ch, s)) continue;
      fenetreTP(c, ch, s); return;
    }
    for (const { c, ch } of actifs()) {
      const s = derniereSeance(ctx.S().rythme[ctx.chapIdDe(ch)]);
      if (!s || Date.now() - s.t > 5 * 864e5 || reponse(ch, s.t) || reporte.has(ch.titre + s.t)) continue;
      if (!ctx.etatEleve(ch)) continue;
      fenetre(c, ch, s); return;
    }
  }
  function libelle(x){ return (x.titre || x.num) + (x.duree ? " (" + heures(x.duree) + ")" : ""); }
  function fenetre(c, ch, s, modif){
    const e = ctx.etatEleve(ch); if (!e) return;
    ouvert = true;
    const pieces = aFaire(e, ch), papier = pieces.filter(x => estPapier(x) || x.tp);
    const avant = (reponse(ch, s.t) || {}).arret || ((docDe(ch) || {}).dernier || {}).arret || {};
    let num = avant.num && pieces.some(x => x.num === avant.num) ? avant.num : (papier[0] || pieces[0] || {}).num || "";
    let q = avant.q || "", etat = avant.etat || "pas", attente = !!avant.attente && !avant.num;
    let tpFini = !!avant.fini, tpQ = avant.tp ? (avant.q || "") : "", tpMin = avant.min || 30;   // 04/12/2026 : arrêt sur un TP
    const ov = document.createElement("div"); ov.className = "dv-ov";
    const jour = new Date(s.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const rS = ctx.S().rythme[ctx.chapIdDe(ch)];
    const abs = absentA(rS, s.t), nj = absentNJ(rS, s.t);   // absence notée par le professeur (27/11/2026) ; non justifiée (18/12/2026)
    const RA = rattrapageDu(rS, (docDe(ch) || {}).liste, s.t);   // 18/12/2026 : rattrapage d'absence non justifiée compris dans ce devoir
    const jj = t => new Date(+t).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" });
    const rDates = Object.keys(RA.rattr).map(jj).join(", ");
    const dessine = () => {
      const x = pieces.find(y => y.num === num), arret = attente ? { attente: true } : x && x.tp && !x.parties ? { num, tp: true, fini: tpFini, ...(tpFini ? {} : { q: tpQ, min: tpMin }) } : x && x.parties ? { num, q: q || depart(x) } : { num, etat };
      let dv = calculer(ch, e, arret, RA.min);
      if (RA.min && dv.type !== "travail") dv = calculer(ch, e, arret);   // rien à rattraper dans le dossier (tout attend la vérification, ou fini)
      const avecR = RA.min > 0 && dv.type === "travail";
      /* 04/12/2026 : créneau partagé cours + TP : si le TP n'est pas fini, le travail du soir est de finir le TP */
      const sTP = tpDuCreneau(ctx.S().rythme[ctx.chapIdDe(ch)], s.t), rTP = sTP && reponse(ch, sTP.t);
      if (sTP && !abs && (!rTP || rTP.type === "travail")) dv = { type: "libre", min: 0, taches: [{ quoi: "Ce soir, ton seul travail est de finir le TP (voir « Mon travail à faire »). Rien de plus sur le dossier.", min: 0, complet: false }] };
      ov.innerHTML = `<div class="dv-box" role="dialog" aria-modal="true" aria-label="Où t'es-tu arrêté ?">
        ${nj ? `<h2>📝 Tu n'étais pas en cours le ${esc(jour)}</h2>
        <p class="dv-sous">${esc(ch.titre)}. <b>Absence non justifiée</b> : le cours a avancé sans toi et la date de l'évaluation ne change pas. Ton travail comprend donc le <b>rattrapage de ce cours</b>${avecR ? " (environ " + RA.min + " min)" : ""} en plus du travail habituel. Il sera vérifié au début de la prochaine séance et compte dans ta note d'investissement, comme un devoir normal. Indique où tu en es.</p>`
        : abs ? `<h2>📝 Tu n'étais pas en cours le ${esc(jour)}</h2>
        <p class="dv-sous">${esc(ch.titre)}. Cette séance ne compte pas contre toi dans ta note d'investissement. Ta jauge, elle, continue d'avancer (la date de l'évaluation ne change pas) : voici un rattrapage de 20 à 30 min pour revenir à jour. Indique où tu en es.</p>`
        : `<h2>📝 Fin de séance : où t'es-tu arrêté ?</h2>
        <p class="dv-sous">${esc(ch.titre)} · séance du ${esc(jour)}. Ta réponse fait avancer ta jauge (en clair, jusqu'à la vérification par ton professeur) et sert à calculer ton travail pour la prochaine séance. Indique bien la prochaine question à faire.${avecR ? ` <b>Ton travail comprend aussi la suite du rattrapage de ton absence (${esc(rDates)}) : environ ${RA.min} min.</b>` : ""}</p>`}
        <label for="dv-p">Je travaille sur</label>
        <select id="dv-p">${pieces.map(y => `<option value="${esc(y.num)}"${!attente && y.num === num ? " selected" : ""}>${esc(libelle(y))}</option>`).join("")}
          <option value="__attente"${attente ? " selected" : ""}>J'ai fini ce que j'avais commencé : j'attends la vérification du professeur</option></select>
        ${attente || !x ? "" : x.tp && !x.parties ? `<label>Où en es-tu dans le TP ?</label><div class="dv-et">${[["non", "Il me reste une partie à finir"], ["oui", "J'ai fini le TP"]].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${(k === "oui") === tpFini}">${l}</button>`).join("")}</div>
          ${tpFini ? "" : `<label for="dv-tq">Prochaine question à faire</label><input id="dv-tq" maxlength="12" placeholder="ex. C3" value="${esc(tpQ)}" style="width:100%;font:inherit;padding:9px 10px;border:1px solid var(--grid,#D8E0EA);border-radius:8px;box-sizing:border-box">
          <label>Il te reste environ</label><div class="dv-et">${[15, 30, 45, 60].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === tpMin}">${m === 60 ? "1 h" : m + " min"}</button>`).join("")}</div>`}
          <p class="dv-sous" style="margin-top:8px">Les mesures sont faites en classe : le reste (exploitation, courbes sur Excel, conclusion) se finit chez toi. Ton compte rendu est individuel, même en binôme.</p>`
          : x.parties ? `<label for="dv-q">Prochaine question à faire</label><select id="dv-q">${questions(x).map(y => `<option value="${y.q}"${y.q === (q || depart(x)) ? " selected" : ""}>${y.q} (partie ${y.partie})</option>`).join("")}<option value="fini"${q === "fini" ? " selected" : ""}>${x.tp ? "J'ai fini le TP" : "J'ai fini l'activité"}</option></select>`
          : x.corrige ? `<label>Où en es-tu ?</label><div class="dv-et">${[["pas", "Pas commencé"], ["commence", "Commencé, pas fini"], ["fini", "Fini"]].map(([k, l]) => `<button type="button" data-e="${k}" aria-pressed="${etat === k}">${l}</button>`).join("")}</div>`
          : `<p class="dv-sous" style="margin-top:8px">Le site suit cette pièce tout seul (en ligne) : rien d'autre à indiquer.</p>`}
        <div class="dv-prev"><b>${abs && !nj ? "Ton rattrapage" : avecR ? "Ton travail pour la prochaine séance, rattrapage compris" : "Ton travail pour la prochaine séance"}${dv.min ? " : environ " + (dv.min >= 60 ? heures(dv.min / 60) : dv.min + " min") : ""}</b><ul>${dv.taches.map(t => `<li>${esc(texteTache(t))} <span class="dv-d">(≈ ${t.min} min)</span></li>`).join("")}</ul></div>
        <p class="dv-sous">Les coups de pouce sont sur le site, comme en classe.${abs && !nj ? " Ce rattrapage n'est pas noté." : " Ton professeur vérifiera au début de la prochaine séance."}${avecR && RA.total > RA.min ? " La suite du rattrapage s'ajoutera à ton prochain devoir." : ""}</p>
        <div class="dv-btns">${modif ? "" : `<button type="button" class="dv-plus">Plus tard</button>`}<button type="button" class="dv-ok">${modif ? "Enregistrer" : "Valider"}</button></div></div>`;
      ov.querySelector("#dv-p").onchange = ev => { const v = ev.target.value; attente = v === "__attente"; if (!attente) { num = v; q = ""; etat = "pas"; } dessine(); };
      const sq = ov.querySelector("#dv-q"); if (sq) sq.onchange = ev => { q = ev.target.value; dessine(); };
      ov.querySelectorAll("[data-e]").forEach(b => b.onclick = () => { etat = b.dataset.e; dessine(); });
      ov.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { tpFini = b.dataset.f === "oui"; dessine(); });
      ov.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { tpMin = +b.dataset.m; dessine(); });
      const iq = ov.querySelector("#dv-tq"); if (iq) { iq.oninput = ev => { tpQ = ev.target.value.toUpperCase().replace(/\s+/g, ""); ev.target.value = tpQ; ov.querySelector(".dv-ok").disabled = !tpQ; };
        iq.onchange = () => { const pos = iq.selectionStart; dessine(); const j = ov.querySelector("#dv-tq"); if (j) { j.focus(); j.setSelectionRange(pos, pos); } }; }
      if (x && x.tp && !x.parties && !tpFini && !tpQ) ov.querySelector(".dv-ok").disabled = true;
      const pl = ov.querySelector(".dv-plus"); if (pl) pl.onclick = () => { reporte.add(ch.titre + s.t); fermer(); toast("D'accord : la question reviendra à ta prochaine connexion."); };
      ov.querySelector(".dv-ok").onclick = async ev => { ev.target.disabled = true; await enregistrer(c, ch, s, arret, abs && !nj && dv.type === "travail" ? { ...dv, type: "rattrapage" } : dv, avecR ? RA.rattr : null); fermer(); };
    };
    const fermer = () => { ov.remove(); document.body.style.overflow = ""; ouvert = false; ctx.render(); };
    dessine(); document.body.appendChild(ov); document.body.style.overflow = "hidden";
  }
  /* ================= Fin de TP (04/12/2026) =================
     Les mesures sont toujours finies en classe : ce qui reste (exploitation, courbes Excel, conclusion) se finit à la maison.
     L'élève écrit la prochaine question à faire et estime ce qu'il lui reste. Devoir « À vérifier » par le professeur
     (fait / en partie / pas fait), à la séance de cours suivante. Pas de « sans réponse » automatique pour un TP. */
  function tpDe(ch, s){
    const e = ctx.etatEleve(ch); const L = ((e && e.items) || (ch.rythme.items || [])).filter(x => x.tp); if (!L.length) return null;
    return (s && s.num && L.find(x => x.num === s.num)) || L.find(x => !x.fait) || L[L.length - 1];
  }
  function fenetreTP(c, ch, s, modif){
    const x = tpDe(ch, s); if (!x) return;
    ouvert = true;
    const av = (reponse(ch, s.t) || {}).tpArret || {};
    let fini = !!av.fini, q = av.q || "", min = av.min || 30;
    const ov = document.createElement("div"); ov.className = "dv-ov";
    const jour = new Date(s.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const dessine = () => {
      ov.innerHTML = `<div class="dv-box" role="dialog" aria-modal="true" aria-label="Où en es-tu dans le TP ?">
        <h2>🧪 Fin de TP : où en es-tu ?</h2>
        <p class="dv-sous">${esc(x.titre || x.num)} · séance du ${esc(jour)}. Les mesures sont faites : ce qui reste (exploitation, courbes sur Excel, conclusion) se termine chez toi. Ton compte rendu est individuel, même en binôme. Ta réponse fait avancer ta jauge (en clair, jusqu'au corrigé du TP).</p>
        <div class="dv-et">${[["non", "Il me reste une partie à finir"], ["oui", "J'ai fini le TP"]].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${(k === "oui") === fini}">${l}</button>`).join("")}</div>
        ${fini ? "" : `<label for="dv-tq">Prochaine question à faire</label><input id="dv-tq" maxlength="12" placeholder="ex. C3" value="${esc(q)}" style="width:100%;font:inherit;padding:9px 10px;border:1px solid var(--grid,#D8E0EA);border-radius:8px;box-sizing:border-box">
        <label>Il te reste environ</label><div class="dv-et">${[15, 30, 45, 60].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === min}">${m === 60 ? "1 h" : m + " min"}</button>`).join("")}</div>`}
        <div class="dv-prev"><b>${fini ? "Rien à finir pour ce TP" : "Ton travail pour la prochaine séance : environ " + min + " min"}</b>${fini ? `<p style="margin:6px 0 0">Ton professeur débloquera le corrigé au cours suivant.</p>` : `<ul><li>${esc(texteTache(tacheTP(x, q, min)))} <span class="dv-d">(≈ ${min} min)</span></li></ul>`}</div>
        <p class="dv-sous">${fini ? "" : "Les coups de pouce du TP sont sur le site. Ton professeur vérifiera ton compte rendu au début de la prochaine séance."}</p>
        <div class="dv-btns">${modif ? "" : `<button type="button" class="dv-plus">Plus tard</button>`}<button type="button" class="dv-ok"${!fini && !q.trim() ? " disabled" : ""}>${modif ? "Enregistrer" : "Valider"}</button></div></div>`;
      ov.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { fini = b.dataset.f === "oui"; dessine(); });
      ov.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { min = +b.dataset.m; dessine(); });
      const iq = ov.querySelector("#dv-tq"); if (iq) iq.oninput = ev => { q = ev.target.value.toUpperCase().replace(/\s+/g, ""); ev.target.value = q; ov.querySelector(".dv-ok").disabled = !q;
        const li = ov.querySelector(".dv-prev li"); if (li) li.innerHTML = esc(texteTache(tacheTP(x, q, min))) + ` <span class="dv-d">(≈ ${min} min)</span>`; };
      const pl = ov.querySelector(".dv-plus"); if (pl) pl.onclick = () => { reporte.add(ch.titre + s.t); fermer(); toast("D'accord : la question reviendra à ta prochaine connexion."); };
      ov.querySelector(".dv-ok").onclick = async ev => { ev.target.disabled = true;
        await enregistrerTP(c, ch, s, { num: x.num, fini, ...(fini ? {} : { q, min }) }, fini ? { type: "tpfini", min: 0, taches: [] } : { type: "travail", min, taches: [tacheTP(x, q, min)] }); fermer(); };
    };
    const fermer = () => { ov.remove(); document.body.style.overflow = ""; ouvert = false; ctx.render(); };
    dessine(); document.body.appendChild(ov); document.body.style.overflow = "hidden";
  }
  async function enregistrerTP(c, ch, s, tpArret, dv){
    const prec = reponse(ch, s.t); if (!modifiable(s.t, prec)) { toast(MSG_FERME); return; }
    const S = ctx.S(), id = devoirId(ctx.chapIdDe(ch)), ancien = docDe(ch) || {};
    const ent = { tpArret, taches: dv.taches, min: dv.min, type: dv.type, at: Date.now(), premier: prec ? toMs(prec.premier) || toMs(prec.at) || Date.now() : Date.now() };
    const v = { ...ancien, uid: S.user.uid, pdc: id, type: "devoir", site: c.id, chap: ctx.chapIdDe(ch), titre: "Travail à la maison – " + ch.titre, activite: "",
      nom: S.nom, classe: S.groupe || "", liste: { ...(ancien.liste || {}), [s.t]: ent },
      etape: Object.keys(ancien.liste || {}).length + 1, total: 0, erreurs: 0, termine: false, date: serverTimestamp() };
    ctx.MP()[id] = { ...v, date: Date.now() };
    try { await setDoc(doc(db, "pointsdecours", S.user.uid + "__" + id), v); toast(dv.type === "travail" ? "C'est noté : la fin du TP est dans « Mon travail à faire »." : "C'est noté : TP fini."); }
    catch(_) { toast("Enregistrement impossible, vérifie ta connexion."); }
  }
  /* 11/12/2026 : devoir déjà enregistré en « avance » (facultatif seul) alors que le frein est retiré : recalculé une fois, sans fenêtre */
  const recalcules = new Set();
  function recalculer(c, ch, e, der, refait){
    const cle = ch.titre + der.t; if (recalcules.has(cle) || ctx.S().demo) return null; recalcules.add(cle);
    const dv = refait ? refaire(ch, e, der) : calculer(ch, e, der.arret || {}, rattrMin(der)); if (!dv || dv.type === "avance") return null;
    const S = ctx.S(), id = devoirId(ctx.chapIdDe(ch)), ancien = docDe(ch) || {}, vieux = (ancien.liste || {})[der.t] || {};
    const ent = { ...vieux, taches: dv.taches, min: dv.min, type: dv.type, recalcule: Date.now() };
    const v = { ...ancien, liste: { ...(ancien.liste || {}), [der.t]: ent }, ...(ancien.dernier && ancien.dernier.t === der.t ? { dernier: { ...ancien.dernier, ...ent } } : {}), date: serverTimestamp() };
    ctx.MP()[id] = { ...v, date: Date.now() };
    setDoc(doc(db, "pointsdecours", S.user.uid + "__" + id), v).then(() => ctx.render()).catch(() => {});
    return { ...der, ...ent };
  }
  async function enregistrer(c, ch, s, arret, dv, rattr){
    const prec = reponse(ch, s.t); if (!modifiable(s.t, prec)) { toast(MSG_FERME); return; }
    const S = ctx.S(), id = devoirId(ctx.chapIdDe(ch)), ancien = docDe(ch) || {};
    const ent = { arret, taches: dv.taches, min: dv.min, type: dv.type, at: Date.now(), premier: prec ? toMs(prec.premier) || toMs(prec.at) || Date.now() : Date.now(), ...(rattr && Object.keys(rattr).length ? { rattr } : {}), ...(arret.tp ? { tpArret: { num: arret.num, fini: !!arret.fini, ...(arret.fini ? {} : { q: arret.q, min: arret.min }) } } : {}) };
    const v = { uid: S.user.uid, pdc: id, type: "devoir", site: c.id, chap: ctx.chapIdDe(ch), titre: "Travail à la maison – " + ch.titre, activite: "",
      nom: S.nom, classe: S.groupe || "", liste: { ...(ancien.liste || {}), [s.t]: ent }, dernier: { t: s.t, ...ent },
      etape: Object.keys(ancien.liste || {}).length + 1, total: 0, erreurs: 0, termine: false, date: serverTimestamp() };
    ctx.MP()[id] = { ...v, date: Date.now() };
    try { await setDoc(doc(db, "pointsdecours", S.user.uid + "__" + id), v); toast("C'est noté : ton travail est dans « Mon travail à faire »."); }
    catch(_) { toast("Enregistrement impossible, vérifie ta connexion."); }
  }
  /* Encadré « Mon travail à faire » (dans la jauge du dossier) */
  function bloc(c, ch, e){
    if (TOUR && TOUR.gerer(ch)) return TOUR.bloc(c, ch, e);
    if (!ch.rythme || !ch.rythme.devoirs || !ctx.eleveRev()) return "";
    const r = ctx.S().rythme[ctx.chapIdDe(ch)]; if (!r) return "";
    const s = derniereSeance(r), d = docDe(ch), lst = (e.maison || []);
    /* 04/12/2026 : devoir de dossier et devoir de fin de TP affichés chacun (un « TP fini » ne cache plus le devoir du dossier) */
    const estTP = x => !!(x.tpArret && !x.arret);
    const lD = lst.filter(x => !x.sansReponse && !estTP(x));
    let der = lD[lD.length - 1];
    if (der && der.type === "avance" && !e.frein && s && der.t >= s.t && !(der.taches || []).some(t => t.prof)) der = recalculer(c, ch, e, der) || der;
    else if (der && der.type === "travail" && s && der.t >= s.t && redonne(e, der)) der = recalculer(c, ch, e, der, true) || der;   // 16/12/2026
    const sT = derniereSeanceTP(r), lT = lst.filter(x => x.type === "travail" && x.tpArret && !x.arret), derT = lT[lT.length - 1];
    const tpAff = derT && (!s || derT.t >= s.t) && derT.statut !== "fait";
    const manqueTP = sT && Date.now() - sT.t < 5 * 864e5 && !reponse(ch, sT.t) && tpDe(ch, sT);
    const manque = s && !reponse(ch, s.t);
    const M = ctx.MAISON;
    let h = `<div class="dv-bloc"><div class="dv-h"><b>📝 Mon travail à faire</b>`;
    let hTP = "";
    if (tpAff) hTP = `<p style="margin:8px 0 2px"><b>🧪 Fin de TP</b> <span class="dv-d">donnée le ${esc(new Date(derT.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))} · environ <b>${derT.min} min</b></span></p><ul>${(derT.taches || []).map(t => `<li>${esc(texteTache(t))}</li>`).join("")}</ul><p class="dv-d">Ton professeur vérifiera ton compte rendu au début de la prochaine séance.${modifiable(derT.t, reponse(ch, derT.t)) ? ` <button type="button" class="dv-lien" data-dv-modiftp="${derT.t}">modifier</button>` : ""}</p>`;
    if (manqueTP) hTP += `<button type="button" class="dv-lien" data-dv-tp="${sT.t}">➜ Dire où j'en suis dans le TP</button><br>`;
    if (der && (!s || der.t >= s.t)) {
      const jour = new Date(der.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      h += `<span class="dv-d">donné le ${esc(jour)}${der.min ? ` · environ <b>${der.min} min</b>` : ""}</span></div><ul>${(der.taches || []).map(t => `<li>${esc(texteTache(t))} <span class="dv-d">(≈ ${t.min} min)</span></li>`).join("")}</ul>
        ${der.rattr && rattrMin(der) ? `<p class="dv-d"><b>Rattrapage compris : environ ${rattrMin(der)} min</b> (absence non justifiée du ${esc(Object.keys(der.rattr).map(x => new Date(+x).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" })).join(", "))}).</p>` : ""}
        ${der.type === "travail" ? `<p class="dv-d">Ton professeur le vérifiera au début de la prochaine séance.</p>` : der.type === "rattrapage" ? `<p class="dv-d">Rattrapage de ton absence : pas noté, mais il te remet à jour.</p>` : ""}
        ${!der.taches || !der.taches.some(t => t.prof) ? !modifiable(der.t, reponse(ch, der.t)) ? "" : `<button type="button" class="dv-lien" data-dv-modif>Je me suis trompé : modifier où je me suis arrêté</button>` : `<p class="dv-d">Devoir donné par ton professeur.</p>`}`;
    } else h += `</div><p class="dv-d">${manque || hTP ? "" : "Pas encore de travail : il sera calculé à la fin de la prochaine séance, quand ton professeur la cochera."}</p>`;
    if (hTP) h = h.replace(/(<b>📝 Mon travail à faire<\/b>[\s\S]*?<\/div>)/, "$1" + hTP);
    if (manque) h += `<button type="button" class="dv-lien" data-dv-dire>${absentA(r, s.t) ? "➜ Absent à la dernière séance : voir mon rattrapage" : "➜ Dire où je me suis arrêté à la dernière séance"}</button>${absentA(r, s.t) && !absentNJ(r, s.t) ? "" : `<p class="dv-d" style="color:#C0392B">Sans réponse avant le prochain cours, cette séance compte comme un devoir non fait.</p>`}`;
    if (e.absences && e.absences.length) h += `<p class="dv-d">Absence${e.absences.length > 1 ? "s" : ""} notée${e.absences.length > 1 ? "s" : ""} : ${e.absences.map(t => esc(new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" }))).join(", ")} · ces séances ne comptent pas dans ta régularité.</p>`;
    const vus = lst.filter(x => x.evaluable && x.suiv && M[x.statut]).slice(-4);
    if (vus.length) h += `<p class="dv-d">Derniers devoirs : ${vus.map(x => `<span class="dv-st" style="color:${M[x.statut].couleur};background:${M[x.statut].fond}">${esc(new Date(x.t).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" }))} · ${esc(M[x.statut].lib)}</span>`).join(" ")}${e.apprenti ? " · alternant : le travail à la maison ne compte pas dans ta note" : ""}</p>`;
    return h + `</div>`;
  }
  function brancher(box, c, ch){
    if (TOUR && TOUR.gerer(ch)) return TOUR.brancher(box, c, ch);
    const S = ctx.S(), r = S.rythme[ctx.chapIdDe(ch)], s = derniereSeance(r);
    const a = box.querySelector("[data-dv-dire]"); if (a && s) a.onclick = () => { reporte.delete(ch.titre + s.t); fenetre(c, ch, s); };
    const m = box.querySelector("[data-dv-modif]"); if (m && s) m.onclick = () => fenetre(c, ch, s, true);
    const sT = derniereSeanceTP(r);
    const a2 = box.querySelector("[data-dv-tp]"); if (a2 && sT) a2.onclick = () => { reporte.delete(ch.titre + sT.t); fenetreTP(c, ch, sT); };
    const m2 = box.querySelector("[data-dv-modiftp]"); if (m2) m2.onclick = () => { const t = +m2.dataset.dvModiftp, s2 = ((r && r.seances) || []).map(x => ({ t: toMs(x.t), num: x.num || null, tp: !!x.tp })).find(x => x.t === t) || sT; if (s2) fenetreTP(c, ch, s2, true); };
  }
  /* 18/12/2026 : rappel à l'ouverture du site (accueil et page du dossier) tant que le rattrapage d'une absence non justifiée
     n'est pas fait : réponse à donner, ou devoir avec rattrapage pas encore vérifié. */
  function rappel(c, ch){
    if (!ch || !ch.rythme || !ch.rythme.devoirs || ch.rythme.tournants || !ctx.eleveRev() || ctx.S().demo) return null;
    const r = ctx.S().rythme[ctx.chapIdDe(ch)]; if (!r) return null;
    const s = derniereSeance(r); let e = null; try { e = ctx.etatEleve(ch); } catch(_) {}
    const jj = t => new Date(+t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const box = document.createElement("section"); box.className = "rap-ligne"; box.setAttribute("role", "status");
    if (s && absentNJ(r, s.t) && !reponse(ch, s.t)) {
      box.innerHTML = `<b class="rap-t">Rattrapage à faire : absence du ${esc(jj(s.t))}</b><p>Le cours a avancé sans toi et l'évaluation reste à la même date. Indique où tu en es : le site te donne ton travail, rattrapage compris. Sans réponse avant le prochain cours, ce devoir compte comme non fait.</p><button type="button" class="rap-btn" data-dv-r>Voir mon rattrapage</button>`;
      box.querySelector("[data-dv-r]").onclick = () => { reporte.delete(ch.titre + s.t); fenetre(c, ch, s); };
      return box;
    }
    const lst = ((e && e.maison) || []).filter(x => x.rattr && rattrMin(x) && x.type === "travail" && x.statut === "attente");
    const der = lst[lst.length - 1]; if (!der) return null;
    box.innerHTML = `<b class="rap-t">Rattrapage à faire avant le prochain cours (≈ ${rattrMin(der)} min compris dans ton devoir)</b><ul>${(der.taches || []).map(t => `<li>${esc(texteTache(t))} <span class="rap-d">(≈ ${t.min} min)</span></li>`).join("")}</ul><p>Il est vérifié au début de la prochaine séance et compte dans ta note d'investissement.</p>`;
    return box;
  }
  return { css: DEVOIRS_CSS, verifier, bloc, brancher, rappel };
}
