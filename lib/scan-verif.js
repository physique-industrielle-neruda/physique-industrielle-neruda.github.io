/* Vision de la « tournée de vérification » (01/12/2026) — sans bibliothèque, tout se passe dans le téléphone.
   Repères imprimés dans le dossier élève (outil marques.py) : 4 carrés noirs de 5 mm à 5 mm des bords,
   numéro de page (Arial gras 15 pt) en haut au centre. Rien n'est envoyé nulle part.
   1. trouverPage   : repère les 4 carrés dans l'image de la caméra (niveaux de gris réduits)
   2. homographie   : passage page (mm) → image
   3. lireNumero    : lit le numéro de page (comparaison à des modèles de chiffres)
   4. analyserPage  : repère les lignes pointillées de réponse et dit si l'élève a écrit au-dessus
   L'outil dit seulement si c'est REMPLI, jamais si c'est juste. Le professeur valide toujours. */

export const PAGE = { w: 210, h: 297 };
export const COINS_MM = [[7.5, 7.5], [202.5, 7.5], [7.5, 289.5], [202.5, 289.5]];   // centres des carrés : HG, HD, BG, BD
export const ZONE_NUM = { x: 82, y: 2.5, w: 46, h: 9.8 };

/* ---------- niveaux de gris ---------- */
export function gris(rgba, n){
  const g = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return g;
}

function integrale(g, w, h){
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let s = 0;
    for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  return I;
}

/* ---------- 1. les quatre carrés ---------- */
export function trouverPage(g, w, h){
  const r = Math.max(8, Math.round(Math.min(w, h) / 14)), I = integrale(g, w, h), W1 = w + 1;
  const bin = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const m = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
      const v = g[y * w + x]; if (v < m * 0.62 && v < 150) bin[y * w + x] = 1; } }
  /* composantes connexes (union-find) */
  const lab = new Int32Array(w * h), par = [0];
  const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!bin[i]) continue;
    const a = x > 0 ? lab[i - 1] : 0, b = y > 0 ? lab[i - w] : 0;
    if (!a && !b) { par.push(par.length); lab[i] = par.length - 1; }
    else if (a && b) { const ra = find(a), rb = find(b); lab[i] = ra; if (ra !== rb) par[Math.max(ra, rb)] = Math.min(ra, rb); }
    else lab[i] = a || b; }
  const S = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!lab[i]) continue;
    const k = find(lab[i]); let s = S.get(k);
    if (!s) S.set(k, s = { n: 0, sx: 0, sy: 0, sxx: 0, syy: 0, x0: x, x1: x, y0: y, y1: y });
    s.n++; s.sx += x; s.sy += y; s.sxx += x * x; s.syy += y * y;
    if (x < s.x0) s.x0 = x; if (x > s.x1) s.x1 = x; if (y < s.y0) s.y0 = y; if (y > s.y1) s.y1 = y; }
  const cand = [], maxT = Math.min(w, h) / 7;
  for (const s of S.values()) {
    const bw = s.x1 - s.x0 + 1, bh = s.y1 - s.y0 + 1;
    if (bw < 5 || bh < 5 || bw > maxT || bh > maxT || bw / bh > 1.7 || bh / bw > 1.7 || s.n < 0.45 * bw * bh) continue;
    const cx = s.sx / s.n, cy = s.sy / s.n;
    const inertie = (s.sxx / s.n - cx * cx + s.syy / s.n - cy * cy) / s.n;   // carré plein : 1/6 ≈ 0,167
    if (inertie < 0.14 || inertie > 0.215) continue;
    /* anneau autour du carré : doit être clair (pas un morceau de bandeau ou de texte) */
    const m = Math.max(2, Math.round(Math.max(bw, bh) * 0.55)); let nb = 0, nd = 0;
    for (let y = s.y0 - m; y <= s.y1 + m; y += 1) for (let x = s.x0 - m; x <= s.x1 + m; x += 1) {
      if (x >= s.x0 - 1 && x <= s.x1 + 1 && y >= s.y0 - 1 && y <= s.y1 + 1) continue;
      if (x < 0 || y < 0 || x >= w || y >= h) { nb++; nd++; continue; }
      nb++; if (bin[y * w + x]) nd++; }

    if (nd / nb > 0.12) continue;
    cand.push({ x: cx, y: cy, t: Math.sqrt(s.n) });

  }
  if (cand.length < 4) return null;
  const pick = f => cand.reduce((a, b) => f(b) > f(a) ? b : a);
  const HG = pick(c => -(c.x + c.y)), BD = pick(c => c.x + c.y), HD = pick(c => c.x - c.y), BG = pick(c => c.y - c.x);
  const Q = [HG, HD, BG, BD];
  if (new Set(Q).size < 4) return null;
  const ts = Q.map(c => c.t), tmin = Math.min(...ts), tmax = Math.max(...ts);
  if (tmax > 2.2 * tmin) return null;
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const haut = d(HG, HD), bas = d(BG, BD), gau = d(HG, BG), dro = d(HD, BD);
  const rap = (haut + bas) / (gau + dro);
  if (rap < 0.45 || rap > 1.0) return null;
  const tm = (ts[0] + ts[1] + ts[2] + ts[3]) / 4 / ((haut + bas) / 2);   // 5/195 ≈ 0,026
  if (tm < 0.012 || tm > 0.05) return null;
  /* quadrilatère convexe HG → HD → BD → BG */
  const P = [HG, HD, BD, BG]; let sg = 0;
  for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], c = P[(i + 2) % 4];
    const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); if (!sg) sg = Math.sign(z); else if (Math.sign(z) !== sg) return null; }
  return { coins: Q.map(c => [c.x, c.y]), taille: (haut + bas + gau + dro) / 4 };
}

/* ---------- 2. homographie (4 points → 4 points) ---------- */
export function homographie(src, dst){
  const A = [], b = [];
  for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } }
  const s = b.map((v, i) => v / A[i][i]);
  return [s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], 1];
}
const app = (H, x, y) => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };

/* Image redressée d'une zone de la page (mm) à ppmm pixels par mm. H : page (mm) → image source. */
export function redresser(g, w, h, H, zone, ppmm){
  const W = Math.round(zone.w * ppmm), Hh = Math.round(zone.h * ppmm), out = new Uint8Array(W * Hh);
  for (let v = 0; v < Hh; v++) for (let u = 0; u < W; u++) {
    const [x, y] = app(H, zone.x + (u + 0.5) / ppmm, zone.y + (v + 0.5) / ppmm);
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    if (x0 < 0 || y0 < 0 || x0 + 1 >= w || y0 + 1 >= h) { out[v * W + u] = 255; continue; }
    const i = y0 * w + x0;
    out[v * W + u] = (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
  }
  return { img: out, w: W, h: Hh, ppmm };
}

/* Homographie page → image à partir des centres trouvés ; rot180 : page tenue à l'envers */
export function homoPage(coins, rot180){
  const c = rot180 ? [coins[3], coins[2], coins[1], coins[0]] : coins;
  return homographie(COINS_MM, c);
}

/* ---------- 3. numéro de page ---------- */
const NX = 12, NY = 18;
function normaliser(img, w, x0, y0, x1, y1, seuil){
  const v = new Float32Array(NX * NY), bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { let n = 0, d = 0;
    const ya = y0 + j * bh / NY, yb = y0 + (j + 1) * bh / NY, xa = x0 + i * bw / NX, xb = x0 + (i + 1) * bw / NX;
    for (let y = Math.floor(ya); y < Math.ceil(yb); y++) for (let x = Math.floor(xa); x < Math.ceil(xb); x++) { n++; if (img[y * w + x] < seuil) d++; }
    v[j * NX + i] = n ? d / n : 0; }
  let m = 0; v.forEach(a => m += a); m /= v.length; let s = 0; v.forEach((a, k) => { v[k] = a - m; s += v[k] * v[k]; });
  s = Math.sqrt(s) || 1; v.forEach((a, k) => v[k] = a / s);
  return { v, asp: bw / bh };
}
/* Modèles des chiffres : bitmaps (Uint8 gris, noir = encre) fournis par le navigateur (canvas, Arial gras) */
export function modeles(bitmaps){
  return bitmaps.map(({ img, w, h }, ch) => { let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (img[y * w + x] < 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { ch, ...normaliser(img, w, x0, y0, x1, y1, 128) }; });
}
export function lireNumero(z, M){
  const { img, w, h, ppmm } = z;
  let mn = 255, mx = 0; for (const a of img) { if (a < mn) mn = a; if (a > mx) mx = a; }
  if (mx - mn < 60) return null;
  const seuil = (mn + mx) / 2, vu = new Uint8Array(w * h), blocs = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (vu[i] || img[i] >= seuil) continue;
    const pile = [i]; vu[i] = 1; let n = 0, x0 = x, x1 = x, y0 = y, y1 = y;
    while (pile.length) { const k = pile.pop(), kx = k % w, ky = (k - kx) / w; n++;
      if (kx < x0) x0 = kx; if (kx > x1) x1 = kx; if (ky < y0) y0 = ky; if (ky > y1) y1 = ky;
      for (const q of [k - 1, k + 1, k - w, k + w]) { if (q < 0 || q >= w * h || vu[q] || img[q] >= seuil) continue;
        if ((q === k - 1 && kx === 0) || (q === k + 1 && kx === w - 1)) continue; vu[q] = 1; pile.push(q); } }
    const hh = (y1 - y0 + 1) / ppmm;
    if (hh > 2.6 && hh < 6.5 && n > 8 && x0 > 0 && x1 < w - 1 && y0 > 0 && y1 < h - 1) blocs.push({ x0, x1, y0, y1, n }); }
  if (!blocs.length || blocs.length > 3) return null;
  blocs.sort((a, b) => a.x0 - b.x0);
  /* deux chiffres collés par le flou : couper au creux de la projection verticale */
  for (let i = 0; i < blocs.length; i++) { const b = blocs[i], bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
    const k = Math.round(bw / bh / 0.66); if (k < 2) continue;
    const col = []; for (let x = b.x0; x <= b.x1; x++) { let n = 0; for (let y = b.y0; y <= b.y1; y++) if (img[y * w + x] < seuil) n++; col.push(n); }
    const coupes = []; for (let j = 1; j < k; j++) { const c = Math.round(bw * j / k), r = Math.round(bw / k * 0.3);
      let best = c; for (let x = c - r; x <= c + r; x++) if (x > 0 && x < bw - 1 && col[x] < col[best]) best = x; coupes.push(best); }
    const parts = []; let a = 0; coupes.concat([bw]).forEach(c => { parts.push({ x0: b.x0 + a, x1: b.x0 + c - 1, y0: b.y0, y1: b.y1 }); a = c + 1; });
    /* resserrer chaque morceau sur son encre */
    parts.forEach(p => { let y0 = p.y1, y1 = p.y0, x0 = p.x1, x1 = p.x0;
      for (let y = p.y0; y <= p.y1; y++) for (let x = p.x0; x <= p.x1; x++) if (img[y * w + x] < seuil) { if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; }
      Object.assign(p, { x0, x1, y0, y1 }); });
    blocs.splice(i, 1, ...parts); i += parts.length - 1; }
  if (blocs.length > 3) return null;
  const hRef = Math.max(...blocs.map(b => b.y1 - b.y0));
  if (blocs.some(b => b.y1 - b.y0 < hRef * 0.8 || b.x1 <= b.x0)) return null;
  for (let i = 1; i < blocs.length; i++) if ((blocs[i].x0 - blocs[i - 1].x1) / ppmm > 3) return null;
  let txt = "", pire = 1;
  for (const b of blocs) { const t = normaliser(img, w, b.x0, b.y0, b.x1, b.y1, seuil);
    let best = null, bs = -9, second = -9;
    for (const m of M) { let c = 0; for (let k = 0; k < t.v.length; k++) c += t.v[k] * m.v[k];
      c -= 1.2 * Math.abs(t.asp - m.asp); if (c > bs) { second = bs; bs = c; best = m; } else if (c > second) second = c; }
    if (!best || bs < 0.55 || bs - second < 0.04) return null;
    txt += best.ch; pire = Math.min(pire, bs); }
  const n = parseInt(txt, 10);
  return n > 0 && n < 400 ? { n, score: pire } : null;
}

/* Netteté (variance du laplacien) d'une image redressée */
export function nettete(z){
  const { img, w, h } = z; let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x;
    const l = 4 * img[i] - img[i - 1] - img[i + 1] - img[i - w] - img[i + w]; s += l; s2 += l * l; n++; }
  return n ? s2 / n - (s / n) ** 2 : 0;
}

/* ---------- 4. réponses écrites sur les lignes pointillées ---------- */
/* Page entière redressée à 4 px/mm. Les lignes de réponse du dossier sont des bordures pointillées grises
   (20 pt d'interligne ≈ 7 mm), de la marge gauche (ou d'un retrait) jusqu'à la marge droite. */
export function analyserPage(z){
  const { img, w, h, ppmm } = z, mm = v => Math.round(v * ppmm);
  /* fond local : 85e centile par cases de 8 mm, interpolé */
  const C = mm(8), nx = Math.ceil(w / C), ny = Math.ceil(h / C), F = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const hist = new Uint32Array(256); let n = 0;
    for (let y = j * C; y < Math.min(h, (j + 1) * C); y += 2) for (let x = i * C; x < Math.min(w, (i + 1) * C); x += 2) { hist[img[y * w + x]]++; n++; }
    let c = 0, k = 255; for (; k > 0; k--) { c += hist[k]; if (c >= n * 0.15) break; } F[j * nx + i] = k; }
  const D = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const fy = Math.min(ny - 1.001, Math.max(0, y / C - 0.5)), j0 = Math.floor(fy), ty = fy - j0;
    for (let x = 0; x < w; x++) { const fx = Math.min(nx - 1.001, Math.max(0, x / C - 0.5)), i0 = Math.floor(fx), tx = fx - i0;
      const f = (F[j0 * nx + i0] * (1 - tx) + F[j0 * nx + i0 + 1] * tx) * (1 - ty) + (F[(j0 + 1) * nx + i0] * (1 - tx) + F[(j0 + 1) * nx + i0 + 1] * tx) * ty;
      D[y * w + x] = Math.max(0, Math.min(255, f - img[y * w + x])); } }
  /* profil de chaque ligne entre 15 et 196 mm : 60e et 30e centiles de l'écart au fond, couverture */
  const xa = mm(15), xb = mm(196), med = new Float32Array(h), bas = new Float32Array(h), haut = new Float32Array(h), couv = new Float32Array(h);
  const tmp = new Uint8Array(xb - xa);
  for (let y = 0; y < h; y++) { let c = 0;
    for (let x = xa; x < xb; x++) { const d = D[y * w + x]; tmp[x - xa] = d; if (d >= 12) c++; }
    couv[y] = c / (xb - xa); tmp.sort(); med[y] = tmp[Math.floor(tmp.length * 0.6)]; bas[y] = tmp[Math.floor(tmp.length * 0.3)]; haut[y] = tmp[Math.floor(tmp.length * 0.75)]; }
  /* trait vertical qui prolonge la ligne (grille de tableau) au-dessous ou au-dessus */
  const vertical = (y, x, sens, lg = 5.25) => { let n = 0, k = 0;
    for (let t = mm(0.75); t <= mm(lg); t++) { const yy = y + sens * t; if (yy < 0 || yy >= h) return false; k++;
      let m = 0; for (let dx = -1; dx <= 1; dx++) m = Math.max(m, D[yy * w + x + dx]); if (m >= 8) n++; }
    return n >= k * 0.9; };
  /* un bord vertical près d'une extrémité (± 2 mm), au-dessus ou au-dessous */
  const bord = (y, xc) => { for (let x = Math.max(2, xc - mm(3)); x <= Math.min(w - 3, xc + mm(3)); x++) if (vertical(y, x, 1) || vertical(y, x, -1)) return true; return false; };
  const lignes = [], e = 3;
  for (let y = mm(14); y < mm(284); y++) {
    const m = med[y];
    if (m < 8 || couv[y] < 0.3 || m < med[y - 1] || m < med[y + 1]) continue;
    /* fine : propre juste en dessous ; au-dessus, l'élève a peut-être écrit, mais pas un aplat (fond d'encadré) */
    if (Math.max(med[y + e], med[y + e + 1]) > m * 0.5 || couv[y + e + 1] > 0.3) continue;
    if (bas[y - mm(1.5)] > m * 0.6 || bas[y - mm(3)] > m * 0.6) continue;
    if (m > 95 || haut[y] > 48) continue;                  // trait noir, écriture ou texte imprimé : pas une ligne de réponse
    if (lignes.length && y - lignes[lignes.length - 1].y < mm(2)) { const L = lignes[lignes.length - 1]; if (m > L.m) { L.y = y; L.m = m; } continue; }
    lignes.push({ y, m });
  }
  /* étendue horizontale de chaque ligne et encre au-dessus */
  for (const L of lignes) {
    let x0 = xa, x1 = xb - 1; const on = x => D[L.y * w + x] >= 8 || D[(L.y - 1) * w + x] >= 8 || D[(L.y + 1) * w + x] >= 8;
    for (let x = xa; x < xb; x++) { let k = 0; for (let t = 0; t < mm(4) && x + t < xb; t++) if (on(x + t)) k++; if (k >= mm(4) * 0.6) { x0 = x; break; } }
    for (let x = xb - 1; x > x0; x--) { let k = 0; for (let t = 0; t < mm(4) && x - t > x0; t++) if (on(x - t)) k++; if (k >= mm(4) * 0.6) { x1 = x; break; } }
    const ya = L.y - mm(6.0), yb = L.y - mm(0.8); let n = 0, d = 0;
    for (let y = Math.max(0, ya); y < yb; y++) for (let x = x0 + mm(1); x < x1 - mm(1); x++) { n++; if (D[y * w + x] >= 55) d++; }
    /* continuité du trait là où rien n'est écrit juste au-dessus : pointillé (quelques trous) ou trait plein (filet, tableau, encadré) */
    let cont = 0, tot = 0; for (let x = x0; x <= x1; x++) {
      let pro = true; for (let yy = L.y - mm(2); yy < L.y - 1 && pro; yy++) if (D[yy * w + x] >= 40) pro = false;
      if (!pro) continue; tot++; let m = 0; for (let dy = -1; dy <= 1; dy++) m = Math.max(m, D[(L.y + dy) * w + x]); if (m >= 7) cont++; }
    L.cont = tot ? cont / tot : 0;
    L.x0 = x0; L.x1 = x1; L.encre = n ? d / n : 0; L.rempli = L.encre >= 0.006;
    let v = 0; for (let x = x0 + mm(4); x <= x1 - mm(4); x++) if (vertical(L.y, x, 1, 6) || vertical(L.y, x, -1, 6)) { v++; x += mm(3); }
    L.tableau = v >= 2;   // grille intérieure : tableau (un encadré seul, bords aux extrémités, garde ses lignes)
  }
  const ok = lignes.filter(L => (L.x1 - L.x0) / ppmm >= 60 && !L.tableau && L.cont >= 0.77 && L.cont < 0.985);
  const blocs = []; ok.forEach(L => { const b = blocs[blocs.length - 1];
    if (b && L.y - b.lignes[b.lignes.length - 1].y < mm(8.6)) b.lignes.push(L); else blocs.push({ lignes: [L] }); });
  blocs.forEach(b => b.rempli = b.lignes.some(L => L.rempli));
  return { lignes: ok.map(L => ({ y: +(L.y / ppmm).toFixed(1), x0: +(L.x0 / ppmm).toFixed(1), x1: +(L.x1 / ppmm).toFixed(1), encre: +L.encre.toFixed(4), rempli: L.rempli, cont: +L.cont.toFixed(3) })),
    blocs: blocs.length, remplis: blocs.filter(b => b.rempli).length };
}

/* Statut proposé pour une pièce à partir de ses pages lues */
export function proposition(pages){
  let b = 0, r = 0; pages.forEach(p => { b += p.blocs; r += p.remplis; });
  if (!b) return { statut: "inconnu", b, r };
  const f = r / b; return { statut: f >= 0.8 ? "fait" : f >= 0.25 ? "partiel" : "non", b, r };
}
