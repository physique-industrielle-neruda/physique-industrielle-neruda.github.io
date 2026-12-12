import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
/* Suivi du contrat de co-formation des apprentis (1ETA, 1CIRA) — 11/12/2026
   Rôles : apprenti (compte élève du site), tuteur (compte « tuteur.nom »), professeur référent (compte prof).
   Données Firestore : apprentis/{login}, tuteurs/{uid}, rapports/{login-E|U-bloc}. Contrats et calendriers : apprentis-donnees.json */
let CONTRATS=null,CAL=null;
let ELEVES=[];
/* Enseignements et professeurs : enregistrés dans la fiche Firestore de chaque apprenti (champ ens), pas dans ce fichier public */
const NIV=['–','★','★★','★★★','★★★★'];
const NIVL=['Non mobilisée à ce jour','Non acquis','En cours d\'acquisition','Acquis','Bonne maîtrise'];
const lab=n=>n==null?NIVL[0]:NIVL[Number(n)+1];
const st=n=>n==null?'–':'★'.repeat(Number(n)+1);
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const fd=d=>pad(d.getDate())+'/'+pad(d.getMonth()+1);
const fdl=d=>fd(d)+'/'+d.getFullYear();
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
let START=null;
const DAY=864e5;

/* ---------- contrats ---------- */
const eleve=id=>ELEVES.find(e=>e.id===id);
const filiere=e=>e.tpl==='kenzo'?'CIRA':'ET';
const contrat=e=>CONTRATS[e.tpl];
const ct=id=>eleve(id)||{};
const prenom=e=>e.nom.split(' ').slice(1).join(' ');
function taches(e){const out=[];contrat(e).forEach((c,ci)=>c.t.forEach((t,ti)=>out.push({k:ci+'-'+ti,c:c.c,cn:c.n,act:t[0],t:t[1],r:t[2]})));return out}
const tache=(e,k)=>taches(e).find(x=>x.k===k);
/* Tâches lycée (UFA) notées par chaque enseignement */
/* Toutes les compétences lycée sont proposées à chaque enseignement professionnel (choix du 11/12/2026). Pour restreindre : PARMAT={ET:{'Analyse, diagnostic, maintenance (ADM)':['C17','C18']},kenzo:{'QHSE et communication':['F4','F5']}} */
const PARMAT={};
function tachesMat(tpl,mat){const C=CONTRATS[tpl],sp=PARMAT[tpl]||{},autres=Object.values(sp).flat();const mine=sp[mat];
 return C.map((c,ci)=>({c:c.c,n:c.n,t:c.t.map((t,ti)=>({k:ci+'-'+ti,t:t[1],r:t[2]})).filter(x=>x.r.includes('U'))})).filter(g=>g.t.length&&(mine?mine.includes(g.c):!autres.includes(g.c)))}

/* ---------- calendrier ---------- */
function semaine(d){const m=new Date(d);m.setDate(m.getDate()-((m.getDay()+6)%7));return Math.round((m-START)/(7*DAY))}
const typ=(e,i)=>CAL[e.cal][i]||'E';
const add=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const lundi=i=>add(START,7*i);
function bloc(e,i){const t=typ(e,i);let a=i,b=i;while(a>0&&typ(e,a-1)===t)a--;while(typ(e,b+1)===t&&b<CAL[e.cal].length)b++;const v=add(lundi(b),4);return{t,a,b,du:lundi(a),au:v,txt:'du '+fd(lundi(a))+' au '+fd(v)}}
function attendus(e,d){const i=semaine(d),t=typ(e,i),r=[];
 if(t==='U'&&typ(e,i-1)==='E'){const b=bloc(e,i-1);r.push({v:'E',b,lim:lundi(i),id:e.id+'-E-'+b.a})}
 return r.filter(a=>iso(a.lim)>=DEBUT)}
/* ---------- historique : demandes, échéances, mails ---------- */
let DEBUT='2026-12-11';
const LIEN='https://physique-industrielle-neruda.github.io/apprentis.html';
const PROFMAIL='julien.mascrier@ac-normandie.fr';
function historique(e,d){const L=[],c=ct(e.id),J=iso(d),tut=c.tut||'Tuteur',SUIV=new Set();
 for(let x=parse(DEBUT);x<=d;x=add(x,1)){attendus(e,x).forEach(a=>{if(SUIV.has(a.id))return;SUIV.add(a.id);const r=S.rep.find(z=>z.id===a.id);
  const ech=add(a.lim,a.v==='E'?2:3);L.push({date:iso(a.lim),qui:'Apprenti',dem:a.v==='E'?'Point sur la période en entreprise ('+a.b.txt+')':'Volet lycée ('+a.b.txt+')',ech:iso(ech),fait:r?r.date:null,
   mails:[['[À faire]',iso(a.lim),'apprenti'],...(!r||r.date>iso(ech)?[['[À faire] Rappel',iso(ech),'apprenti']]:[]),...(r?(a.v==='E'?[['[À faire]',r.date,'tuteur'],['[Pour info]',r.date,'toi']]:[['[À faire]',r.date,'toi'],['[Pour info]',r.date,'tuteur']]):[])]})})}
 S.rep.filter(r=>r.sid===e.id&&r.v==='U'&&r.dv<=J).forEach(r=>L.push({date:r.date,qui:'Professeurs ('+r.mat+')',dem:'Évaluer les tâches lycée',ech:r.dv,fait:r.dv,mails:[]}));
 S.rep.filter(r=>r.sid===e.id&&r.v==='E').forEach(r=>{if(r.date>J)return;const ech=iso(add(parse(r.date),7));const done=r.st!=='attente'&&r.dv&&r.dv<=J?r.dv:null;
  if(!L.some(l=>l.dem.includes(r.per)&&l.qui==='Apprenti'))L.push({date:r.date,qui:'Apprenti',dem:(r.v==='E'?'Point sur la période en entreprise (':'Volet lycée (')+r.per+')',ech:r.date,fait:r.date,mails:[]});
  const rel=[];for(let k=1;;k++){const t=iso(add(parse(r.date),7*k));if(t>J||(done&&t>=done))break;rel.push(['[À faire] Rappel',t,r.v==='E'?'tuteur':'toi'])}
  L.push({date:r.date,qui:r.v==='E'?'Tuteur ('+tut+')':'Professeur référent',dem:r.v==='E'?'Évaluer le point entreprise ('+r.per+')':'Valider le volet lycée ('+r.per+', '+r.mat+')',ech,fait:done,refus:r.st==='refuse',
   mails:[...rel,...(done?(r.v==='E'?[['[Pour info]',done,'apprenti'],['[Pour info]',done,'toi']]:[['[Pour info]',done,'apprenti'],['[Pour info]',done,'tuteur']]):[])]})});
 return L.map(l=>({...l,etat:l.fait?(l.fait>l.ech?'tard':'ok'):(J>l.ech?'retard':'cours')})).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0)}
const dest=w=>S.role==='prof'?w:w==='toi'?'professeur':(S.role==='apprenti'&&w==='apprenti')?'toi':(S.role==='tuteur'&&w==='tuteur')?'vous':w;
const ETAT={ok:['ok','Fait'],tard:['tard','Fait en retard'],cours:['cours','En attente'],retard:['retard','Non fait — en retard']};
function rendHisto(e,d,titre,n){const L=historique(e,d);const nb=L.filter(l=>l.etat==='retard').length;
 let h=band(n,titre,nb?` <em>${nb} en retard</em>`:'');
 h+=`<p class="aide">Suivi depuis le ${fdl(parse(DEBUT))}. Chaque demande, qui doit la faire, l'échéance, et les mails envoyés. <span class="hk ok">Fait</span> <span class="hk tard">Fait en retard</span> <span class="hk cours">En attente</span> <span class="hk retard">Non fait — en retard</span></p>`;
 h+=L.length?`<div class="scroll"><table class="t histo"><thead><tr><th>Demandé le</th><th>Demande</th><th>Qui</th><th>Échéance</th><th>État</th><th>Mails envoyés</th></tr></thead><tbody>${L.map(l=>`<tr class="h-${l.etat}"><td class="nw">${fd(parse(l.date))}</td><td>${esc(l.dem)}</td><td>${esc(l.qui)}</td><td class="nw">${fd(parse(l.ech))}</td><td><span class="hk ${l.etat}">${l.refus?'Refusé (à compléter)':ETAT[l.etat][1]}${l.fait?' le '+fd(parse(l.fait)):''}</span></td><td class="mls">${l.mails.filter(m=>m[1]<=iso(d)).map(m=>`<span>${fd(parse(m[1]))} · ${esc(m[0])} → ${esc(dest(m[2]))}</span>`).join('')||'—'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="vide">Aucune demande pour l\'instant.</p>';
 return h}
function prochainRetour(e,d){let i=semaine(d);while(typ(e,i)!=='U'&&i<60)i++;return lundi(i)}

/* ---------- état ---------- */
let S={role:null,sid:null,date:iso(new Date()),rep:[],form:null,visite:2,seulEval:true,syn:null,user:null};
let DICT=null,LISTEN=false;const ED={};
function synDef(){const a=parse(S.date);S.syn={mois:a.getFullYear()+'-'+pad(a.getMonth()+1)}}
synDef();
const save=()=>{};
/* ---------- suggestions par mots-clés ---------- */
const STOP=new Set('dans avec pour sont les des une est ses son aux par sur leur leurs plus tout toute tous elle elles cette celle ceux faire fait fais suis avons avez ont mais donc puis quand comme aussi entre lors'.split(' '));
const SYN={cabl:['racco','canal','pose'],armoi:['racco','mater'],depan:['depan','dysfo','diagn'],panne:['depan','dysfo','diagn'],defau:['diagn','dysfo','depan'],mesur:['mesur','appar'],progr:['progr','confi'],autom:['progr','confi','mater'],param:['param','regla','confi'],varia:['confi','param','regla'],schem:['schem','docum'],plan:['plans','docum'],consi:['habil','preve','secur'],essai:['essai','fonct'],regla:['regla','optim'],regul:['boucl','regul','strat'],boucl:['boucl'],pid:['regla','optim','boucl'],capte:['chain','mesur'],trans:['chain','mesur'],devis:['couts','chiff','offre'],client:['clien','utili'],reuni:['reuni'],compt:['compt','rendu'],chant:['chant','proje']};
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ');
const stems=s=>norm(s).split(' ').filter(w=>w.length>=4&&!STOP.has(w)).map(w=>w.slice(0,5));
function suggerer(e,v,txt){const base=new Set(stems(txt));[...base].forEach(s=>(SYN[s.slice(0,5)]||SYN[s.slice(0,4)]||[]).forEach(x=>base.add(x)));
 if(base.size<2)return[];
 return taches(e).filter(t=>t.r.includes(v)).map(t=>{const ts=new Set(stems(t.t));let sc=0;ts.forEach(x=>{if(base.has(x))sc++});return{t,sc}}).filter(x=>x.sc>=2).sort((a,b)=>b.sc-a.sc).slice(0,6).map(x=>x.t)}

/* ---------- avancement ---------- */
function etat(e){const m={};allRep().filter(r=>r.sid===e.id).sort((a,b)=>a.date<b.date?-1:1).forEach(r=>{for(const k in r.sel){const x=r.sel[k];
 if(r.st!=='refuse'&&x.col&&x.col.n!=='pv'){m[k]={n:x.col.n,src:'Collègue ('+(r.prof||r.mat)+')',date:x.col.date,v:r.v};continue}
 if(r.st==='evalue'){const n=x.ev!==undefined?x.ev:(x.n??null);m[k]={n,src:r.evp,date:r.dv,v:r.v}}
 else if(r.st==='attente'&&!m[k])m[k]={n:null,src:'Déclaré',date:r.date,v:r.v}}});return m}
function allRep(){if(S.role!=='prof')return S.rep;const v=[];(S.camps||[]).filter(c=>c.actif).forEach(c=>(c.apprentis||[]).forEach(a=>{const N=(c.notes||{})[a.sid]||{},sel={};for(const k in N)if(N[k]!=null)sel[k]={ev:N[k]};if(Object.keys(sel).length)v.push({id:'camp-'+c.id+'-'+a.sid,sid:a.sid,v:'U',st:'evalue',evp:'Collègue ('+c.prof+', en cours)',dv:c.rep||S.date,date:c.rep||S.date,sel,per:'',mat:c.mat,prof:c.prof})}));return S.rep.concat(v)}
function jauges(e){const m=etat(e);return contrat(e).map((c,ci)=>{let E=0,U=0,D=0;c.t.forEach((t,ti)=>{const x=m[ci+'-'+ti];if(!x)return;if(x.src==='Déclaré')D++;else if(x.v==='E')E++;else U++});const n=c.t.length;return{c:c.c,n:c.n,tot:n,E,U,D,p:Math.round(100*(E+U)/n)}})}
const total=e=>{const j=jauges(e);const a=j.reduce((s,x)=>s+x.E+x.U,0),b=j.reduce((s,x)=>s+x.tot,0);return Math.round(100*a/b)};

/* ---------- briques de rendu ---------- */
const band=(n,t,extra='')=>`<h2 class="band"><span>${n}.</span> ${esc(t)}${extra}</h2>`;
const lgd=`<p class="lgd"><b>Échelle de validation (IFPRA)</b> — – non mobilisée à ce jour · ★ non acquis · ★★ en cours d'acquisition · ★★★ acquis · ★★★★ bonne maîtrise</p>`;
function rendJauges(e){return `<div class="gauge">${jauges(e).map(j=>`<div class="g"><span class="gc">${esc(j.c)}</span><span class="gn" title="${esc(j.n)}">${esc(j.n)}</span><span class="bar"><i class="be" style="width:${100*j.E/j.tot}%"></i><i class="bu" style="width:${100*j.U/j.tot}%"></i><i class="bd" style="width:${100*j.D/j.tot}%"></i></span><span class="gp">${j.p} %</span></div>`).join('')}
 <p class="key"><i class="be"></i> évalué en entreprise <i class="bu"></i> évalué au lycée (professeurs) <i class="bd"></i> déclaré, en attente</p></div>`}
const niv=(name,cur,dis)=>`<span class="niv">${NIV.map((l,i)=>{const val=i===0?'NE':String(i-1);return`<button type="button" title="${NIVL[i]}" aria-label="${NIVL[i]}" class="${String(cur)===val?'on':''}" data-niv="${esc(name)}" data-val="${val}" ${dis?'disabled':''}>${l}</button>`}).join('')}</span>`;
const statut=r=>r.st==='attente'?'<span class="st w">Chez le tuteur</span>':`<span class="st ok">Évalué — ${esc(r.evp)}</span>`;
const exm=r=>'';

/* ---------- vue apprenti ---------- */
function vueApprenti(){const e=eleve(S.sid),d=parse(S.date),i=semaine(d),t=typ(e,i),att=attendus(e,d);let h='';
 h+=`<details class="mode" ${S.rep.some(r=>r.sid===e.id)?'':'open'}><summary>Comment ça marche ?</summary><div class="modec">
 <p>Ton contrat de co-formation liste les tâches professionnelles à travailler pendant ta formation. Ce site sert à le remplir au fil de l'année, pour que les visites en entreprise soient déjà préparées.</p>
 <ol><li><b>Le lundi de ton retour au lycée</b>, tu reçois un mail. Tu racontes en quelques phrases ce que tu as fait en entreprise (à l'écrit, ou au micro de ton téléphone). Environ 10 minutes.</li>
 <li>Le site te propose les <b>tâches du contrat</b> qui correspondent : ajoute celles qui sont justes, puis envoie.</li>
 <li><b>Ton tuteur</b> reçoit ton point par mail et évalue chaque tâche.</li>
 <li><b>Tes professeurs</b> évaluent la partie lycée avant chaque visite. Tu n'as rien à faire pour ça.</li></ol>
 <p>Tu suis tout ici : l'avancement de ton contrat par compétence et l'historique des demandes. Les mails [À faire] demandent une action ; les mails [Pour info] te tiennent au courant.</p>
 <p><a class="btn s" href="apprentis-fiche-apprenti.pdf" target="_blank" rel="noopener">Télécharger la fiche explicative (PDF)</a></p></div></details>`;
 h+=band(1,'Cette semaine');
 h+=`<div class="sit"><p><b>${t==='U'?'Tu es au lycée':'Tu es en entreprise'}</b> — semaine du ${fd(lundi(i))} au ${fd(add(lundi(i),4))}.</p>`;
 if(!att.length)h+=t==='U'?`<p>Rien à faire sur le site cette semaine. Ton prochain point se fera à ton retour de l'entreprise.</p>`:`<p>Rien à faire sur le site pour l'instant. Retour au lycée le <b>lundi ${fdl(prochainRetour(e,d))}</b> : ce jour-là, tu feras le point sur ta période en entreprise (10 min).</p>`;
 h+='</div>';
 if(att.length){h+=`<table class="t"><thead><tr><th>Rapport attendu</th><th>Période concernée</th><th>À faire pour le</th><th>État</th></tr></thead><tbody>`;
  att.forEach(a=>{const r=S.rep.find(x=>x.id===a.id);h+=`<tr><td><b>Point sur ta période en entreprise</b></td><td>${a.b.txt}</td><td class="nw">${fdl(a.lim)}</td><td>${r?statut(r):`<button class="btn p" data-open="${a.v}|${a.id}|${a.b.txt}">Faire le point</button>`}</td></tr>`});h+='</tbody></table>'}
 if(S.form)h+=formulaire(e);
 h+=band(2,'Avancement de ton contrat')+rendJauges(e);
 const mine=S.rep.filter(r=>r.sid===e.id&&r.v==='E').sort((a,b)=>a.date<b.date?1:-1);
 h+=rendHisto(e,d,'Historique du suivi',3);
 h+=band(4,'Tes rapports');
 h+=mine.length?`<table class="t"><thead><tr><th>Envoyé le</th><th>Volet</th><th>Période</th><th>Tâches</th><th>État</th></tr></thead><tbody>${mine.map(r=>`<tr><td class="nw">${fdl(parse(r.date))}</td><td>${r.v==='E'?'Entreprise':'Lycée'}${r.mat?' · '+esc(r.mat):''}</td><td>${esc(r.per)}${exm(r)}</td><td>${Object.keys(r.sel).length}</td><td>${statut(r)}</td></tr>`).join('')}</tbody></table>`:'<p class="vide">Aucun rapport pour l\'instant.</p>';
 return h}
const liT=t=>`<li><button type="button" class="btn s" data-add="${t.k}">Ajouter</button><span class="code">${esc(t.c)}</span> ${esc(t.t)}</li>`;
function sugHtml(e,f){const sug=suggerer(e,f.v,f.txt).filter(t=>!f.sel[t.k]);return sug.length?`<ul class="sug">${sug.map(liT).join('')}</ul>`:`<p class="vide">${f.txt.length<15?'Écris ou dicte quelques mots : les tâches proches s\'afficheront ici.':'Aucune tâche proche trouvée. Tu peux en chercher une ci-dessous, ou laisser ton tuteur / ton professeur compléter.'}</p>`}
function qHtml(e,f){if(f.q.length<3)return'';const r=taches(e).filter(t=>t.r.includes(f.v)&&!f.sel[t.k]&&norm(t.t).includes(norm(f.q).trim())).slice(0,6);return r.length?`<ul class="sug">${r.map(liT).join('')}</ul>`:'<p class="vide">Aucune tâche ne contient ce mot.</p>'}
function formulaire(e){const f=S.form,fil=filiere(e);
 let h=`<form class="frm" id="frm"><h3>${f.v==='E'?'Volet entreprise':'Volet lycée'} — période ${esc(f.per)}</h3>`;
 if(f.v==='U'){const E=e.ens||{};if(!Object.keys(E).length)E['Enseignement professionnel']=['Professeur'];if(!f.mat||!E[f.mat])f.mat=Object.keys(E)[0];const P=E[f.mat];if(!P.includes(f.prof))f.prof=P[0];
 h+=`<div class="two"><div><label for="mat">Enseignement</label><select id="mat">${Object.keys(E).map(m=>`<option ${f.mat===m?'selected':''}>${esc(m)}</option>`).join('')}</select></div><div><label for="prf">Avec quel professeur ?</label><select id="prf">${P.map(p=>`<option ${f.prof===p?'selected':''}>${esc(p)}</option>`).join('')}</select></div></div>`}
 h+=`<label for="txt">${f.v==='E'?'Raconte ce que tu as fait en entreprise':'Raconte ce que tu as fait en TP, en projet ou en évaluation'}</label>
 ${DICT?`<div class="microw"><button type="button" class="btn ${LISTEN?'p':''} mic" id="mic" aria-pressed="${LISTEN}">${LISTEN?'■ Arrêter et garder le texte':'● Parler plutôt qu\'écrire'}</button><span class="aide" id="partial">${LISTEN?'Je t\'écoute… parle normalement, le texte s\'écrit ci-dessous.':'Appuie, explique à l\'oral ce que tu as fait, puis appuie de nouveau.'}</span></div>`:''}
 <textarea id="txt" rows="5" placeholder="${f.v==='E'?'Ex. : remplacement de deux départs moteurs dans l\'armoire de la ligne 2, puis essais avec mon tuteur.':'Ex. : TP variateur : câblage de la commande, paramétrage, essais du moteur.'}">${esc(f.txt)}</textarea>
 <p class="aide">Quelques phrases suffisent. Tu peux relire et corriger le texte dicté. Sur iPhone, utilise le micro du clavier.</p><p class="err" id="err"></p>`;
 h+=`<h4>Tâches du contrat qui semblent correspondre</h4><div id="sugbox">${sugHtml(e,f)}</div>`;
 h+=`<label for="q">Chercher une autre tâche (facultatif)</label><input id="q" value="${esc(f.q)}" placeholder="Ex. : raccordement, consignation, schéma…" autocomplete="off"><div id="qbox">${qHtml(e,f)}</div>`;
 const ks=Object.keys(f.sel);
 h+=`<h4>Tâches retenues (${ks.length})</h4>`;
 h+=ks.length?`<table class="t"><thead><tr><th>Tâche du contrat</th>${f.v==='U'?'<th>Ton positionnement (facultatif)</th>':''}<th></th></tr></thead><tbody>${ks.map(k=>{const t=tache(e,k);return`<tr><td><span class="code">${esc(t.c)}</span> ${esc(t.t)}</td>${f.v==='U'?`<td>${niv('f|'+k,f.sel[k].n??'NE')}</td>`:''}<td><button type="button" class="btn s" data-rm="${k}">Retirer</button></td></tr>`}).join('')}</tbody></table>`:'<p class="vide">Aucune tâche retenue. Ce n\'est pas bloquant.</p>';
 h+=`<label for="pv">Preuve ${f.v==='U'?'(photo du câblage, du compte rendu, de la note)':'(facultatif : une photo)'}</label><input type="file" id="pv" accept="image/*"><p class="aide" id="pvinfo">${f.preuve?'Photo jointe : '+esc(f.preuve.nom):'Aucune photo jointe.'}</p>
 <div class="acts"><button type="button" class="btn" data-cancel>Annuler</button><button class="btn p">Envoyer</button></div></form>`;
 if(f.sent)h+=f.sent;
 return h}

function syn(e){const[y,mo]=S.syn.mois.split('-').map(Number);const R=S.rep.filter(r=>{const d=parse(r.date);return r.sid===e.id&&r.st!=='refuse'&&d.getFullYear()===y&&d.getMonth()+1===mo}).sort((a,b)=>a.date<b.date?-1:1);
 const B=[];const U=R.filter(r=>r.v==='U');const mats=[...new Set(U.map(r=>r.mat))];
 mats.forEach(m=>{const x=U.filter(r=>r.mat===m);B.push({titre:'Matière',texte:m});B.push({titre:'Thèmes étudiés ou travaux effectués — '+m,texte:x.map(r=>r.txt).join('\n')});const ph=x.map(r=>r.preuve&&r.preuve.nom).filter(Boolean);if(ph.length)B.push({titre:'Photos à déposer — '+m,texte:ph.join('\n')})});
 const E=R.filter(r=>r.v==='E');if(E.length)B.push({titre:'Activités réalisées en entreprise',texte:E.map(r=>'Période '+r.per+' : '+r.txt).join('\n')});
 const m={};R.forEach(r=>{for(const k in r.sel){const t=tache(e,k);const n=r.st==='evalue'||r.sel[k].col?(r.sel[k].col&&r.sel[k].col.n!=='pv'?r.sel[k].col.n:(r.sel[k].ev!==undefined?r.sel[k].ev:r.sel[k].n)):null;(m[t.c]=m[t.c]||[]).push(t.t+(n==null?'':' ('+lab(n).toLowerCase()+')'))}});
 if(Object.keys(m).length)B.push({titre:'Commentaires (compétences du contrat travaillées)',texte:Object.entries(m).map(([c,l])=>c+' : '+l.join(' ; ')).join('\n')});
 return B}

/* ---------- vue tuteur ---------- */
function vueTuteur(){const e=eleve(S.sid);let h=`<div class="sit"><p>${ct(e.id).tut?esc(ct(e.id).tut)+', t':'T'}uteur de <b>${esc(e.nom)}</b> (${e.cl})${ct(e.id).ent?' — '+esc(ct(e.id).ent):''}. Ce compte ne donne accès qu'aux rapports et au contrat de cet apprenti.</p></div>`;
 const att=S.rep.filter(r=>r.sid===e.id&&r.v==='E'&&r.st==='attente');
 h+=`<details class="mode"><summary>Comment ça marche ?</summary><div class="modec"><p>Après chaque période en entreprise, votre apprenti décrit ce qu'il a fait. Vous recevez alors un mail [À faire] : ouvrez le rapport ci-dessous, donnez un niveau à chaque tâche (échelle IFPRA), ajoutez un commentaire si vous le souhaitez, puis validez. Si l'évaluation n'est pas faite, un rappel part au bout d'une semaine. Les mails [Pour info] vous tiennent simplement au courant.</p><p><a class="btn s" href="apprentis-fiche-tuteur.pdf" target="_blank" rel="noopener">Télécharger la fiche explicative (PDF)</a></p></div></details>`;
 h+=band(1,'Rapports à évaluer',` <em>${att.length}</em>`)+lgd;
 h+=att.length?att.map(r=>carteEval(e,r,'E')).join(''):'<p class="vide">Aucun rapport en attente. Vous recevrez un mail dès que l\'apprenti aura déposé son prochain rapport.</p>';
 const done=S.rep.filter(r=>r.sid===e.id&&r.v==='E'&&r.st!=='attente');
 h+=band(2,'Évaluations déjà faites');
 h+=done.length?`<table class="t"><thead><tr><th>Période</th><th>Rapport de l'apprenti</th><th>Niveaux</th><th>Commentaire</th></tr></thead><tbody>${done.map(r=>`<tr><td class="nw">${esc(r.per)}${exm(r)}</td><td>${esc(r.txt)}</td><td>${Object.keys(r.sel).map(k=>{const t=tache(e,k);const n=r.sel[k].ev??r.sel[k].n;return`<span class="code">${esc(t.c)}</span> ${st(n)}`}).join('<br>')}</td><td>${esc(r.com||'')}</td></tr>`).join('')}</tbody></table>`:'<p class="vide">Pas encore d\'évaluation.</p>';
 h+=band(3,'Avancement du contrat')+rendJauges(e);
 h+=rendHisto(e,parse(S.date),'Historique du suivi',4);
 h+=`<p class="acts"><button class="btn" id="imprimer">Imprimer ou enregistrer en PDF</button></p>`;
 return h}
function carteEval(e,r,v){const ks=Object.keys(r.sel);const extra=(r._q||'');
 let h=`<div class="rap" data-rid="${r.id}"><div class="rh"><b>${v==='E'?'Période en entreprise':'Volet lycée'} ${esc(r.per)}</b>${r.mat?' · '+esc(r.mat):''}${r.prof?' avec '+esc(r.prof):''} — envoyé le ${fdl(parse(r.date))}${exm(r)}</div>
 <blockquote>${esc(r.txt)}</blockquote>${preuveHtml(r)}`;
 h+=`<table class="t"><thead><tr><th>Tâche du contrat</th>${v==='U'?'<th>Proposé par l\'apprenti</th>':''}<th>${v==='E'?'Votre évaluation':'Niveau validé'}</th></tr></thead><tbody>`;
 h+=ks.length?ks.map(k=>{const t=tache(e,k),x=r.sel[k];const cur=x.ev??(v==='U'?x.n:null);return`<tr><td><span class="code">${esc(t.c)}</span> ${esc(t.t)}</td>${v==='U'?`<td class="c">${x.n==null?'—':st(x.n)}</td>`:''}<td>${niv(r.id+'|'+k,cur??'',false)}</td></tr>`}).join(''):`<tr><td colspan="3" class="vide">L'apprenti n'a retenu aucune tâche : ajoutez celles qui correspondent.</td></tr>`;
 h+='</tbody></table>';
 h+=`<details class="oubli" ${extra?'open':''}><summary>${v==='E'?'L\'apprenti a oublié une tâche qu\'il a faite ?':'Une tâche travaillée manque dans la liste ?'}</summary><p class="aide">Tapez un mot (ex. : consignation, schéma, essais) puis cliquez sur « Ajouter » : la tâche du contrat s'ajoute au tableau ci-dessus pour que vous puissiez l'évaluer.</p><input data-q="${r.id}" value="${esc(extra)}" placeholder="Mot de la tâche…" autocomplete="off">`;
 if(extra.length>=3){const res=taches(e).filter(t=>t.r.includes(v)&&!r.sel[t.k]&&norm(t.t).includes(norm(extra).trim())).slice(0,5);h+=`<ul class="sug">${res.map(t=>`<li><button type="button" class="btn s" data-radd="${r.id}|${t.k}">Ajouter</button><span class="code">${esc(t.c)}</span> ${esc(t.t)}</li>`).join('')||'<li class="vide">Aucune tâche trouvée.</li>'}</ul>`}
 h+='</details>';
 h+=`<label>Commentaire (facultatif)</label><textarea rows="2" data-com="${r.id}">${esc(r.com||'')}</textarea><p class="err" data-err="${r.id}"></p>
 <div class="acts">${v==='U'?`<button class="btn" data-refuse="${r.id}">Refuser (preuve insuffisante)</button>`:''}<button class="btn p" data-valid="${r.id}">Valider ${v==='E'?'l\'évaluation':'le volet lycée'}</button></div></div>`;
 return h}

/* ---------- vue professeur ---------- */
function profsDe(){const L=[];ELEVES.forEach(e=>Object.entries(e.ens||{}).forEach(([mat,P])=>P.forEach(p=>{let x=L.find(o=>o.prof===p&&o.mat===mat&&o.cl===e.cl);if(!x)L.push(x={prof:p,mat,cl:e.cl,tpl:e.tpl,apprentis:[]});x.apprentis.push({sid:e.id,nom:e.nom})})));return L}
const lienCol=c=>DEMO?'apprentis.html?demo=1&vue=collegue&camp='+c.id:LIEN+'?c='+c.id;
const nbNotes=c=>Object.values(c.notes||{}).reduce((s,o)=>s+Object.values(o).filter(v=>v!=null).length,0);
function mailCol(c){return{obj:'[À faire] Apprentis — votre avis avant la visite en entreprise (avant le '+fdl(parse(c.lim))+')',corps:`Bonjour,\n\nJe prépare la visite en entreprise de nos apprentis de ${c.cl}. Pourriez-vous indiquer, en ${c.mat}, où ils en sont sur les tâches du contrat de co-formation ?\n\nCela prend environ 5 minutes par apprenti, sans compte ni mot de passe : un clic par tâche, et « – » pour tout ce que vous n'avez pas vu.\n${lienCol(c)}\n\nCe n'est ni une note ni un examen : votre avis me sert seulement à préparer la visite. Si vous préférez, je peux aussi vous donner une fiche papier.\n\nMerci beaucoup,\nJulien Mascrier\nProfesseur référent — Lycée Pablo Neruda, Dieppe`}}
function profCampagne(d){let h=band(2,'Évaluation des tâches lycée par les collègues');const C=(S.camps||[]).filter(c=>c.actif);
 if(!C.length){const def=iso(add(d,10));h+=`<p class="aide">Avant chaque visite, chaque collègue reçoit un lien vers une page à son nom : il note en quelques clics les tâches lycée du contrat qu'il a vues avec ses apprentis. Pas de compte, pas de mot de passe ; une fiche papier est possible en secours.</p>
  <div class="bar2"><label for="clim">Réponses attendues avant le</label><input type="date" id="clim" value="${def}"><button class="btn p" id="clance">Lancer l'évaluation</button></div>`;
  const D=(S.camps||[]).filter(c=>!c.actif);if(D.length){const last=D.map(c=>c.cid).sort().pop();h+=`<p class="aide">Dernière campagne close : ${D.filter(c=>c.cid===last).length} collègue(s), réponses reportées dans le suivi.</p>`}
  return h}
 h+=`<div class="sit"><p><b>Campagne en cours</b> — réponses attendues avant le <b>${fdl(parse(C[0].lim))}</b>. Les notes s'ajoutent au récapitulatif de visite au fur et à mesure.</p></div>`;
 h+=`<div class="scroll"><table class="t"><thead><tr><th>Collègue</th><th>Enseignement</th><th>Mail</th><th class="c">Tâches notées</th><th>Actions</th></tr></thead><tbody>${C.sort((a,b)=>a.cl.localeCompare(b.cl)||a.prof.localeCompare(b.prof)).map(c=>`<tr><td class="nw"><b>${esc(c.prof)}</b></td><td>${esc(c.mat)} (${c.cl})<br><span class="aide">${c.apprentis.length} apprenti(s)</span></td><td><input type="email" data-cmail="${esc(c.prof)}" value="${esc((S.colMails||{})[c.prof]||'')}" placeholder="adresse académique"></td><td class="c">${nbNotes(c)?`<span class="st ok">${nbNotes(c)}</span><br><span class="aide">le ${c.rep?fd(parse(c.rep)):''}</span>`:'<span class="st w">pas encore</span>'}</td>
  <td><div class="colact"><button class="btn s" data-cmailcp="${c.id}">Copier le mail</button><a class="btn s" href="${lienCol(c)}" target="_blank" rel="noopener">Ouvrir sa page</a><button class="btn s" data-cfiche="${c.id}">Fiche papier</button></div></td></tr>`).join('')}</tbody></table></div>
 <p class="aide" id="cok">« Ouvrir sa page » te permet aussi de saisir toi-même les réponses d'une fiche papier ou d'une discussion en salle des profs.</p>
 <div class="acts"><button class="btn p" id="cclos">Clore et reporter dans le suivi</button></div>`;
 return h}
function fichePapier(c){const T=tachesMat(c.tpl,c.mat);
 const w=c.apprentis.map(a=>`<div class="fp"><h3>${esc(a.nom)} — ${c.cl} · ${esc(c.mat)}</h3><p class="fpi">Évaluation des tâches du contrat de co-formation, à rendre à J. Mascrier avant le ${fdl(parse(c.lim))}. Cochez une case par tâche vue avec l'apprenti ; laissez vide ce que vous n'avez pas vu.</p>
 <table><thead><tr><th>Tâche</th><th>★</th><th>★★</th><th>★★★</th><th>★★★★</th></tr></thead><tbody>${T.map(g=>`<tr class="grp"><td colspan="5">${esc(g.c)} — ${esc(g.n)}</td></tr>`+g.t.map(t=>`<tr><td>${esc(t.t)}</td><td></td><td></td><td></td><td></td></tr>`).join('')).join('')}</tbody></table>
 <p class="fpi">★ non acquis · ★★ en cours d'acquisition · ★★★ acquis · ★★★★ bonne maîtrise — Commentaire : ................................................................................................</p></div>`).join('');
 $('#print').innerHTML=w;document.body.classList.add('cartes');window.print();setTimeout(()=>document.body.classList.remove('cartes'),500)}
function tok(){const a=crypto.getRandomValues(new Uint8Array(18));return[...a].map(x=>'abcdefghijkmnpqrstuvwxyz23456789'[x%32]).join('')}
async function lancer(lim){const cid='c'+S.date.replace(/-/g,'');for(const p of profsDe())await sD(doc(db,'campagnes',tok()),{cid,prof:p.prof,mat:p.mat,cl:p.cl,tpl:p.tpl,lim,actif:true,apprentis:p.apprentis,notes:{},com:{},rep:null,cree:S.date});toast('Campagne lancée : copie le mail de chaque collègue.')}
async function clore(){const C=(S.camps||[]).filter(c=>c.actif);let n=0;
 for(const c of C){for(const a of c.apprentis){const N=(c.notes||{})[a.sid]||{},sel={};for(const k in N)if(N[k]!=null)sel[k]={ev:N[k]};if(!Object.keys(sel).length)continue;const e=eleve(a.sid);if(!e)continue;const dt=c.rep||S.date;
   await sD(doc(db,'rapports',a.sid+'-C-'+c.cid+'-'+C.indexOf(c)),{sid:a.sid,uidE:e.uid,tuteurUid:e.tuteurUid||'',v:'U',per:'avant le '+fdl(parse(c.lim)),date:dt,txt:'Évaluation des professeurs de '+c.mat,mat:c.mat,prof:'',sel,st:'evalue',evp:'Professeurs ('+c.mat+')',dv:dt,com:(c.com||{})[a.sid]||'',cree:serverTimestamp()});n++}
  await uD(doc(db,'campagnes',c.id),{actif:false})}
 toast(n+' évaluation(s) reportée(s) dans le suivi.')}

/* ---------- page collègue (lien sans compte) ---------- */
let CC=null,confirmClos=0;
function vueCollegue(){const c=CC;if(!c)return'<p class="vide">Chargement…</p>';
 if(!c.actif)return`<div class="sit"><p>Cette évaluation est close. Merci pour votre aide.</p></div>`;
 const T=tachesMat(c.tpl,c.mat);let h=`<div class="sit"><p>Bonjour, et merci. Votre avis sert à préparer la visite en entreprise de J. Mascrier : <b>ce n'est ni une note ni un examen.</b></p><p>Ouvrez une compétence, puis cliquez un niveau pour chaque tâche vue avec l'apprenti. Laissez « – » pour tout ce que vous n'avez pas vu. Vous pouvez enregistrer, puis revenir modifier jusqu'au <b>${fdl(parse(c.lim))}</b>.</p></div>`+lgd;
 c.apprentis.forEach((a,ai)=>{const N=(c.notes||{})[a.sid]||{};const nb=Object.values(N).filter(v=>v!=null).length;
  h+=band(ai+1,a.nom+' — '+c.mat,nb?` <em>${nb} tâche(s) notée(s)</em>`:'');
  h+=T.map(g=>{const ng=g.t.filter(t=>N[t.k]!=null).length;return`<details class="cg" ${CC._open===a.sid+g.c?'open':''} data-g="${a.sid}|${g.c}"><summary><span class="code">${esc(g.c)}</span> ${esc(g.n)} <span class="aide">${ng?ng+' / ':''}${g.t.length} tâche(s)</span></summary>
   <p class="aide">Même niveau pour toutes les tâches de cette compétence : ${niv('cg|'+a.sid+'|'+g.c,'',false)}</p>
   <table class="t"><tbody>${g.t.map(t=>`<tr><td>${esc(t.t)}</td><td class="nw">${niv('cc|'+a.sid+'|'+t.k,N[t.k]==null?'NE':N[t.k],false)}</td></tr>`).join('')}</tbody></table></details>`}).join('');
  h+=`<label for="cc-${ai}">Commentaire (facultatif)</label><textarea id="cc-${ai}" rows="2" data-ccom="${a.sid}">${esc((c.com||{})[a.sid]||'')}</textarea>`});
 h+=`<p class="err" id="cerr"></p><div class="acts"><button class="btn p" id="csave">Enregistrer</button></div><p class="aide" id="csok">${c.rep?'Dernier enregistrement le '+fdl(parse(c.rep))+'.':''}</p>`;
 return h}
async function demarrerCollegue(t){if(DEMO){demoCollegue(t);return}$('#out').hidden=true;$('#sidw').hidden=true;$('#c-vue').textContent='Collègue (lycée)';
 try{const x=await getDoc(doc(db,'campagnes',t));if(!x.exists()){$('#app').innerHTML='<div class="sit"><p>Ce lien n\'est plus valable. Contactez J. Mascrier.</p></div>';return}
  CC={id:t,...x.data()};CC.notes=CC.notes||{};CC.com=CC.com||{};S.role='collegue';$('#c-app').textContent=CC.apprentis.map(a=>a.nom).join(', ');$('#c-cl').textContent=(CLASSE[CC.cl]||CC.cl)+' · '+CC.mat;$('#c-date').textContent=fdl(parse(S.date));$('#app').innerHTML=vueCollegue()}
 catch(e){$('#app').innerHTML='<div class="sit"><p>Ce lien n\'est plus valable ou l\'évaluation est close. Contactez J. Mascrier.</p></div>'}}

function vueProf(){const d=parse(S.date);let h=band(1,'Tableau de bord des apprentis');
 h+=`<div class="scroll"><table class="t dash"><thead><tr><th>Apprenti</th><th>Classe</th><th>Cette semaine</th><th>Rapport attendu</th><th>Chez le tuteur</th><th>En retard</th><th>Contrat évalué</th></tr></thead><tbody>${ELEVES.map(e=>{const i=semaine(d),att=attendus(e,d);
 const at=att.map(a=>{const r=S.rep.find(x=>x.id===a.id);return(a.v==='E'?'Entreprise':'Lycée')+(r?' <span class="st ok">reçu</span>':d>a.lim?' <span class="st n">manquant</span>':` <span class="aide">pour le ${fd(a.lim)}</span>`)}).join('<br>')||'—';
 const tu=S.rep.filter(r=>r.sid===e.id&&r.v==='E'&&r.st==='attente').length,va=S.rep.filter(r=>r.sid===e.id&&r.v==='U'&&r.st==='attente').length;
 return`<tr class="${e.id===S.sid?'sel':''}" data-pick="${e.id}"><td><b>${esc(e.nom)}</b></td><td>${e.cl}</td><td>${typ(e,i)==='U'?'Lycée':'Entreprise'}</td><td>${at}</td><td class="c">${tu||'—'}</td><td class="c">${(()=>{const n=historique(e,d).filter(l=>l.etat==='retard').length;return n?`<span class="hk retard">${n}</span>`:'<span class="hk ok">0</span>'})()}</td><td><span class="mini"><i style="width:${total(e)}%"></i></span> ${total(e)} %</td></tr>`}).join('')}</tbody></table></div>`;
 h+=profCampagne(d);
 const e=eleve(S.sid),m=etat(e);
 h+=rendHisto(e,d,'Historique du suivi — '+e.nom,3);
 h+=band(4,'Préparer la visite — '+e.nom);
 h+=`<div class="bar2"><label for="vis">Visite</label><select id="vis">${[2,3,4,5,6].map(v=>`<option ${S.visite==v?'selected':''}>${v}</option>`).join('')}</select>
 <label class="chk"><input type="checkbox" id="seul" ${S.seulEval?'checked':''}> Seulement les tâches renseignées</label>
 <button class="btn" id="cp">Copier le récapitulatif</button><span class="aide" id="cpok"></span></div>`;
 h+=rendJauges(e);
 h+=`<div class="scroll"><table class="t ctr"><thead><tr><th>Tâche professionnelle</th><th class="c">Contrat</th><th class="c">Niveau</th><th>Source</th><th>Date</th></tr></thead><tbody>`;
 contrat(e).forEach((c,ci)=>{const rows=c.t.map((t,ti)=>({t,x:m[ci+'-'+ti]})).filter(o=>!S.seulEval||o.x);if(!rows.length)return;
  h+=`<tr class="cmp"><td colspan="5">${esc(c.c)} : ${esc(c.n)}</td></tr>`+rows.map(o=>`<tr><td>${esc(o.t[1])}</td><td class="c">${o.t[2]==='EU'?'Ent. + UFA':o.t[2]==='E'?'Entreprise':o.t[2]==='U'?'UFA':'—'}</td><td class="c"><b>${o.x?(o.x.n==null?'…':st(o.x.n)):'–'}</b></td><td>${o.x?esc(o.x.src):''}</td><td class="nw">${o.x?fd(parse(o.x.date)):''}</td></tr>`).join('')});
 h+=`</tbody></table></div><p class="aide">Ce récapitulatif sert à remplir la colonne « Visite ${S.visite} » du contrat Word de l'apprenti (fait avec Claude avant la visite). Les notes des collègues de la campagne en cours y sont déjà prises en compte.</p>`;
 h+=profMails(d)+profConfig();
 return h}
function mailsDuJour(d){const M=[],j=iso(d),wd=d.getDay();
 ELEVES.forEach(e=>{const c=ct(e.id);attendus(e,d).forEach(a=>{if(S.rep.find(x=>x.id===a.id))return;
  const deb=a.v==='E'?a.lim:a.lim, rel=add(a.lim,a.v==='E'?2:3);
  if(iso(deb)===j)M.push({to:c.mail||'(adresse de '+e.nom+')',qui:'Apprenti · '+e.nom,obj:'[À faire] '+(a.v==='E'?'Suivi d\'apprentissage — fais le point sur ta période en entreprise':'Suivi d\'apprentissage — fais le point sur ton volet lycée'),
   corps:`Bonjour ${prenom(e)},\n\n${a.v==='E'?`Te voilà de retour au lycée. Prends 10 minutes aujourd'hui pour faire le point sur ta période en entreprise (${a.b.txt}).`:`C'est le dernier jour de ton bloc au lycée. Prends 10 minutes pour faire le point sur ce que tu as fait en enseignement professionnel (${a.b.txt}).`}\n\n${LIEN}\n\nQuelques phrases suffisent, à l'écrit ou à l'oral.${a.v==='E'?' Ton tuteur recevra ensuite ton rapport pour l\'évaluer.':''}\n\nJ. Mascrier, professeur référent`});
  else if(iso(rel)===j)M.push({to:c.mail||'(adresse de '+e.nom+')',qui:'Apprenti · '+e.nom+' (relance)',obj:'[À faire] Rappel — ton point de période n\'est pas encore fait',corps:`Bonjour ${prenom(e)},\n\nTon ${a.v==='E'?'point sur ta période en entreprise':'volet lycée'} (${a.b.txt}) n'est pas encore fait. 10 minutes suffisent :\n${LIEN}\n\nJ. Mascrier, professeur référent`})})});
 S.rep.filter(r=>r.v==='E'&&r.st==='attente').forEach(r=>{const e=eleve(r.sid),c=ct(e.id),n=Math.round((d-parse(r.date))/DAY);
  if(n===0||(n>=7&&n%7===0))M.push({to:c.tmail||'(adresse du tuteur de '+e.nom+')',qui:'Tuteur de '+e.nom+(n?' (relance)':''),obj:`[À faire] ${n?'Rappel — ':''}Rapport de ${prenom(e)} ${e.nom.split(' ')[0]} à évaluer (période ${r.per})`,
   corps:`Bonjour,\n\n${prenom(e)} a fait le point sur sa période en entreprise (${r.per}) :\n« ${r.txt} »\n\n${Object.keys(r.sel).length?'Tâches du contrat concernées :\n'+Object.keys(r.sel).map(k=>{const t=tache(e,k);return'- '+t.c+' '+t.t}).join('\n')+'\n\n':''}Merci d'indiquer un niveau pour chaque tâche (2 à 3 minutes) :\n${LIEN}\n\nJulien Mascrier\nProfesseur référent — Lycée Pablo Neruda, Dieppe`})});
 (S.camps||[]).filter(c=>c.actif).forEach(c=>{const to=(S.colMails||{})[c.prof]||'(adresse de '+c.prof+')',m=mailCol(c);if(c.cree===j)M.push({to,qui:'Collègue · '+c.prof,obj:m.obj,corps:m.corps});else if(!nbNotes(c)&&iso(add(parse(c.lim),-3))===j)M.push({to,qui:'Collègue · '+c.prof+' (relance)',obj:m.obj.replace('[À faire] ','[À faire] Rappel — '),corps:m.corps})});
 M.push(...mailsEvenements(d));
 if(wd===1){const manq=[];ELEVES.forEach(e=>attendus(e,add(d,-3)).forEach(a=>{if(!S.rep.find(x=>x.id===a.id)&&d>a.lim)manq.push(e.nom)}));const tut=S.rep.filter(r=>r.v==='E'&&r.st==='attente').length,CA=(S.camps||[]).filter(c=>c.actif);
  M.push({to:'julien.mascrier@ac-normandie.fr',qui:'Toi · récapitulatif du lundi',obj:'[Pour info] Suivi des apprentis — récapitulatif de la semaine',corps:`Rapports manquants : ${manq.length?manq.join(', '):'aucun'}\nRapports en attente chez les tuteurs : ${tut}${CA.length?`\nÉvaluation par les collègues : ${CA.filter(c=>nbNotes(c)).length} réponse(s) sur ${CA.length}, limite le ${fdl(parse(CA[0].lim))}`:''}`})}
 return M}
function mailsEvenements(d){const M=[],j=iso(d),PROF='julien.mascrier@ac-normandie.fr',SIG='\n\nJulien Mascrier\nProfesseur référent — Lycée Pablo Neruda, Dieppe';
 S.rep.forEach(r=>{const e=eleve(r.sid);if(!e)return;const c=ct(e.id),nom=prenom(e)+' '+e.nom.split(' ')[0],ta=Object.keys(r.sel).map(k=>{const t=tache(e,k),x=r.sel[k];const n=x.col&&x.col.n!=='pv'?x.col.n:(x.ev!==undefined?x.ev:x.n);return'- '+t.c+' '+t.t+(r.st==='evalue'||x.col?' : '+lab(n).toLowerCase():'')}).join('\n');
  const ap={to:c.mail||'(adresse de '+e.nom+')'},tu={to:c.tmail||'(adresse du tuteur de '+e.nom+')'},pr={to:PROF};
  if(r.date===j){
   if(r.v==='E')M.push({...pr,qui:'Toi · '+e.nom,obj:`[Pour info] ${nom} a envoyé son point entreprise (${r.per})`,corps:`${nom} a fait le point sur sa période en entreprise (${r.per}) :\n« ${r.txt} »\n\nSon tuteur a reçu la demande d'évaluation.`});
   }
  if(r.dv===j&&r.st==='evalue'){
   if(r.evp==='Tuteur'){M.push({...ap,qui:'Apprenti · '+e.nom,obj:`[Pour info] Ton tuteur a évalué ta période en entreprise (${r.per})`,corps:`Bonjour ${prenom(e)},\n\nTon tuteur a évalué ton point sur ta période en entreprise :\n${ta}${r.com?'\n\nSon commentaire : « '+r.com+' »':''}\n\nTu retrouves tout dans « Mon contrat d'apprentissage ».\n\nJ. Mascrier, professeur référent`});
    M.push({...pr,qui:'Toi · '+e.nom,obj:`[Pour info] Le tuteur de ${nom} a évalué la période ${r.per}`,corps:`${c.tut||'Le tuteur'} a évalué le point entreprise de ${nom} :\n${ta}${r.com?'\n\nCommentaire : « '+r.com+' »':''}`})}
   else{M.push({...ap,qui:'Apprenti · '+e.nom,obj:`[Pour info] Tes professeurs ont évalué tes tâches au lycée (${r.mat})`,corps:`Bonjour ${prenom(e)},\n\nTes professeurs de ${r.mat} ont évalué les tâches du contrat travaillées en ${r.mat} :\n${ta}${r.com?'\n\nCommentaire : « '+r.com+' »':''}\n\nTu retrouves tout sur le site.\n\nJ. Mascrier, professeur référent`});
    M.push({...tu,qui:'Tuteur de '+e.nom,obj:`[Pour info] Tâches lycée de ${nom} évaluées (${r.mat})`,corps:`Bonjour,\n\nPour information, voici l'évaluation au lycée de ${prenom(e)} (${r.mat}) :\n${ta}\n\nAucune action n'est attendue de votre part.${SIG}`})}}});
 return M}
function profMails(d){const M=mailsDuJour(d);let h=band(5,'Mails automatiques du '+fdl(d),` <em>${M.length}</em>`);
 h+=`<p class="aide">Les mails que le suivi envoie aujourd'hui (rappels, demandes, informations). Ils partent automatiquement depuis le compte Google du site (vérification toutes les heures, de 7 h à 22 h) ; les réponses arrivent sur ton adresse académique.</p>`;
 h+=M.length?M.map(m=>`<details class="ml"><summary><b>${esc(m.qui)}</b> — ${esc(m.obj)}</summary><p class="aide">À : ${esc(m.to)}</p><pre>${esc(m.corps)}</pre></details>`).join(''):'<p class="vide">Aucun mail ce jour-là.</p>';return h}
function profConfig(){let h=band(6,'Apprentis, tuteurs et comptes');
 if(!ELEVES.length){h+=`<p class="aide">Aucun apprenti n'est encore rattaché. Collez la liste (format JSON : nom tel que dans Pronote, classe 1ETA ou 1CIRA, mail, entreprise, tuteur, mail du tuteur) puis importez : chaque apprenti est retrouvé dans les classes du site.</p><textarea id="imp" rows="8" placeholder='[{"nom":"HANTUTE Nolan","cl":"1ETA","mail":"…","ent":"…","tut":"…","tmail":"…"}]'></textarea><p class="err" id="imperr"></p><div class="acts"><button class="btn p" id="importer">Importer</button></div>`;return h}
 h+=`<p class="aide">Les adresses ne servent qu'à l'envoi des mails de suivi. Chaque tuteur a son propre compte, qui ne donne accès qu'à son apprenti.</p><div class="scroll"><table class="t ct"><thead><tr><th>Apprenti</th><th>Mail de l'apprenti</th><th>Entreprise</th><th>Tuteur</th><th>Mail du tuteur</th><th>Prochaine visite</th><th>Compte tuteur</th></tr></thead><tbody>${ELEVES.map(e=>{const c=ct(e.id);const f=(k,t='text',ph='')=>`<input type="${t}" data-ct="${esc(e.id)}|${k}" value="${esc(c[k]||'')}" placeholder="${ph}">`;const T=TUT[c.tuteurUid];
  return`<tr><td class="nw"><b>${esc(e.nom)}</b><br><span class="aide">${e.cl} · ${esc(e.id)}</span></td><td>${f('mail','email','prenom.nom@…')}</td><td>${f('ent','text','Entreprise')}</td><td>${f('tut','text','Prénom NOM')}</td><td>${f('tmail','email','tuteur@entreprise.fr')}</td><td>${f('visite','date')}</td><td>${c.tuteurUid?`<span class="st ok">actif</span><br><span class="aide">${esc(c.tuteurLogin||'')}${T&&T.mdp?' · '+esc(T.mdp):''}</span>`:`<button class="btn s" data-mktut="${esc(e.id)}">Créer</button>`}</td></tr>`}).join('')}</tbody></table></div>
 <div class="acts"><button class="btn" id="cartes">Imprimer les fiches de connexion des tuteurs</button></div>`;
 return h}


/* ---------- rendu global ---------- */
const CLASSE={'1ETA':'BTS ET 1re année (apprentis)','1CIRA':'BTS CIRA 1re année'};
function rendre(){if(!S.role)return;
 if(S.role==='collegue'){$('#app').innerHTML=vueCollegue();return}
 const e=eleve(S.sid);
 $('#c-vue').textContent=S.role==='apprenti'?'Apprenti':S.role==='tuteur'?'Tuteur':'Professeur référent';
 $('#c-app').textContent=e?e.nom:'—';$('#c-cl').textContent=e?(CLASSE[e.cl]||e.cl):'—';$('#c-date').textContent=fdl(parse(S.date));
 const sel=$('#sidw');sel.hidden=S.role!=='prof'||!ELEVES.length;
 if(S.role==='prof')$('#sid').innerHTML=ELEVES.map(x=>`<option value="${esc(x.id)}" ${x.id===S.sid?'selected':''}>${esc(x.nom)} — ${x.cl}</option>`).join('');
 const foc=document.activeElement&&document.activeElement.id,pos=document.activeElement&&document.activeElement.selectionStart;
 if(S.role!=='prof'&&!e){$('#app').innerHTML='<p class="vide">Chargement…</p>';return}
 $('#app').innerHTML=S.role==='apprenti'?vueApprenti():S.role==='tuteur'?vueTuteur():(ELEVES.length?vueProf():band(1,'Mise en place')+profConfig());
 if(foc&&$('#'+foc)&&['txt','q'].includes(foc)){const el=$('#'+foc);el.focus();try{el.setSelectionRange(pos,pos)}catch(x){}}}

/* ---------- Firebase ---------- */
const FB={"apiKey":"AIzaSyDH32Ma0shVbsIHR0xNJbahb5MO0RKHRS0","authDomain":"physique-neruda.firebaseapp.com","projectId":"physique-neruda","storageBucket":"physique-neruda.firebasestorage.app","messagingSenderId":"62730174289","appId":"1:62730174289:web:588c846aadd4eec2109d70"};
const DOMAINE="@physique-neruda.firebaseapp.com",PROF="prof"+DOMAINE,PROF2="professeur"+DOMAINE;   /* 11/12/2026 : le compte « professeur » a aussi la vue référent */
const fbApp=initializeApp(FB),auth=getAuth(fbApp),db=getFirestore(fbApp);
let TUT={},unsub=[];
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,4500)}
function brut(r){const o={...r};delete o._q;delete o.id;return o}
function fusion(list){S.rep=list.map(r=>{const loc=ED[r.id];return loc&&r.st==='attente'?loc:r})}
function suivreRapports(q){unsub.push(onSnapshot(q,snap=>{const L=[];snap.forEach(x=>L.push({id:x.id,...x.data()}));fusion(L);rendre()},er=>toast('Lecture impossible : '+er.code)))}
const versEleve=(id,v)=>({id,nom:v.nom,cl:v.cl,cal:v.cal||'ET1',tpl:v.tpl||'ET',...v});
function loginBox(msg){$('#app').innerHTML=`<div class="login"><h2 class="band"><span>1.</span> Connexion</h2><p>${msg||'Entrez l\'identifiant et le mot de passe que votre professeur référent vous a remis.'}</p>
 <form id="lg"><label for="lid">Identifiant</label><input id="lid" autocomplete="username" autocapitalize="none" spellcheck="false" required>
 <label for="lpw">Mot de passe</label><input id="lpw" type="password" autocomplete="current-password" required><p class="err" id="lerr"></p><div class="acts"><button class="btn p">Se connecter</button></div></form></div>`;
 $('#c-vue').textContent='—';$('#sidw').hidden=true}
async function demarrer(user){unsub.forEach(f=>f());unsub=[];S.role=null;ELEVES=[];S.rep=[];
 $('#out').hidden=!user;if(!user){loginBox();return}
 $('#app').innerHTML='<p class="vide">Chargement…</p>';
 try{
  if(user.email===PROF||user.email===PROF2){S.role='prof';const qs=new URLSearchParams(location.search).get('date');if(qs&&/^\d{4}-\d{2}-\d{2}$/.test(qs)){S.date=qs;synDef()}
   unsub.push(onSnapshot(collection(db,'apprentis'),snap=>{ELEVES=[];snap.forEach(x=>ELEVES.push(versEleve(x.id,x.data())));ELEVES.sort((a,b)=>a.cl.localeCompare(b.cl)||a.nom.localeCompare(b.nom));if(!eleve(S.sid))S.sid=ELEVES[0]&&ELEVES[0].id;rendre()},er=>toast('Lecture impossible : '+er.code)));
   unsub.push(onSnapshot(collection(db,'tuteurs'),snap=>{TUT={};snap.forEach(x=>TUT[x.id]=x.data());rendre()},()=>{}));
   unsub.push(onSnapshot(collection(db,'campagnes'),snap=>{S.camps=[];snap.forEach(x=>S.camps.push({id:x.id,...x.data()}));rendre()},()=>{}));
   unsub.push(onSnapshot(doc(db,'apprentisConfig','collegues'),x=>{S.colMails=x.exists()?x.data():{};},()=>{}));
   suivreRapports(collection(db,'rapports'));rendre();return}
  const t=await getDoc(doc(db,'tuteurs',user.uid)).catch(()=>null);
  if(t&&t.exists()){S.role='tuteur';const a=await getDoc(doc(db,'apprentis',t.data().apprenti));ELEVES=[versEleve(a.id,a.data())];S.sid=a.id;
   suivreRapports(query(collection(db,'rapports'),where('tuteurUid','==',user.uid)));rendre();return}
  const login=user.email.split('@')[0];const a=await getDoc(doc(db,'apprentis',login)).catch(()=>null);
  if(a&&a.exists()&&a.data().uid===user.uid){S.role='apprenti';ELEVES=[versEleve(a.id,a.data())];S.sid=a.id;
   suivreRapports(query(collection(db,'rapports'),where('uidE','==',user.uid)));rendre();return}
  $('#app').innerHTML='<div class="sit"><p>Cette page est réservée aux apprentis suivis, à leurs tuteurs et à leur professeur référent. Votre compte n\'y est pas rattaché.</p><p><a href="./">Retour au site</a></p></div>';
 }catch(x){toast('Problème de connexion au serveur. Rechargez la page.')}}

/* ---------- photo de preuve (compressée) ---------- */
function photo(file){return new Promise((ok,ko)=>{const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{const k=Math.min(1,1280/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',0.72))};img.onerror=()=>ko(new Error('image'));img.src=u})}
function preuveHtml(r){if(!r.preuve)return'';const p=r.preuve;return`<p class="aide">Preuve jointe : ${esc(p.nom||'photo')}</p>${p.img&&/^data:image\/jpeg;base64,/.test(p.img)?`<img class="pv" src="${p.img}" alt="Preuve jointe par l'apprenti">`:''}`}

/* ---------- tuteurs : comptes et fiches ---------- */
function mdpAlea(){const L='abcdefghjkmnpqrstuvwxyz',D='23456789';let s='';const r=crypto.getRandomValues(new Uint32Array(8));for(let i=0;i<6;i++)s+=L[r[i]%L.length];return s+D[r[6]%D.length]+D[r[7]%D.length]}
async function creerTuteur(login){if(DEMO){toast('Démonstration : la création des comptes tuteurs est désactivée.');return}const e=eleve(login),c=ct(login);if(!c.tut){toast('Indique d\'abord le nom du tuteur.');return}
 const nomT=norm(c.tut).trim().split(' ').pop()||'tuteur';let id='tuteur.'+nomT;if(Object.values(TUT).some(t=>t.login===id))id+='.'+norm(e.nom).split(' ')[0];
 const mdp=mdpAlea(),app2=initializeApp(FB,'creation-'+Date.now()),a2=getAuth(app2);
 try{const cred=await createUserWithEmailAndPassword(a2,id+DOMAINE,mdp);const uid=cred.user.uid;
  await sD(doc(db,'tuteurs',uid),{nom:c.tut,mail:c.tmail||'',login:id,mdp,apprenti:login,cree:serverTimestamp()});
  await uD(doc(db,'apprentis',login),{tuteurUid:uid,tuteurLogin:id});
  const anc=await getDocs(query(collection(db,'rapports'),where('sid','==',login)));const ids=[];anc.forEach(x=>ids.push(x.id));for(const k of ids)await uD(doc(db,'rapports',k),{tuteurUid:uid});
  await signOut(a2);toast('Compte tuteur créé : '+id)}
 catch(x){toast(x.code==='auth/email-already-in-use'?'L\'identifiant '+id+' existe déjà.':'Création impossible : '+(x.code||x.message))}}
function cartes(){const w=ELEVES.filter(e=>ct(e.id).tuteurUid).map(e=>{const c=ct(e.id),T=TUT[c.tuteurUid]||{};return`<div class="carte"><h3>Suivi du contrat de co-formation</h3><p>Lycée Pablo Neruda — Dieppe · Professeur référent : J. Mascrier</p><table><tr><td>Tuteur</td><td><b>${esc(c.tut)}</b> — ${esc(c.ent||'')}</td></tr><tr><td>Apprenti</td><td>${esc(e.nom)}</td></tr><tr><td>Adresse</td><td>${esc(LIEN)}</td></tr><tr><td>Identifiant</td><td><b>${esc(T.login||c.tuteurLogin||'')}</b></td></tr><tr><td>Mot de passe</td><td><b>${esc(T.mdp||'')}</b></td></tr></table><p>Contact : ${PROFMAIL}</p></div>`}).join('');
 $('#print').innerHTML=w;document.body.classList.add('cartes');window.print();setTimeout(()=>document.body.classList.remove('cartes'),500)}
async function importer(){if(DEMO){toast('Démonstration : l\'import est désactivé.');return}const er=$('#imperr');er.textContent='';let L;try{L=JSON.parse($('#imp').value)}catch(x){er.textContent='Texte illisible : vérifie le format.';return}
 const cs=await getDocs(collection(db,'classes'));const tous=[];cs.forEach(x=>(x.data().eleves||[]).forEach(v=>tous.push({...v,classe:x.id})));
 const manq=[];for(const a of L){const pp=a.nom.split(' '),court=pp.slice(1).join(' ')+' '+pp[0][0]+'.';const v=tous.find(t=>norm(t.nom)===norm(a.nom)&&t.classe===(a.cl==='1CIRA'?'cira1':'et1a'))||tous.find(t=>t.nom===court&&t.classe===(a.cl==='1CIRA'?'cira1':'et1a'));if(!v||!v.uid){manq.push(a.nom);continue}
  await sD(doc(db,'apprentis',v.login),{nom:a.nom,cl:a.cl,cal:'ET1',tpl:a.cl==='1CIRA'?'kenzo':'ET',uid:v.uid,mail:a.mail||'',ent:a.ent||'',tut:a.tut||'',tmail:a.tmail||'',ens:a.ens||{},visite:''},{merge:true})}
 toast(manq.length?'Introuvables dans les classes : '+manq.join(', '):'Apprentis importés.')}

/* ---------- événements ---------- */
document.addEventListener('click',async ev=>{const b=ev.target.closest('button,tr[data-pick]');if(!b)return;const d=b.dataset;
 if(b.id==='out'){if(DEMO){location.href='./';return}await signOut(auth);return}
 if(d.demovue){demoVue(d.demovue);return}
 if(d.pick){S.sid=d.pick}
 else if(d.open){const[v,id,per]=d.open.split('|');S.form={v,id,per,txt:'',q:'',sel:{},mat:null,preuve:null}}
 else if('cancel'in d){S.form=null}
 else if(d.add){S.form.sel[d.add]={};S.form.q=''}
 else if(d.rm){delete S.form.sel[d.rm]}
 else if(d.niv&&d.niv.startsWith('cc|')){const[,sid,k]=d.niv.split('|');const N=(CC.notes[sid]=CC.notes[sid]||{});N[k]=d.val==='NE'?null:Number(d.val);CC._dirty=1;CC._open=sid+CONTRATS[CC.tpl][Number(k.split('-')[0])].c}
 else if(d.niv&&d.niv.startsWith('cg|')){const[,sid,c]=d.niv.split('|');const g=tachesMat(CC.tpl,CC.mat).find(x=>x.c===c);const N=(CC.notes[sid]=CC.notes[sid]||{});g.t.forEach(t=>N[t.k]=d.val==='NE'?null:Number(d.val));CC._dirty=1;CC._open=sid+c}
 else if(b.id==='csave'){b.disabled=true;document.querySelectorAll('[data-ccom]').forEach(t=>CC.com[t.dataset.ccom]=t.value);try{await uD(doc(db,'campagnes',CC.id),{notes:CC.notes,com:CC.com,rep:S.date,maj:serverTimestamp()});CC.rep=S.date;CC._dirty=0;rendre();$('#csok').textContent='Enregistré. Merci ! Vous pouvez revenir modifier jusqu\'au '+fdl(parse(CC.lim))+'.'}catch(x){b.disabled=false;$('#cerr').textContent='Enregistrement impossible : l\'évaluation est peut-être close. Contactez J. Mascrier.'}return}
 else if(b.id==='clance'){const v=$('#clim').value;if(!v)return;b.disabled=true;await lancer(v);return}
 else if(b.id==='cclos'){if(!confirmClos){confirmClos=1;b.textContent='Confirmer : clore et reporter';return}confirmClos=0;b.disabled=true;await clore();return}
 else if(d.cmailcp){const c=S.camps.find(x=>x.id===d.cmailcp),m=mailCol(c);navigator.clipboard.writeText('Objet : '+m.obj+'\n\n'+m.corps).then(()=>{$('#cok').textContent='Mail copié pour '+c.prof+' : colle-le dans ta messagerie.'},()=>{$('#cok').textContent='Copie refusée par le navigateur.'});return}
 else if(d.cfiche){fichePapier(S.camps.find(x=>x.id===d.cfiche));return}
 else if(d.niv){const[a,k]=d.niv.split('|');const val=d.val==='NE'?null:Number(d.val);if(a==='f')S.form.sel[k].n=val;else{const r=S.rep.find(x=>x.id===a);r.sel={...r.sel,[k]:{...r.sel[k],ev:val}};ED[r.id]=r}}
 else if(d.radd){const[id,k]=d.radd.split('|');const r=S.rep.find(x=>x.id===id);r.sel={...r.sel,[k]:{}};r._q='';ED[r.id]=r}
 else if(d.valid||d.refuse){const id=d.valid||d.refuse,r=S.rep.find(x=>x.id===id);const ta=document.querySelector(`[data-com="${id}"]`);const com=ta?ta.value:'';const sel=JSON.parse(JSON.stringify(r.sel));let upd;
  if(d.valid){const ks=Object.keys(sel);if(!ks.length){document.querySelector(`[data-err="${id}"]`).textContent='Ajoutez au moins une tâche avant de valider.';return}
   if(r.v==='E'&&ks.some(k=>sel[k].ev===undefined)){document.querySelector(`[data-err="${id}"]`).textContent='Donnez un niveau à chaque tâche (« – » si elle n\'a pas été mobilisée).';return}
   ks.forEach(k=>{if(sel[k].ev===undefined)sel[k].ev=sel[k].n??null});upd={sel,st:'evalue',evp:r.v==='E'?'Tuteur':'Professeur',dv:S.date,com,maj:serverTimestamp()}}
  else upd={sel,st:'refuse',evp:'Professeur',dv:S.date,com,maj:serverTimestamp()};
  b.disabled=true;try{await uD(doc(db,'rapports',id),upd);delete ED[id];toast('Enregistré.')}catch(x){b.disabled=false;toast('Enregistrement impossible : '+(x.code||x.message));return}}
 else if(b.id==='mic'){micro();return}
 else if(d.scp!==undefined){navigator.clipboard.writeText(syn(eleve(S.sid))[Number(d.scp)].texte).then(()=>{$('#sok').textContent='Copié : colle-le dans ton livret.'},()=>{$('#sok').textContent='Copie refusée : sélectionne le texte ci-dessous.'});return}
 else if(b.id==='cp'){const e=eleve(S.sid),m=etat(e);const lines=[`Contrat de co-formation — ${e.nom} (${e.cl}) — Visite ${S.visite} — ${fdl(parse(S.date))}`];contrat(e).forEach((c,ci)=>c.t.forEach((t,ti)=>{const x=m[ci+'-'+ti];if(x&&x.n!=null)lines.push(`${c.c}\t${t[1]}\t${lab(x.n)}\t${x.src}`)}));
  navigator.clipboard.writeText(lines.join('\n')).then(()=>{$('#cpok').textContent='Copié.'},()=>{$('#cpok').textContent='Copie refusée par le navigateur.'});return}
 else if(d.mktut){b.disabled=true;await creerTuteur(d.mktut);return}
 else if(b.id==='cartes'){cartes();return}
 else if(b.id==='imprimer'){window.print();return}
 else if(b.id==='importer'){b.disabled=true;await importer();b.disabled=false;return}
 else return;
 rendre()});
document.addEventListener('input',ev=>{const t=ev.target;
 if(t.id==='txt'){S.form.txt=t.value;clearTimeout(window._tm);window._tm=setTimeout(()=>{const b=$('#sugbox');if(b)b.innerHTML=sugHtml(eleve(S.sid),S.form)},600);return}
 if(t.id==='q'){S.form.q=t.value;clearTimeout(window._tm);window._tm=setTimeout(()=>{const b=$('#qbox');if(b)b.innerHTML=qHtml(eleve(S.sid),S.form)},250);return}
 if(t.dataset.q){const r=S.rep.find(x=>x.id===t.dataset.q);r._q=t.value;ED[r.id]=r;clearTimeout(window._tm);window._tm=setTimeout(()=>{rendre();const el=document.querySelector(`[data-q="${r.id}"]`);if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}},300);return}
 if(t.dataset.ccom){CC.com[t.dataset.ccom]=t.value;CC._dirty=1;return}
 if(t.dataset.com){const r=S.rep.find(x=>x.id===t.dataset.com);r.com=t.value;ED[r.id]=r}});
document.addEventListener('toggle',ev=>{const g=ev.target.dataset&&ev.target.dataset.g;if(g&&CC&&ev.target.open)CC._open=g.replace('|','')},true);
document.addEventListener('change',async ev=>{const t=ev.target;
 if(t.dataset.cmail){const m={...(S.colMails||{}),[t.dataset.cmail]:t.value.trim()};S.colMails=m;try{await sD(doc(db,'apprentisConfig','collegues'),m);toast('Enregistré.')}catch(x){toast('Enregistrement impossible.')}return}
 if(t.id==='sid'){S.sid=t.value;S.form=null}
 else if(t.id==='smois'){if(!t.value)return;S.syn.mois=t.value}
 else if(t.id==='mat'){S.form.mat=t.value;S.form.prof=null}
 else if(t.id==='prf'){S.form.prof=t.value;return}
 else if(t.id==='pv'){const f=t.files[0];if(!f){S.form.preuve=null}else{try{S.form.preuve={nom:f.name,img:await photo(f)};$('#pvinfo').textContent='Photo jointe : '+f.name}catch(x){S.form.preuve=null;$('#pvinfo').textContent='Ce fichier n\'est pas une photo lisible.'}}return}
 else if(t.id==='vis'){S.visite=Number(t.value)}
 else if(t.dataset.ct){const[id,k]=t.dataset.ct.split('|');try{await uD(doc(db,'apprentis',id),{[k]:t.value.trim()});toast('Enregistré.')}catch(x){toast('Enregistrement impossible : '+(x.code||x.message))}return}
 else if(t.id==='seul'){S.seulEval=t.checked}
 else return;rendre()});
document.addEventListener('submit',async ev=>{ev.preventDefault();
 if(ev.target.id==='lg'){const er=$('#lerr');er.textContent='';let id=$('#lid').value.trim().toLowerCase();if(!id.includes('@'))id+=DOMAINE;
  try{await setPersistence(auth,browserLocalPersistence);await signInWithEmailAndPassword(auth,id,$('#lpw').value)}catch(x){er.textContent=/invalid|wrong|not-found|user/.test(x.code||'')?'Identifiant ou mot de passe incorrect.':'Connexion impossible. Vérifie ta connexion à Internet.'}return}
 const f=S.form,e=eleve(S.sid);
 if(f.txt.trim().length<15){$('#err').textContent='Écris au moins une phrase sur ce que tu as fait.';$('#txt').focus();return}
 const sub=ev.target.querySelector('button.p');sub.disabled=true;
 const data={sid:e.id,uidE:S.user.uid,tuteurUid:ct(e.id).tuteurUid||'',v:f.v,per:f.per,date:S.date,txt:f.txt.trim(),mat:f.v==='U'?f.mat:null,prof:f.v==='U'?f.prof:null,preuve:f.preuve||null,sel:JSON.parse(JSON.stringify(f.sel)),st:'attente',cree:serverTimestamp()};
 try{await sD(doc(db,'rapports',f.id),data)}catch(x){sub.disabled=false;$('#err').textContent='Envoi impossible ('+(x.code||x.message)+'). Réessaie dans un instant.';return}
 S.form=null;rendre();
 $('#app').insertAdjacentHTML('afterbegin',f.v==='E'?`<div class="mail"><h3>Rapport envoyé</h3><p class="aide">Ton tuteur${ct(e.id).tut?' ('+esc(ct(e.id).tut)+')':''} reçoit un mail pour l'évaluer. Tu n'as rien d'autre à faire.</p></div>`:`<div class="mail"><h3>Volet lycée envoyé</h3><p class="aide">Ton professeur référent va valider tes tâches.</p></div>`);$('#app').scrollIntoView()});

/* ---------- dictée (navigateur) ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let REC=null;
if(SR)DICT=true;
function micro(){if(LISTEN){REC&&REC.stop();return}
 try{REC=new SR();REC.lang='fr-FR';REC.continuous=true;REC.interimResults=true;
  REC.onresult=ev=>{let part='';for(let i=ev.resultIndex;i<ev.results.length;i++){const r=ev.results[i];if(r.isFinal){S.form.txt=(S.form.txt?S.form.txt.trimEnd()+' ':'')+r[0].transcript.trim();const ta=$('#txt');if(ta)ta.value=S.form.txt;const sb=$('#sugbox');if(sb)sb.innerHTML=sugHtml(eleve(S.sid),S.form)}else part+=r[0].transcript}const p=$('#partial');if(p&&part)p.textContent='… '+part};
  REC.onstart=()=>{LISTEN=true;majMic()};REC.onend=()=>{LISTEN=false;majMic();const p=$('#partial');if(p)p.textContent='Texte ajouté. Tu peux le relire et le corriger.'};
  REC.onerror=e=>{const p=$('#partial');if(p)p.textContent=e.error==='not-allowed'?'Micro refusé : tu peux écrire ton texte.':'Le micro n\'a pas démarré. Réessaie ou écris ton texte.'};
  REC.start()}catch(x){const p=$('#partial');if(p)p.textContent='Dictée indisponible sur cet appareil : utilise le micro du clavier.'}}
function majMic(){const b=$('#mic');if(!b)return;b.classList.toggle('p',LISTEN);b.setAttribute('aria-pressed',LISTEN);b.textContent=LISTEN?'■ Arrêter et garder le texte':'● Parler plutôt qu\'écrire'}

/* ================= Démonstration (12/12/2026) : apprentis.html?demo=1 =================
   Pour le compte de démonstration du site (inspecteur, direction) : apprentis, tuteurs, collègues et rapports fictifs.
   Aucune lecture ni écriture dans Firebase : tout vit dans la mémoire de la page. Trois points de vue au choix
   (professeur référent, tuteur, apprenti), plus la page d'un collègue (lien « Ouvrir sa page »). Date simulée : lundi 7 décembre 2026. */
const DEMO=new URLSearchParams(location.search).has('demo');
function demoPropre(v){const o={};for(const k in v){const x=v[k];if(x&&typeof x==='object'&&!Array.isArray(x)&&(x._methodName||x.isEqual))continue;o[k]=x}return o}
async function demoEcrit(ref,v,o,maj){const[col,id]=ref.path.split('/');const w=demoPropre(v);
 if(col==='rapports'){const i=S.rep.findIndex(r=>r.id===id);if(i>=0)S.rep[i]={...S.rep[i],...w};else S.rep.push({id,...w})}
 else if(col==='apprentis'){const e=eleve(id);if(e)Object.assign(e,w)}
 else if(col==='campagnes'){S.camps=S.camps||[];const c=S.camps.find(x=>x.id===id);if(c)Object.assign(c,w);else S.camps.push({id,...w});if(CC&&CC.id===id)Object.assign(CC,w)}
 else if(col==='apprentisConfig'){S.colMails={...(S.colMails||{}),...w}}
 setTimeout(()=>{rendre();toast('Démonstration : rien n\'est enregistré.')},0)}
const sD=(r,v,o)=>DEMO?demoEcrit(r,v,o,false):setDoc(r,v,o);
const uD=(r,v)=>DEMO?demoEcrit(r,v,null,true):updateDoc(r,v);
const DEMO_ENS={'Génie électrique':['M. Lefèvre'],'Analyse, diagnostic, maintenance (ADM)':['Mme Garnier']};
const DEMO_ENS_CIRA={'Instrumentation et régulation':['M. Roussel'],'Automatisme':['Mme Vidal']};
const DEMO_APP=[
 {id:'demo.app.1',nom:'LEMARCHAND Théo',cl:'1ETA',tpl:'ET',ent:'Électro-Services Martin',tut:'M. Martin',tmail:'tuteur.martin@exemple.fr',mail:'theo.lemarchand@exemple.fr',ens:DEMO_ENS,tuteurUid:'demo-tut-1',tuteurLogin:'tuteur.martin'},
 {id:'demo.app.2',nom:'DUVAL Hugo',cl:'1ETA',tpl:'ET',ent:'Ateliers Lebrun',tut:'Mme Lebrun',tmail:'tuteur.lebrun@exemple.fr',mail:'hugo.duval@exemple.fr',ens:DEMO_ENS,tuteurUid:'demo-tut-2',tuteurLogin:'tuteur.lebrun'},
 {id:'demo.app.3',nom:'BENOIT Ryan',cl:'1ETA',tpl:'ET',ent:'Maintenance Industrielle du Caux',tut:'M. Hamel',tmail:'tuteur.hamel@exemple.fr',mail:'ryan.benoit@exemple.fr',ens:DEMO_ENS,tuteurUid:'demo-tut-3',tuteurLogin:'tuteur.hamel'},
 {id:'demo.app.4',nom:'COLIN Mathis',cl:'1ETA',tpl:'ET',ent:'Énergies du Littoral',tut:'M. Fournier',tmail:'tuteur.fournier@exemple.fr',mail:'mathis.colin@exemple.fr',ens:DEMO_ENS,tuteurUid:'demo-tut-4',tuteurLogin:'tuteur.fournier'},
 {id:'demo.app.5',nom:'PERRIN Axel',cl:'1CIRA',tpl:'kenzo',ent:'Process Contrôle Normandie',tut:'Mme Leroy',tmail:'tuteur.leroy@exemple.fr',mail:'axel.perrin@exemple.fr',ens:DEMO_ENS_CIRA,tuteurUid:'demo-tut-5',tuteurLogin:'tuteur.leroy'}];
const DEMO_TXT=['J\'ai participé au remplacement d\'un variateur sur une ligne de convoyage : consignation de l\'armoire, câblage des nouveaux départs, puis paramétrage et essais avec mon tuteur.',
 'Cette période, j\'ai surtout fait du dépannage : recherche d\'un défaut d\'isolement sur un moteur, mesures au mégohmmètre et remplacement du câble. J\'ai aussi mis à jour les schémas.',
 'J\'ai câblé une armoire de commande à partir des plans, posé les chemins de câbles sur le chantier et fait les essais de fonctionnement avant la mise en service.',
 'J\'ai réalisé la mise en service d\'une installation : contrôle du câblage, mesures, réglage des protections et rédaction du compte rendu pour le client.'];
const DEMO_TXT_CIRA=['J\'ai étalonné des transmetteurs de pression sur une ligne de dosage, puis réglé une boucle de régulation de débit avec le technicien. J\'ai aussi complété les fiches d\'intervention.',
 'J\'ai participé au remplacement d\'un capteur de niveau radar : consignation, montage, configuration et vérification de la chaîne de mesure jusqu\'à l\'automate.'];
function demoRand(seed){let x=7;for(const c of seed)x=(x*31+c.charCodeAt(0))>>>0;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296}}
function demoTaches(e,v,n,r){const T=taches(e).filter(t=>t.r.includes(v));const out=[];const used=new Set();while(out.length<Math.min(n,T.length)){const t=T[Math.floor(r()*T.length)];if(used.has(t.k))continue;used.add(t.k);out.push(t.k)}return out}
function demoDonnees(){
 DEBUT='2026-09-14';S.date='2026-12-07';synDef();S.user={uid:'demo'};
 ELEVES=DEMO_APP.map(a=>versEleve(a.id,{...a,cal:'ET1'}));
 const R=[];
 /* périodes en entreprise : blocs commençant aux semaines 3, 7, 10 et 13 (retours au lycée les 12/10, 02/11, 16/11 et 07/12) */
 const blocs=[3,7,10,13];
 ELEVES.forEach((e,ie)=>{const r=demoRand(e.id),txt=e.tpl==='kenzo'?DEMO_TXT_CIRA:DEMO_TXT;
  blocs.forEach((a,ib)=>{const b=bloc(e,a),lim=lundi(b.b+1),id=e.id+'-E-'+b.a;
   if(ib===3&&ie===1)return;   /* Hugo n'a pas encore fait le point du 07/12 */
   const date=iso(ib===2&&ie===2?add(lim,4):lim);   /* Ryan : point du 16/11 fait en retard */
   const sel={};demoTaches(e,'E',5+Math.floor(r()*4),r).forEach(k=>sel[k]={n:1+Math.floor(r()*2)});
   const enAttente=ib===3||(ib===2&&ie===3);
   if(!enAttente){const dv=iso(add(parse(date),ie===2&&ib===1?9:2+Math.floor(r()*3)));for(const k in sel)sel[k].ev=Math.min(3,Math.max(0,sel[k].n+(r()<.3?1:0)-(r()<.15?1:0)));
    R.push({id,sid:e.id,uidE:'demo',tuteurUid:e.tuteurUid,v:'E',per:b.txt,date,txt:txt[(ib+ie)%txt.length],mat:null,prof:null,sel,st:'evalue',evp:'Tuteur',dv,com:ib===1&&ie===0?'Très bon travail sur la consignation, à poursuivre sur le paramétrage.':''})}
   else R.push({id,sid:e.id,uidE:'demo',tuteurUid:e.tuteurUid,v:'E',per:b.txt,date,txt:txt[(ib+ie)%txt.length],mat:null,prof:null,sel,st:'attente'})});
  /* première campagne des collègues (close, avant la visite 1) */
  Object.keys(e.ens).forEach((mat,im)=>{const sel={};demoTaches(e,'U',4,r).forEach(k=>sel[k]={ev:1+Math.floor(r()*2)});
   R.push({id:e.id+'-C-c20261016-'+im,sid:e.id,uidE:'demo',tuteurUid:e.tuteurUid,v:'U',per:'avant le 16/10/2026',date:'2026-10-16',txt:'Évaluation des professeurs de '+mat,mat,prof:'',sel,st:'evalue',evp:'Professeurs ('+mat+')',dv:'2026-10-16',com:''})})});
 S.rep=R;
 /* campagne en cours avant la visite 2 */
 const camps=[];const parProf=[];ELEVES.forEach(e=>Object.entries(e.ens).forEach(([mat,P])=>P.forEach(p=>{let x=parProf.find(o=>o.prof===p&&o.mat===mat);if(!x)parProf.push(x={prof:p,mat,cl:e.cl,tpl:e.tpl,apprentis:[]});x.apprentis.push({sid:e.id,nom:e.nom})})));
 parProf.forEach((p,i)=>{const notes={};if(i%2===0)p.apprentis.slice(0,2).forEach(a=>{const e=eleve(a.sid),r=demoRand(a.sid+p.mat),N={};tachesMat(e.tpl,p.mat).slice(0,3).forEach(g=>g.t.slice(0,2).forEach(t=>N[t.k]=1+Math.floor(r()*3)));notes[a.sid]=N});
  camps.push({id:'demo-camp-'+(i+1),cid:'c20261204',...p,lim:'2026-12-11',actif:true,notes,com:{},rep:Object.keys(notes).length?'2026-12-05':null,cree:'2026-12-04'})});
 S.camps=camps;S.colMails={'M. Lefèvre':'collegue.lefevre@exemple.fr','Mme Garnier':'collegue.garnier@exemple.fr','M. Roussel':'collegue.roussel@exemple.fr','Mme Vidal':'collegue.vidal@exemple.fr'};
 TUT={};ELEVES.forEach((e,i)=>TUT[e.tuteurUid]={nom:e.tut,login:e.tuteurLogin,mdp:'démo',apprenti:e.id});
}
function demoBarre(){if($('#demoVue'))return;const w=document.createElement('div');w.id='demoVue';w.innerHTML=`<label>Démonstration · voir le suivi comme</label><div class="seg" role="group" aria-label="Point de vue">${[['prof','Professeur référent'],['tuteur','Tuteur'],['apprenti','Apprenti']].map(([v,l])=>`<button type="button" data-demovue="${v}" aria-pressed="false">${l}</button>`).join('')}</div>`;
 $('.ctl').insertBefore(w,$('.ctl').firstChild);const n=document.createElement('p');n.className='demo';n.style.cssText='flex-basis:100%;margin:0';n.innerHTML='🎭 <b>Démonstration</b> · apprentis, tuteurs et collègues fictifs · date simulée : lundi 7 décembre 2026 · rien n\'est enregistré';$('.ctl').appendChild(n)}
function demoVue(v){S.form=null;if(v==='tuteur'){S.role='tuteur';S.sid='demo.app.1'}else if(v==='apprenti'){S.role='apprenti';S.sid='demo.app.2'}else{S.role='prof';if(!eleve(S.sid))S.sid=ELEVES[0].id}
 document.querySelectorAll('[data-demovue]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.demovue===v));const dansCadre=window.top!==window;$('#out').hidden=dansCadre;$('#out').textContent='Quitter la démonstration';{const l=document.querySelector('.ctl p.demo a');if(l&&dansCadre)l.parentNode.hidden=true}rendre();window.scrollTo(0,0)}
function demoCollegue(t){const c=(S.camps||[]).find(x=>x.id===t)||(S.camps||[])[0];if(!c)return;CC=c;CC.notes=CC.notes||{};CC.com=CC.com||{};S.role='collegue';
 $('#sidw').hidden=true;$('#c-vue').textContent='Collègue (lycée)';$('#c-app').textContent=CC.apprentis.map(a=>a.nom).join(', ');$('#c-cl').textContent=(CLASSE[CC.cl]||CC.cl)+' · '+CC.mat;$('#c-date').textContent=fdl(parse(S.date));
 document.querySelectorAll('[data-demovue]').forEach(b=>b.setAttribute('aria-pressed','false'));$('#app').innerHTML=vueCollegue()}
function demoDemarrer(){demoDonnees();demoBarre();const q=new URLSearchParams(location.search);
 if(q.get('vue')==='collegue'){demoCollegue(q.get('camp'));return}
 demoVue(['tuteur','apprenti'].includes(q.get('vue'))?q.get('vue'):'prof')}

/* ---------- démarrage ---------- */
fetch('apprentis-donnees.json?v=20261212').then(r=>r.json()).then(D=>{CONTRATS=D.contrats;CAL=D.cal;START=parse(CAL.start);
 if(DEMO){demoDemarrer();return}
 const ctk=new URLSearchParams(location.search).get('c');if(ctk&&/^[a-z0-9]{12,40}$/.test(ctk)){demarrerCollegue(ctk);return}
 onAuthStateChanged(auth,u=>{S.user=u;demarrer(u)})}).catch(()=>{$('#app').innerHTML='<p class="vide">Impossible de charger les contrats. Recharge la page.</p>'});

window.addEventListener('beforeunload',e=>{if(CC&&CC._dirty){e.preventDefault();e.returnValue=''}});
