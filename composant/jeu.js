/* ============================================================
   Pierre, feuille, ciseaux — logique du jeu (navigateur)
   Un seul clic lance la partie : les manches s'enchaînent ensuite toutes seules.
   Le navigateur gère le décompte, la caméra et le choix du robot.
   Python reçoit la photo prise au « shoot » et renvoie la prédiction du modèle.
   ============================================================ */
"use strict";

/* ---------- 1. Pont avec Streamlit ---------- */
const Streamlit = {
  envoyer(type, donnees) { window.parent.postMessage(Object.assign({ isStreamlitMessage: true, type }, donnees || {}), "*"); },
  pret() { this.envoyer("streamlit:componentReady", { apiVersion: 1 }); },
  hauteur(h) { this.envoyer("streamlit:setFrameHeight", { height: h }); },
  valeur(v) { this.envoyer("streamlit:setComponentValue", { value: v, dataType: "json" }); },
};

/* ---------- 2. Réglages du jeu ---------- */
const GESTES = ["pierre", "feuille", "ciseaux"];
const BAT = { pierre: "ciseaux", feuille: "pierre", ciseaux: "feuille" };          // clé bat valeur
const VERBE = { pierre: "casse les", feuille: "enveloppe la", ciseaux: "coupent la" };
const NOM = { pierre: "Pierre", feuille: "Feuille", ciseaux: "Ciseaux", autre: "Autre" };
const COULEUR = { pierre: "#800000", feuille: "#000080", ciseaux: "#008000", autre: "#7b7266" };
const IMAGE = (g) => `assets/geste_${g}.png`;
const MOTS = ["Pierre", "Feuille", "Ciseaux", "Shoot"];
const RYTHME_MS = 800;                // un mot du décompte
const PAUSE_DEBUT_MS = 2200;          // avant la toute première manche
const PAUSE_ENTRE_MANCHES_MS = 3600;  // temps pour lire le résultat avant la manche suivante
const PAUSE_REPRISE_MS = 1600;
const DELAI_MAX_ANALYSE_MS = 15000;

const PHRASES = {
  robotGagne: ["Calcul terminé. Point pour moi", "Je l'avais prévu", "Mes circuits sont en forme", "Encore une"],
  joueurGagne: ["Bien joué", "Je note ça dans ma mémoire", "Joli coup", "Tu as de bons réflexes"],
  egalite: ["Même idée", "On pense pareil", "On rejoue"],
  incompris: ["Je n'ai pas bien vu ta main", "Montre ta main bien en face", "Quel geste était-ce"],
};

/* ---------- 3. Éléments de la page ---------- */
const $ = (id) => document.getElementById(id);
const el = {
  ecrans: { chargement: $("ecran-chargement"), accueil: $("ecran-accueil"), arene: $("ecran-arene") },
  remplissage: document.querySelector(".chargement-remplissage"), texteChargement: $("chargement-texte"),
  robot: $("robot"), gesteRobot: $("geste-robot"), bulle: $("bulle-robot"), robotInfo: $("robot-info"),
  camera: $("camera"), video: $("video"), photo: $("photo"), gel: $("gel"), squelette: $("squelette"),
  cadreMain: $("cadre-main"), flash: $("flash"), analyse: $("analyse"), badge: $("badge-joueur"),
  cameraEtat: $("camera-etat"), cameraEtatTexte: $("camera-etat-texte"),
  cameraMessage: $("camera-message"), cameraMessageTexte: $("camera-message-texte"),
  mots: Array.from(document.querySelectorAll("#mots .mot")),
  iaLignes: $("ia-lignes"), iaNote: $("ia-note"),
  resultat: $("resultat"), resultatTitre: $("resultat-titre"), resultatPuce: $("resultat-puce"), resultatDetail: $("resultat-detail"),
  suite: $("suite"), suiteTexte: $("suite-texte"), suiteRempli: $("suite-rempli"),
  btnJouer: $("btn-jouer"), btnLabo: $("btn-labo"), btnMenu: $("btn-menu"), btnSon: $("btn-son"),
  btnPause: $("btn-pause"), btnPauseBas: $("btn-pause-bas"), btnPhoto: $("btn-photo"), fichier: $("fichier-photo"),
  scoreJoueur: $("score-joueur"), scoreRobot: $("score-robot"), scoreMeta: $("score-meta"),
  fin: $("fin"), finTitre: $("fin-titre"), finTexte: $("fin-texte"),
  btnRejouer: $("btn-rejouer"), btnRetourMenu: $("btn-retour-menu"), confettis: $("confettis"),
};

/* ---------- 4. État ---------- */
const etat = {
  initialise: false, ecran: "chargement",
  objectif: 3, scoreJoueur: 0, scoreRobot: 0, manche: 1,
  enPartie: false,        // une partie est lancée (les manches s'enchaînent)
  enPause: false,
  enManche: false,        // décompte ou analyse en cours
  minuteries: [],         // minuteries du décompte en cours
  minuterieSuite: null, animationSuite: null,
  idAttendu: null, choixRobot: null, minuterieAnalyse: null,
  flux: null, mode: "camera", photoPrete: false,
  son: localStorage.getItem("pfc-son") !== "off",
  finPartie: false,
};

/* ---------- 5. Hauteur du cadre ---------- */
function ajusterHauteur() {
  let h = 800;
  try { h = Math.max(window.parent.innerWidth <= 640 ? 560 : 680, window.parent.innerHeight - 16); } catch (e) { /* valeur par défaut */ }
  document.documentElement.style.setProperty("--h", h + "px");
  Streamlit.hauteur(h);
  redimensionnerCanvas();
}
try { window.parent.addEventListener("resize", ajusterHauteur); } catch (e) { /* ignoré */ }
window.addEventListener("resize", ajusterHauteur);

/* ---------- 6. Son ---------- */
let audioCtx = null;
function audio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
function note(freq, duree = 0.12, type = "triangle", volume = 0.07, decalage = 0) {
  if (!etat.son) return;
  const ctx = audio(); if (!ctx) return;
  const t = ctx.currentTime + decalage, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t + duree + 0.02);
}
function sonDeclic() {
  if (!etat.son) return;
  const ctx = audio(); if (!ctx) return;
  const n = Math.floor(ctx.sampleRate * 0.1), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buffer; gain.gain.value = 0.2; src.connect(gain).connect(ctx.destination); src.start();
}
const sonVictoire = () => [523, 659, 784].forEach((f, i) => note(f, 0.2, "triangle", 0.08, i * 0.09));
const sonDefaite = () => [392, 330, 262].forEach((f, i) => note(f, 0.24, "triangle", 0.07, i * 0.12));
const sonEgalite = () => { note(440, 0.14); note(440, 0.14, "triangle", 0.07, 0.16); };
const sonClic = () => note(880, 0.04, "sine", 0.04);
function parler(texte) {
  if (!etat.son || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = "fr-FR"; u.rate = 1.2; u.pitch = 0.8;
    const voix = window.speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith("fr"));
    if (voix) u.voice = voix;
    window.speechSynthesis.speak(u);
  } catch (e) { /* synthèse vocale indisponible */ }
}

/* ---------- 7. Écrans ---------- */
function afficherEcran(nom) {
  Object.entries(el.ecrans).forEach(([k, e]) => e.classList.toggle("actif", k === nom));
  etat.ecran = nom;
}

/* ---------- 8. Chargement ---------- */
const ETAPES_CHARGEMENT = ["Préparation de la partie", "Le robot se met en place", "Chargement du modèle"];
function lancerChargement() {
  const debut = performance.now(), duree = 2800;
  const logo = document.querySelector("#ecran-chargement .logo");
  const logoPret = logo.complete ? Promise.resolve() : new Promise((r) => { logo.onload = r; logo.onerror = r; });
  (function tick() {
    const p = Math.min(1, (performance.now() - debut) / duree);
    el.remplissage.style.transform = `scaleX(${p})`;
    el.texteChargement.textContent = ETAPES_CHARGEMENT[Math.min(2, Math.floor(p * 3))];
    if (p < 1) requestAnimationFrame(tick);
  })();
  Promise.all([logoPret, new Promise((r) => setTimeout(r, duree + 200))]).then(() => afficherEcran("accueil"));
}

/* ---------- 9. Caméra ---------- */
function majEtatCamera(texte, actif) {
  el.cameraEtatTexte.textContent = texte;
  el.cameraEtat.classList.toggle("camera-active", !!actif);
}
async function demarrerCamera() {
  if (etat.mode === "photo") return etat.photoPrete;
  if (etat.flux) return true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    passerModePhoto("Ce navigateur ne donne pas accès à la caméra ici. Tu peux jouer avec une photo de ta main.");
    return false;
  }
  majEtatCamera("autorisation de la caméra…", false);
  try {
    etat.flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
    el.video.srcObject = etat.flux;
    await el.video.play().catch(() => {});
    el.cameraMessage.classList.remove("visible");
    majEtatCamera("caméra active", true);
    return true;
  } catch (e) {
    passerModePhoto("Caméra indisponible ou refusée. Tu peux jouer avec une photo de ta main.");
    return false;
  }
}
function arreterCamera() {
  if (etat.flux) { etat.flux.getTracks().forEach((t) => t.stop()); etat.flux = null; }
  el.video.srcObject = null;
  majEtatCamera("caméra en attente", false);
}
function passerModePhoto(message) {
  etat.mode = "photo";
  el.camera.classList.add("mode-photo");
  el.cameraMessageTexte.textContent = message;
  el.cameraMessage.classList.toggle("visible", !etat.photoPrete);
  majEtatCamera(etat.photoPrete ? "photo choisie" : "pas de caméra", etat.photoPrete);
}
el.btnPhoto.addEventListener("click", () => el.fichier.click());
el.fichier.addEventListener("change", () => {
  const f = el.fichier.files && el.fichier.files[0];
  if (!f) return;
  el.photo.onload = () => {
    const premiere = !etat.photoPrete;
    etat.photoPrete = true;
    el.camera.classList.add("photo-prete");
    el.cameraMessage.classList.remove("visible");
    el.btnPhoto.textContent = "Changer de photo";
    majEtatCamera("photo choisie", true);
    if (premiere && etat.enPartie && !etat.enManche && !etat.enPause) planifierManche(PAUSE_REPRISE_MS, "La partie commence");
  };
  el.photo.src = URL.createObjectURL(f);
});

/* Place l'image dans le cadre comme à l'écran : couvrante pour la vidéo, entière pour une photo */
function geometrie() {
  const W = el.camera.clientWidth, H = el.camera.clientHeight, photo = etat.mode === "photo";
  const w = photo ? el.photo.naturalWidth : el.video.videoWidth, h = photo ? el.photo.naturalHeight : el.video.videoHeight;
  if (!w || !h) return null;
  const echelle = photo ? Math.min(W / w, H / h) : Math.max(W / w, H / h);
  return { W, H, w, h, echelle, ox: (W - w * echelle) / 2, oy: (H - h * echelle) / 2, miroir: !photo };
}
function versEcran(g, x, y) {
  let px = g.ox + x * g.w * g.echelle;
  if (g.miroir) px = g.W - px;
  return [px, g.oy + y * g.h * g.echelle];
}
function redimensionnerCanvas() {
  const r = window.devicePixelRatio || 1;
  [el.gel, el.squelette].forEach((c) => {
    c.width = Math.round(el.camera.clientWidth * r); c.height = Math.round(el.camera.clientHeight * r);
    c.getContext("2d").setTransform(r, 0, 0, r, 0, 0);
  });
}
function capturer() {
  const src = etat.mode === "photo" ? el.photo : el.video, g = geometrie();
  if (!g) return null;
  const ech = Math.min(1, 720 / g.w), c = document.createElement("canvas");
  c.width = Math.round(g.w * ech); c.height = Math.round(g.h * ech);
  c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
  const donnees = c.toDataURL("image/jpeg", 0.88);
  redimensionnerCanvas();
  const ctx = el.gel.getContext("2d");
  ctx.save(); ctx.fillStyle = "#e9e3d8"; ctx.fillRect(0, 0, g.W, g.H);
  if (g.miroir) { ctx.translate(g.W, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, g.ox, g.oy, g.w * g.echelle, g.h * g.echelle); ctx.restore();
  el.gel.classList.add("visible");
  return donnees;
}
const CONNEXIONS = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function dessinerSquelette(points, couleur) {
  const g = geometrie(), ctx = el.squelette.getContext("2d");
  ctx.clearRect(0, 0, el.camera.clientWidth, el.camera.clientHeight);
  if (!g || !points) return;
  const p = points.map(([x, y]) => versEcran(g, x, y)), debut = performance.now();
  (function anime() {
    const t = Math.min(1, (performance.now() - debut) / 400);
    ctx.clearRect(0, 0, g.W, g.H); ctx.globalAlpha = t; ctx.lineCap = "round";
    ctx.strokeStyle = "#fdfbf7"; ctx.lineWidth = 6;                     // liseré papier sous l'encre
    CONNEXIONS.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(...p[a]); ctx.lineTo(...p[b]); ctx.stroke(); });
    ctx.strokeStyle = couleur; ctx.lineWidth = 3;
    CONNEXIONS.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(...p[a]); ctx.lineTo(...p[b]); ctx.stroke(); });
    p.forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fillStyle = "#fdfbf7"; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = couleur; ctx.stroke();
    });
    ctx.globalAlpha = 1;
    if (t < 1) requestAnimationFrame(anime);
  })();
}
function effacerAnalyse() {
  el.gel.classList.remove("visible");
  el.squelette.getContext("2d").clearRect(0, 0, el.camera.clientWidth, el.camera.clientHeight);
  el.badge.classList.remove("visible");
  el.analyse.classList.remove("actif");
}

/* ---------- 10. Robot ---------- */
function robotExpression(nom) {
  el.robot.classList.remove("expr-neutre", "expr-focus", "expr-content", "expr-triste", "expr-confus");
  el.robot.classList.add("expr-" + nom);
}
function robotCacher() { el.robot.classList.remove("etat-revele"); el.robot.classList.add("etat-cache"); }
function robotReveler(geste) {
  el.gesteRobot.setAttribute("href", IMAGE(geste));
  el.robot.classList.remove("etat-cache"); void el.robot.getBoundingClientRect(); el.robot.classList.add("etat-revele");
}
function robotSecouer() { el.robot.classList.remove("bob"); void el.robot.getBoundingClientRect(); el.robot.classList.add("bob"); }
function voyants(n) { el.robot.querySelectorAll(".voyant").forEach((v, i) => v.classList.toggle("on", i < n)); }
let minuterieBulle = null;
function bulle(texte, duree = 2600) {
  clearTimeout(minuterieBulle);
  el.bulle.textContent = texte; el.bulle.classList.add("visible");
  if (duree) minuterieBulle = setTimeout(() => el.bulle.classList.remove("visible"), duree);
}
const auHasard = (liste) => liste[Math.floor(Math.random() * liste.length)];
function choixAleatoire() { const t = new Uint32Array(1); crypto.getRandomValues(t); return GESTES[t[0] % 3]; }

/* ---------- 11. Score, IA, résultat ---------- */
function majScore() {
  el.scoreJoueur.textContent = etat.scoreJoueur; el.scoreRobot.textContent = etat.scoreRobot;
  el.scoreMeta.textContent = `Manche ${etat.manche} · premier à ${etat.objectif}`;
}
function animerScore(e) { e.classList.remove("change"); void e.offsetWidth; e.classList.add("change"); }
function majIA(probas) {
  el.iaLignes.innerHTML = "";
  const classes = ["pierre", "feuille", "ciseaux", "autre"];
  const tete = probas ? classes.reduce((a, b) => (probas[a] >= probas[b] ? a : b)) : null;
  classes.forEach((c) => {
    const v = probas ? (probas[c] || 0) : 0;
    const ligne = document.createElement("div");
    ligne.className = "ia-ligne" + (c === tete ? " tete" : "");
    ligne.innerHTML = `<span>${NOM[c]}</span><div class="ia-piste"><div class="ia-rempli"></div></div><span class="ia-valeur">${probas ? Math.round(v * 100) + " %" : "–"}</span>`;
    const rempli = ligne.querySelector(".ia-rempli");
    if (c === tete) rempli.style.background = COULEUR[c];
    el.iaLignes.appendChild(ligne);
    requestAnimationFrame(() => { rempli.style.transform = `scaleX(${v})`; });
  });
}
function afficherResultat(classe, titre, puce, detail) {
  el.resultat.className = "resultat " + classe;
  el.resultatTitre.textContent = titre; el.resultatPuce.textContent = puce || ""; el.resultatDetail.textContent = detail;
  void el.resultat.offsetWidth; el.resultat.classList.add("visible");
}
function cacherResultat() { el.resultat.classList.remove("visible"); }

/* ---------- 12. Enchaînement automatique des manches ---------- */
function annulerSuite() {
  clearTimeout(etat.minuterieSuite); etat.minuterieSuite = null;
  cancelAnimationFrame(etat.animationSuite);
  el.suite.classList.remove("visible");
}
function planifierManche(delai, texte) {
  annulerSuite();
  if (!etat.enPartie || etat.enPause || etat.finPartie) return;
  const debut = performance.now();
  el.suite.classList.add("visible");
  (function anime() {
    const reste = Math.max(0, delai - (performance.now() - debut));
    el.suiteTexte.textContent = `${texte} dans ${Math.ceil(reste / 1000)} s`;
    el.suiteRempli.style.transform = `scaleX(${1 - reste / delai})`;
    if (reste > 0) etat.animationSuite = requestAnimationFrame(anime);
  })();
  etat.minuterieSuite = setTimeout(() => { annulerSuite(); lancerManche(); }, delai);
}
function majBoutonsPause() {
  el.btnPause.classList.toggle("en-pause", etat.enPause);
  el.btnPause.setAttribute("aria-label", etat.enPause ? "Reprendre" : "Mettre en pause");
  el.btnPauseBas.textContent = etat.enPause ? "Reprendre" : "Pause";
}
function annulerDecompte() {
  etat.minuteries.forEach(clearTimeout); etat.minuteries = [];
  etat.enManche = false;
  el.mots.forEach((m) => m.classList.remove("actif", "passe"));
  robotExpression("neutre"); voyants(0);
}
function basculerPause() {
  if (!etat.enPartie || etat.finPartie) return;
  etat.enPause = !etat.enPause;
  majBoutonsPause(); sonClic();
  if (etat.enPause) {
    annulerSuite();
    if (etat.enManche && etat.idAttendu === null) annulerDecompte();     // pause pendant le décompte : on l'arrête
    bulle("Pause. Je t'attends", 0);
  } else {
    bulle("On reprend", 1400);
    if (!etat.enManche) planifierManche(PAUSE_REPRISE_MS, "Reprise");
  }
}

/* ---------- 13. Une manche ---------- */
function preparerManche() {
  effacerAnalyse(); cacherResultat(); robotCacher(); robotExpression("neutre"); voyants(0);
  el.robotInfo.textContent = "main cachée";
  el.mots.forEach((m) => m.classList.remove("actif", "passe"));
  el.cadreMain.classList.remove("cache");
}
function lancerManche() {
  if (!etat.enPartie || etat.enPause || etat.enManche || etat.finPartie || etat.ecran !== "arene") return;
  if (etat.mode === "photo" && !etat.photoPrete) { el.cameraMessage.classList.add("visible"); return; }
  if (etat.mode === "camera" && !el.video.videoWidth) { planifierManche(1000, "Attente de la caméra"); return; }
  etat.enManche = true;
  preparerManche(); majScore(); robotExpression("focus");
  MOTS.forEach((mot, i) => {
    etat.minuteries.push(setTimeout(() => {
      el.mots.forEach((m, j) => { m.classList.toggle("actif", j === i); m.classList.toggle("passe", j < i); });
      parler(mot);
      if (i < 3) { note(392 + i * 98, 0.12, "triangle", 0.06); robotSecouer(); voyants(i + 1); }
      else shoot();
    }, 200 + i * RYTHME_MS));
  });
}
function shoot() {
  etat.minuteries = [];
  el.cadreMain.classList.add("cache");
  el.flash.classList.remove("actif"); void el.flash.offsetWidth; el.flash.classList.add("actif");
  sonDeclic();
  const image = capturer();
  etat.choixRobot = choixAleatoire();                 // le robot tire son geste au hasard, à cet instant
  robotReveler(etat.choixRobot); robotExpression("neutre");
  el.robotInfo.textContent = "joue " + NOM[etat.choixRobot].toLowerCase();
  if (!image) { finManche({ detecte: false }); return; }
  el.analyse.classList.add("actif");
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  etat.idAttendu = id;
  Streamlit.valeur({ type: "manche", id, image, robot: etat.choixRobot });
  clearTimeout(etat.minuterieAnalyse);
  etat.minuterieAnalyse = setTimeout(() => {
    if (etat.idAttendu !== id) return;
    etat.idAttendu = null; el.analyse.classList.remove("actif");
    afficherResultat("neutre", "Pas de réponse", "", "Le serveur ne répond pas. Vérifie que l'application tourne.");
    robotExpression("confus");
    etat.enManche = false; etat.enPause = true; majBoutonsPause();
  }, DELAI_MAX_ANALYSE_MS);
}
function finManche(r) {
  clearTimeout(etat.minuterieAnalyse);
  etat.idAttendu = null; el.analyse.classList.remove("actif");
  majIA(r.detecte ? r.probas : null);

  if (!r.detecte || !r.reconnu) {
    if (r.detecte) {
      dessinerSquelette(r.points, COULEUR[r.geste] || COULEUR.autre);
      afficherResultat("neutre", "Geste non reconnu", "Manche rejouée", `L'IA hésite : ${NOM[r.geste].toLowerCase()} à ${Math.round(r.confiance * 100)} %. Fais un geste bien net.`);
    } else {
      el.iaNote.textContent = "Aucune main trouvée par MediaPipe";
      afficherResultat("neutre", "Main non détectée", "Manche rejouée", "Place ta main bien en face de la caméra.");
    }
    robotExpression("confus"); bulle(auHasard(PHRASES.incompris)); sonEgalite();
    terminerManche(false);
    return;
  }

  const geste = r.geste, robot = etat.choixRobot;
  el.iaNote.textContent = "21 points de la main, puis un SVM scikit-learn";
  dessinerSquelette(r.points, COULEUR[geste]);
  el.badge.innerHTML = `<img src="${IMAGE(geste)}" alt=""><span><strong>${NOM[geste]}</strong><small>Confiance ${Math.round(r.confiance * 100)} %</small></span>`;
  el.badge.classList.add("visible");

  if (geste === robot) {
    robotExpression("neutre"); bulle(auHasard(PHRASES.egalite));
    afficherResultat("egal", "Égalité", "Aucun point", `${NOM[geste]} contre ${NOM[robot].toLowerCase()}`);
    sonEgalite();
  } else if (BAT[geste] === robot) {
    etat.scoreJoueur++; animerScore(el.scoreJoueur);
    robotExpression("triste"); bulle(auHasard(PHRASES.joueurGagne));
    afficherResultat("gagne", "Gagné", "+1 pour toi", `${NOM[geste]} ${VERBE[geste]} ${NOM[robot].toLowerCase()}`);
    sonVictoire(); confettis(40);
  } else {
    etat.scoreRobot++; animerScore(el.scoreRobot);
    robotExpression("content"); bulle(auHasard(PHRASES.robotGagne));
    afficherResultat("perd", "Perdu", "+1 pour le robot", `${NOM[robot]} ${VERBE[robot]} ${NOM[geste].toLowerCase()}`);
    sonDefaite();
  }
  terminerManche(true);
}
function terminerManche(compte) {
  etat.enManche = false;
  if (compte) etat.manche++;
  el.scoreJoueur.textContent = etat.scoreJoueur; el.scoreRobot.textContent = etat.scoreRobot;
  if (etat.scoreJoueur >= etat.objectif || etat.scoreRobot >= etat.objectif) {
    etat.finPartie = true; annulerSuite();
    setTimeout(afficherFin, 1800);
    return;
  }
  planifierManche(PAUSE_ENTRE_MANCHES_MS, compte ? "Manche suivante" : "On rejoue la manche");
}

/* ---------- 14. Fin de partie ---------- */
function afficherFin() {
  const victoire = etat.scoreJoueur > etat.scoreRobot;
  el.finTitre.textContent = victoire ? "Victoire" : "Le robot gagne";
  el.finTexte.textContent = victoire ? `Tu as battu le robot ${etat.scoreJoueur} à ${etat.scoreRobot}` : `${etat.scoreRobot} à ${etat.scoreJoueur}. Une revanche ?`;
  el.fin.classList.add("visible");
  if (victoire) { confettis(120); sonVictoire(); parler("Victoire"); } else { sonDefaite(); parler("Le robot gagne"); }
  el.btnRejouer.focus({ preventScroll: true });
}
function nouvellePartie() {
  annulerSuite(); annulerDecompte();
  Object.assign(etat, { scoreJoueur: 0, scoreRobot: 0, manche: 1, finPartie: false, enPause: false, enManche: false, idAttendu: null, enPartie: true });
  el.fin.classList.remove("visible");
  majScore(); majIA(null); preparerManche(); majBoutonsPause();
}

/* ---------- 15. Confettis (couleurs des gestes, brefs) ---------- */
let particules = [], confettiActif = false;
function confettis(n) {
  const c = el.confettis, r = window.devicePixelRatio || 1;
  c.width = c.clientWidth * r; c.height = c.clientHeight * r;
  const ctx = c.getContext("2d"); ctx.setTransform(r, 0, 0, r, 0, 0);
  const couleurs = ["#800000", "#000080", "#008000", "#1f1b16"];
  for (let i = 0; i < n; i++) {
    particules.push({ x: c.clientWidth * (0.35 + Math.random() * 0.3), y: c.clientHeight * 0.5, vx: (Math.random() - 0.5) * 12, vy: -7 - Math.random() * 8,
      t: 5 + Math.random() * 5, a: Math.random() * Math.PI, va: (Math.random() - 0.5) * 0.25, c: couleurs[i % 4], vie: 0 });
  }
  if (confettiActif) return;
  confettiActif = true;
  (function boucle() {
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    particules.forEach((p) => {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; p.vie++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - p.vie / 120);
      ctx.fillRect(-p.t / 2, -p.t / 4, p.t, p.t / 2); ctx.restore();
    });
    particules = particules.filter((p) => p.vie < 120);
    if (particules.length) requestAnimationFrame(boucle); else { confettiActif = false; ctx.clearRect(0, 0, c.clientWidth, c.clientHeight); }
  })();
}

/* ---------- 16. Commandes ---------- */
document.querySelectorAll(".choix").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".choix").forEach((x) => { x.classList.toggle("actif", x === b); x.setAttribute("aria-checked", String(x === b)); });
  etat.objectif = parseInt(b.dataset.objectif, 10); sonClic();
}));
el.btnJouer.addEventListener("click", async () => {
  audio(); sonClic();
  nouvellePartie();
  afficherEcran("arene");
  requestAnimationFrame(ajusterHauteur);
  bulle("Place ta main face à la caméra", 2400);
  const pret = await demarrerCamera();
  redimensionnerCanvas();
  if (pret) planifierManche(PAUSE_DEBUT_MS, "La partie commence");
});
el.btnPause.addEventListener("click", basculerPause);
el.btnPauseBas.addEventListener("click", basculerPause);
el.btnRejouer.addEventListener("click", () => { sonClic(); nouvellePartie(); planifierManche(PAUSE_DEBUT_MS, "La partie commence"); });
el.btnRetourMenu.addEventListener("click", () => { sonClic(); allerMenu(); });
el.btnMenu.addEventListener("click", () => { sonClic(); allerMenu(); });
el.btnLabo.addEventListener("click", () => { sonClic(); arreterCamera(); Streamlit.valeur({ type: "nav", cible: "labo", id: Date.now().toString(36) }); });
el.btnSon.addEventListener("click", () => {
  etat.son = !etat.son; localStorage.setItem("pfc-son", etat.son ? "on" : "off");
  el.btnSon.classList.toggle("coupe", !etat.son);
  if (etat.son) sonClic(); else if ("speechSynthesis" in window) window.speechSynthesis.cancel();
});
function allerMenu() {
  annulerSuite(); annulerDecompte();
  Object.assign(etat, { enPartie: false, enPause: false, idAttendu: null, finPartie: false });
  el.fin.classList.remove("visible");
  arreterCamera();
  afficherEcran("accueil");
}
document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && etat.ecran === "arene" && !el.fin.classList.contains("visible")) { e.preventDefault(); basculerPause(); }
});

/* ---------- 17. Messages de Streamlit ---------- */
function surRendu(args) {
  if (!etat.initialise) {
    etat.initialise = true;
    el.btnSon.classList.toggle("coupe", !etat.son);
    majScore(); majIA(null);
    if (args.sauter_intro) afficherEcran("accueil"); else lancerChargement();
    ajusterHauteur();
  }
  const r = args.resultat;
  if (r && r.id && r.id === etat.idAttendu) finManche(r);
}
window.addEventListener("message", (e) => { if (e.data && e.data.type === "streamlit:render") surRendu(e.data.args || {}); });
Streamlit.pret();
ajusterHauteur();
