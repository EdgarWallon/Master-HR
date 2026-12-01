import { api, echapper, toast, surEtat } from "./commun.js";

const app = document.getElementById("app");
const ETAPES = ["Ton CV", "Tes lettres", "LinkedIn", "Analyse", "Entretien", "Ton profil"];
let dossier = { cv: [], lettres: [], linkedin: "", notes: "" };
let sousEtape = null;        // 0, 1, 2 pendant le dépôt
let derniereEtape = null;
let typeDepot = "cv";

function rendreEtapes(index) {
  document.getElementById("etapes").innerHTML = ETAPES.map((e, i) =>
    `<li class="${i < index ? "fait" : i === index ? "actif" : ""}">${e}</li>`).join("");
}

function listeFichiers(type) {
  const l = dossier[type];
  if (!l.length) return "";
  return `<ul class="fichiers">${l.map(f => `<li>📄 <span>${echapper(f.nom)}</span>
    <small>${Math.max(1, Math.round(f.taille / 1024))} Ko</small>
    <button type="button" data-suppr="${echapper(f.nom)}" data-type="${type}" aria-label="Retirer ${echapper(f.nom)}">Retirer</button></li>`).join("")}</ul>`;
}

function zone(type, titre, aide) {
  return `<div class="depot" data-depot="${type}" tabindex="0" role="button" aria-label="${titre}">
      <div class="icone">⬇️</div><strong>${titre}</strong><p>${aide}</p></div>
    ${listeFichiers(type)}`;
}

function vueDepot() {
  rendreEtapes(sousEtape);
  if (sousEtape === 0) {
    typeDepot = "cv";
    app.innerHTML = `<h1>Bienvenue 👋</h1>
      <p class="sous-titre">En trois étapes, tu donnes à Claude de quoi te connaître. Tout reste sur ton ordinateur.</p>
      <div class="carte"><h2>1. Ton CV</h2><p class="sous-titre" style="margin-bottom:14px">C'est la source de tes expériences et de tes chiffres. Claude n'écrira rien qui n'y soit pas (ou que tu ne lui aies pas dit). PDF de préférence, Word si tu l'as aussi.</p>
      ${zone("cv", "Glisse ton CV ici", "ou clique pour le choisir — PDF, Word")}
      <div class="nav-etapes"><span></span><button type="button" class="primaire" id="suivant" ${dossier.cv.length ? "" : "disabled"}>Suivant →</button></div></div>`;
  } else if (sousEtape === 1) {
    typeDepot = "lettres";
    app.innerHTML = `<h1>Tes lettres de motivation</h1>
      <p class="sous-titre">Dépose 2 à 5 lettres que tu as écrites, tes meilleures. Claude y apprend <strong>ton</strong> style : ton ton, tes tournures, ta longueur. Même anciennes, même pour un autre métier.</p>
      <div class="carte"><h2>2. Tes lettres</h2>
      ${zone("lettres", "Glisse tes lettres ici", "plusieurs fichiers à la fois — PDF, Word, texte")}
      <div class="nav-etapes"><button type="button" id="precedent">← Retour</button>
      <button type="button" class="primaire" id="suivant">${dossier.lettres.length ? "Suivant →" : "Passer cette étape →"}</button></div></div>`;
  } else {
    app.innerHTML = `<h1>Ton LinkedIn</h1>
      <p class="sous-titre">Colle l'adresse de ton profil. Claude l'ouvrira dans ton Chrome (où tu es connecté) pour compléter ton CV : recommandations, projets, compétences.</p>
      <div class="carte"><h2>3. LinkedIn <small style="font-weight:400;color:var(--doux)">(optionnel)</small></h2>
      <label for="linkedin" class="libelle">Adresse de ton profil</label>
      <input type="text" id="linkedin" placeholder="https://www.linkedin.com/in/ton-nom/" value="${echapper(dossier.linkedin)}">
      <label for="notes" class="libelle" style="margin-top:16px;display:block">Autre chose à dire à Claude ? <small style="font-weight:400;color:var(--doux)">(optionnel)</small></label>
      <textarea id="notes" placeholder="Ce que tu veux, ce que tu ne veux plus, des boîtes qui te font envie…">${echapper(dossier.notes)}</textarea>
      <div class="nav-etapes"><button type="button" id="precedent">← Retour</button>
      <button type="button" class="primaire" id="analyser">✨ Lancer l'analyse</button></div></div>`;
  }
}

function journal(tache) {
  if (!tache) return "";
  const lignes = tache.progression || [];
  if (!lignes.length) return "";
  return `<ul class="journal">${lignes.slice(-6).map(l => `<li>${echapper(l.msg)}</li>`).join("")}</ul>`;
}

function vueAttente(titre, texte, tache, etat) {
  const absent = !etat.claude?.ecoute && !etat.claude?.tache;
  app.innerHTML = `<div class="carte attente">
    <div class="roue"></div><h1>${titre}</h1><p class="sous-titre" style="margin:8px auto 0">${texte}</p>
    ${absent ? `<p class="bandeau" style="margin-top:18px">Claude n'est pas à l'écoute. Relance Master-HR (icône <strong>Master-HR</strong> du Bureau, ou la commande d'installation) et laisse le terminal ouvert pendant qu'il travaille.</p>` : ""}
    ${journal(tache)}</div>`;
}

async function derniereTache(types) {
  const taches = await api("/api/taches");
  return taches.filter(t => types.includes(t.type)).at(-1);
}

async function rendre(etat) {
  const e = etat.etape;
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
    app.innerHTML = `<div class="carte attente"><h1>Ton entretien est prêt 💬</h1>
      <p class="sous-titre" style="margin:8px auto 18px">Claude a préparé des questions à partir de ton dossier. Réponds à ton rythme : tout est enregistré.</p>
      <a class="bouton primaire-lien" href="entretien.html"><button type="button" class="primaire">Commencer l'entretien →</button></a></div>`;
  } else if (e === "generation" || e === "generation_attente") {
    rendreEtapes(5);
    const t = await derniereTache(["generer_profil"]);
    vueAttente("Claude crée ton profil…", "Il croise tes réponses avec ton CV et tes lettres pour écrire ton profil, tes critères et ton guide de style. S'il lui manque quelque chose, il te reposera 2 ou 3 questions.", t, etat);
  } else if (e === "pret") {
    rendreEtapes(6);
    app.innerHTML = `<div class="carte attente"><h1>Ton profil est prêt 🎉</h1>
      <p class="sous-titre" style="margin:8px auto 18px">Claude sait qui tu es et ce que tu cherches. Tu peux relire ce qu'il a écrit dans <code>profil.md</code>, <code>criteres.md</code>, <code>style_LM.md</code> et <code>infos.md</code> (demande-lui de corriger ce qui ne va pas).</p>
      <p><a href="offres.html"><button type="button" class="primaire">🔎 Chercher des offres</button></a></p>
      <p style="margin-top:22px"><button type="button" id="refaire">Refaire l'entretien</button></p></div>`;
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
  const t = e.target;
  if (t.closest("[data-depot]")) { choix.click(); return; }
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
