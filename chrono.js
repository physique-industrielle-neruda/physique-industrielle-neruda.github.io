/* ================= Séances chronométrées (02/12/2026, dossier 2ET « Révisions E4 – électricité ») =================
   Partagé par le site (index.html) et l'appli professeur (prof.html).
   - Catalogue : ch.chrono = { seuils, seances: [{ id, titre, pieces: [{ num, type: "fiche"|"exercice", min, corrige }] }] }
   - Top départ / fin de séance (écrits par le professeur) : deblocages/rythme_<dossier>_<uid>, champ chrono = { S1: { debut, fin } }
   - Fins de pièces (écrites par l'élève) : pointsdecours/<uid>__chrono:<dossier>, champ fins = { "S1:fiche": ms, "<id corrigé>": ms }
   L'élève ouvre lui-même le corrigé d'un exercice (« J'ai terminé l'exercice ») : clé du corrigé enveloppée par la clé du chapitre (wkc). */

export const chronoPdc = chapId => "chrono:" + chapId;
export const pieceId = (s, p) => p.type === "fiche" ? s.id + ":fiche" : p.corrige;

export const CHRONO_ST = {
  attente: { lib: "Pas encore lancé", couleur: "#5A6577", fond: "#EEF1F5" },
  avance:  { lib: "En avance", couleur: "#2E75B6", fond: "#DEEAF6" },
  vert:    { lib: "Dans le temps", couleur: "#3F7A3A", fond: "#E2EFDA" },
  orange:  { lib: "En retard", couleur: "#C55A11", fond: "#FBE5D6" },
  rouge:   { lib: "Très en retard", couleur: "#B3261E", fond: "#F8D7D5" },
  fini:    { lib: "Séance terminée", couleur: "#3F7A3A", fond: "#E2EFDA" }
};

/* Séance à afficher : celle qui tourne (top départ sans fin), sinon la dernière lancée, sinon null */
export function seanceCourante(chrono, prof){
  const ss = (chrono && chrono.seances) || []; let der = null;
  for (const s of ss) { const t = prof && prof[s.id]; if (t && t.debut) { if (!t.fin) return s; der = s; } }
  return der;
}

/* Calcul pour un élève et une séance.
   t = { debut, fin } (ms) ; fins = { pieceId: ms } ; now = ms ; seuils = { vert, orange, suspect }
   Retour : { lance, finie, pieces: [{ num, type, min, reel, maison, suspect, enCours, ecoule }], ecart (min, + = avance), statut, faites } */
export function calculer(s, t, fins, now, seuils){
  seuils = seuils || { vert: 5, orange: 15, suspect: 0.25 };
  fins = fins || {};
  const out = { lance: !!(t && t.debut), finie: !!(t && t.fin), pieces: [], ecart: 0, statut: "attente", faites: 0 };
  if (!out.lance) { s.pieces.forEach(p => out.pieces.push({ ...p, id: pieceId(s, p), reel: null, fait: !!fins[pieceId(s, p)] })); out.faites = out.pieces.filter(p => p.fait).length; return out; }
  const debut = t.debut, finS = t.fin || null, borne = finS ? Math.min(now, finS) : now;
  let depart = debut, sommePrev = 0, sommeReel = 0, courant = null;
  for (const p of s.pieces) {
    const id = pieceId(s, p), f = fins[id];
    const x = { ...p, id, reel: null, maison: false, suspect: false, enCours: false, ecoule: 0, fait: !!f };
    if (f) {
      out.faites++;
      if (f < debut) { x.avant = true; }                                     // fait avant le top départ : pas de chrono
      else if (finS && f > finS) { x.maison = true; }                        // fini après la séance : à la maison, sans chrono
      else {
        x.reel = Math.max(0, (f - depart) / 60000);
        sommePrev += p.min; sommeReel += x.reel;
        if (p.type === "exercice" && x.reel < seuils.suspect * p.min) x.suspect = true;
        depart = f;
      }
    } else if (!courant) {
      courant = x; x.enCours = true; x.ecoule = Math.max(0, (borne - depart) / 60000);
    }
    out.pieces.push(x);
  }
  const depasse = courant ? Math.max(0, courant.ecoule - courant.min) : 0;
  out.ecart = sommePrev - sommeReel - depasse;
  out.courant = courant;
  out.statut = !courant && out.finie ? "fini" : out.ecart > seuils.vert ? "avance" : out.ecart >= -seuils.vert ? "vert" : out.ecart >= -seuils.orange ? "orange" : "rouge";
  out.suspect = out.pieces.some(x => x.suspect);
  return out;
}

export const minTxt = m => m == null ? "–" : m < 1 ? "< 1 min" : Math.round(m) + " min";
export const ecartTxt = e => (e >= 0 ? "+" : "−") + Math.round(Math.abs(e)) + " min";
