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
export function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg;
  t.classList.add("visible");
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => t.classList.remove("visible"), 2200);
}

export const LIBELLES_STATUT = {
  shortlist: "Shortlist", pret: "Prêt", envoyee: "Envoyée", entretien: "Entretien",
  offre: "Offre", refus: "Refus", sans_reponse: "Sans réponse", ecartee: "Écartée",
};
