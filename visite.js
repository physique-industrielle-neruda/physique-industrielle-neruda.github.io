/* ================= Visite guidée du compte de démonstration (02/12/2026) =================
   Pour l'inspecteur ou un collègue : un panneau en bas de l'écran accompagne la visite pas à pas.
   - chaque étape règle elle-même le profil de l'élève fictif (via l'écran « Mode démonstration ») ;
   - l'élément à regarder ou à toucher est entouré en orange ; l'étape suivante vient toute seule
     quand le visiteur fait l'action demandée (ou avec « Suivant ») ;
   - l'étape en cours est gardée dans ce navigateur : on peut quitter et reprendre plus tard.
   Script indépendant : il ne lit que la page (DOM), l'adresse (#…) et le profil enregistré (demo-cfg).
   Il ne fait rien hors du compte de démonstration. Le guide vouvoie le visiteur.
   03/12/2026 : deux parcours — visite express (5 min, pour la direction, appli dans un cadre de tablette) et visite complète (15 min, inchangée).
   12/12/2026 : refonte — dossier d'approfondissement (élève à l'aise, à la place du frein), plus de moment collectif,
   mesure de l'efficacité (onglets Bilan et Difficultés, demo-bilan.html) et suivi des apprentis (apprentis.html?demo=1),
   affichés dans un cadre pleine largeur (#demoCadre). Visite express : 7 min ; visite complète : 20 min. */
(function () {
  "use strict";
  if (window.__visite) return; window.__visite = true;

  var CLE = "visite-demo";
  var DOSSIER = "Sources, conversions et stockage de l'énergie";
  var P = function (niveau, etape) { return { groupe: "et2", dossier: DOSSIER, niveau: niveau, etape: etape }; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var parTexte = function (sel, txt, r) { return $$(sel, r).filter(function (e) { return e.textContent.indexOf(txt) >= 0; })[0] || null; };
  var nav = function (txt) { return parTexte("#classes button", txt); };
  var iframeProf = function () { return $("#demoProf iframe"); };
  var docProf = function () { var f = iframeProf(); try { return f && f.contentDocument; } catch (e) { return null; } };
  var nbDeblocages = function () { var st = window.DEMO_STORE; try { return st ? st.liste("deblocages").length : 0; } catch (e) { return 0; } };
  var etapeActuelle = function () { return $("ol.nv-parcours li.nv-et.actuelle"); };
  /* Élément de l'appli professeur (dans le cadre du téléphone) : un objet qui donne sa position dans la page */
  var dansProf = function (trouver) {
    var f = iframeProf(), d = docProf(); if (!f || !d) return null;
    var el = null; try { el = trouver(d); } catch (e) {} if (!el) return null;
    return { isConnected: true, interne: el, cadre: f,
      getBoundingClientRect: function () { var a = f.getBoundingClientRect(), b = el.getBoundingClientRect(), x0 = a.left + f.clientLeft, y0 = a.top + f.clientTop;
        var top = Math.max(y0, y0 + b.top), bottom = Math.min(y0 + f.clientHeight, y0 + b.bottom);
        return { left: x0 + b.left, top: top, width: b.width, height: Math.max(0, bottom - top), bottom: bottom, right: x0 + b.right }; } };
  };
  /* Pages « Bilan et difficultés » et « Suivi des apprentis » : cadre pleine largeur */
  var iframeCadre = function () { return $("#demoCadre iframe"); };
  var docCadre = function () { var f = iframeCadre(); try { return f && f.contentDocument && f.contentDocument.readyState !== "loading" ? f.contentDocument : null; } catch (e) { return null; } };
  var dansCadre = function (trouver) {
    var f = iframeCadre(), d = docCadre(); if (!f || !d) return null;
    var el = null; try { el = trouver(d); } catch (e) {} if (!el) return null;
    return { isConnected: true, interne: el, cadre: f,
      getBoundingClientRect: function () { var a = f.getBoundingClientRect(), b = el.getBoundingClientRect(), x0 = a.left + f.clientLeft, y0 = a.top + f.clientTop;
        var top = Math.max(y0, y0 + b.top), bottom = Math.min(y0 + f.clientHeight, y0 + b.bottom);
        return { left: x0 + b.left, top: top, width: b.width, height: Math.max(0, bottom - top), bottom: bottom, right: x0 + b.right }; } };
  };
  /* Clique dans le cadre dès qu'il est prêt (bouton de vue « Bilan » / « Difficultés », ou point de vue du suivi des apprentis) */
  var cliquerCadre = function (sel) { attendre(function () { var d = docCadre(), b = d && $(sel, d); if (b) { if (b.getAttribute("aria-pressed") !== "true") b.click(); return true; } return null; }, 15000); };
  var etapeAppro = function () { return $$("ol.nv-parcours > li").filter(function (li) { return /approfondissement/i.test(li.textContent); })[0] || null; };
  var ligneDemo = function (d) { return $$(".jr", d).filter(function (x) { return x.textContent.indexOf("Élève de démonstration") >= 0; })[0] || null; };
  var etapeCorrigee = function () { return $$("ol.nv-parcours li.nv-et.fait").filter(function (li) { var e = $(".nv-etat", li); return e && /Corrigé/.test(e.textContent); })[0] || null; };

  /* ---------- Les étapes ---------- */
  var COMPLETE = [
    { titre: "Bienvenue",
      texte: "Cette visite vous montre le site <b>comme un étudiant le voit</b>, puis <b>l'appli que j'utilise en classe</b>. Elle dure environ <b>20 minutes</b> et se termine par la <b>mesure de l'efficacité</b> d'un dossier et le <b>suivi des apprentis</b>. Le profil de l'élève fictif se règle tout seul à chaque étape : vous n'avez qu'à suivre les consignes en orange. Rien n'est enregistré et aucune donnée d'élève n'est accessible.",
      consigne: "Cliquez sur « Commencer la visite ». Vous pourrez la relancer à tout moment avec le bouton orange « ▶ Visite guidée » du bandeau jaune." , bouton: "Commencer la visite", plusTard: true },

    { page: "accueil", partie: "Côté étudiant", titre: "Avant le dossier : le test d'entrée", profil: P("moyen", "test"),
      texte: "L'élève arrive sur sa classe. Le dossier « Sources, conversions et stockage de l'énergie » est encore <b>sous cadenas</b> : seul le <b>test d'entrée</b> est ouvert. Il vérifie les prérequis en 15 minutes.",
      consigne: "Cliquez sur la carte du dossier entourée en orange.",
      cible: function () { return parTexte(".nv-carte-d", "Sources"); }, attendre: "clic" },

    { page: "dossier", titre: "Le test d'entrée",
      texte: "Le dossier ne s'ouvrira qu'après le test. Vous pouvez le passer pour de vrai : dix questions courtes, sans correction visible. Les réponses ne sont envoyées nulle part.",
      consigne: "Regardez le test d'entrée, puis cliquez sur « Suivant ».",
      cible: function () { return $("ol.nv-parcours"); } },

    { page: "accueil", titre: "Les fiches de révision", profil: P("fragile", "debut"),
      texte: "Le test est fait. Pour cet élève <b>fragile</b>, il a révélé des prérequis manquants : des <b>fiches de révision ciblées</b> se sont ouvertes toutes seules, sans intervention du professeur.",
      consigne: "Cliquez sur l'onglet « Mes révisions ».",
      cible: function () { return nav("Mes révisions"); }, attendre: "clic" },

    { page: "revisions", titre: "Les fiches de révision",
      texte: "Chaque fiche correspond à une compétence ratée au test : un rappel, une méthode, un exemple, puis un petit entraînement avec un indice après la première erreur. Le professeur reçoit les résultats sur son téléphone.",
      consigne: "Regardez les fiches ouvertes, puis cliquez sur « Suivant ».",
      cible: function () { return $(".rv-intro") || $("#view"); }, cadre: function () { var x = $$(".rv"); return x.length ? x[0] : null; } },

    { page: "accueil", titre: "L'accueil de l'étudiant", profil: P("moyen", "activites"),
      texte: "Cet élève est maintenant <b>au milieu du dossier</b>. En haut, il voit tout de suite son avancement, son <b>rythme</b> (« Dans les temps »), le travail qui lui reste et la <b>date d'évaluation prévue</b>. Il n'a jamais à chercher où il en est.",
      consigne: "Cliquez sur le bouton orange « Reprendre ».",
      cible: function () { return $(".nv-hero a.nv-reprendre"); }, cadre: function () { return $(".nv-hero"); }, attendre: "clic" },

    { page: "dossier", titre: "La jauge et le travail à la maison",
      texte: "La <b>jauge</b> compare le travail fait au temps écoulé : en avance, à jour, léger retard ou retard important. Juste dessous, <b>« Mon travail à faire »</b> : un devoir d'environ 15 minutes, calculé pour lui seul à la fin de chaque séance, d'après l'endroit où il s'est arrêté.",
      consigne: "Regardez la jauge, puis cliquez sur « Suivant ».",
      cible: function () { return $(".nv-cote") || $(".rythme"); } },

    { page: "dossier", titre: "Le parcours du dossier",
      texte: "Le dossier se suit étape par étape, dans l'ordre des boucles : activité, point de cours, partie du cours et exemples, exercice. <b>Vert</b> : le corrigé est débloqué. <b>Bleu</b> : l'étape en cours, avec l'énoncé et les coups de pouce ; son corrigé reste verrouillé jusqu'à ce que le professeur ait vérifié le travail.",
      consigne: "Regardez le parcours, puis cliquez sur « Suivant ».",
      cible: function () { return $("ol.nv-parcours"); } },

    { page: "dossier", titre: "Les coups de pouce",
      texte: "Quand l'élève bloque, il ouvre lui-même une aide, en <b>trois niveaux</b> : un rappel, la méthode, puis le début du calcul. Les coups de pouce ne sont jamais notés : ils servent à construire son profil de compétences.",
      consigne: "Dans l'étape en cours, cliquez sur « Ouvrir » en face du coup de pouce.",
      cible: function () { var a = etapeActuelle(); var li = a && ($("li.pouce", a) || null); if (!li) li = $("li.pouce"); return li && $("button.open", li); },
      avant: function () { var a = etapeActuelle(); var d = a && $("details", a); if (d && !d.open) d.open = true; },
      attendre: function () { return !!$(".fiche-ov"); } },

    { page: "dossier", titre: "Les coups de pouce en cascade",
      texte: "Rien n'est visible au départ. L'élève clique sur « voir le coup de pouce 1 » en face de la question qui le bloque. S'il bloque encore, un <b>compte à rebours de 2 minutes</b> l'incite d'abord à chercher avec la première aide ; à la fin, il <b>confirme</b> qu'il en a toujours besoin (« Oui, je l'ouvre » ou « Non, j'ai trouvé »). Seul un niveau vraiment ouvert est compté. L'étiquette violette indique la compétence travaillée.",
      consigne: "Essayez un coup de pouce si vous le souhaitez, puis cliquez sur « Suivant » (la fiche se fermera).",
      cible: function () { return $(".fiche-ov"); }, apres: function () { fermerFiche(); } },

    { page: "dossier", titre: "Un corrigé débloqué",
      texte: "Dans une étape <b>verte</b>, le corrigé est ouvert : le professeur a vérifié le travail sur le papier et l'a coché sur son téléphone. L'élève se corrige seul (encadrés « Erreurs fréquentes »), puis construit en ligne le <b>point de cours</b> de l'activité, phrase par phrase.",
      consigne: "Regardez l'étape entourée (vous pouvez ouvrir le corrigé), puis cliquez sur « Suivant ».",
      avant: function () { fermerFiche(); var li = etapeCorrigee(); var d = li && $("details", li); if (d && !d.open) d.open = true; },
      cible: function () { return etapeCorrigee(); } },

    { page: "accueil", titre: "Un élève fragile", profil: P("fragile", "activites"),
      texte: "Même dossier, même moment, mais un élève <b>fragile</b> : sa jauge affiche un <b>retard important</b> et le travail qui lui reste. C'est lui que mon appli me signale en priorité, et pour qui j'ouvre si besoin le « chemin essentiel ».",
      consigne: "Regardez son état, puis cliquez sur « Suivant ».",
      cible: function () { return $(".nv-hero"); } },

    { page: "accueil", titre: "Un élève à l'aise", profil: P("aise", "cours"),
      texte: "Un élève <b>à l'aise</b> a fini toutes les boucles du dossier avec <b>plus d'une heure d'avance</b>. Il n'attend pas la séance suivante : le site lui a ouvert tout seul un <b>dossier d'approfondissement</b>. Même dossier, même document papier : seuls le rythme et l'aide changent.",
      consigne: "Cliquez sur le bouton orange « Reprendre ».",
      cible: function () { return $(".nv-hero a.nv-reprendre"); }, cadre: function () { return $(".nv-hero"); }, attendre: "clic" },

    { page: "dossier", titre: "Le dossier d'approfondissement",
      texte: "En bas du parcours, l'étape <b>« Dossier d'approfondissement »</b> : des exercices plus techniques et moins guidés, comme une partie de sujet de BTS. Le site en ouvre assez pour couvrir l'avance de l'élève (1 h d'avance ≈ 1 h d'exercices). Ils sont <b>facultatifs</b>, hors jauge et hors note ; le corrigé s'ouvre quand l'élève clique « J'ai terminé l'exercice ». Sa jauge lui rappelle de garder du temps pour l'animation de synthèse.",
      consigne: "Regardez l'étape entourée, puis cliquez sur « Suivant ».",
      cible: function () { return etapeAppro() || $("ol.nv-parcours"); } },

    { page: "accueil", titre: "Le profil de compétences", profil: P("moyen", "fini"),
      texte: "Le dossier est terminé et l'évaluation corrigée. L'élève consulte son <b>profil de compétences</b>.",
      consigne: "Cliquez sur l'onglet « Mes compétences ».",
      cible: function () { return nav("Mes compétences"); }, attendre: "clic" },

    { page: "competences", titre: "Le profil de compétences",
      texte: "Pour les cinq compétences de la démarche scientifique (S'approprier, Analyser, Réaliser, Valider, Communiquer), la barre montre son <b>autonomie</b> (d'après les coups de pouce et l'animation) et le losange sa <b>réussite à l'évaluation</b>. Il n'y a <b>ni note ni classement</b> : le profil sert à l'élève pour se situer.",
      consigne: "Parcourez la page, puis cliquez sur « Suivant ».",
      cible: function () { return $(".cpf") || $("#view"); } },

    { page: "accueil", partie: "Côté professeur", titre: "Passer côté professeur", profil: P("moyen", "activites"),
      texte: "Voyons maintenant ce que je vois en classe, sur mon téléphone. L'appli est remplie avec des <b>classes fictives</b> ; l'élève de démonstration fait partie de la classe de BTS ET 2e année.",
      consigne: "Cliquez sur « Côté professeur », dans le bandeau jaune.",
      cible: function () { return $('.demo-band button[data-c="prof"]'); }, attendre: "clic" },

    { page: "prof", titre: "L'appli professeur",
      texte: "Voici l'appli telle qu'elle s'affiche sur mon téléphone. Elle peut mettre quelques secondes à préparer les classes fictives.",
      consigne: "Dans le téléphone, touchez la classe « BTS ET – 2e année (classe fictive) ».",
      cible: function () { return dansProf(function (d) { return parTexte(".card .row", "BTS ET", d); }) || iframeProf(); },
      attendre: function () { var d = docProf(); return !!(d && $(".tabs", d)); } },

    { page: "prof", titre: "Le tableau de bord de la séance",
      texte: "En arrivant en cours, l'onglet <b>« Aujourd'hui »</b> rassemble tout ce qui demande mon attention, du plus urgent au moins urgent : les élèves qui attendent une vérification, les mini-oraux, les élèves en retard, ceux qui peuvent aider un camarade.",
      consigne: "En face de « Élève de démonstration », touchez le bouton vert « Fait → débloquer ».",
      cible: function () { return dansProf(function (d) { var l = ligneDemo(d); return l && parTexte("button", "Fait", l); }) || iframeProf(); },
      avant: function () { var d = docProf(); var b = d && parTexte(".tabs button", "Aujourd", d); if (b && b.getAttribute("aria-selected") !== "true") b.click(); MEMO.deb = nbDeblocages(); },
      attendre: function () { return nbDeblocages() > (MEMO.deb || 0); } },

    { page: "prof", titre: "Le rythme de la classe",
      texte: "Le corrigé est débloqué. L'onglet <b>« Rythme »</b> aligne les jauges de toute la classe sur la même échelle : en un coup d'œil, je vois qui est en avance, à jour ou en retard. C'est avec cette vue que je décide d'un tutorat ou d'une reprise de notion avec quelques élèves.",
      consigne: "Dans le téléphone, touchez l'onglet « Rythme », puis cliquez sur « Suivant ».",
      cible: function () { return dansProf(function (d) { var b = parTexte(".tabs button", "Rythme", d); return b && b.getAttribute("aria-selected") !== "true" ? b : $("#pane", d); }) || iframeProf(); } },

    { page: "prof", titre: "Le calendrier",
      texte: "Le <b>calendrier</b> est le vrai : celui de mes classes, d'après mon emploi du temps Pronote. Il ne contient aucune donnée d'élève.",
      consigne: "Cliquez sur l'onglet « Calendrier ».",
      cible: function () { return nav("Calendrier"); }, attendre: "clic" },

    { page: "calendrier", titre: "La progression de l'année",
      texte: "En haut, les heures faites et restantes de chaque classe, la prochaine séance et la prochaine évaluation. Plus bas, la <b>progression annuelle</b> : ce qui a été fait (en plein), les dossiers qui restent, placés sur les vraies séances à venir (en pointillés), et en orange ce qui ne tiendrait plus avant la fin de l'année. Je vois tout de suite si une classe tiendra le calendrier.",
      consigne: "Parcourez la page, puis cliquez sur « Suivant ».",
      cible: function () { return $(".pg-box") || $(".cal-tab") || $("#view"); } },

    { page: "calendrier", titre: "Mesurer l'efficacité d'un dossier",
      texte: "Sur le PC de mon bureau, deux onglets du tableau de bord me disent si un dossier a vraiment fait progresser la classe. Ils utilisent les données que le site enregistre déjà : <b>rien de plus n'est demandé aux élèves</b>. La classe affichée est fictive.",
      consigne: "Cliquez sur l'onglet « Bilan et difficultés ».",
      cible: function () { return nav("Bilan et difficultés"); }, attendre: "clic" },

    { page: "bilan", titre: "Le bilan d'un dossier",
      texte: "L'onglet <b>« Bilan »</b> classe chaque élève en <b>fragile, moyen ou à l'aise</b>, au test d'entrée puis à l'évaluation de fin de dossier. Le tableau croisé montre d'où partent les élèves et où ils arrivent. Ici, 3 élèves fragiles sur 4 ont quitté ce groupe, et l'écart entre les plus à l'aise et les plus fragiles s'est resserré.",
      consigne: "Faites défiler le cadre si vous le souhaitez, puis cliquez sur « Suivant ».",
      avant: function () { cliquerCadre('[data-v="bilan"]'); },
      cible: function () { return dansCadre(function (d) { return $(".kpis", d); }) || iframeCadre(); } },

    { page: "bilan", titre: "Les difficultés rencontrées",
      texte: "L'onglet <b>« Difficultés »</b> classe les questions qui ont bloqué une grande partie de la classe, d'après les coups de pouce ouverts, avec un diagnostic : « trop dure ou mal posée ? », « difficulté réelle », « déclic à donner ». L'évaluation de fin de dossier confirme ou non ces difficultés. C'est ce qui me dit quoi reprendre avant le dossier suivant.",
      consigne: "Regardez le classement des points durs, puis cliquez sur « Suivant ».",
      avant: function () { cliquerCadre('[data-v="diff"]'); },
      cible: function () { return dansCadre(function (d) { var t = $(".bl .bx", d); return t && /Points durs/.test(t.textContent) ? t : null; }) || iframeCadre(); } },

    { page: "bilan", titre: "Le suivi des apprentis",
      texte: "Pour mes apprentis de 1re année, le <b>contrat de co-formation</b> se remplit au fil de l'année sur le site, avec leur tuteur en entreprise et mes collègues de l'enseignement professionnel. Apprentis, tuteurs et entreprises sont fictifs.",
      consigne: "Cliquez sur l'onglet « Suivi des apprentis ».",
      cible: function () { return nav("Suivi des apprentis"); }, attendre: "clic" },

    { page: "apprentis", titre: "Mon tableau de bord des apprentis",
      texte: "Pour chaque apprenti : le rapport attendu à son retour au lycée, les évaluations en attente chez le tuteur, les retards et l'avancement de son contrat. Avant chaque visite, mes collègues notent les tâches du lycée par un simple lien, et un récapitulatif prépare la visite. Des mails automatiques <b>[À faire]</b> ou <b>[Pour info]</b> préviennent chacun à chaque étape.",
      consigne: "Parcourez le cadre, puis cliquez sur « Suivant ».",
      avant: function () { cliquerCadre('[data-demovue="prof"]'); },
      cible: function () { return dansCadre(function (d) { return $("table.dash", d); }) || iframeCadre(); } },

    { page: "apprentis", titre: "Le compte du tuteur",
      texte: "Le tuteur a son propre compte, qui ne montre que son apprenti. Il lit ce que l'apprenti a fait en entreprise et donne un niveau à chaque tâche du contrat, avec l'échelle de l'IFPRA. L'apprenti, lui, décrit sa période en quelques phrases, à l'écrit ou à l'oral (bouton « Apprenti » du cadre).",
      consigne: "Vous pouvez essayer : cliquez un niveau en face d'une tâche, puis cliquez sur « Suivant ».",
      avant: function () { cliquerCadre('[data-demovue="tuteur"]'); },
      cible: function () { return dansCadre(function (d) { return $(".rap", d); }) || iframeCadre(); } },

    { page: "apprentis", partie: "Retour côté étudiant", titre: "L'effet chez l'élève",
      texte: "Revenons chez l'élève de démonstration, à qui vous venez de débloquer un corrigé depuis l'appli.",
      consigne: "Cliquez sur « Côté étudiant », dans le bandeau jaune.",
      cible: function () { return $('.demo-band button[data-c="eleve"]'); }, attendre: "clic" },

    { page: "accueil", titre: "Le corrigé est arrivé",
      texte: "Un message a annoncé le corrigé, qui est maintenant <b>ouvert dans son dossier</b> : c'est exactement ce qui se passe en classe, dans la seconde où je touche sa case. L'élève se corrige seul et passe à la suite.",
      consigne: "Ouvrez le dossier avec « Reprendre » si vous voulez le vérifier, puis cliquez sur « Suivant ».",
      cible: function () { return $(".nv-hero") || $("ol.nv-parcours"); } },

    { titre: "Fin de la visite",
      texte: "Vous avez vu l'essentiel : un même dossier pour tous, des aides que chacun ouvre quand il en a besoin, une correction au plus près du travail de chaque élève, un suivi individuel sur mon téléphone, la mesure de l'efficacité de chaque dossier et le suivi des apprentis avec leurs tuteurs.<br>Vous pouvez continuer librement : <b>« Changer de profil »</b> (bandeau jaune) permet de choisir une autre classe, un autre niveau ou un autre moment du dossier. La visite peut être relancée à tout moment depuis ce bandeau.",
      consigne: "", bouton: "Terminer la visite" }
  ];

  /* ---------- Visite express (03/12/2026) : 5 minutes, pour la direction ----------
     Même mécanique que la visite complète ; l'appli professeur s'affiche dans un cadre de tablette. 12/12/2026 : + efficacité et apprentis (7 min). */
  var EXPRESS = [
    { titre: "Visite express",
      texte: "Cette visite courte vous montre en <b>7 minutes</b> comment se déroule un dossier : d'abord <b>du côté de l'étudiant</b>, puis <b>dans l'appli que j'utilise en classe</b>, avec la <b>mesure de l'efficacité</b> d'un dossier et le <b>suivi des apprentis</b>. Le profil de l'élève fictif se règle tout seul : vous n'avez qu'à suivre les consignes en orange. Rien n'est enregistré et aucune donnée d'élève n'est accessible.",
      consigne: "Cliquez sur « Commencer la visite ».", bouton: "Commencer la visite", plusTard: true,
      autre: { texte: "Visite complète (20 min)", mode: "complete" } },

    { page: "accueil", partie: "Côté étudiant", titre: "Le principe", profil: P("moyen", "activites"),
      texte: "Tous les élèves ont <b>le même dossier</b>, mais chacun y avance <b>à son rythme</b>. Le corrigé d'une activité ne s'ouvre que lorsque j'ai <b>vérifié son travail</b> sur le papier. En haut de son écran, l'élève voit où il en est, le travail qui lui reste et la date de l'évaluation.",
      consigne: "Cliquez sur le bouton orange « Reprendre ».",
      cible: function () { return $(".nv-hero a.nv-reprendre"); }, cadre: function () { return $(".nv-hero"); }, attendre: "clic" },

    { page: "dossier", titre: "Le parcours et la jauge",
      texte: "Le dossier se suit étape par étape. <b>Vert</b> : corrigé débloqué. <b>Bleu</b> : l'étape en cours, dont le corrigé reste <b>sous cadenas</b>. La <b>jauge</b> compare le travail fait au temps écoulé : en avance, dans les temps ou en retard.",
      consigne: "Regardez le parcours, puis cliquez sur « Suivant ».",
      cible: function () { return $("ol.nv-parcours"); } },

    { page: "dossier", titre: "Les coups de pouce",
      texte: "Quand il bloque, l'élève n'attend pas que je sois disponible : il ouvre lui-même une <b>aide graduée</b>, en trois niveaux.",
      consigne: "Dans l'étape en cours, cliquez sur « Ouvrir » en face du coup de pouce.",
      cible: function () { var a = etapeActuelle(); var li = a && ($("li.pouce", a) || null); if (!li) li = $("li.pouce"); return li && $("button.open", li); },
      avant: function () { var a = etapeActuelle(); var d = a && $("details", a); if (d && !d.open) d.open = true; },
      attendre: function () { return !!$(".fiche-ov"); } },

    { page: "dossier", titre: "Une aide à la demande",
      texte: "Un rappel, puis la méthode, puis le début du calcul : avant chaque niveau, un court délai incite l'élève à chercher, puis il confirme qu'il en a encore besoin. Les coups de pouce <b>ne sont jamais notés</b>. Chacun est relié à une <b>compétence</b> (étiquette violette) : de mon côté, je vois qui a eu besoin de quelle aide.",
      consigne: "Cliquez sur « Suivant » (la fiche se fermera).",
      cible: function () { return $(".fiche-ov"); }, apres: function () { fermerFiche(); } },

    { partie: "Côté professeur", titre: "Passer côté professeur",
      texte: "Voyons maintenant ce que je vois en classe. L'appli est remplie avec des <b>classes fictives</b> ; l'élève de démonstration fait partie de la classe de BTS ET 2e année.",
      consigne: "Cliquez sur « Côté professeur », dans le bandeau jaune.",
      avant: function () { fermerFiche(); },
      cible: function () { return $('.demo-band button[data-c="prof"]'); }, attendre: "clic" },

    { page: "prof", titre: "Le tableau de bord de la séance",
      texte: "Voici l'appli, telle qu'elle s'affiche sur une tablette. L'onglet <b>« Aujourd'hui »</b> rassemble tout ce qui demande mon attention pendant la séance : les <b>devoirs à vérifier</b>, les <b>élèves à aller voir</b> par ordre de priorité, le 🎤 des mini-oraux. Je passe voir l'élève, je regarde son dossier papier et je le coche.",
      consigne: "En face de « Élève de démonstration », touchez le bouton vert « Fait → débloquer ».",
      cible: function () { return dansProf(function (d) { var l = ligneDemo(d); return l && parTexte("button", "Fait", l); }) || iframeProf(); },
      avant: function () { MEMO.deb = nbDeblocages();
        attendre(function () { var d = docProf(); if (!d) return null; if ($(".tabs", d)) return d; var r = parTexte(".card .row", "BTS ET", d); if (r && !r.__vg) { r.__vg = 1; r.click(); } return null; }, 30000)
          .then(function (d) { var b = d && parTexte(".tabs button", "Aujourd", d); if (b && b.getAttribute("aria-selected") !== "true") b.click(); }); },
      attendre: function () { return nbDeblocages() > (MEMO.deb || 0); } },

    { page: "prof", titre: "Le suivi de la classe",
      texte: "Le corrigé est débloqué. L'onglet <b>« Rythme »</b> aligne les jauges de toute la classe : je vois d'un coup d'œil qui est en avance et qui est en retard, avec la <b>note d'investissement</b> de chacun, fondée sur son travail. Dans l'onglet « Corrigés », un tableau montre les <b>coups de pouce</b> ouverts par chaque élève.",
      consigne: "Dans l'appli, touchez l'onglet « Rythme », puis cliquez sur « Suivant ».",
      cible: function () { return dansProf(function (d) { var b = parTexte(".tabs button", "Rythme", d); return b && b.getAttribute("aria-selected") !== "true" ? b : $("#pane", d); }) || iframeProf(); } },

    { page: "prof", titre: "Mesurer l'efficacité",
      texte: "Sur le PC de mon bureau, je vérifie pour chaque dossier s'il a vraiment fait progresser la classe, à partir des données que le site enregistre déjà.",
      consigne: "Cliquez sur l'onglet « Bilan et difficultés ».",
      cible: function () { return nav("Bilan et difficultés"); }, attendre: "clic" },

    { page: "bilan", titre: "Le bilan d'un dossier",
      texte: "L'onglet <b>« Bilan »</b> compare la position de chaque élève (fragile, moyen, à l'aise) au test d'entrée et à l'évaluation de fin de dossier : ici, 3 élèves fragiles sur 4 ont progressé. L'onglet <b>« Difficultés »</b> classe les questions qui ont bloqué une grande partie de la classe : je les reprends avant le dossier suivant.",
      consigne: "Regardez le bilan (vous pouvez ouvrir « Difficultés » dans le cadre), puis cliquez sur « Suivant ».",
      avant: function () { cliquerCadre('[data-v="bilan"]'); },
      cible: function () { return dansCadre(function (d) { return $(".kpis", d); }) || iframeCadre(); } },

    { page: "bilan", titre: "Le suivi des apprentis",
      texte: "Pour mes apprentis de 1re année, le contrat de co-formation se remplit au fil de l'année sur le site, avec leur tuteur et mes collègues.",
      consigne: "Cliquez sur l'onglet « Suivi des apprentis ».",
      cible: function () { return nav("Suivi des apprentis"); }, attendre: "clic" },

    { page: "apprentis", titre: "Le contrat de co-formation",
      texte: "Au retour au lycée, l'apprenti décrit sa période en entreprise ; son <b>tuteur</b> l'évalue depuis son propre compte ; mes <b>collègues</b> notent les tâches du lycée par un simple lien. Je suis l'avancement de chacun et chaque visite est préparée à l'avance. Les boutons du cadre montrent aussi les comptes du tuteur et de l'apprenti (fictifs).",
      consigne: "Parcourez le cadre, puis cliquez sur « Suivant ».",
      avant: function () { cliquerCadre('[data-demovue="prof"]'); },
      cible: function () { return dansCadre(function (d) { return $("table.dash", d); }) || iframeCadre(); } },

    { page: "apprentis", partie: "Retour côté étudiant", titre: "L'effet chez l'élève",
      texte: "Revenons chez l'élève de démonstration, à qui vous venez de débloquer un corrigé.",
      consigne: "Cliquez sur « Côté étudiant », dans le bandeau jaune.",
      cible: function () { return $('.demo-band button[data-c="eleve"]'); }, attendre: "clic" },

    { page: "accueil", titre: "Le corrigé est arrivé",
      texte: "Le corrigé est <b>ouvert dans son dossier</b>, dans la seconde où j'ai touché sa case. Il s'affiche dans la page avec <b>le nom de l'élève en filigrane</b>, sans téléchargement ni impression. L'élève se corrige seul et passe à la suite, pendant que je vais voir un autre élève.",
      consigne: "Cliquez sur « Suivant ».",
      cible: function () { return $(".nv-hero") || $("ol.nv-parcours"); } },

    { page: "competences", titre: "Le profil de compétences", profil: P("moyen", "fini"),
      texte: "À la fin du dossier, l'élève consulte son <b>profil de compétences</b> : pour chaque compétence de la démarche scientifique, la barre montre son <b>autonomie</b> (d'après les coups de pouce utilisés) et le losange sa <b>réussite à l'évaluation</b>. Ni note ni classement : il sert à l'élève pour se situer.",
      consigne: "Parcourez la page, puis cliquez sur « Suivant ».",
      cible: function () { return $(".cpf") || $("#view"); } },

    { titre: "Fin de la visite",
      texte: "Vous avez vu l'essentiel : un même dossier pour tous, une aide que chacun ouvre quand il en a besoin, une correction au plus près du travail de chaque élève et un suivi individuel pendant la séance.<br>Vous avez aussi vu comment je mesure l'efficacité de chaque dossier et comment je suis mes apprentis.<br>Pour aller plus loin, la <b>visite complète</b> (20 minutes) montre aussi le test d'entrée, les fiches de révision, le dossier d'approfondissement des élèves en avance, le calendrier de l'année et les difficultés rencontrées.",
      consigne: "", bouton: "Terminer la visite", autre: { texte: "Visite complète (20 min)", mode: "complete" } }
  ];
  var ETAPES = COMPLETE, MODE = "complete";
  var MEMO = {};

  /* ---------- Outils ---------- */
  function fermerFiche() { var ov = $(".fiche-ov"); if (!ov) return; var b = $(".bar button", ov) || $("button", ov); if (b) b.click(); else ov.remove(); }
  function attendre(test, max) {
    return new Promise(function (ok) { var t0 = Date.now();
      (function boucle() { var r = null; try { r = test(); } catch (e) {} if (r) return ok(r); if (Date.now() - t0 > (max || 15000)) return ok(null); setTimeout(boucle, 150); })(); });
  }
  function cfgActuel() { try { return JSON.parse(localStorage.getItem("demo-cfg") || "null"); } catch (e) { return null; } }
  function memeCfg(a, b) { return a && b && a.groupe === b.groupe && a.dossier === b.dossier && a.niveau === b.niveau && a.etape === b.etape; }
  function siteDe(g) { return /^et/.test(g) ? "et" : /^cira/.test(g) ? "cira" : "cim"; }
  function choisir(sel, val) { if (!sel) return false; var o = $$("option", sel).filter(function (x) { return x.value === val; })[0]; if (!o) return false; sel.value = val; sel.dispatchEvent(new Event("change", { bubbles: true })); return true; }
  function enDemo() { return !!($(".demo-band") || $(".demo-box") || nav("Démonstration")); }

  /* Règle le profil de l'élève fictif en passant par l'écran « Mode démonstration » */
  function appliquerProfil(p) {
    if (memeCfg(cfgActuel(), p)) return Promise.resolve(true);
    occupe("Préparation du profil de l'élève…");
    if (location.hash !== "#demo") location.hash = "demo";
    return attendre(function () { return $(".demo-box #dg"); }).then(function (dg) {
      if (!dg) return false;
      choisir(dg, p.groupe); choisir($(".demo-box #dd"), p.dossier); choisir($(".demo-box #dn"), p.niveau); choisir($(".demo-box #de"), p.etape);
      var b = $(".demo-box .btn"); if (!b) return false; b.click();
      return attendre(function () { return location.hash !== "#demo" && memeCfg(cfgActuel(), p) && $(".nv-hero, .nv-dos-head"); }, 30000).then(function (r) { return !!r; });
    });
  }
  /* Page attendue par l'étape (utile quand on reprend la visite au milieu) */
  function allerPage(page, p) {
    var site = siteDe(p.groupe);
    var H = { accueil: "#" + site, dossier: "#" + site + "/" + encodeURIComponent(p.dossier), revisions: "#revisions", competences: "#mes-competences", prof: "#demo-appli", calendrier: "#demo-calendrier", bilan: "#demo-bilan", apprentis: "#demo-apprentis" };
    var OK = { accueil: function () { return $(".nv-hero") || $(".nv-carte-d"); }, dossier: function () { return $(".nv-dos-head"); }, revisions: function () { return $(".rv, .rv-intro"); },
      competences: function () { return $(".cpf"); }, prof: function () { return iframeProf(); }, calendrier: function () { return $(".cal-tab, .pg-box"); },
      bilan: function () { return iframeCadre(); }, apprentis: function () { return iframeCadre(); } };
    var h = H[page]; if (!h) return Promise.resolve();
    var cur = location.hash; try { cur = decodeURIComponent(cur); } catch (x) {}
    var vise = h; try { vise = decodeURIComponent(h); } catch (x) {}
    if (cur !== vise) location.hash = h.slice(1);
    return attendre(OK[page], 15000);
  }

  /* ---------- Affichage ---------- */
  var CSS = ".vg-panel{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);width:min(620px,calc(100vw - 20px));z-index:2147483000;background:#fff;color:#18212F;border-radius:14px;box-shadow:0 10px 36px rgba(16,30,60,.35);font:15px/1.45 Arial,Helvetica,sans-serif;overflow:hidden;border:1px solid #c9d3e2}"
    + ".vg-h{display:flex;align-items:center;gap:10px;background:#1F3864;color:#fff;padding:9px 14px}.vg-h b{flex:1;font-size:15.5px}.vg-h .vg-n{font-size:12.5px;opacity:.85;white-space:nowrap}"
    + ".vg-x{border:0;background:none;color:#fff;font:700 20px/1 Arial;cursor:pointer;padding:0 2px}"
    + ".vg-bar{height:4px;background:#DEEAF6}.vg-bar i{display:block;height:100%;background:#C55A11;transition:width .3s}"
    + ".vg-c{padding:10px 14px 4px;max-height:32vh;overflow:auto}.vg-c p{margin:0 0 8px}.vg-part{font-size:11.5px;font-weight:700;letter-spacing:.06em;color:#C55A11;text-transform:uppercase;margin-bottom:2px}"
    + ".vg-cons{background:#FBE5D6;border-left:4px solid #C55A11;border-radius:6px;padding:7px 10px;font-weight:700;color:#7A3306}"
    + ".vg-b{display:flex;gap:8px;justify-content:flex-end;align-items:center;padding:8px 14px 12px;flex-wrap:wrap}.vg-b button{font:700 14px Arial,sans-serif;border-radius:8px;padding:8px 14px;cursor:pointer;border:1px solid #1F3864;background:#fff;color:#1F3864}"
    + ".vg-b button.vg-ok{background:#1F3864;color:#fff}.vg-b .vg-att{margin-right:auto;font-size:12.5px;color:#5A6577}.vg-b button[disabled]{opacity:.4;cursor:default}"
    + ".vg-ring{position:fixed;z-index:2147482999;pointer-events:none;border:3px solid #C55A11;border-radius:10px;box-shadow:0 0 0 4px rgba(197,90,17,.25);animation:vgp 1.4s ease-in-out infinite;transition:all .15s}"
    + "@keyframes vgp{0%,100%{box-shadow:0 0 0 3px rgba(197,90,17,.35)}50%{box-shadow:0 0 0 10px rgba(197,90,17,.05)}}"
    + ".vg-lance{font:700 14px Arial,sans-serif;border:0;border-radius:999px;background:#C55A11;color:#fff;padding:7px 14px;cursor:pointer}"
    + ".demo-box .vg-lance{display:block;margin:0 0 14px;padding:11px 18px;font-size:15px}"
    + "body.vg-actif{padding-bottom:var(--vg-h,240px)}"
    + ".demo-box .vg-lance.vg-sec{background:#fff;color:#C55A11;border:2px solid #C55A11;padding:9px 16px}.demo-band .vg-lance.vg-sec{background:#fff;color:#C55A11;border:1px solid #C55A11;padding:6px 12px}"
    + ".vg-b button.vg-autre{border-color:#C55A11;color:#C55A11;margin-right:auto}"
    + "body.vg-tablette #demoProf iframe{width:min(800px,100%);height:min(1000px,80vh);border:16px solid #1b2433;border-radius:30px}"
    + "@media (max-width:600px){.vg-panel{bottom:0;border-radius:14px 14px 0 0;width:100vw}.vg-c{max-height:28vh}}";
  var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  var panel = null, ring = null, i = -1, cibleEl = null, cadreEl = null, gen = 0, pret = -1, attenteTimer = null;

  function cle(m) { return (m || MODE) === "express" ? CLE + "-express" : CLE; }
  function sauver() { try { localStorage.setItem(cle(), String(i)); localStorage.setItem(CLE + "-vue", "1"); localStorage.setItem(CLE + "-mode", MODE); } catch (e) {} }
  function dejaVue() { try { return !!localStorage.getItem(CLE + "-vue"); } catch (e) { return true; } }
  function oublier() { try { localStorage.removeItem(cle()); localStorage.removeItem(CLE + "-mode"); } catch (e) {} }
  function lu(m) { try { var v = localStorage.getItem(cle(m)); return v === null ? -1 : +v; } catch (e) { return -1; } }
  function modeEnCours() { try { return localStorage.getItem(CLE + "-mode") === "express" ? "express" : "complete"; } catch (e) { return "complete"; } }
  function choisirMode(m) { MODE = m === "express" ? "express" : "complete"; ETAPES = MODE === "express" ? EXPRESS : COMPLETE; document.body.classList.toggle("vg-tablette", MODE === "express"); }
  function lancer(m, n) { if (panel) detruire(); i = -1; choisirMode(m); aller(n > 0 ? n : 0); }

  function construire() {
    if (panel) return;
    panel = document.createElement("section"); panel.className = "vg-panel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Visite guidée");
    panel.innerHTML = '<div class="vg-h"><b class="vg-t"></b><span class="vg-n"></span><button class="vg-x" type="button" aria-label="Quitter la visite" title="Quitter la visite">×</button></div>'
      + '<div class="vg-bar"><i></i></div><div class="vg-c"></div>'
      + '<div class="vg-b"><button type="button" class="vg-autre" hidden></button><span class="vg-att"></span><button type="button" class="vg-prec">Précédent</button><button type="button" class="vg-ok">Suivant</button></div>';
    document.body.appendChild(panel);
    ring = document.createElement("div"); ring.className = "vg-ring"; ring.hidden = true; document.body.appendChild(ring);
    $(".vg-x", panel).onclick = quitter;
    $(".vg-prec", panel).onclick = function () { if (ETAPES[i] && ETAPES[i].plusTard) { quitter(); return; } if (i > 0) aller(i - 1); };
    $(".vg-ok", panel).onclick = function () { suivant(); };
    $(".vg-autre", panel).onclick = function () { var e = ETAPES[i]; if (e && e.autre) { var m = e.autre.mode; quitter(); lancer(m, 0); } };
    document.body.classList.add("vg-actif");
    suivreCadre();
  }
  function detruire() {
    gen++; clearTimeout(attenteTimer);
    if (panel) panel.remove(); if (ring) ring.remove(); panel = ring = null; cibleEl = cadreEl = null;
    document.body.classList.remove("vg-actif"); document.body.classList.remove("vg-tablette");
  }
  function quitter() { var e = ETAPES[i]; if (e && e.apres) try { e.apres(); } catch (x) {} detruire(); oublier(); i = -1; boutons(); }
  function occupe(txt) { if (!panel) return; $(".vg-c", panel).innerHTML = "<p>" + txt + "</p>"; $(".vg-ok", panel).disabled = true; ring.hidden = true; }

  function suivreCadre() {
    if (!panel) return;
    /* la page se redessine souvent : on retrouve la cible à chaque image */
    var e = ETAPES[i];
    if (e && pret === gen) { try { var c = e.cadre ? e.cadre() : null; var t = e.cible ? e.cible() : null; cadreEl = c; cibleEl = t; } catch (x) {} }
    var el = cadreEl || cibleEl;
    if (el === true) el = null;
    if (el && el.isConnected) {
      var r = el.getBoundingClientRect();
      if (r.width && r.height) { var m = 5; ring.hidden = false; ring.style.left = (r.left - m) + "px"; ring.style.top = (r.top - m) + "px"; ring.style.width = (r.width + 2 * m) + "px"; ring.style.height = (r.height + 2 * m) + "px"; }
      else ring.hidden = true;
    } else ring.hidden = true;
    document.body.style.setProperty("--vg-h", (panel.offsetHeight + 24) + "px");
    requestAnimationFrame(suivreCadre);
  }

  function rendre(e) {
    $(".vg-t", panel).textContent = e.titre;
    $(".vg-n", panel).textContent = (i === 0 ? "" : "Étape " + i + " / " + (ETAPES.length - 1));
    $(".vg-bar i", panel).style.width = (100 * i / (ETAPES.length - 1)) + "%";
    $(".vg-c", panel).innerHTML = (e.partie ? '<div class="vg-part">' + e.partie + "</div>" : "") + "<p>" + e.texte + "</p>" + (e.consigne ? '<p class="vg-cons">➜ ' + e.consigne + "</p>" : "");
    $(".vg-c", panel).scrollTop = 0;
    var pr = $(".vg-prec", panel); pr.hidden = false; pr.disabled = false; pr.textContent = e.plusTard ? "Plus tard" : "Précédent";
    if (i === 0 && !e.plusTard) pr.hidden = true;
    var ok = $(".vg-ok", panel); ok.disabled = false;
    ok.textContent = e.bouton || (e.attendre ? "Passer cette étape" : "Suivant");
    ok.classList.toggle("vg-ok", true);
    $(".vg-att", panel).textContent = e.attendre ? "L'étape suivante viendra toute seule." : "";
    var au = $(".vg-autre", panel); au.hidden = !e.autre; if (e.autre) au.textContent = e.autre.texte;
  }

  function aller(n) {
    var prec = ETAPES[i]; if (prec && prec.apres && n !== i) try { prec.apres(); } catch (x) {}
    i = Math.max(0, Math.min(n, ETAPES.length - 1)); sauver();
    var e = ETAPES[i], g = ++gen; clearTimeout(attenteTimer);
    construire(); cibleEl = cadreEl = null; document.body.classList.toggle("vg-tablette", MODE === "express");
    /* profil de l'étape (ou le dernier profil défini avant, quand on reprend la visite) */
    var p = null; for (var k = i; k >= 0; k--) if (ETAPES[k].profil) { p = ETAPES[k].profil; break; }
    var prep = Promise.resolve();
    if (e.profil || (p && !memeCfg(cfgActuel(), p))) prep = appliquerProfil(p);
    prep = prep.then(function () { if (g === gen && e.page && p) return allerPage(e.page, p); });
    prep.then(function () {
      if (g !== gen) return;
      rendre(e);
      if (e.avant) try { e.avant(); } catch (x) {}
      return attendre(function () { return e.cible ? e.cible() : true; }, 12000);
    }).then(function (el) {
      if (g !== gen) return;
      pret = g;
      if (el && el !== true) setTimeout(function () { if (g === gen) montrer(e); }, 450);   // après le retour en haut de page du site
      surveiller(e, g);
    });
  }
  function surveiller(e, g) {
    if (!e.attendre) return;
    if (e.attendre === "clic") return;   // géré par l'écoute globale des clics (la cible peut être redessinée)
    (function boucle() { if (g !== gen) return; var r = false; try { r = e.attendre(); } catch (x) {} if (r) { suivant(); return; } attenteTimer = setTimeout(boucle, 300); })();
  }
  /* Fait défiler la page pour que la cible soit visible au-dessus du panneau */
  function montrer(e) {
    var s = (e.cadre && e.cadre()) || (e.cible && e.cible()); if (!s || s === true || s.id === "view") return;
    if (s.interne) { try { s.interne.scrollIntoView({ block: "center" }); } catch (x) {} s = s.cadre; }
    var r = s.getBoundingClientRect(), haut = 70, bas = window.innerHeight - (panel ? panel.offsetHeight + 24 : 0);
    if (r.top >= haut && r.bottom <= bas) return;
    var y = window.scrollY + r.top - haut;
    if (r.height < bas - haut) y = window.scrollY + r.top - Math.max(haut, (bas - haut - r.height) / 2 + haut);
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }
  document.addEventListener("click", function (ev) {
    var e = ETAPES[i]; if (!panel || !e || e.attendre !== "clic" || pret !== gen) return;
    var t = null; try { t = e.cible(); } catch (x) {}
    if (t && t !== true && (t === ev.target || t.contains(ev.target))) { var g = gen; setTimeout(function () { if (g === gen) suivant(); }, 250); }
  }, true);
  function suivant() { if (i >= ETAPES.length - 1) { quitter(); return; } aller(i + 1); }

  /* ---------- Boutons pour lancer la visite ---------- */
  function boutons() {
    var box = $(".demo-box");
    if (box && !$(".vg-lance", box)) {
      var rx = lu("express"), rc = lu("complete");
      var bx = document.createElement("button"); bx.type = "button"; bx.className = "vg-lance";
      bx.textContent = rx > 0 ? "▶ Reprendre la visite express (étape " + rx + " / " + (EXPRESS.length - 1) + ")" : "▶ Visite express : l'essentiel en 7 minutes";
      bx.onclick = function () { lancer("express", rx); };
      var b = document.createElement("button"); b.type = "button"; b.className = "vg-lance vg-sec";
      b.textContent = rc > 0 ? "▶ Reprendre la visite complète (étape " + rc + " / " + (COMPLETE.length - 1) + ")" : "▶ Visite complète : tout le site en 20 minutes";
      b.onclick = function () { lancer("complete", rc); };
      box.insertBefore(b, box.firstChild); box.insertBefore(bx, b);
    }
    var band = $(".demo-band");
    if (band && !$(".vg-lance", band) && !panel) {
      var chg = $('[data-c="profil"]', band);
      var cx = document.createElement("button"); cx.type = "button"; cx.className = "vg-lance"; cx.textContent = "▶ Visite express (7 min)";
      cx.onclick = function () { lancer("express", lu("express")); };
      var c = document.createElement("button"); c.type = "button"; c.className = "vg-lance vg-sec"; c.textContent = "▶ Visite complète";
      c.onclick = function () { lancer("complete", lu("complete")); };
      band.insertBefore(cx, chg || null); band.insertBefore(c, chg || null);
    }
  }
  new MutationObserver(function () { if (enDemo()) boutons(); }).observe(document.body, { childList: true, subtree: true });

  /* Reprise automatique après un rechargement de la page, si une visite était en cours */
  /* Reprise d'une visite en cours ; sinon, à la première ouverture du compte de démonstration dans ce navigateur, accueil proposant la visite */
  attendre(function () { return enDemo(); }, 20000).then(function (ok) { if (!ok || panel) return; var m = modeEnCours(); if (lu(m) >= 0) lancer(m, lu(m)); else if (!dejaVue()) lancer("express", 0); });
  window.VISITE = { aller: aller, quitter: quitter, lancer: lancer, etapes: function () { return ETAPES; } };
})();
