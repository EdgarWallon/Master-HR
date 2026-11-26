import { api, echapper, toast, surEtat } from "./commun.js";

let cartes = [];
let signature = "";
let etat = null;
const $ = id => document.getElementById(id);

function couleur(nom) {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 45%)`;
}

function liste(v) {
  if (!v) return "";
  const items = Array.isArray(v) ? v : [v];
  return `<ul>${items.map(x => `<li>${echapper(x)}</li>`).join("")}</ul>`;
}

function htmlCarte(c, rang) {
  const cls = rang === 0 ? "" : rang === 1 ? "dessous" : "dessous2";
  const puces = [c.lieu, c.contrat, c.stade, c.secteur].filter(Boolean).map(p => `<span>${echapper(p)}</span>`).join("")
    + (c.salaire ? `<span class="salaire">💶 ${echapper(c.salaire)}</span>` : `<span>Salaire non affiché</span>`);
  return `<article class="carte-offre ${cls}" data-id="${echapper(c.id)}" ${rang === 0 ? 'tabindex="0" aria-label="Offre ' + echapper(c.entreprise) + '"' : 'aria-hidden="true"'}>
    <div class="tampon oui">POSTULER</div><div class="tampon non">PASSER</div>
    <div class="tete">
      <div class="avatar" style="background:${couleur(c.entreprise || "?")}">${echapper((c.entreprise || "?").trim()[0].toUpperCase())}</div>
      <div><div class="ent">${echapper(c.entreprise)}</div><h2>${echapper(c.poste)}</h2></div>
      <div class="score"><b>${echapper(c.score ?? "–")}</b><small>/10</small></div>
    </div>
    <div class="puces">${puces}</div>
    ${c.exception_salaire ? `<div class="exception">💡 Présentée pour le salaire : l'adéquation n'est que partielle.</div>` : ""}
    <div class="corps">
      <h3>Pourquoi ça colle</h3>${liste(c.pourquoi)}
      <h3>Ce qu'ils demandent</h3>${liste(c.demande)}
      ${c.risque ? `<h3>Le risque</h3><div class="risque">${echapper(c.risque)}</div>` : ""}
      ${c.url ? `<p style="margin-top:14px"><a href="${echapper(c.url)}" target="_blank" rel="noopener noreferrer">Voir l'annonce ↗</a>${c.source ? ` <small style="color:var(--doux)">· via ${echapper(c.source)}</small>` : ""}</p>` : ""}
    </div>
  </article>`;
}

function rendrePaquet() {
  const deck = cartes.filter(c => c.statut === "proposee");
  const zone = $("zone-paquet");
  if (!deck.length) {
    const cherche = etat?.claude?.tache?.type === "chercher_offres";
    zone.innerHTML = cherche ? "" : `<div class="carte vide">Aucune offre à découvrir pour l'instant.<br>Lance une recherche ci-dessus.</div>`;
    return;
  }
  const visibles = deck.slice(0, 3);
  zone.innerHTML = `<div class="paquet" id="paquet">${visibles.map((c, i) => htmlCarte(c, i)).reverse().join("")}</div>
    <div class="choix"><button type="button" class="passer" id="btn-passer">✕ Passer</button>
    <button type="button" class="postuler" id="btn-postuler">✓ Postuler</button></div>
    <p class="astuce">${deck.length} offre${deck.length > 1 ? "s" : ""} à découvrir · glisse la carte, ou utilise ← et →</p>`;
  activerGlisser();
}

function rendreListes() {
  const prep = cartes.filter(c => c.statut === "a_preparer");
  const pretes = cartes.filter(c => c.statut === "pret");
  $("bloc-prep").hidden = !prep.length;
  $("bloc-pretes").hidden = !pretes.length;
  $("liste-prep").innerHTML = prep.map(c => {
    const t = c.preparation;
    const msg = t?.progression?.at(-1)?.msg || (t?.statut === "en_attente" ? "En attente : Claude va s’y mettre dès qu’il est libre" : "Démarrage…");
    const err = t?.statut === "erreur";
    return `<div class="prep">${err ? "⚠️" : '<div class="roue"></div>'}<div class="txt"><strong>${echapper(c.entreprise)} — ${echapper(c.poste)}</strong>
      <div${err ? ' style="color:var(--alerte)"' : ""}>${echapper(err ? "Problème : " + msg : msg)}</div></div>
      ${err ? `<button type="button" class="primaire" data-reessayer="${echapper(c.id)}">↻ Réessayer</button>` : ""}</div>`;
  }).join("");
  $("liste-pretes").innerHTML = pretes.map(c => {
    const res = c.preparation?.resultat || {};
    return `<div class="prep"><div style="font-size:22px">📝</div><div class="txt"><strong>${echapper(c.entreprise)} — ${echapper(c.poste)}</strong>
      ${res.resume ? `<div>${echapper(res.resume)}</div>` : ""}
      ${res.a_faire?.length ? `<div style="color:var(--texte);margin-top:6px">À faire par toi :</div>${liste(res.a_faire)}` : ""}</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${c.url ? `<a href="${echapper(c.url)}" target="_blank" rel="noopener noreferrer"><button type="button" style="width:100%">Voir l'offre ↗</button></a>` : ""}
        <a href="suivi.html"><button type="button" style="width:100%">Lettre & réponses</button></a>
        <button type="button" data-reessayer="${echapper(c.id)}" title="Si tu as fermé l'onglet du formulaire">↻ Pré-remplir à nouveau</button>
        <button type="button" class="primaire" data-envoyee="${echapper(c.id)}">C'est envoyé ✓</button>
      </div></div>`;
  }).join("");
}

async function charger() {
  const d = await api("/api/cartes");
  const sig = JSON.stringify(d.map(c => [c.id, c.statut, c.preparation?.maj]));
  if (sig === signature) return;
  const deckAvant = cartes.filter(c => c.statut === "proposee").map(c => c.id).join();
  cartes = d.sort((a, b) => (b.score || 0) - (a.score || 0));
  signature = sig;
  if (cartes.filter(c => c.statut === "proposee").map(c => c.id).join() !== deckAvant) rendrePaquet();
  rendreListes();
}

function rendreRecherche() {
  const t = etat?.claude?.tache;
  const zone = $("recherche-en-cours");
  const enAttente = (etat?.claude?.file || 0) > 0;
  if (t?.type === "chercher_offres") {
    zone.innerHTML = `<div class="attente" style="padding:24px 0 4px"><div class="roue"></div><strong>Claude cherche…</strong>
      <ul class="journal">${(t.progression || []).slice(-5).map(l => `<li>${echapper(l.msg)}</li>`).join("") || "<li>Il démarre.</li>"}</ul></div>`;
  } else if (!etat?.claude?.ecoute && !t) {
    zone.innerHTML = `<p class="bandeau" style="margin:14px 0 0">Claude n'est pas à l'écoute. Dans Claude Desktop, ouvre ce projet et écris <strong>« C'est parti »</strong>, puis laisse la fenêtre ouverte. Pense aussi à activer Chrome avec <code>/chrome</code>.${enAttente ? " Ta demande est gardée en file d'attente." : ""}</p>`;
  } else {
    zone.innerHTML = "";
  }
  if (etat && !etat.config_faite) {
    zone.innerHTML = `<p class="bandeau" style="margin:14px 0 0">Ton profil n'est pas encore prêt : commence par la page <a href="index.html">Démarrage</a>.</p>`;
    $("lancer").disabled = true;
  } else {
    $("lancer").disabled = t?.type === "chercher_offres";
  }
}

// ---------- décisions ----------
async function decider(id, postuler, raison = "") {
  const el = document.querySelector(`.carte-offre[data-id="${CSS.escape(id)}"]`);
  if (el) {
    el.style.transition = "transform .3s ease, opacity .3s";
    el.style.transform = `translateX(${postuler ? 600 : -600}px) rotate(${postuler ? 25 : -25}deg)`;
    el.style.opacity = "0";
  }
  try {
    if (postuler) {
      await api("/api/carte/postuler", { id });
      toast("C'est parti : Claude prépare ta candidature");
    } else {
      await api("/api/carte/passer", { id, raison });
    }
    const c = cartes.find(x => x.id === id);
    if (c) c.statut = postuler ? "a_preparer" : "ecartee";
    setTimeout(() => { rendrePaquet(); rendreListes(); }, 280);
  } catch (err) {
    toast(err.message);
    rendrePaquet();
  }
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

document.addEventListener("click", async e => {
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
  if ($("dlg-passer").open || e.target.matches("input, textarea, select")) return;
  const c = carteDuDessus();
  if (!c) return;
  if (e.key === "ArrowRight") decider(c.dataset.id, true);
  if (e.key === "ArrowLeft") demanderRaison(c.dataset.id);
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
