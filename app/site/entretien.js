import { api, echapper, toast, icone, etatVide, demanderReinitialisation } from "./commun.js";
import { RECRUTEURS, parler, seTaire } from "./recruteurs.js";

// Format des questions : voir app/modeles/questions.exemple.json (champ _doc).
const NSP = "__ne_sais_pas__";   // réponse « Je ne sais pas »

const app = document.getElementById("app");
let questions = null;
let reponses = {};
let etat = {};
let minuteur = null;
let enAttente = {};
let etape = 0;          // thème affiché
let toutVoir = false;

// ---------- entretien avec un recruteur (une question à la fois) ----------
const lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const garder = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let mode = lire("mhr-entretien", "recruteur");   // ou « formulaire »
let son = lire("mhr-son", "oui") === "oui";
let choisi = lire("mhr-recruteur", "");
let demarre = false;
let tour = 0;
let reaction = "";

const conseille = () => RECRUTEURS[questions?.recruteur] ? questions.recruteur : "creatif";
const cleRecruteur = () => RECRUTEURS[choisi] ? choisi : conseille();

// Relance de Claude (série 2) : on ne montre que les nouvelles questions, jamais celles déjà faites.
const serieDe = t => t.serie ?? questions.serie ?? 1;
const derniereSerie = () => Math.max(1, ...(questions?.themes || []).map(serieDe));
const enRelance = () => !etat.terminee && derniereSerie() > 1;
const themesAPoser = () => (questions?.themes || []).filter(t => !enRelance() || serieDe(t) === derniereSerie());
const aPoser = () => themesAPoser().flatMap(t => t.questions || []);

// Une question principale et ses précisions facultatives (« Autre chose ? ») vont ensemble.
function tours() {
  const groupes = [];
  for (const q of aPoser().filter(visible)) {
    if (q.facultatif && groupes.length) groupes.at(-1).push(q); else groupes.push([q]);
  }
  return groupes;
}

function resumeReponse(q) {
  const v = reponses[q.id];
  if (v === NSP) return "Je ne sais pas";
  if (valeurVide(v)) return "(passée)";
  return Array.isArray(v) ? v.join(", ") : `${v}${q.unite ? ` ${q.unite}` : ""}`;
}

function astuceDictee(groupe) {
  if (!groupe.some(q => ["texte", "texte_long"].includes(q.type ?? "texte_long"))) return "";
  const geste = /Mac/.test(navigator.platform) ? "deux fois sur la touche <kbd>Fn</kbd> (ou la touche micro)" : "<kbd>Windows</kbd> + <kbd>H</kbd>";
  return `<p class="dictee">${icone("bulle")} Tu préfères parler ? Clique dans le champ, puis ${geste} : ton ordinateur écrit ce que tu dis.</p>`;
}

function choixRecruteur() {
  return `<div class="choix-recruteur">${Object.entries(RECRUTEURS).map(([cle, r]) => `
    <button type="button" data-recruteur="${cle}" class="fiche-recruteur${cle === cleRecruteur() ? " actif" : ""}" aria-pressed="${cle === cleRecruteur()}">
      ${r.image}<strong>${r.nom}</strong><span>${r.role}</span>${cle === conseille() ? '<em>Choisi pour ton profil</em>' : ""}</button>`).join("")}</div>`;
}

function rendreRecruteur() {
  const r = RECRUTEURS[cleRecruteur()];
  if (!demarre) {
    app.innerHTML = `<h1>${enRelance() ? "Encore quelques précisions" : "Ton entretien"}</h1><p class="sous-titre">${echapper(enRelance()
      ? `Tes réponses sont bien enregistrées. Claude a ${tours().length} nouvelle(s) question(s), et c'est tout.`
      : questions.intro || "")}</p>
      <div class="carte">${choixRecruteur()}
      <div class="nav-etapes"><button type="button" class="discret" data-mode="formulaire">Je préfère le formulaire</button>
      <button type="button" class="primaire grand" id="commencer">Commencer avec ${r.nom} ${icone("flecheDroite")}</button></div></div>`;
    return;
  }
  const liste = tours();
  tour = Math.max(0, Math.min(tour, liste.length - 1));
  const groupe = liste[tour];
  const dernier = tour === liste.length - 1;
  const passe = liste.slice(Math.max(0, tour - 2), tour).map(g =>
    `<p class="bulle lui">${echapper(g[0].label)}</p><p class="bulle moi">${echapper(resumeReponse(g[0]))}</p>`).join("");
  app.innerHTML = `<div class="salon">
    <div class="salon-haut"><strong>Entretien avec ${r.nom}</strong>
      <span class="salon-compte">Question ${tour + 1} sur ${liste.length}</span>
      <button type="button" class="discret" id="son" aria-pressed="${son}">${son ? "Couper la voix" : "Activer la voix"}</button>
      <button type="button" class="discret" data-mode="formulaire">Passer au formulaire</button></div>
    <div class="progression" aria-hidden="true"><div></div></div>
    <div class="salon-corps">
      <div class="salon-perso"><div class="halo">${r.image}</div><h2>${r.nom}</h2>
        <div class="onde" aria-hidden="true">${"<i></i>".repeat(9)}</div>
        <button type="button" class="discret" id="repeter">${icone("relancer")} Répéter</button></div>
      <div class="salon-fil">${passe}
        ${reaction ? `<p class="bulle lui">${echapper(reaction)}</p>` : tour === 0 ? `<p class="bulle lui">${echapper(accroche(r))}</p>` : ""}
        <div class="question-courante" aria-live="polite">${groupe.map(champ).join("")}</div>
        ${astuceDictee(groupe)}</div>
    </div>
    <div class="salon-bas">
      <button type="button" id="avant" ${tour === 0 ? "disabled" : ""}>${icone("flecheGauche")} Précédent</button>
      <span class="etat" id="etat-sauvegarde">Tout est enregistré automatiquement.</span>
      ${dernier ? `<button type="button" class="primaire grand" id="terminer">${icone("coche")} J'ai terminé</button>`
        : `<button type="button" class="primaire grand" id="apres">Question suivante ${icone("flecheDroite")}</button>`}
    </div></div>`;
  groupe.forEach(majEtatQuestion);
  majProgression();
}

const accroche = r => enRelance() ? "J'ai juste quelques précisions à te demander." : r.accroche;

function direQuestion() {
  if (!son || !demarre) return;
  const groupe = tours()[tour];
  if (!groupe) return;
  const debut = tour === 0 && !reaction ? accroche(RECRUTEURS[cleRecruteur()]) : reaction;
  const salon = () => app.querySelector(".salon");
  parler(`${debut} ${groupe[0].label}`.trim(), cleRecruteur(),
    { debut: () => salon()?.classList.add("parle"), fin: () => salon()?.classList.remove("parle") });
}

function allerAuTour(i) {
  const r = RECRUTEURS[cleRecruteur()];
  const repondu = !valeurVide(reponses[tours()[tour]?.[0]?.id]);
  reaction = i > tour && repondu ? r.reactions[tour % r.reactions.length] : "";
  tour = i;
  rendreRecruteur();
  direQuestion();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function changerMode(nouveau) {
  seTaire();
  mode = nouveau;
  garder("mhr-entretien", mode);
  demarre = false;
  rendre();
}

const $q = id => app.querySelector(`.question[data-id="${CSS.escape(id)}"]`);

function valeurVide(v) {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
}
function egal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

function toutesLesQuestions() {
  return (questions?.themes || []).flatMap(t => t.questions || []);
}

// Une question conditionnelle (« si ») n'apparaît que selon la réponse à une autre.
function visible(q) {
  if (!q.si) return true;
  const v = reponses[q.si.question];
  const attendues = q.si.valeurs || [];
  return Array.isArray(v) ? v.some(x => attendues.includes(x)) : attendues.includes(v);
}
const compte = q => visible(q) && !q.facultatif;

function majProgression() {
  const qs = aPoser().filter(compte);
  const faites = qs.filter(q => !valeurVide(reponses[q.id])).length;
  const barre = document.querySelector(".progression > div");
  if (barre) barre.style.width = qs.length ? `${(100 * faites) / qs.length}%` : "0";
  const txt = document.getElementById("compte-global");
  if (txt) txt.textContent = `${faites} / ${qs.length} réponses`;
  document.querySelectorAll(".theme").forEach(el => {
    const t = questions.themes.find(x => x.id === el.dataset.theme);
    const tq = (t.questions || []).filter(compte);
    el.querySelector(".compte").textContent = tq.length ? `${tq.filter(q => !valeurVide(reponses[q.id])).length}/${tq.length}` : "";
  });
}

// Affiche / masque les questions conditionnelles, et les thèmes devenus vides.
function majVisibilite() {
  for (const q of toutesLesQuestions()) {
    const el = $q(q.id);
    if (el) el.hidden = !visible(q);
  }
  majEtapes();
}

// Un thème à la fois (sauf « Tout voir ») ; un thème sans question visible est sauté.
const themesUtiles = () => [...app.querySelectorAll(".theme")].filter(el => el.querySelector(".question:not([hidden])"));
function majEtapes() {
  const utiles = themesUtiles();
  etape = Math.max(0, Math.min(etape, utiles.length - 1));
  app.querySelectorAll(".theme").forEach(el => { el.hidden = !utiles.includes(el) || (!toutVoir && el !== utiles[etape]); });
  const nav = document.getElementById("nav-theme");
  if (!nav) return;
  nav.querySelector("#compte-etape").textContent = toutVoir ? "" : `Étape ${etape + 1} sur ${utiles.length}`;
  nav.querySelector("#prec").hidden = toutVoir || etape === 0;
  nav.querySelector("#suiv").hidden = toutVoir || etape >= utiles.length - 1;
  // un seul bouton principal : « J'ai terminé » ne ressort qu'à la dernière étape
  document.getElementById("terminer")?.classList.toggle("primaire", toutVoir || etape >= utiles.length - 1);
  nav.querySelector("#tout").textContent = toutVoir ? "Une étape à la fois" : "Tout voir";
}
function allerA(i) {
  etape = i;
  majEtapes();
  const titre = themesUtiles()[etape]?.querySelector("h2");
  if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function majEtatQuestion(q) {
  const el = $q(q.id);
  if (!el) return;
  const v = reponses[q.id];
  el.classList.toggle("nsp", v === NSP);
  el.classList.toggle("est-deduit", !!q.deduit && q.defaut !== undefined && egal(v, q.defaut));
  el.classList.toggle("a-valider", q.type === "classement" && valeurVide(v));
}

function sauverBientot(id, valeur) {
  reponses[id] = valeur;
  enAttente[id] = valeur;
  const q = toutesLesQuestions().find(x => x.id === id);
  if (q) majEtatQuestion(q);
  majVisibilite();
  majProgression();
  const compteur = app.querySelector(".salon-compte");
  if (compteur) compteur.textContent = `Question ${tour + 1} sur ${tours().length}`;
  const e = document.getElementById("etat-sauvegarde");
  if (e) e.textContent = "Modifications non enregistrées…";
  clearTimeout(minuteur);
  minuteur = setTimeout(sauver, 700);
}

async function sauver(extra = {}) {
  clearTimeout(minuteur);
  const lot = enAttente;
  enAttente = {};
  try {
    const r = await api("/api/reponses", { reponses: lot, ...extra });
    const e = document.getElementById("etat-sauvegarde");
    if (e) e.textContent = `Enregistré à ${new Date(r.maj).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
    return true;
  } catch (err) {
    Object.assign(enAttente, lot);
    toast("Échec de l'enregistrement : " + err.message);
    return false;
  }
}

function ordreClassement(q) {
  const v = reponses[q.id];
  const opts = q.options || [];
  return Array.isArray(v) && v.length === opts.length && opts.every(o => v.includes(o)) ? v : opts;
}

function htmlClassement(q, nom) {
  const ordre = ordreClassement(q);
  return `<ol class="classement" id="${nom}" data-classement="${echapper(q.id)}">${ordre.map((o, i) => `
    <li><span class="rang">${i + 1}</span><span class="txt">${echapper(o)}</span>
      <button type="button" class="bouton-icone" data-monter="${i}" aria-label="Monter « ${echapper(o)} »" ${i === 0 ? "disabled" : ""}>${icone("flecheHaut")}</button>
      <button type="button" class="bouton-icone" data-descendre="${i}" aria-label="Descendre « ${echapper(o)} »" ${i === ordre.length - 1 ? "disabled" : ""}>${icone("flecheBas")}</button>
    </li>`).join("")}</ol>
    <button type="button" class="discret valider-classement" data-valider="${echapper(q.id)}">${icone("coche")} Cet ordre me va</button>`;
}

// Valeur actuelle lue dans le formulaire (pour « Répondre quand même » après un « Je ne sais pas »).
function lireValeur(q) {
  const el = $q(q.id);
  const nom = `q_${q.id}`;
  switch (q.type) {
    case "choix": case "oui_non": return el.querySelector(`input[name="${CSS.escape(nom)}"]:checked`)?.value ?? "";
    case "choix_multiple": return [...el.querySelectorAll("input[type=checkbox]:checked")].map(x => x.value);
    case "curseur": return Number(el.querySelector("input[type=range]").value);
    case "classement": return [...el.querySelectorAll(".classement .txt")].map(x => x.textContent);
    default: return el.querySelector("input, textarea").value;
  }
}

function champ(q) {
  const brut = reponses[q.id];
  const v = brut === NSP ? undefined : brut;
  const nom = `q_${q.id}`;
  const aide = q.aide ? `<p class="aide">${echapper(q.aide)}</p>` : "";
  const deduit = q.deduit ? `<span class="badge-deduit">${icone("etincelle")}déduit de ton CV</span>` : "";
  const lib = `<label class="libelle" for="${nom}">${echapper(q.label)}${q.obligatoire ? " *" : ""}${deduit}</label>`;
  let input = "";
  switch (q.type) {
    case "texte":
      input = `<input type="text" id="${nom}" data-q="${echapper(q.id)}" value="${echapper(v ?? "")}">`;
      break;
    case "choix":
    case "oui_non": {
      const opts = q.type === "oui_non" ? ["Oui", "Non"] : (q.options || []);
      input = `<div class="options" role="radiogroup" id="${nom}">` + opts.map(o =>
        `<label><input type="radio" name="${nom}" data-q="${echapper(q.id)}" value="${echapper(o)}" ${v === o ? "checked" : ""}>${echapper(o)}</label>`
      ).join("") + "</div>";
      break;
    }
    case "choix_multiple": {
      const sel = Array.isArray(v) ? v : [];
      input = `<div class="options" id="${nom}">` + (q.options || []).map(o =>
        `<label><input type="checkbox" data-q="${echapper(q.id)}" value="${echapper(o)}" ${sel.includes(o) ? "checked" : ""}>${echapper(o)}</label>`
      ).join("") + "</div>";
      break;
    }
    case "curseur": {
      const min = q.min ?? 0, max = q.max ?? 100, pas = q.pas ?? 1;
      const val = v ?? q.defaut ?? min;
      input = `<div class="curseur"><input type="range" id="${nom}" data-q="${echapper(q.id)}" min="${min}" max="${max}" step="${pas}" value="${echapper(val)}">
        <output for="${nom}">${echapper(val)} ${echapper(q.unite || "")}</output></div>`;
      break;
    }
    case "classement":
      input = htmlClassement(q, nom);
      break;
    default: // texte_long
      input = `<textarea id="${nom}" data-q="${echapper(q.id)}">${echapper(v ?? "")}</textarea>`;
  }
  const nsp = q.facultatif ? "" : `<div class="pied-question">
      <button type="button" class="lien-nsp" data-nsp="${echapper(q.id)}">Je ne sais pas</button>
      <p class="note-nsp">Noté : tu ne sais pas, Claude n'insistera pas. <button type="button" class="lien-nsp" data-repondre="${echapper(q.id)}">Répondre quand même</button></p>
    </div>`;
  return `<div class="question${q.facultatif ? " facultatif" : ""}" data-id="${echapper(q.id)}" data-type="${echapper(q.type)}">${lib}${aide}<div class="champ-q">${input}</div>${nsp}</div>`;
}

function rendre() {
  if (!questions) {
    app.innerHTML = `<h1>Entretien de configuration</h1><p class="sous-titre">Claude te pose des questions faites pour toi, à partir de ton CV et de tes lettres.</p>
      ${etatVide({ icone: "bulle", titre: "Tes questions ne sont pas encore prêtes",
        texte: "Commence par déposer ton CV et tes lettres : Claude les lit, puis prépare l'entretien.",
        action: `<a class="bouton primaire" href="index.html">Déposer mon CV ${icone("flecheDroite")}</a>` })}`;
    return;
  }
  const termine = !!etat.terminee;
  if (mode === "recruteur" && !termine) return rendreRecruteur();
  const series = [...new Set(themesAPoser().map(serieDe))];
  let html = `<h1>${echapper(questions.titre || "Entretien de configuration")}</h1>
    <p class="sous-titre">${echapper(questions.intro || "")}</p>`;
  if (termine) {
    html += `<div class="bandeau ok">${icone("cocheRond")}<div><strong>Merci, c'est noté.</strong> Claude lit tes réponses et crée ton profil (suis-le sur la page <a href="index.html">Mon profil</a>).
      Tu peux encore modifier une réponse ci-dessous, elle sera enregistrée.</div></div>`;
  }
  if (!termine) html += `<p><button type="button" data-mode="recruteur">${icone("bulle")} Le faire avec un recruteur</button></p>`;
  html += `<div class="progression" aria-hidden="true"><div></div></div>`;
  for (const s of series) {
    if (series.length > 1 || enRelance()) html += `<div class="serie-titre">${s === 1 ? "Première série" : `Questions de relance (série ${s})`}</div>`;
    for (const t of themesAPoser().filter(t => serieDe(t) === s)) {
      html += `<section class="carte theme" data-theme="${echapper(t.id)}">
        <h2>${echapper(t.titre)} <span class="compte"></span></h2>
        ${t.description ? `<p class="desc">${echapper(t.description)}</p>` : ""}
        ${(t.questions || []).map(champ).join("")}
      </section>`;
    }
  }
  html += `<div class="nav-theme" id="nav-theme">
      <button type="button" id="prec">${icone("flecheGauche")} Précédent</button>
      <span id="compte-etape"></span>
      <button type="button" class="discret" id="tout"></button>
      <button type="button" class="primaire" id="suiv">Suivant ${icone("flecheDroite")}</button>
    </div><div class="pied-entretien">
      <span class="etat"><span id="compte-global"></span> · <span id="etat-sauvegarde">Tout est enregistré automatiquement.</span></span>
      <button id="zero" type="button" class="discret texte-danger" title="Efface ton profil et tes réponses, garde ton suivi">Repartir de zéro</button>
      <button id="terminer" type="button" class="primaire">${icone("coche")} ${termine ? "Terminé" : "J'ai terminé"}</button>
    </div>`;
  app.innerHTML = html;
  aPoser().forEach(majEtatQuestion);
  majVisibilite();
  majProgression();
}

app.addEventListener("input", e => {
  const el = e.target;
  const id = el.dataset?.q;
  if (!id) return;
  if (el.type === "range") {
    const q = toutesLesQuestions().find(x => x.id === id);
    el.nextElementSibling.textContent = `${el.value} ${q?.unite || ""}`;
    sauverBientot(id, Number(el.value));
  } else if (el.type === "checkbox") {
    const coches = [...app.querySelectorAll(`input[type=checkbox][data-q="${CSS.escape(id)}"]:checked`)].map(x => x.value);
    sauverBientot(id, coches);
  } else {
    sauverBientot(id, el.value);
  }
});

function deplacer(liste, i, j) {
  const id = liste.dataset.classement;
  const q = toutesLesQuestions().find(x => x.id === id);
  const ordre = [...ordreClassement(q)];
  [ordre[i], ordre[j]] = [ordre[j], ordre[i]];
  reponses[id] = ordre;  // pour que le nouveau rendu parte du bon ordre
  const html = htmlClassement(q, liste.id);
  liste.nextElementSibling.remove();
  liste.outerHTML = html;
  sauverBientot(id, ordre);
  // garder le focus sur l'élément déplacé, à sa nouvelle place, sur le bouton du même sens si possible
  const li = $q(id).querySelectorAll(".classement li")[j];
  const meme = li?.querySelector(j < i ? "[data-monter]" : "[data-descendre]");
  (meme && !meme.disabled ? meme : li?.querySelector("button:not(:disabled)"))?.focus();
}

app.addEventListener("click", async ev => {
  const b = ev.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.nsp) { sauverBientot(d.nsp, NSP); $q(d.nsp).querySelector("[data-repondre]")?.focus(); return; }
  if (d.repondre) {
    const q = toutesLesQuestions().find(x => x.id === d.repondre);
    sauverBientot(q.id, lireValeur(q));
    $q(q.id).querySelector("input, textarea, button")?.focus();
    return;
  }
  if (d.valider) { const q = toutesLesQuestions().find(x => x.id === d.valider); sauverBientot(q.id, [...ordreClassement(q)]); return; }
  if (d.monter !== undefined || d.descendre !== undefined) {
    const i = Number(d.monter ?? d.descendre);
    deplacer(b.closest(".classement"), i, d.monter !== undefined ? i - 1 : i + 1);
    return;
  }
  if (d.mode) { changerMode(d.mode); return; }
  if (d.recruteur) { choisi = d.recruteur; garder("mhr-recruteur", choisi); rendreRecruteur(); return; }
  if (b.id === "commencer") {
    demarre = true;
    const i = tours().findIndex(g => compte(g[0]) && valeurVide(reponses[g[0].id]));
    tour = Math.max(0, i);
    rendreRecruteur(); direQuestion(); return;
  }
  if (b.id === "apres") { allerAuTour(tour + 1); return; }
  if (b.id === "avant") { allerAuTour(tour - 1); return; }
  if (b.id === "repeter") { son = true; garder("mhr-son", "oui"); direQuestion(); return; }
  if (b.id === "son") {
    son = !son; garder("mhr-son", son ? "oui" : "non");
    b.textContent = son ? "Couper la voix" : "Activer la voix";
    b.setAttribute("aria-pressed", son);
    if (son) direQuestion(); else seTaire();
    return;
  }
  if (b.id === "prec") { allerA(etape - 1); return; }
  if (b.id === "suiv") { allerA(etape + 1); return; }
  if (b.id === "tout") { toutVoir = !toutVoir; majEtapes(); return; }
  if (b.id === "terminer") {
    const vides = aPoser().filter(q => compte(q) && valeurVide(reponses[q.id])).length;
    if (vides && !confirm(`Il reste ${vides} question(s) sans réponse. Terminer quand même ? (Tu pourras compléter plus tard.)`)) return;
    seTaire();
    if (await sauver({ terminee: true })) location.href = "index.html";
  }
  if (b.id === "zero") { demanderReinitialisation(); return; }
  if (b.id === "refaire") {
    if (!confirm("Refaire l'entretien ? Tes réponses actuelles seront archivées dans mes_donnees/setup/archives/, puis Claude te posera de nouvelles questions.")) return;
    await api("/api/entretien/refaire", {});
    location.href = "index.html";
  }
});

window.addEventListener("beforeunload", () => {
  if (Object.keys(enAttente).length) {
    navigator.sendBeacon?.("/api/reponses", new Blob([JSON.stringify({ reponses: enAttente })], { type: "application/json" }));
  }
});

(async () => {
  try {
    const d = await api("/api/entretien");
    questions = d.questions;
    etat = d.reponses || {};
    reponses = etat.reponses || {};
    // Réponses pré-remplies (déduites du CV) : enregistrées telles quelles tant que la personne ne les change pas.
    for (const q of toutesLesQuestions()) {
      if (q.defaut !== undefined && reponses[q.id] === undefined) {
        reponses[q.id] = q.defaut;
        enAttente[q.id] = q.defaut;
      }
    }
    rendre();
    if (Object.keys(enAttente).length) sauver();
  } catch (err) {
    app.innerHTML = `<div class="carte vide">Impossible de joindre le serveur local : ${echapper(err.message)}.<br>Lance <code>python app/outils/serveur.py</code>.</div>`;
  }
})();
