import { api, echapper, markdown, toast, LIBELLES_STATUT, icone, etatVide } from "./commun.js";

const ENVOYEES = ["envoyee", "entretien", "offre", "refus", "sans_reponse"];
const FILTRES = ["tous", "proposee", "a_preparer", "pret", "envoyee", "entretien", "offre", "refus", "sans_reponse", "shortlist", "ecartee"];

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
    pretes: lignes.filter(l => l.statut === "pret").length,
    entretiens: lignes.filter(l => l.statut === "entretien" || l.statut === "offre").length,
  };
  $("compteurs").innerHTML = [
    ["Envoyées", n.envoyees, ""],
    ["En attente de réponse", n.attente, ""],
    ["Relances à faire cette semaine", n.relances, n.relances ? "alerte" : ""],
    ["Prêtes à envoyer", n.pretes, ""],
    ["Entretiens & offres", n.entretiens, ""],
  ].map(([lib, val, cls]) => `<div class="compteur ${cls}${val ? "" : " zero"}"><div class="val">${val}</div><div class="lib">${lib}</div></div>`).join("");
}

function boutonsFiltres() {
  const nb = s => s === "tous" ? lignes.length : s === "actives" ? lignes.filter(l => l.statut !== "ecartee").length : lignes.filter(l => l.statut === s).length;
  // seulement les filtres utiles : ceux qui ont des lignes (et celui qui est actif)
  $("filtres").innerHTML = ["actives", ...FILTRES].filter(s => s === "actives" || s === "tous" || s === filtre || nb(s) > 0).map(s =>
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
  document.querySelectorAll("th[data-tri]").forEach(th => {
    if (th.dataset.tri === tri.col) th.setAttribute("aria-sort", tri.sens > 0 ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  });
  if (!vues.length) {
    $("lignes").innerHTML = `<tr><td colspan="8" class="vide">Aucune candidature ne correspond${q ? ` à « ${echapper(q)} »` : " à ce filtre"}.</td></tr>`;
    return;
  }
  $("lignes").innerHTML = vues.map(l => `
    <tr data-id="${echapper(l.id)}" tabindex="0">
      <td data-col="entreprise"><strong>${echapper(l.entreprise)}</strong></td>
      <td data-col="poste" class="poste">${echapper(l.poste)}</td>
      <td data-col="statut"><span class="pastille ${echapper(l.statut)}">${echapper(LIBELLES_STATUT[l.statut] || l.statut)}</span></td>
      <td data-col="score" data-libelle="Score" class="num">${echapper(l.score)}</td>
      <td data-col="salaire" data-libelle="Salaire">${echapper(l.salaire)}</td>
      <td data-col="date_envoi" data-libelle="Envoyée le">${dateCourte(l.date_envoi)}</td>
      <td data-col="relance_le" data-libelle="Relance" class="${relanceDue(l) ? "relance-due" : ""}">${l.statut === "envoyee" ? dateCourte(l.relance_le) : ""}</td>
      <td data-col="lien">${l.url ? `<a href="${echapper(l.url)}" target="_blank" rel="noopener noreferrer" data-lien aria-label="Ouvrir l'offre ${echapper(l.entreprise)}">${icone("externe")}</a>` : ""}</td>
    </tr>`).join("");
}

// Aucune ligne : un seul message utile à la place des compteurs, filtres et tableau vides.
function rendreVide(configFaite) {
  const vide = !lignes.length;
  $("contenu-suivi").hidden = vide;
  $("vide-suivi").innerHTML = !vide ? "" : configFaite
    ? etatVide({ icone: "suivi", titre: "Aucune candidature pour l'instant",
        texte: "Dès que Claude te propose des offres, elles apparaissent ici avec leur statut, tes relances et tes lettres.",
        action: `<a class="bouton primaire" href="offres.html">${icone("recherche")} Chercher des offres</a>` })
    : etatVide({ icone: "profil", titre: "Ton profil n'est pas encore prêt",
        texte: "Commence par déposer ton CV : Claude te pose quelques questions, puis cherche des offres pour toi.",
        action: `<a class="bouton primaire" href="index.html">Créer mon profil ${icone("flecheDroite")}</a>` });
}

function toutRendre() { compteurs(); boutonsFiltres(); tableau(); }

async function charger() {
  const d = await api("/api/suivi");
  lignes = d.lignes; statuts = d.statuts; aujourdhui = d.aujourdhui;
  toutRendre();
  const e = await api("/api/etat");
  rendreVide(e.config_faite);
  if (!e.config_faite && lignes.length) {
    $("config").innerHTML = `<p class="bandeau">${icone("alerte")}<span><strong>Ton profil n'est pas encore prêt.</strong> Termine-le sur la page <a href="index.html">Mon profil</a>.</span></p>`;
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
        `<a class="bouton discret" href="/fichiers/${encodeURIComponent(detail.dossier)}/${encodeURIComponent(f)}" target="_blank">${echapper(f.endsWith(".pdf") ? "PDF" : "Word")} : ${echapper(f)}</a>`).join(" ");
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
  $("lignes").innerHTML = `<tr><td colspan="8" class="vide">Impossible de joindre le serveur local : ${echapper(err.message)}.<br>Lance <code>python app/outils/serveur.py</code>.</td></tr>`;
});
