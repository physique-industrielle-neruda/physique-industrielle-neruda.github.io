/* Tournée de vérification du dossier papier (01/12/2026), appli professeur.
   La caméra reste ouverte ; l'écran affiche, par-dessus l'image, l'élève à aller voir (par urgence) et les pages à montrer.
   Les repères imprimés (lib/scan-verif.js) permettent de lire chaque page à la volée et de proposer fait / en partie / pas fait.
   C'est toujours le professeur qui valide. Les images ne quittent jamais le téléphone (rien n'est enregistré ni envoyé). */
import * as V from "./lib/scan-verif.js?v=20261201a";

const CSS = `
.tv-ov{position:fixed;inset:0;z-index:50;background:#000;color:#fff;display:flex;flex-direction:column;font-family:inherit}
.tv-cam{position:relative;flex:1;min-height:0;overflow:hidden}
.tv-cam video,.tv-cam canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.tv-haut{position:absolute;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top,0px));background:rgba(31,56,100,.92);border-radius:12px;padding:10px 12px;box-shadow:0 2px 10px rgba(0,0,0,.35)}
.tv-haut .tv-rang{font-size:.8rem;opacity:.85;display:flex;justify-content:space-between;gap:8px}
.tv-haut .tv-nom{font-size:1.45rem;font-weight:700;line-height:1.2}
.tv-haut .tv-quoi{font-size:.95rem;margin-top:2px}
.tv-urg{display:inline-block;margin-top:6px;font-size:.78rem;font-weight:700;padding:2px 8px;border-radius:999px;background:#C55A11}
.tv-urg.devoir{background:#B58A00}.tv-urg.autre{background:#5A6577}
.tv-pages{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.tv-pg{min-width:40px;text-align:center;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.16);font-weight:700;font-size:.9rem}
.tv-pg small{display:block;font-weight:400;font-size:.68rem;opacity:.9}
.tv-pg.ok{background:#3F7A3A}.tv-pg.part{background:#C55A11}.tv-pg.vide{background:#C0392B}.tv-pg.hors{background:rgba(255,255,255,.35);color:#000}
.tv-msg{position:absolute;left:8px;right:8px;bottom:8px;text-align:center;font-size:.95rem;background:rgba(0,0,0,.55);border-radius:10px;padding:6px 10px}
.tv-bas{background:#0B1220;padding:10px 10px calc(10px + env(safe-area-inset-bottom,0px))}
.tv-prop{font-size:.9rem;margin:0 0 8px;opacity:.95}
.tv-btns{display:flex;flex-wrap:wrap;gap:8px}
.tv-btns button{flex:1 1 30%;font:inherit;font-weight:700;border:0;border-radius:10px;padding:12px 8px;cursor:pointer;color:#fff;background:#2A3850}
.tv-btns button.fait{background:#3F7A3A}.tv-btns button.part{background:#C55A11}.tv-btns button.non{background:#C0392B}
.tv-btns button.reco{outline:3px solid #FFD54F;outline-offset:1px}
.tv-btns button.sec{flex:1 1 20%;background:transparent;border:1px solid #5A6577;font-weight:600}
.tv-fin{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;gap:12px}
`;
let cssOk = false;

/* Modèles des chiffres (Arial gras, comme le numéro imprimé) */
let MODELES = null;
function modeles(){
  if (MODELES) return MODELES;
  const bm = [];
  for (let c = 0; c < 10; c++) {
    const cv = document.createElement("canvas"); cv.width = 120; cv.height = 140;
    const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 120, 140);
    x.fillStyle = "#000"; x.font = "bold 100px Arial, Helvetica, sans-serif"; x.fillText(String(c), 10, 110);
    const d = x.getImageData(0, 0, 120, 140).data;
    bm.push({ img: V.gris(d, 120 * 140), w: 120, h: 140 });
  }
  return (MODELES = V.modeles(bm));
}

function bip(){
  try { navigator.vibrate && navigator.vibrate(60); } catch(e) {}
  try { const A = bip.a || (bip.a = new (window.AudioContext || window.webkitAudioContext)());
    const o = A.createOscillator(), g = A.createGain(); o.frequency.value = 880; g.gain.value = 0.08;
    o.connect(g); g.connect(A.destination); o.start(); o.stop(A.currentTime + 0.09); } catch(e) {}
}

/* file : [{ nom, quoi, pages: [n…], urg: "attend"|"devoir"|"autre", urgLib, boutons: [{ lib, cls, statut, fn }] }] */
export function ouvrirTournee(file, { titre = "", fin } = {}){
  if (!cssOk) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); cssOk = true; }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ov = document.createElement("div"); ov.className = "tv-ov";
  ov.innerHTML = `<div class="tv-cam"><video playsinline muted autoplay></video><canvas></canvas><div class="tv-haut"></div><div class="tv-msg"></div></div><div class="tv-bas"></div>`;
  document.body.appendChild(ov);
  const video = ov.querySelector("video"), dessin = ov.querySelector("canvas"), haut = ov.querySelector(".tv-haut"),
    msg = ov.querySelector(".tv-msg"), bas = ov.querySelector(".tv-bas");
  let i = 0, flux = null, actif = true, lues = new Map(), hist = [], occupe = false, faits = 0;
  const petit = document.createElement("canvas"), grand = document.createElement("canvas");
  const M = modeles();

  const fermer = () => { actif = false; if (flux) flux.getTracks().forEach(t => t.stop()); ov.remove(); if (fin) fin(); };

  const pagesHtml = e => {
    const vues = [...lues.keys()].filter(n => !e.pages.includes(n));
    return (e.pages.length ? e.pages : []).concat(vues).map(n => { const r = lues.get(n), hors = !e.pages.includes(n);
      const cls = !r ? "" : hors ? "hors" : r.blocs === 0 ? "" : r.remplis === r.blocs ? "ok" : r.remplis ? "part" : "vide";
      const sous = !r ? "" : r.blocs ? r.remplis + "/" + r.blocs : "lue";
      return `<span class="tv-pg ${cls}">${r ? "✓ " : ""}p. ${n}${sous ? `<small>${sous}${hors ? " · autre" : ""}</small>` : ""}</span>`; }).join("");
  };
  const afficher = () => {
    if (i >= file.length) { finir(); return; }
    const e = file[i];
    const plage = e.pages.length ? (e.pages.length > 1 ? "pages " + e.pages[0] + " à " + e.pages[e.pages.length - 1] : "page " + e.pages[0]) : "pages : regarde le dossier";
    haut.innerHTML = `<div class="tv-rang"><span>${i + 1} / ${file.length}</span><span>${esc(titre)}</span></div>
      <div class="tv-nom">${esc(e.nom)}</div><div class="tv-quoi">${esc(e.quoi)} · <b>${esc(plage)}</b></div>
      ${e.urgLib ? `<span class="tv-urg ${e.urg}">${esc(e.urgLib)}</span>` : ""}<div class="tv-pages">${pagesHtml(e)}</div>`;
    const P = V.proposition([...lues.entries()].filter(([n]) => e.pages.includes(n)).map(([, r]) => r));
    const reco = !lues.size ? null : P.statut;
    const libP = { fait: "tout semble rempli", partiel: "rempli en partie", non: "rien d'écrit sur les lignes de réponse", inconnu: "pas de ligne de réponse repérée : regarde toi-même" }[P.statut];
    const manque = e.pages.filter(n => !lues.has(n));
    bas.innerHTML = `<p class="tv-prop">${lues.size ? `Proposition : <b>${libP}</b>${P.b ? ` (${P.r}/${P.b} réponses)` : ""}${manque.length ? ` · reste à montrer : p. ${manque.join(", ")}` : ""}` : "Tourne les pages sous le téléphone : chacune se coche toute seule."} L'outil voit seulement si c'est rempli, pas si c'est juste.</p>
      <div class="tv-btns">${e.boutons.map((b, k) => `<button class="${b.cls}${reco && (b.statut === reco || (b.statuts || []).includes(reco)) ? " reco" : ""}" data-k="${k}">${esc(b.lib)}</button>`).join("")}</div>
      <div class="tv-btns" style="margin-top:8px"><button class="sec" data-x="passer">Passer</button><button class="sec" data-x="relire">Relire les pages</button><button class="sec" data-x="fermer">Fermer</button></div>`;
    bas.querySelectorAll("[data-k]").forEach(b => b.onclick = async () => { if (occupe) return; occupe = true;
      b.textContent = "…"; try { await e.boutons[+b.dataset.k].fn(); faits++; } catch(x) {} occupe = false; suivant(); });
    bas.querySelector('[data-x="passer"]').onclick = () => suivant();
    bas.querySelector('[data-x="relire"]').onclick = () => { lues = new Map(); afficher(); };
    bas.querySelector('[data-x="fermer"]').onclick = fermer;
  };
  const suivant = () => { i++; lues = new Map(); hist = []; afficher(); };
  const finir = () => {
    actif = false; if (flux) flux.getTracks().forEach(t => t.stop());
    ov.innerHTML = `<div class="tv-fin"><div style="font-size:2.2rem">✅</div><b style="font-size:1.3rem">Tournée terminée</b><p>${faits} validation${faits > 1 ? "s" : ""} enregistrée${faits > 1 ? "s" : ""} sur ${file.length} élève${file.length > 1 ? "s" : ""} à voir.</p><div class="tv-btns" style="width:100%;max-width:360px"><button class="fait" id="tvok">Revenir au tableau de bord</button></div></div>`;
    ov.querySelector("#tvok").onclick = () => { ov.remove(); if (fin) fin(); };
  };

  /* --------- caméra et lecture des pages --------- */
  const cadre = () => { const vw = video.videoWidth, vh = video.videoHeight, cw = dessin.clientWidth, ch = dessin.clientHeight;
    const s = Math.min(cw / vw, ch / vh); return { s, ox: (cw - vw * s) / 2, oy: (ch - vh * s) / 2 }; };
  const tracer = (coins, couleur) => {
    const dpr = window.devicePixelRatio || 1; dessin.width = dessin.clientWidth * dpr; dessin.height = dessin.clientHeight * dpr;
    const x = dessin.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, dessin.width, dessin.height);
    if (!coins) return; const { s, ox, oy } = cadre();
    const P = [coins[0], coins[1], coins[3], coins[2]].map(([a, b]) => [ox + a * s, oy + b * s]);
    x.strokeStyle = couleur; x.lineWidth = 4; x.beginPath(); P.forEach(([a, b], k) => k ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.stroke();
  };
  const boucle = () => {
    if (!actif) return;
    if (video.readyState < 2 || i >= file.length) { setTimeout(boucle, 200); return; }
    const vw = video.videoWidth, vh = video.videoHeight, k = vw / 480, w = 480, h = Math.round(vh / k);
    petit.width = w; petit.height = h; const cx = petit.getContext("2d", { willReadFrequently: true }); cx.drawImage(video, 0, 0, w, h);
    const g = V.gris(cx.getImageData(0, 0, w, h).data, w * h);
    const r = V.trouverPage(g, w, h);
    if (!r) { hist = []; tracer(null); msg.textContent = "Cadre une page entière : les 4 petits carrés noirs doivent être dans l'image."; setTimeout(boucle, 120); return; }
    const coins = r.coins.map(([a, b]) => [a * k, b * k]);
    hist.push(coins); if (hist.length > 3) hist.shift();
    const diag = Math.hypot(vw, vh), stable = hist.length === 3 && hist.every(c => c.every(([a, b], j) => Math.hypot(a - coins[j][0], b - coins[j][1]) < diag * 0.012));
    tracer(coins, stable ? "#3F7A3A" : "#FFD54F");
    if (!stable) { msg.textContent = "Ne bouge plus…"; setTimeout(boucle, 100); return; }
    /* image pleine résolution */
    grand.width = vw; grand.height = vh; const gx = grand.getContext("2d", { willReadFrequently: true }); gx.drawImage(video, 0, 0);
    const G = V.gris(gx.getImageData(0, 0, vw, vh).data, vw * vh);
    let lu = null, H = null;
    for (const rot of [false, true]) { H = V.homoPage(coins, rot); lu = V.lireNumero(V.redresser(G, vw, vh, H, V.ZONE_NUM, 10), M); if (lu) break; }
    if (!lu) { msg.textContent = "Numéro de page illisible : approche un peu ou évite les reflets."; setTimeout(boucle, 150); return; }
    if (lues.has(lu.n)) { msg.textContent = "Page " + lu.n + " déjà lue : tourne la page."; setTimeout(boucle, 250); return; }
    const an = V.analyserPage(V.redresser(G, vw, vh, H, { x: 0, y: 0, w: V.PAGE.w, h: V.PAGE.h }, 4));
    lues.set(lu.n, an); bip(); hist = [];
    const e = file[i];
    msg.textContent = "Page " + lu.n + (e.pages.length && !e.pages.includes(lu.n) ? " (hors de « " + e.quoi + " »)" : "") + " : " + (an.blocs ? an.remplis + " réponse" + (an.remplis > 1 ? "s" : "") + " sur " + an.blocs : "pas de ligne de réponse repérée");
    afficher(); setTimeout(boucle, 600);
  };

  afficher();
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(s => { if (!actif) { s.getTracks().forEach(t => t.stop()); return; } flux = s; video.srcObject = s; video.play().catch(() => {}); boucle(); })
      .catch(() => { msg.textContent = "Caméra indisponible : la tournée marche quand même, valide à l'œil."; });
  } else msg.textContent = "Caméra indisponible : la tournée marche quand même, valide à l'œil.";
}
