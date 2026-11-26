import { api, echapper, toast } from "./commun.js";

const app = document.getElementById("app");
let questions = null;
let reponses = {};
let etat = {};
let minuteur = null;
let enAttente = {};

function valeurVide(v) {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
}

function toutesLesQuestions() {
  return (questions?.themes || []).flatMap(t => t.questions || []);
}

function majProgression() {
  const qs = toutesLesQuestions();
  const faites = qs.filter(q => !valeurVide(reponses[q.id])).length;
  const barre = document.querySelector(".progression > div");
  if (barre) barre.style.width = qs.length ? `${(100 * faites) / qs.length}%` : "0";
  const txt = document.getElementById("compte-global");
  if (txt) txt.textContent = `${faites} / ${qs.length} réponses`;
  document.querySelectorAll(".theme").forEach(el => {
    const t = questions.themes.find(x => x.id === el.dataset.theme);
    const n = (t.questions || []).filter(q => !valeurVide(reponses[q.id])).length;
    el.querySelector(".compte").textContent = `${n}/${(t.questions || []).length}`;
  });
}

function sauverBientot(id, valeur) {
  reponses[id] = valeur;
  enAttente[id] = valeur;
  majProgression();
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
  } catch (err) {
    Object.assign(enAttente, lot);
    toast("Échec de l'enregistrement : " + err.message);
  }
}

function champ(q) {
  const v = reponses[q.id];
  const nom = `q_${q.id}`;
  const aide = q.aide ? `<p class="aide">${echapper(q.aide)}</p>` : "";
  const lib = `<label class="libelle" for="${nom}">${echapper(q.label)}${q.obligatoire ? " *" : ""}</label>`;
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
    default: // texte_long
      input = `<textarea id="${nom}" data-q="${echapper(q.id)}">${echapper(v ?? "")}</textarea>`;
  }
  return `<div class="question" data-type="${echapper(q.type)}">${lib}${aide}${input}</div>`;
}

function rendre() {
  if (!questions) {
    app.innerHTML = `<h1>Entretien de configuration</h1>
      <div class="carte vide">
        <p>Les questions ne sont pas encore prêtes.</p>
        <p>Dépose ton CV et tes lettres dans <code>mon_dossier/</code>, puis dis à Claude : <strong>« Lance la configuration »</strong>.<br>
        Il préparera des questions faites pour toi, puis tu pourras recharger cette page.</p>
      </div>`;
    return;
  }
  const termine = !!etat.terminee;
  const series = [...new Set(questions.themes.map(t => t.serie ?? questions.serie ?? 1))];
  let html = `<h1>${echapper(questions.titre || "Entretien de configuration")}</h1>
    <p class="sous-titre">${echapper(questions.intro || "")}</p>`;
  if (termine) {
    html += `<div class="bandeau ok"><strong>Merci, c'est noté.</strong> Retourne dans Claude et dis-lui « c'est bon » : il va lire tes réponses.
      Tu peux encore modifier une réponse ci-dessous, elle sera enregistrée.</div>`;
  }
  html += `<div class="progression" aria-hidden="true"><div></div></div>`;
  for (const s of series) {
    if (series.length > 1) html += `<div class="serie-titre">${s === 1 ? "Première série" : `Questions de relance (série ${s})`}</div>`;
    for (const t of questions.themes.filter(t => (t.serie ?? questions.serie ?? 1) === s)) {
      html += `<section class="carte theme" data-theme="${echapper(t.id)}">
        <h2>${echapper(t.titre)} <span class="compte"></span></h2>
        ${t.description ? `<p class="desc">${echapper(t.description)}</p>` : ""}
        ${(t.questions || []).map(champ).join("")}
      </section>`;
    }
  }
  html += `<div class="pied-entretien">
      <span class="etat"><span id="compte-global"></span> · <span id="etat-sauvegarde">Tout est enregistré automatiquement.</span></span>
      <button id="refaire" type="button" title="Archive les réponses actuelles et repart de zéro">Refaire l'entretien</button>
      <button id="terminer" type="button" class="primaire">${termine ? "Terminé ✓" : "J'ai terminé"}</button>
    </div>`;
  app.innerHTML = html;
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
  } else if (el.type === "radio") {
    sauverBientot(id, el.value);
  } else {
    sauverBientot(id, el.value);
  }
});

app.addEventListener("click", async e => {
  if (e.target.id === "terminer") {
    const vides = toutesLesQuestions().filter(q => valeurVide(reponses[q.id])).length;
    if (vides && !confirm(`Il reste ${vides} question(s) sans réponse. Terminer quand même ? (Tu pourras compléter plus tard.)`)) return;
    await sauver({ terminee: true });
    etat.terminee = true;
    rendre();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (e.target.id === "refaire") {
    if (!confirm("Refaire l'entretien ? Tes réponses actuelles seront archivées dans setup/archives/, puis Claude te posera de nouvelles questions.")) return;
    await api("/api/entretien/refaire", {});
    reponses = {};
    etat = { terminee: false };
    app.innerHTML = `<h1>Entretien archivé</h1><div class="carte vide"><p>Tes anciennes réponses sont archivées.</p>
      <p>Dis à Claude : <strong>« Refais l'entretien »</strong>. Il préparera de nouvelles questions selon ce qui a changé.</p>
      <p><button type="button" onclick="location.reload()">Recharger</button></p></div>`;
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
    rendre();
  } catch (err) {
    app.innerHTML = `<div class="carte vide">Impossible de joindre le serveur local : ${echapper(err.message)}.<br>Lance <code>python outils/serveur.py</code>.</div>`;
  }
})();
