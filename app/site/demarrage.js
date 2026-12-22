import { api, echapper, toast, surEtat, icone, journal, demanderReinitialisation } from "./commun.js";

const app = document.getElementById("app");
const ETAPES = ["Ton CV", "Tes lettres", "LinkedIn", "Analyse", "Entretien", "Ton profil"];
let dossier = { cv: [], lettres: [], linkedin: "", notes: "" };
let sousEtape = null;        // 0, 1, 2 pendant le dépôt
let derniereEtape = null;
let typeDepot = "cv";

function rendreEtapes(index) {
  const ol = document.getElementById("etapes");
  ol.hidden = index >= ETAPES.length;  // profil prêt : la frise n'a plus d'utilité
  ol.setAttribute("aria-label", `Étape ${Math.min(index + 1, ETAPES.length)} sur ${ETAPES.length}`);
  ol.innerHTML = ETAPES.map((e, i) =>
    `<li class="${i < index ? "fait" : i === index ? "actif" : ""}"${i === index ? ' aria-current="step"' : ""}>${e}</li>`).join("");
}

function listeFichiers(type) {
  const l = dossier[type];
  if (!l.length) return "";
  return `<ul class="fichiers">${l.map(f => `<li>${icone("fichier")}<span>${echapper(f.nom)}</span>
    <small>${Math.max(1, Math.round(f.taille / 1024))} Ko</small>
    <button type="button" class="discret" data-suppr="${echapper(f.nom)}" data-type="${type}" aria-label="Retirer ${echapper(f.nom)}">Retirer</button></li>`).join("")}</ul>`;
}

function zone(type, titre, aide) {
  return `<div class="depot" data-depot="${type}" tabindex="0" role="button" aria-label="${titre}">
      <div class="icone">${icone("depot")}</div><strong>${titre}</strong><p>${aide}</p></div>
    ${listeFichiers(type)}`;
}

let erreurTache = "";
function vueDepot() {
  rendreEtapes(sousEtape);
  queueMicrotask(() => {
    if (erreurTache) app.insertAdjacentHTML("afterbegin",
      `<p class="bandeau">${icone("alerte")}<span><strong>L'analyse n'a pas abouti.</strong> ${echapper(erreurTache)}</span></p>`);
  });
  if (sousEtape === 0) {
    typeDepot = "cv";
    const ok = dossier.cv.length > 0;
    app.innerHTML = `<p class="surtitre">Bienvenue sur Master-HR</p><h1>Faisons connaissance</h1>
      <p class="sous-titre">En trois étapes, tu donnes à Claude de quoi te connaître. Tout reste sur ton ordinateur.</p>
      <div class="carte"><h2>Ton CV</h2>
      <p class="sous-titre" style="margin-bottom:var(--e4)">C'est la source de tes expériences et de tes chiffres. Claude n'écrira rien qui n'y soit pas (ou que tu ne lui aies pas dit). PDF de préférence, Word si tu l'as aussi.</p>
      ${zone("cv", "Glisse ton CV ici", "ou clique pour le choisir · PDF, Word")}
      <div class="nav-etapes">${ok ? "<span></span>" : `<span class="indice">Dépose ton CV pour continuer</span>`}
      <button type="button" class="primaire" id="suivant" ${ok ? "" : "disabled"}>Suivant ${icone("flecheDroite")}</button></div></div>`;
  } else if (sousEtape === 1) {
    typeDepot = "lettres";
    const ok = dossier.lettres.length > 0;
    app.innerHTML = `<h1>Tes lettres de motivation</h1>
      <p class="sous-titre">Dépose 2 à 5 lettres que tu as écrites, tes meilleures. Claude y apprend <strong>ton</strong> style : ton ton, tes tournures, ta longueur. Même anciennes, même pour un autre métier.</p>
      <div class="carte"><h2>Tes lettres</h2>
      <p class="sous-titre" style="margin-bottom:var(--e4)">Facultatif, mais c'est ce qui rend les lettres vraiment personnelles.</p>
      ${zone("lettres", "Glisse tes lettres ici", "plusieurs fichiers à la fois · PDF, Word, texte")}
      <div class="nav-etapes"><button type="button" class="discret" id="precedent">${icone("flecheGauche")} Retour</button>
      <button type="button" class="${ok ? "primaire" : ""}" id="suivant">${ok ? "Suivant" : "Passer cette étape"} ${icone("flecheDroite")}</button></div></div>`;
  } else {
    app.innerHTML = `<h1>Ton LinkedIn</h1>
      <p class="sous-titre">Colle l'adresse de ton profil. Claude l'ouvrira dans ton Chrome (où tu es connecté) pour compléter ton CV : recommandations, projets, compétences.</p>
      <div class="carte">
      <div class="champ"><label for="linkedin" class="libelle">Adresse de ton profil LinkedIn <small>(facultatif)</small></label>
      <input type="url" id="linkedin" placeholder="linkedin.com/in/ton-nom" value="${echapper(dossier.linkedin)}"></div>
      <div class="champ"><label for="notes" class="libelle">Autre chose à dire à Claude ? <small>(facultatif)</small></label>
      <textarea id="notes" placeholder="Ce que tu veux, ce que tu ne veux plus, des boîtes qui te font envie…">${echapper(dossier.notes)}</textarea></div>
      <div class="nav-etapes"><button type="button" class="discret" id="precedent">${icone("flecheGauche")} Retour</button>
      <button type="button" class="primaire grand" id="analyser">${icone("etincelle")} Lancer l'analyse</button></div></div>`;
  }
}

function vueAttente(titre, texte, tache, etat) {
  const absent = !etat.claude?.ecoute && !etat.claude?.tache;
  app.innerHTML = `<div class="carte attente">
    <div class="roue" role="progressbar" aria-label="En cours"></div><h1>${titre}</h1><p class="sous-titre">${texte}</p>
    ${absent ? `<p class="bandeau" style="margin:var(--e5) auto 0;max-width:560px;text-align:left">${icone("alerte")}<span>Claude n'est pas à l'écoute. Relance Master-HR (icône <strong>Master-HR</strong> du Bureau, ou la commande d'installation) et laisse le terminal ouvert pendant qu'il travaille.</span></p>` : ""}
    ${journal(tache)}</div>`;
}

// Ce que Claude ne peut pas vérifier seul : une liste à cocher, gardée dans ce navigateur.
const CHECKLIST = [
  ["extension", "L'extension Claude est connectée dans Chrome",
   "Clique sur l'icône Claude en haut à droite de Chrome et connecte-toi avec le même compte. Sans elle, pas de pré-remplissage.",
   "https://chromewebstore.google.com/detail/fcoeoabgfenejglbffodgkkbkcdhcgfn", "Page de l'extension"],
  ["wttj_profil", "Ton profil Welcome to the Jungle est rempli",
   "CV et infos à jour : les candidatures WTTJ partent avec ce profil.",
   "https://www.welcometothejungle.com/fr", "Ouvrir WTTJ"],
  ["wttj_prefs", "Tes préférences de recherche WTTJ sont réglées",
   "Intitulés de poste, niveau, salaire minimum : tes « matchs », que Claude lit, en dépendent.",
   "https://www.welcometothejungle.com/fr/jobs-matches", "Voir mes matchs"],
  ["indeed", "Tu es connecté(e) à Indeed dans Chrome",
   "Claude y lit les offres des grands groupes, PME et métiers hors startup, et peut pré-remplir les « Candidatures simplifiées ». Sans connexion, il saute Indeed.",
   "https://secure.indeed.com/auth", "Se connecter à Indeed"],
];
function cocheChecklist(id) { try { return localStorage.getItem(`mhr-check-${id}`) === "1"; } catch { return false; } }
function checklist() {
  const faits = CHECKLIST.filter(([id]) => cocheChecklist(id)).length;
  return `<div class="carte checklist"><div class="titre-bloc"><span class="pastille-ic">${icone("liste")}</span>
    <h2>Avant ta première recherche</h2><span class="nb">${faits}/${CHECKLIST.length}</span></div>
    <p class="sous-titre">Quelques réglages que Claude ne peut pas faire à ta place.</p>
    <ul>${CHECKLIST.map(([id, titre, aide, url, lien]) => `<li>
      <label><input type="checkbox" data-check="${id}" ${cocheChecklist(id) ? "checked" : ""}><span><strong>${titre}</strong><small>${aide}</small></span></label>
      <a href="${url}" target="_blank" rel="noopener noreferrer">${lien} ${icone("externe")}</a></li>`).join("")}</ul></div>`;
}
app.addEventListener("change", e => {
  const id = e.target.dataset?.check;
  if (!id) return;
  try { localStorage.setItem(`mhr-check-${id}`, e.target.checked ? "1" : "0"); } catch {}
  const nb = app.querySelector(".checklist .nb");
  if (nb) nb.textContent = `${CHECKLIST.filter(([i]) => cocheChecklist(i)).length}/${CHECKLIST.length}`;
});

async function derniereTache(types) {
  const taches = await api("/api/taches");
  return taches.filter(t => types.includes(t.type)).at(-1);
}

// Page d'accueil une fois le profil prêt : ce qu'il y a à faire aujourd'hui.
let tableauAffiche = "";
async function tableauDeBord(etat) {
  const d = await api("/api/suivi");
  const par = s => d.lignes.filter(l => l.statut === s);
  const relances = par("envoyee").filter(l => l.relance_le && l.relance_le <= d.aujourdhui);
  const actions = [
    [par("pret"), "envoi", "à envoyer", "Le formulaire est rempli, il ne manque que ton clic.", "offres.html", "Envoyer"],
    [relances, "horloge", "à relancer", "Plus de 10 jours sans réponse.", "suivi.html", "Relancer"],
    [par("proposee"), "offres", "à découvrir", "Claude les a choisies pour toi.", "offres.html", "Voir"],
  ].filter(([l]) => l.length);
  const recherche = etat.dernieres?.chercher_offres;
  const html = `<p class="surtitre">Aujourd'hui</p>
    <h1>${actions.length ? "Voici ce qui t'attend" : "Tout est à jour"}</h1>
    <p class="sous-titre">${actions.length ? "Dans l'ordre : ce qui te rapproche le plus d'un entretien." : "Aucune candidature en attente de ta part. C'est le bon moment pour chercher."}</p>
    ${actions.map(([l, ic, quoi, aide, url, bouton], i) => `<div class="carte action"><span class="pastille-ic">${icone(ic)}</span>
      <div><h2>${l.length} offre${l.length > 1 ? "s" : ""} ${quoi}</h2><p>${echapper(l.slice(0, 3).map(x => x.entreprise).join(", "))}${l.length > 3 ? "…" : ""} · ${aide}</p></div>
      <a class="bouton ${i ? "" : "primaire"}" href="${url}">${bouton} ${icone("flecheDroite")}</a></div>`).join("")}
    <div class="actions-centre"><a class="bouton ${actions.length ? "" : "primaire grand"}" href="offres.html">${icone("recherche")} Chercher des offres</a>
      ${recherche?.resultat?.resume ? `<p class="sous-titre">Dernière recherche : ${echapper(recherche.resultat.resume)}</p>` : ""}
      <div class="actions-secondaires">
        <a class="bouton discret" href="profil.html">Ce que Claude sait de moi</a>
        <button type="button" class="discret" id="refaire" title="Garde ton profil et te pose quelques questions sur ce qui a changé">Mettre à jour mon entretien</button>
        <button type="button" class="discret texte-danger" id="zero" title="Efface ton profil et tes réponses, garde ton suivi">Repartir de zéro</button>
      </div></div>
    ${CHECKLIST.every(([id]) => cocheChecklist(id)) ? "" : checklist()}`;
  if (html !== tableauAffiche || derniereEtape !== "pret") app.innerHTML = tableauAffiche = html;
}

async function rendre(etat) {
  const e = etat.etape;
  const ratee = etat.dernieres?.analyser_profil;
  erreurTache = ratee?.statut === "erreur" ? ratee.progression?.at(-1)?.msg || "" : "";
  if (e === "depot" || e === "depot_fini") {
    if (derniereEtape !== e || sousEtape === null) {
      dossier = await api("/api/dossier");
      if (sousEtape === null) sousEtape = dossier.cv.length ? (dossier.lettres.length ? 2 : 1) : 0;
      vueDepot();
    }
  } else if (e === "analyse") {
    rendreEtapes(3);
    const t = await derniereTache(["analyser_profil", "refaire_entretien"]);
    vueAttente("Claude lit ton dossier…", "Il lit ton CV, tes lettres et ton LinkedIn, puis prépare des questions faites pour toi. Ça prend quelques minutes.", t, etat);
  } else if (e === "entretien") {
    rendreEtapes(4);
    if (derniereEtape === "analyse") { location.href = "entretien.html"; return; }
    app.innerHTML = `<div class="carte attente"><div class="medaille">${icone("bulle")}</div><h1>Ton entretien est prêt</h1>
      <p class="sous-titre" style="margin-bottom:var(--e5)">Claude a préparé des questions à partir de ton dossier. Réponds à ton rythme : tout est enregistré.</p>
      <a class="bouton primaire grand" href="entretien.html">Commencer l'entretien ${icone("flecheDroite")}</a></div>`;
  } else if (e === "generation" || e === "generation_attente") {
    rendreEtapes(5);
    const t = await derniereTache(["generer_profil"]);
    vueAttente("Claude crée ton profil…", "Il croise tes réponses avec ton CV et tes lettres pour écrire ton profil, tes critères et ton guide de style. S'il lui manque quelque chose, il te reposera 2 ou 3 questions.", t, etat);
  } else if (e === "pret") {
    rendreEtapes(6);
    await tableauDeBord(etat);
  }
  derniereEtape = e;
}

surEtat(etat => rendre(etat).catch(err => toast(err.message)));

// ---------- dépôt de fichiers ----------
async function envoyer(fichiers, type) {
  for (const f of fichiers) {
    try {
      const r = await fetch(`/api/upload?type=${type}&nom=${encodeURIComponent(f.name)}`, { method: "POST", body: f });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erreur);
      dossier = d.dossier;
      toast(`${f.name} ajouté`);
    } catch (err) {
      toast(`${f.name} : ${err.message}`);
    }
  }
  vueDepot();
}

const choix = document.getElementById("choix-fichier");
choix.addEventListener("change", () => { envoyer([...choix.files], typeDepot); choix.value = ""; });

app.addEventListener("click", async e => {
  const t = e.target.closest("button, [data-depot]");
  if (!t) return;
  if (t.matches("[data-depot]")) { choix.click(); return; }
  if (t.dataset.suppr) {
    const d = await api("/api/dossier/supprimer", { type: t.dataset.type, nom: t.dataset.suppr });
    dossier = d.dossier; vueDepot(); return;
  }
  if (t.id === "suivant") { sousEtape++; vueDepot(); }
  if (t.id === "precedent") { sousEtape--; vueDepot(); }
  if (t.id === "analyser") {
    t.disabled = true;
    try {
      await api("/api/dossier/linkedin", { url: document.getElementById("linkedin").value, notes: document.getElementById("notes").value });
      await api("/api/tache", { type: "analyser_profil" });
      derniereEtape = null;
      vueAttente("Claude lit ton dossier…", "C'est parti. Tu peux suivre son avancement ici.", null, { claude: { ecoute: true } });
    } catch (err) { toast(err.message); t.disabled = false; }
  }
  if (t.id === "zero") { demanderReinitialisation(); return; }
  if (t.id === "refaire") {
    if (!confirm("Refaire l'entretien ? Tes réponses actuelles sont archivées, puis Claude te pose de nouvelles questions.")) return;
    await api("/api/entretien/refaire", {});
    derniereEtape = null;
  }
});
app.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-depot]")) { e.preventDefault(); choix.click(); }
});
app.addEventListener("dragover", e => {
  const z = e.target.closest("[data-depot]");
  if (z) { e.preventDefault(); z.classList.add("survol"); }
});
app.addEventListener("dragleave", e => e.target.closest("[data-depot]")?.classList.remove("survol"));
app.addEventListener("drop", e => {
  const z = e.target.closest("[data-depot]");
  if (!z) return;
  e.preventDefault();
  z.classList.remove("survol");
  envoyer([...e.dataTransfer.files], z.dataset.depot);
});
window.addEventListener("dragover", e => e.preventDefault());
window.addEventListener("drop", e => e.preventDefault());
