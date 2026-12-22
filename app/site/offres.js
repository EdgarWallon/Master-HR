import { api, echapper, toast, surEtat, icone, etatVide, journal, placerQuestion } from "./commun.js";

let cartes = [];
let signature = "";
let etat = null;
let configVue = null;  // config_faite au dernier rendu du paquet
const $ = id => document.getElementById(id);

function couleur(nom) {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 40% 32%)`;  // teintes sourdes, texte blanc lisible (AA)
}

function liste(v) {
  if (!v) return "";
  const items = Array.isArray(v) ? v : [v];
  return `<ul>${items.map(x => `<li>${echapper(x)}</li>`).join("")}</ul>`;
}

function htmlCarte(c, rang) {
  const cls = rang === 0 ? "" : rang === 1 ? "dessous" : "dessous2";
  const puces = [c.lieu, c.contrat, c.stade, c.secteur].filter(Boolean)
    .map((p, i) => `<span>${i === 0 && p === c.lieu ? icone("lieu") : ""}${echapper(p)}</span>`).join("")
    + (c.salaire ? `<span class="salaire">${icone("euro")}${echapper(c.salaire)}</span>` : `<span class="inconnu">Salaire non affiché</span>`);
  return `<article class="carte-offre ${cls}" data-id="${echapper(c.id)}" ${rang === 0 ? 'tabindex="0" aria-label="Offre ' + echapper(c.entreprise) + '"' : 'aria-hidden="true"'}>
    <div class="tampon oui">POSTULER</div><div class="tampon non">PASSER</div>
    <div class="tete">
      <div class="avatar" style="background:${couleur(c.entreprise || "?")}">${echapper((c.entreprise || "?").trim()[0].toUpperCase())}</div>
      <div><div class="ent">${echapper(c.entreprise)}</div><h2>${echapper(c.poste)}</h2></div>
      <div class="score" title="Score d'adéquation"><b>${echapper(c.score ?? "–")}</b><small>/10</small></div>
    </div>
    <div class="puces">${puces}</div>
    ${c.approche ? `<div class="exception">${icone("alerte")}<span><strong>Pas un match à 100 %.</strong> ${echapper(c.ecart || "Je te la propose quand même, à toi de juger.")}</span></div>` : ""}
    ${c.exception_salaire ? `<div class="exception">${icone("ampoule")}Présentée pour le salaire : l'adéquation n'est que partielle.</div>` : ""}
    <div class="corps">
      <h3>Pourquoi ça colle</h3>${liste(c.pourquoi)}
      <h3>Ce qu'ils demandent</h3>${liste(c.demande)}
      ${c.risque ? `<h3>Le risque</h3><div class="risque">${icone("alerte")}<span>${echapper(c.risque)}</span></div>` : ""}
      ${c.url ? `<p class="lien-annonce"><a href="${echapper(c.url)}" target="_blank" rel="noopener noreferrer">Voir l'annonce ${icone("externe")}</a>${c.source ? `<small>via ${echapper(c.source)}</small>` : ""}</p>` : ""}
    </div>
  </article>`;
}

function rendrePaquet() {
  const deck = cartes.filter(c => c.statut === "proposee");
  const zone = $("zone-paquet");
  configVue = etat ? !!etat.config_faite : null;
  if (etat && !etat.config_faite) {
    zone.innerHTML = etatVide({ icone: "profil", titre: "Ton profil n'est pas encore prêt",
      texte: "Claude a besoin de ton CV et d'un court entretien pour savoir quelles offres te proposer.",
      action: `<a class="bouton primaire" href="index.html">Créer mon profil ${icone("flecheDroite")}</a>` });
    return;
  }
  $("lancer").classList.toggle("primaire", !deck.length);  // un seul bouton principal à l'écran
  if (!deck.length) {
    const cherche = etat?.claude?.tache?.type === "chercher_offres";
    zone.innerHTML = cherche ? "" : `<div style="margin-top:var(--e5)">${etatVide({ icone: "offres", titre: "Aucune offre à découvrir",
      texte: "Lance une recherche ci-dessus : Claude te présentera les meilleures offres sous forme de cartes, à garder ou à passer." })}</div>`;
    return;
  }
  const visibles = deck.slice(0, 3);
  zone.innerHTML = `<div class="paquet" id="paquet">${visibles.map((c, i) => htmlCarte(c, i)).reverse().join("")}</div>
    <div class="choix"><button type="button" class="passer" id="btn-passer">${icone("croix")} Passer</button>
    <button type="button" class="postuler" id="btn-postuler">${icone("coche")} Postuler</button></div>
    <p class="astuce">${deck.length} offre${deck.length > 1 ? "s" : ""} à découvrir · glisse la carte, ou utilise <kbd>←</kbd> et <kbd>→</kbd></p>`;
  activerGlisser();
}

function rendreListes() {
  const prep = cartes.filter(c => c.statut === "a_preparer");
  const pretes = cartes.filter(c => c.statut === "pret");
  $("bloc-prep").hidden = !prep.length;
  $("bloc-pretes").hidden = !pretes.length;
  $("nb-prep").textContent = prep.length;
  $("nb-pretes").textContent = pretes.length;
  const tapait = document.activeElement?.id === "reponse-claude";
  $("liste-prep").innerHTML = prep.map(c => {
    const t = c.preparation;
    const msg = t?.progression?.at(-1)?.msg || (t?.statut === "en_attente" ? "En attente : Claude va s’y mettre dès qu’il est libre" : "Démarrage…");
    const err = t?.statut === "erreur";
    return `<div class="prep${err ? " en-erreur" : ""}" data-prep="${echapper(c.id)}">${err ? icone("alerte") : '<div class="roue"></div>'}<div class="txt"><strong>${echapper(c.entreprise)} — ${echapper(c.poste)}</strong>
      <div${err ? ' class="erreur"' : ""}>${echapper(err ? "Problème : " + msg : msg)}</div></div>
      ${err ? `<button type="button" data-reessayer="${echapper(c.id)}">${icone("relancer")} Réessayer</button>` : ""}</div>`;
  }).join("");
  $("liste-pretes").innerHTML = pretes.map(c => {
    const res = c.preparation?.resultat || {};
    return `<div class="prep prete">${icone("plume")}<div class="txt"><strong>${echapper(c.entreprise)} — ${echapper(c.poste)}</strong>
      ${res.resume ? `<div>${echapper(res.resume)}</div>` : ""}
      ${res.a_faire?.length ? `<div class="a-faire">À faire par toi :</div>${liste(res.a_faire)}` : ""}</div>
      <div class="boutons">
        <button type="button" class="primaire" data-envoyee="${echapper(c.id)}">${icone("envoi")} C'est envoyé</button>
        <div class="secondaires">
          ${c.url ? `<a class="bouton discret" href="${echapper(c.url)}" target="_blank" rel="noopener noreferrer">Voir l'offre ${icone("externe")}</a>` : ""}
          <a class="bouton discret" href="suivi.html">Lettre & réponses</a>
          <button type="button" class="discret" data-reessayer="${echapper(c.id)}" title="Si tu as fermé l'onglet du formulaire">${icone("relancer")} Pré-remplir à nouveau</button>
        </div>
      </div></div>`;
  }).join("");
  placerQuestion();  // la liste vient d'être redessinée
  if (tapait) document.getElementById("reponse-claude")?.focus();
}

async function charger() {
  const d = await api("/api/cartes");
  const sig = JSON.stringify(d.map(c => [c.id, c.statut, c.preparation?.maj]));
  if (sig === signature && configVue === !!etat?.config_faite) return;
  const deckAvant = cartes.filter(c => c.statut === "proposee").map(c => c.id).join();
  cartes = d.sort((a, b) => (b.score || 0) - (a.score || 0));
  const premier = signature === "";
  signature = sig;
  if (premier || configVue !== !!etat?.config_faite
      || cartes.filter(c => c.statut === "proposee").map(c => c.id).join() !== deckAvant) rendrePaquet();
  rendreListes();
}

function rendreRecherche() {
  const t = etat?.claude?.tache;
  const zone = $("recherche-en-cours");
  const enAttente = (etat?.claude?.file || 0) > 0;
  const config = !etat || etat.config_faite;
  $("carte-recherche").hidden = !config;  // sans profil : un seul message, plus bas
  if (t?.type === "chercher_offres" || t?.type === "preparer_url") {
    zone.innerHTML = `<div class="attente" style="padding:var(--e5) 0 0"><div class="roue"></div><strong>${t.type === "preparer_url" ? "Claude lit ton annonce…" : "Claude cherche…"}</strong>
      ${journal(t, 5)}</div>`;
  } else if (!etat?.claude?.ecoute && !t) {
    zone.innerHTML = `<p class="bandeau" style="margin:var(--e4) 0 0">${icone("alerte")}<span>Claude n'est pas à l'écoute. Relance Master-HR (icône <strong>Master-HR</strong> du Bureau, ou la commande d'installation) et laisse le terminal ouvert.${enAttente ? " Ta demande est gardée en file d'attente." : ""}</span></p>` + bilanRecherche(etat?.dernieres?.chercher_offres);
  } else {
    zone.innerHTML = bilanRecherche(etat?.dernieres?.chercher_offres);
  }
  $("lancer").disabled = !config || t?.type === "chercher_offres";
}


function bilanRecherche(t) {
  if (t?.statut === "erreur") {
    return `<p class="bandeau bilan">${icone("alerte")}<span><strong>La dernière recherche n'a pas abouti.</strong> ${echapper(t.progression?.at(-1)?.msg || "")}</span></p>`;
  }
  if (t?.statut === "terminee" && t.resultat?.resume) {
    return `<p class="bandeau ok bilan">${icone("cocheRond")}<span><strong>Dernière recherche :</strong> ${echapper(t.resultat.resume)}</span></p>`;
  }
  return "";
}

// ---------- décisions ----------
let occupe = false;
async function decider(id, postuler, raison = "") {
  if (occupe) return;
  occupe = true;
  const el = document.querySelector(`.carte-offre[data-id="${CSS.escape(id)}"]`);
  if (el) {
    el.style.transition = "transform .3s ease, opacity .3s";
    el.style.transform = `translateX(${postuler ? 600 : -600}px) rotate(${postuler ? 25 : -25}deg)`;
    el.style.opacity = "0";
  }
  try {
    await api(postuler ? "/api/carte/postuler" : "/api/carte/passer", { id, raison });
    toast(postuler ? "C'est parti : Claude prépare ta candidature" : "Offre passée",
      { action: "Annuler", duree: 7000, faire: () => annuler(id) });
    const c = cartes.find(x => x.id === id);
    if (c) c.statut = postuler ? "a_preparer" : "ecartee";
    setTimeout(() => { occupe = false; rendrePaquet(); rendreListes(); }, 280);
  } catch (err) {
    occupe = false;
    toast(err.message);
    rendrePaquet();
  }
}

async function annuler(id) {
  try {
    await api("/api/carte/annuler", { id });
    toast("L'offre est revenue");
  } catch (err) { toast(err.message); }
  signature = ""; charger();
}

function demanderRaison(id) {
  const dlg = $("dlg-passer");
  dlg.querySelectorAll("input[type=checkbox]").forEach(x => { x.checked = false; });
  $("raison-libre").value = "";
  dlg.returnValue = "";
  dlg.onclose = () => {
    if (dlg.returnValue !== "ok") { rendrePaquet(); return; }
    const r = [...dlg.querySelectorAll("input:checked")].map(x => x.value);
    if ($("raison-libre").value.trim()) r.push($("raison-libre").value.trim());
    decider(id, false, r.join(", "));
  };
  dlg.showModal();
}

function carteDuDessus() {
  return document.querySelector("#paquet .carte-offre:last-child");
}

function activerGlisser() {
  const el = carteDuDessus();
  if (!el) return;
  let x0 = null, dx = 0;
  const oui = el.querySelector(".tampon.oui"), non = el.querySelector(".tampon.non");
  el.addEventListener("pointerdown", e => {
    if (e.target.closest("a, button")) return;
    x0 = e.clientX; dx = 0; el.setPointerCapture(e.pointerId); el.style.transition = "none";
  });
  el.addEventListener("pointermove", e => {
    if (x0 === null) return;
    dx = e.clientX - x0;
    el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    oui.style.opacity = Math.max(0, Math.min(1, dx / 110));
    non.style.opacity = Math.max(0, Math.min(1, -dx / 110));
  });
  const lacher = () => {
    if (x0 === null) return;
    x0 = null;
    if (dx > 110) decider(el.dataset.id, true);
    else if (dx < -110) demanderRaison(el.dataset.id);
    else { el.style.transition = ""; el.style.transform = ""; oui.style.opacity = 0; non.style.opacity = 0; }
  };
  el.addEventListener("pointerup", lacher);
  el.addEventListener("pointercancel", lacher);
}

document.addEventListener("click", async ev => {
  const b = ev.target.closest("button");
  if (!b) return;
  const e = { target: b };  // un clic sur l'icône SVG compte pour son bouton
  if (e.target.id === "btn-postuler") { const c = carteDuDessus(); if (c) decider(c.dataset.id, true); }
  if (e.target.id === "btn-passer") { const c = carteDuDessus(); if (c) demanderRaison(c.dataset.id); }
  const re = e.target.dataset?.reessayer;
  if (re) {
    try {
      await api("/api/carte/reessayer", { id: re });
      toast("Claude relance le pré-remplissage");
      signature = ""; charger();
    } catch (err) { toast(err.message); }
    return;
  }
  const env = e.target.dataset?.envoyee;
  if (env) {
    if (!confirm("Tu as bien cliqué sur Envoyer dans le formulaire ?")) return;
    await api("/api/statut", { id: env, statut: "envoyee" });
    toast("Bravo ! Relance prévue dans 10 jours.");
    signature = ""; charger();
  }
});
document.addEventListener("keydown", e => {
  if ($("dlg-passer").open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target !== document.body && !e.target.closest(".carte-offre")) return;
  const c = carteDuDessus();
  if (!c) return;
  if (e.key === "ArrowRight") decider(c.dataset.id, true);
  if (e.key === "ArrowLeft") demanderRaison(c.dataset.id);
});

// Entrée dans le champ libre = valider (sinon le navigateur déclenche « Annuler »)
$("raison-libre").addEventListener("keydown", e => {
  if (e.key === "Enter") { e.preventDefault(); $("dlg-passer").close("ok"); }
});

$("form-url").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await api("/api/offre/url", { url: $("url-offre").value.trim() });
    toast("Claude s'occupe de cette offre");
    $("url-offre").value = "";
  } catch (err) { toast(err.message, { duree: 5000 }); }
});

$("form-recherche").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await api("/api/tache", { type: "chercher_offres", params: { nombre: Number($("nombre").value), consigne: $("consigne").value } });
    toast("Demande envoyée à Claude");
    $("consigne").value = "";
  } catch (err) { toast(err.message); }
});

surEtat(e => { etat = e; rendreRecherche(); charger().catch(() => {}); });
