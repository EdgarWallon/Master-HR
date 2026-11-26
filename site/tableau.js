import { api, echapper, markdown, toast, LIBELLES_STATUT } from "./commun.js";

const ENVOYEES = ["envoyee", "entretien", "offre", "refus", "sans_reponse"];
const FILTRES = ["tous", "shortlist", "pret", "envoyee", "entretien", "offre", "refus", "sans_reponse", "ecartee"];

let lignes = [];
let statuts = [];
let aujourdhui = "";
let filtre = "actives";
let tri = { col: "date_vue", sens: -1 };
let courant = null;
let detail = null;
let onglet = "offre";

const $ = id => document.getElementById(id);

function plus(dateIso, jours) {
  const d = new Date(dateIso + "T00:00:00");
  d.setDate(d.getDate() + jours);
  return d.toISOString().slice(0, 10);
}

function dateCourte(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  return isNaN(d) ? iso : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function relanceDue(l, horizon = aujourdhui) {
  return l.statut === "envoyee" && l.relance_le && l.relance_le <= horizon;
}

function compteurs() {
  const semaine = plus(aujourdhui, 7);
  const n = {
    envoyees: lignes.filter(l => ENVOYEES.includes(l.statut)).length,
    attente: lignes.filter(l => l.statut === "envoyee").length,
    relances: lignes.filter(l => relanceDue(l, semaine)).length,
    pretes: lignes.filter(l => l.statut === "pret" || l.statut === "shortlist").length,
    entretiens: lignes.filter(l => l.statut === "entretien" || l.statut === "offre").length,
  };
  $("compteurs").innerHTML = [
    ["Envoyées", n.envoyees, ""],
    ["En attente de réponse", n.attente, ""],
    ["Relances à faire cette semaine", n.relances, n.relances ? "alerte" : ""],
    ["Prêtes / shortlist", n.pretes, ""],
    ["Entretiens & offres", n.entretiens, ""],
  ].map(([lib, val, cls]) => `<div class="compteur ${cls}"><div class="val">${val}</div><div class="lib">${lib}</div></div>`).join("");
}

function boutonsFiltres() {
  const nb = s => s === "tous" ? lignes.length : s === "actives" ? lignes.filter(l => l.statut !== "ecartee").length : lignes.filter(l => l.statut === s).length;
  $("filtres").innerHTML = ["actives", ...FILTRES].map(s =>
    `<button type="button" data-filtre="${s}" class="${s === filtre ? "actif" : ""}">${s === "tous" ? "Toutes" : s === "actives" ? "Actives" : LIBELLES_STATUT[s]} <span>${nb(s)}</span></button>`
  ).join("");
}

function tableau() {
  const q = $("recherche").value.trim().toLowerCase();
  let vues = lignes.filter(l =>
    (filtre === "tous" || (filtre === "actives" ? l.statut !== "ecartee" : l.statut === filtre)) &&
    (!q || `${l.entreprise} ${l.poste} ${l.lieu} ${l.notes} ${l.raison}`.toLowerCase().includes(q))
  );
  vues.sort((a, b) => {
    let x = a[tri.col] || "", y = b[tri.col] || "";
    if (tri.col === "score") { x = parseFloat(x) || 0; y = parseFloat(y) || 0; }
    return (x > y ? 1 : x < y ? -1 : 0) * tri.sens;
  });
  if (!lignes.length) {
    $("lignes").innerHTML = `<tr><td colspan="8" class="vide" style="white-space:normal">Aucune candidature pour l'instant.<br>Dis à Claude : <strong>« Trouve-moi 3 offres »</strong>.</td></tr>`;
    return;
  }
  if (!vues.length) {
    $("lignes").innerHTML = `<tr><td colspan="8" class="vide">Aucun résultat.</td></tr>`;
    return;
  }
  $("lignes").innerHTML = vues.map(l => `
    <tr data-id="${echapper(l.id)}" tabindex="0">
      <td><strong>${echapper(l.entreprise)}</strong></td>
      <td class="poste">${echapper(l.poste)}</td>
      <td><span class="pastille ${echapper(l.statut)}">${echapper(LIBELLES_STATUT[l.statut] || l.statut)}</span></td>
      <td class="num">${echapper(l.score)}</td>
      <td>${echapper(l.salaire)}</td>
      <td>${dateCourte(l.date_envoi)}</td>
      <td class="${relanceDue(l) ? "relance-due" : ""}">${l.statut === "envoyee" ? dateCourte(l.relance_le) : ""}</td>
      <td>${l.url ? `<a href="${echapper(l.url)}" target="_blank" rel="noopener noreferrer" data-lien>↗</a>` : ""}</td>
    </tr>`).join("");
}

function toutRendre() { compteurs(); boutonsFiltres(); tableau(); }

async function charger() {
  const d = await api("/api/suivi");
  lignes = d.lignes; statuts = d.statuts; aujourdhui = d.aujourdhui;
  toutRendre();
  const e = await api("/api/etat");
  if (!e.config_faite) {
    $("config").innerHTML = `<div class="carte"><strong>Configuration pas encore terminée.</strong>
      ${e.questions_pretes ? `L'<a href="entretien.html">entretien</a> t'attend${e.entretien_termine ? " (terminé : dis à Claude « c'est bon »)" : ""}.`
        : `Dépose ton CV et tes lettres dans <code>mon_dossier/</code>, puis dis à Claude <strong>« Lance la configuration »</strong>.`}</div>`;
  }
}

// ---------- panneau de détail ----------
function contenuOnglet() {
  const c = $("d-contenu");
  if (onglet === "notes") {
    const l = courant;
    c.innerHTML = `<table>
      ${[["Contrat", l.contrat], ["Lieu", l.lieu], ["Langue", l.langue], ["Salaire", l.salaire], ["Score", l.score],
         ["Vue le", l.date_vue], ["Envoyée le", l.date_envoi], ["Relance le", l.relance_le], ["Raison", l.raison],
         ["Notes", l.notes], ["Dossier", l.dossier]]
        .map(([k, v]) => `<tr><th>${k}</th><td>${echapper(v) || '<span class="absent">—</span>'}</td></tr>`).join("")}
    </table>`;
    return;
  }
  if (!courant.dossier) { c.innerHTML = `<p class="absent">Pas encore de dossier de candidature pour cette offre.</p>`; return; }
  if (!detail) { c.innerHTML = `<p class="absent">Chargement…</p>`; return; }
  const src = detail[onglet];
  const absent = { offre: "Pas de fiche offre (offre.md).", reponses: "Pas de réponses de formulaire (reponses.md).",
                   lettre: "Pas de lettre : le formulaire n'en demandait probablement pas." }[onglet];
  c.innerHTML = src ? markdown(src) : `<p class="absent">${absent}</p>`;
}

async function ouvrir(id) {
  courant = lignes.find(l => l.id === id);
  if (!courant) return;
  detail = null;
  onglet = "offre";
  $("d-titre").textContent = `${courant.entreprise} — ${courant.poste}`;
  $("d-meta").textContent = [courant.lieu, courant.contrat, courant.salaire, courant.score && `score ${courant.score}/10`].filter(Boolean).join(" · ");
  $("d-statut").innerHTML = statuts.map(s => `<option value="${s}" ${s === courant.statut ? "selected" : ""}>${LIBELLES_STATUT[s] || s}</option>`).join("");
  const lien = $("d-lien");
  if (courant.url) { lien.href = courant.url; lien.style.display = ""; } else lien.style.display = "none";
  $("d-fichiers").innerHTML = "";
  document.querySelectorAll(".onglets button").forEach(b => b.classList.toggle("actif", b.dataset.onglet === onglet));
  $("detail").classList.add("ouvert"); $("voile").classList.add("ouvert");
  $("detail").setAttribute("aria-hidden", "false");
  contenuOnglet();
  $("d-fermer").focus();
  if (courant.dossier) {
    try {
      detail = await api(`/api/candidature?dossier=${encodeURIComponent(courant.dossier)}`);
      $("d-fichiers").innerHTML = detail.fichiers.map(f =>
        `<a class="bouton" href="/fichiers/${encodeURIComponent(detail.dossier)}/${encodeURIComponent(f)}" target="_blank">${echapper(f.endsWith(".pdf") ? "PDF" : "Word")} : ${echapper(f)}</a>`).join(" ");
    } catch (err) {
      detail = { offre: null, reponses: null, lettre: null, fichiers: [] };
      toast(err.message);
    }
    contenuOnglet();
  }
}

function fermer() {
  $("detail").classList.remove("ouvert"); $("voile").classList.remove("ouvert");
  $("detail").setAttribute("aria-hidden", "true");
  courant = null;
}

$("lignes").addEventListener("click", e => {
  if (e.target.closest("[data-lien]")) return;
  const tr = e.target.closest("tr[data-id]");
  if (tr) ouvrir(tr.dataset.id);
});
$("lignes").addEventListener("keydown", e => {
  const tr = e.target.closest("tr[data-id]");
  if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); ouvrir(tr.dataset.id); }
});
$("filtres").addEventListener("click", e => {
  const b = e.target.closest("button[data-filtre]");
  if (b) { filtre = b.dataset.filtre; boutonsFiltres(); tableau(); }
});
$("recherche").addEventListener("input", tableau);
document.querySelectorAll("th[data-tri]").forEach(th => th.addEventListener("click", () => {
  const col = th.dataset.tri;
  tri = { col, sens: tri.col === col ? -tri.sens : (col === "score" ? -1 : 1) };
  tableau();
}));
document.querySelector(".onglets").addEventListener("click", e => {
  const b = e.target.closest("button[data-onglet]");
  if (!b) return;
  onglet = b.dataset.onglet;
  document.querySelectorAll(".onglets button").forEach(x => x.classList.toggle("actif", x === b));
  contenuOnglet();
});
$("d-fermer").addEventListener("click", fermer);
$("voile").addEventListener("click", fermer);
document.addEventListener("keydown", e => { if (e.key === "Escape" && courant) fermer(); });

$("d-statut").addEventListener("change", async e => {
  const statut = e.target.value;
  try {
    const r = await api("/api/statut", { id: courant.id, statut });
    Object.assign(courant, r.ligne);
    toast(`Statut : ${LIBELLES_STATUT[statut]}. Claude le verra à la prochaine session.`);
    toutRendre();
  } catch (err) {
    toast("Échec : " + err.message);
    e.target.value = courant.statut;
  }
});

charger().catch(err => {
  $("lignes").innerHTML = `<tr><td colspan="8" class="vide">Impossible de joindre le serveur local : ${echapper(err.message)}.<br>Lance <code>python outils/serveur.py</code>.</td></tr>`;
});
