import { api, markdown, toast } from "./commun.js";

const FICHES = [["profil.md", "Mon parcours"], ["criteres.md", "Ce que je cherche"], ["style_LM.md", "Ma façon d'écrire"], ["infos.md", "Mes coordonnées"], ["infos_diverses.md", "Infos diverses"]];
const $ = id => document.getElementById(id);
let contenus = {};
let courant = FICHES[0][0];
let edition = false;

const modifie = () => edition && $("edition").value !== (contenus[courant] || "");

function rendre() {
  $("onglets").innerHTML = FICHES.map(([f, lib]) => `<button type="button" role="tab" data-fiche="${f}" class="${f === courant ? "actif" : ""}" aria-selected="${f === courant}">${lib}</button>`).join("");
  $("lecture").hidden = edition;
  $("edition").hidden = $("annuler").hidden = $("enregistrer").hidden = !edition;
  const libre = courant === "infos_diverses.md";  // modifiable même vide
  $("modifier").hidden = edition || (!contenus[courant] && !libre);
  $("lecture").innerHTML = contenus[courant] ? markdown(contenus[courant]) : `<p class="absent">${libre ? "Rien pour l'instant. Tes réponses aux questions de Claude arriveront ici, et tu peux ajouter ce que tu veux qu'il sache (préavis, disponibilité…)." : "Cette fiche n'existe pas encore : termine d'abord ton entretien."}</p>`;
}

$("onglets").addEventListener("click", e => {
  const b = e.target.closest("[data-fiche]");
  if (!b || (modifie() && !confirm("Abandonner tes modifications ?"))) return;
  courant = b.dataset.fiche; edition = false; rendre();
});
$("modifier").addEventListener("click", () => { edition = true; $("edition").value = contenus[courant] || ""; rendre(); $("edition").focus(); });
$("annuler").addEventListener("click", () => { edition = false; rendre(); });
$("enregistrer").addEventListener("click", async () => {
  try {
    await api("/api/profil", { nom: courant, texte: $("edition").value });
    contenus[courant] = $("edition").value; edition = false; rendre();
    toast("Enregistré. Claude en tiendra compte.");
  } catch (err) { toast(err.message); }
});
window.addEventListener("beforeunload", e => { if (modifie()) e.preventDefault(); });

api("/api/profil").then(d => { contenus = d; rendre(); }).catch(err => toast(err.message));
