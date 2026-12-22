// Utilitaires partagés : appels API, rendu Markdown minimal (sûr), toast.

export async function api(chemin, corps) {
  const opts = corps === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  };
  const r = await fetch(chemin, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.erreur || `Erreur ${r.status}`);
  return data;
}

export function depuis(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60}`;
}

export function journal(tache, n = 6) {
  const lignes = tache?.progression || [];
  const heure = t => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return `${tache ? `<p class="depuis">Lancé il y a ${depuis(tache.cree)} · tu peux changer de page, ça continue</p>` : ""}
    <ul class="journal">${lignes.slice(-n).map(l => `<li><time>${heure(l.t)}</time> ${echapper(l.msg)}</li>`).join("") || "<li>Claude démarre.</li>"}</ul>`;
}

export function echapper(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function enLigne(s) {
  // s est déjà échappé
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
}

// Markdown → HTML. Tout est échappé avant d'être transformé : aucun HTML du fichier n'est exécuté.
export function markdown(src) {
  if (!src) return "";
  let texte = src.replace(/\r\n/g, "\n");
  let html = "";
  const fm = texte.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    const lignes = fm[1].split("\n").filter(l => l.includes(":")).map(l => {
      const i = l.indexOf(":");
      return `<div><strong>${echapper(l.slice(0, i))}</strong> : ${echapper(l.slice(i + 1).trim())}</div>`;
    });
    html += `<div class="entete-lettre">${lignes.join("")}</div>`;
    texte = texte.slice(fm[0].length);
  }
  const blocs = texte.split("\n");
  let i = 0;
  while (i < blocs.length) {
    const l = blocs[i];
    if (/^```/.test(l)) {
      const code = [];
      i++;
      while (i < blocs.length && !/^```/.test(blocs[i])) code.push(blocs[i++]);
      i++;
      html += `<pre><code>${echapper(code.join("\n"))}</code></pre>`;
      continue;
    }
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) { const n = Math.min(h[1].length, 3); html += `<h${n}>${enLigne(echapper(h[2]))}</h${n}>`; i++; continue; }
    if (/^\s*\|/.test(l)) {
      const rangs = [];
      while (i < blocs.length && /^\s*\|/.test(blocs[i])) rangs.push(blocs[i++]);
      const cellules = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => enLigne(echapper(c.trim())));
      const corps = rangs.filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
      html += "<table>" + corps.map((r, k) => "<tr>" + cellules(r).map(c => k === 0 ? `<th>${c}</th>` : `<td>${c}</td>`).join("") + "</tr>").join("") + "</table>";
      continue;
    }
    if (/^\s*[-*]\s+/.test(l) || /^\s*\d+[.)]\s+/.test(l)) {
      const ordonnee = /^\s*\d/.test(l);
      const items = [];
      while (i < blocs.length && (/^\s*([-*]|\d+[.)])\s+/.test(blocs[i]) || (/^\s{2,}\S/.test(blocs[i]) && items.length))) {
        const m = blocs[i].match(/^\s*(?:[-*]|\d+[.)])\s+(.*)$/);
        if (m) items.push(m[1]); else items[items.length - 1] += " " + blocs[i].trim();
        i++;
      }
      const tag = ordonnee ? "ol" : "ul";
      html += `<${tag}>` + items.map(t => `<li>${enLigne(echapper(t.replace(/^\[ \]\s*/, "☐ ").replace(/^\[x\]\s*/i, "☑ ")))}</li>`).join("") + `</${tag}>`;
      continue;
    }
    if (/^>\s?/.test(l)) {
      const q = [];
      while (i < blocs.length && /^>\s?/.test(blocs[i])) q.push(blocs[i++].replace(/^>\s?/, ""));
      html += `<blockquote>${markdown(q.join("\n"))}</blockquote>`;
      continue;
    }
    if (!l.trim() || /^<!--.*-->$/.test(l.trim())) { i++; continue; }
    const p = [];
    while (i < blocs.length && blocs[i].trim() && !/^(#{1,6}\s|```|\s*[-*]\s|\s*\d+[.)]\s|>|\s*\|)/.test(blocs[i])) p.push(blocs[i++]);
    if (!p.length) { p.push(blocs[i++]); }
    html += `<p>${enLigne(echapper(p.join(" ")))}</p>`;
  }
  return html;
}

let minuteurToast;
export function toast(msg, { action, faire, duree = 2600 } = {}) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg;
  if (action) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = action;
    b.addEventListener("click", () => { t.classList.remove("visible"); faire(); });
    t.append(b);
  }
  t.classList.add("visible");
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => t.classList.remove("visible"), duree);
}

export const LIBELLES_STATUT = {
  proposee: "À découvrir", a_preparer: "En préparation", pret: "Prêt à envoyer", envoyee: "Envoyée",
  entretien: "Entretien", offre: "Offre", refus: "Refus", sans_reponse: "Sans réponse",
  shortlist: "Shortlist", ecartee: "Écartée",
};

// ---------- icônes SVG en ligne (trait, currentColor) ----------
const TRACES = {
  recherche: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  coche: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cocheRond: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16.5 9.5"/>',
  croix: '<path d="M6 6l12 12M18 6L6 18"/>',
  externe: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  relancer: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.5V8H16"/>',
  alerte: '<path d="M10.3 4.2 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 17h.01"/>',
  fichier: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  depot: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  euro: '<path d="M17.5 6.5a7 7 0 1 0 0 11"/><path d="M4 10h9M4 14h9"/>',
  ampoule: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>',
  etincelle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16v4M16.5 18h4"/>',
  bulle: '<path d="M20 15.5a1.5 1.5 0 0 1-1.5 1.5H9l-5 4V5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5z"/>',
  plume: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l2 2"/>',
  envoi: '<path d="M21 3 10 14"/><path d="M21 3l-6.5 18-4.5-7-7-4.5z"/>',
  lieu: '<path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  profil: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  offres: '<rect x="3.5" y="7" width="17" height="13" rx="1.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17"/>',
  suivi: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  dossier: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
  flecheDroite: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  flecheGauche: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  flecheHaut: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  flecheBas: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  liste: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 5.5l1 1 2-2M4.5 11.5l1 1 2-2M4.5 17.5l1 1 2-2"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  lune: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  ecran: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  lien: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
};
export function icone(nom, classe = "") {
  return `<svg class="ic ${classe}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${TRACES[nom] || ""}</svg>`;
}
export const LOGO = `<svg class="logo-marque" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--accent)"/><path d="M9 22.5V10.5l7 7.2 7-7.2v12" fill="none" stroke="var(--sur-accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Les éléments statiques marqués data-icone="nom" reçoivent leur icône au chargement.
export function poserIcones(racine = document) {
  racine.querySelectorAll("[data-icone]").forEach(el => {
    if (!el.querySelector(":scope > svg.ic")) el.insertAdjacentHTML("afterbegin", icone(el.dataset.icone));
  });
}

// Bloc « état vide » : une icône, un titre, une phrase, un seul bouton.
export function etatVide({ icone: ic = "dossier", titre, texte = "", action = "" }) {
  return `<div class="etat-vide"><div class="etat-vide-icone">${icone(ic)}</div>
    <h2>${titre}</h2>${texte ? `<p>${texte}</p>` : ""}${action}</div>`;
}

// ---------- « Repartir de zéro » : fenêtre de confirmation partagée ----------
export function demanderReinitialisation() {
  let dlg = document.getElementById("dlg-zero");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "dlg-zero";
    dlg.setAttribute("aria-labelledby", "dlg-zero-titre");
    dlg.innerHTML = `<form method="dialog" class="dlg-zero">
      <div class="dlg-zero-icone">${icone("alerte")}</div>
      <h2 id="dlg-zero-titre">Repartir de zéro ?</h2>
      <p class="sous-titre" style="margin:4px 0 var(--e4)">Claude relit ton CV et tes lettres, te repose un entretien complet, puis réécrit ton profil.</p>
      <div class="zero-listes">
        <div class="zero-perdu"><h3>${icone("croix")} Effacé</h3><ul>
          <li>Ton profil : <code>mes_donnees/profil.md</code>, critères, style d'écriture, infos</li>
          <li>Toutes tes réponses à l'entretien</li>
          <li>Les offres proposées que tu n'as pas encore choisies</li></ul></div>
        <div class="zero-garde"><h3>${icone("coche")} Gardé</h3><ul>
          <li>Ton suivi : candidatures envoyées, entretiens, refus…</li>
          <li>Tes dossiers de candidature (lettres, réponses)</li>
          <li>Ton CV, tes lettres et ton LinkedIn</li></ul></div>
      </div>
      <p class="zero-archive">Par sécurité, les anciens fichiers sont rangés dans <code>mes_donnees/setup/archives/</code> plutôt que supprimés du disque. Mais Master-HR ne s'en servira plus.</p>
      <label class="zero-confirme"><input type="checkbox" id="zero-ok"> J'ai compris : mon profil actuel et mes réponses seront effacés.</label>
      <div class="nav-etapes"><button value="annuler" class="discret">Annuler</button>
        <button value="ok" class="danger" id="zero-go" disabled>Effacer mon profil et recommencer</button></div>
    </form>`;
    document.body.append(dlg);
    dlg.querySelector("#zero-ok").addEventListener("change", e => { dlg.querySelector("#zero-go").disabled = !e.target.checked; });
    dlg.addEventListener("close", async () => {
      if (dlg.returnValue !== "ok") return;
      try {
        const r = await api("/api/profil/reinitialiser", {});
        toast(r.tache ? "C'est reparti : Claude relit ton dossier" : "Profil effacé : dépose ton CV pour recommencer");
        setTimeout(() => { location.href = "index.html"; }, 700);
      } catch (err) { toast(err.message); }
    });
  }
  dlg.returnValue = "";
  dlg.querySelector("#zero-ok").checked = false;
  dlg.querySelector("#zero-go").disabled = true;
  dlg.showModal();
}

// ---------- thème : automatique (système), clair ou sombre ----------
const THEMES = ["auto", "clair", "sombre"];
const LIB_THEME = { auto: "Thème automatique", clair: "Thème clair", sombre: "Thème sombre" };
const IC_THEME = { auto: "ecran", clair: "soleil", sombre: "lune" };
function themeCourant() {
  try { return localStorage.getItem("mhr-theme") || "auto"; } catch { return "auto"; }
}
function appliquerTheme(t) {
  if (t === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  try { if (t === "auto") localStorage.removeItem("mhr-theme"); else localStorage.setItem("mhr-theme", t); } catch {}
  const b = document.getElementById("bouton-theme");
  if (b) {
    b.innerHTML = icone(IC_THEME[t]);
    b.setAttribute("aria-label", `${LIB_THEME[t]} (cliquer pour changer)`);
    b.title = LIB_THEME[t];
  }
}

// ---------- prévenir quand une demande est finie ----------
let suivies = null;  // id → statut au dernier passage
function prevenir(e) {
  const taches = Object.values(e.dernieres || {});
  if (suivies) {
    for (const t of taches) {
      if (!["terminee", "erreur"].includes(t.statut) || !["en_attente", "en_cours"].includes(suivies[t.id])) continue;
      const titre = t.statut === "erreur" ? "Claude a besoin de toi" : "C'est prêt";
      const texte = t.resultat?.resume || t.progression?.at(-1)?.msg || t.titre;
      toast(`${titre} : ${t.titre}`, { duree: 6000 });
      if (document.hidden && window.Notification?.permission === "granted") new Notification(`Master-HR · ${titre}`, { body: texte, icon: "favicon.svg", tag: t.id });
    }
  }
  suivies = Object.fromEntries(taches.map(t => [t.id, t.statut]));
}

// ---------- question de Claude : dans l'onglet Offres, sous l'offre concernée ----------
let zoneQuestion = null;  // gardée en mémoire : ce qui est en train d'être écrit survit aux rafraîchissements
let renvoi = null;        // sur les autres pages : un lien vers la question

export function placerQuestion() {
  if (!zoneQuestion) return;
  const ligne = zoneQuestion.dataset.offre && document.querySelector(`[data-prep="${CSS.escape(zoneQuestion.dataset.offre)}"]`);
  const recherche = document.getElementById("carte-recherche");
  if (ligne) { if (ligne.nextElementSibling !== zoneQuestion) ligne.after(zoneQuestion); }
  else if (recherche) { if (recherche.nextElementSibling !== zoneQuestion) recherche.after(zoneQuestion); }
  if (!zoneQuestion.dataset.vue && zoneQuestion.isConnected) {
    zoneQuestion.dataset.vue = "1";
    zoneQuestion.scrollIntoView({ block: "center" });
  }
}

function majQuestion(e) {
  const q = e?.questions?.[0];
  if (renvoi && renvoi.dataset.id !== q?.id) { renvoi.remove(); renvoi = null; }
  if (zoneQuestion && zoneQuestion.dataset.id !== q?.id) { zoneQuestion.remove(); zoneQuestion = null; }
  if (!q) return;
  if (!document.getElementById("zone-paquet")) {  // pas l'onglet Offres
    if (renvoi) return;
    renvoi = document.createElement("p");
    renvoi.className = "bandeau";
    renvoi.dataset.id = q.id;
    renvoi.innerHTML = `${icone("bulle")}<span><strong>Claude a une question${q.titre ? ` sur ${echapper(q.titre)}` : ""}.</strong> <a href="offres.html">Répondre</a></span>`;
    document.querySelector("main")?.prepend(renvoi);
    return;
  }
  if (!zoneQuestion) zoneQuestion = formulaireQuestion(q);
  placerQuestion();
}

function formulaireQuestion(q) {
  const zone = document.createElement("form");
  zone.dataset.id = q.id;
  zone.dataset.offre = q.offre || "";
  zone.className = "carte question-claude";
  zone.innerHTML = `<p class="surtitre">${icone("bulle")} Claude a besoin d'une précision${q.titre ? ` pour ${echapper(q.titre)}` : ""}</p>
    <label for="reponse-claude">${echapper(q.question)}</label>
    ${q.aide ? `<p class="sous-titre">${echapper(q.aide)}</p>` : ""}
    <textarea id="reponse-claude" rows="3" placeholder="Même en vrac"></textarea>
    <div class="nav-etapes"><button type="button" class="discret" data-ignorer>Je ne sais pas</button>
    <button type="submit" class="primaire">Envoyer à Claude</button></div>`;
  const envoyer = async reponse => {
    try {
      await api("/api/question/repondre", { id: q.id, reponse });
      zone.remove();
      toast(reponse ? "Merci, c'est noté dans tes infos diverses" : "Claude fait sans");
    } catch (err) { toast(err.message); }
  };
  zone.addEventListener("submit", ev => {
    ev.preventDefault();
    const v = zone.querySelector("textarea").value.trim();
    if (v) envoyer(v);
  });
  zone.querySelector("[data-ignorer]").addEventListener("click", () => envoyer(""));
  return zone;
}

// ---------- barre du haut + état de Claude (partagés par toutes les pages) ----------
const PAGES = [
  ["index.html", "profil", "Mon profil", "profil"],
  ["offres.html", "offres", "Offres", "offres"],
  ["suivi.html", "suivi", "Suivi", "suivi"],
];
const abonnes = [];
export let etatCourant = null;

export function surEtat(fn) {
  abonnes.push(fn);
  if (etatCourant) fn(etatCourant);
}

function pastilleClaude(e) {
  const c = e?.claude || {};
  let cls, court, aide;
  if (!e) {
    cls = "absent"; court = "Site arrêté";
    aide = "Le site local ne répond plus. Relance Master-HR (icône du Bureau, ou la commande d'installation).";
  } else if (c.tache) {
    const der = c.tache.progression?.at(-1)?.msg;
    cls = "travaille"; court = "Claude travaille";
    aide = `<strong>${echapper(c.tache.titre)}</strong>${der ? `<br>${echapper(der)}` : ""}${c.file ? `<br><small>+${c.file} demande${c.file > 1 ? "s" : ""} en attente</small>` : ""}
      <br><button type="button" class="discret" data-annuler-tache="${echapper(c.tache.id)}">Arrêter cette demande</button>`;
    if (der) court += `<span class="claude-detail"> · ${echapper(der)}</span>`;
  } else if (c.ecoute) {
    cls = "ok"; court = "Claude est prêt";
    aide = "Claude est à l'écoute : ce que tu demandes ici lui arrive tout de suite.";
  } else {
    cls = "absent"; court = "Claude n'écoute pas";
    aide = "Regarde la fenêtre de texte de Master-HR : Claude attend peut-être ta réponse. Sinon, relance Master-HR (icône <strong>Master-HR</strong> du Bureau, ou la commande d'installation) et laisse le terminal ouvert pendant qu'il travaille.";
  }
  if (window.Notification?.permission === "default") aide += `<br><button type="button" class="discret" data-notifier>Me prévenir quand c'est prêt</button>`;
  return `<details class="claude-etat"><summary class="claude ${cls}"><i aria-hidden="true"></i><span class="claude-txt">${court}</span></summary>
    <div class="claude-aide">${aide}</div></details>`;
}

let dernierePastille = "";
function majPastille(e) {
  const html = pastilleClaude(e);
  if (html === dernierePastille) return;
  const zone = document.getElementById("etat-claude");
  const ouvert = zone.querySelector("details")?.open;
  zone.innerHTML = html;
  if (ouvert) zone.querySelector("details").open = true;
  dernierePastille = html;
}

export function monterBarre() {
  const barre = document.getElementById("barre");
  if (!barre) return;
  const actif = barre.dataset.actif;
  barre.innerHTML = `<div class="barre-int">
    <a class="logo" href="index.html" aria-label="Master-HR, accueil">${LOGO}<span>Master-HR</span></a>
    <nav aria-label="Navigation principale">${PAGES.map(([href, id, lib, ic]) =>
      `<a href="${href}" class="${id === actif ? "actif" : ""}"${id === actif ? ' aria-current="page"' : ""}>${icone(ic)}<span>${lib}</span></a>`).join("")}</nav>
    <div class="barre-droite"><div id="etat-claude"></div>
    <button type="button" class="bouton-icone" id="bouton-theme"></button></div></div>`;
  appliquerTheme(themeCourant());
  document.getElementById("bouton-theme").addEventListener("click", () =>
    appliquerTheme(THEMES[(THEMES.indexOf(themeCourant()) + 1) % THEMES.length]));
  document.addEventListener("click", ev => {
    const d = document.querySelector(".claude-etat[open]");
    if (d && !d.contains(ev.target)) d.open = false;
  });
  const tick = async () => {
    try {
      etatCourant = await api("/api/etat");
      majPastille(etatCourant);
      prevenir(etatCourant);
      majQuestion(etatCourant);
      abonnes.forEach(fn => fn(etatCourant));
    } catch {
      majPastille(null);
    }
  };
  barre.addEventListener("click", async ev => {
    if (ev.target.closest("[data-notifier]")) {
      const r = await Notification.requestPermission();
      toast(r === "granted" ? "D'accord, je te préviendrai" : "Notifications refusées par le navigateur");
      dernierePastille = "";
      return;
    }
    const b = ev.target.closest("[data-annuler-tache]");
    if (!b || !confirm("Arrêter la demande en cours ?")) return;
    try { await api("/api/tache/annuler", { id: b.dataset.annulerTache }); toast("Demande arrêtée"); }
    catch (err) { toast(err.message); }
  });
  tick();
  setInterval(tick, 2500);
}
monterBarre();
poserIcones();
