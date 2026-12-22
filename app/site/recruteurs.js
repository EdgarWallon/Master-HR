// Les trois recruteurs de l'entretien : personnages dessinés pour Master-HR, et leur voix.

function dessin({ cle, fond, peau, derriere = "", devant, veste, col, barbe = "", accessoires = "", sourcil = "#3a2a20" }) {
  return `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs><clipPath id="rond-${cle}"><circle cx="100" cy="100" r="100"/></clipPath></defs>
  <g clip-path="url(#rond-${cle})"><rect width="200" height="200" fill="${fond}"/>${derriere}
  <path d="M28 204c4-40 32-54 72-54s68 14 72 54z" fill="${veste}"/><path d="M80 152l20 30 20-30z" fill="${col}"/>
  <path d="M86 122h28v30q-14 14-28 0z" fill="${peau}"/><path d="M86 132q14 10 28 0v6q-14 12-28 0z" fill="#000" opacity=".09"/>
  <ellipse cx="59" cy="98" rx="8" ry="11" fill="${peau}"/><ellipse cx="141" cy="98" rx="8" ry="11" fill="${peau}"/>
  <path d="M60 86c0-30 18-46 40-46s40 16 40 46c0 34-18 54-40 54S60 120 60 86z" fill="${peau}"/>${barbe}
  <g stroke="${sourcil}" stroke-width="3.4" stroke-linecap="round" fill="none"><path d="M71 81q9-5 17-1"/><path d="M112 80q8-4 17 1"/></g>
  <g class="yeux" fill="#2b2520"><circle cx="80" cy="94" r="4"/><circle cx="120" cy="94" r="4"/></g>
  <path d="M100 96q-2 10-6 14 4 3 9 1" fill="none" stroke="#000" opacity=".22" stroke-width="2.4" stroke-linecap="round"/>
  <path class="bouche" d="M86 119q14 12 28 0" fill="#fff" stroke="#8c3d2b" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="72" cy="111" r="7" fill="#d2603a" opacity=".18"/><circle cx="128" cy="111" r="7" fill="#d2603a" opacity=".18"/>
  ${devant}${accessoires}</g></svg>`;
}

export const RECRUTEURS = {
  creatif: {
    nom: "Camille", role: "Profils créatifs, communication, commerce",
    accroche: "Moi, c'est Camille. J'aime les parcours qui ne rentrent pas dans les cases.",
    reactions: ["J'aime bien.", "Ça me parle.", "Super, ça te ressemble.", "Intéressant !", "Merci, je vois mieux qui tu es."],
    image: dessin({ cle: "creatif", fond: "#f7e7dc", peau: "#eebc98", veste: "#b44a25", col: "#fff",
      derriere: '<path d="M46 150c-10-78 8-122 54-122s64 44 54 122c-14 8-28 6-28 6V70H74v86s-14 2-28-6z" fill="#5a3524"/>',
      devant: '<path d="M58 92c-4-38 14-58 42-58s46 20 42 58c-6-20-14-30-22-36-14 14-36 22-60 22z" fill="#5a3524"/>',
      accessoires: '<circle cx="58" cy="116" r="7" fill="none" stroke="#e0a526" stroke-width="3.5"/><circle cx="142" cy="116" r="7" fill="none" stroke="#e0a526" stroke-width="3.5"/><path d="M76 146q24 20 48 0l6 12q-30 24-60 0z" fill="#2f7d77"/>' }),
  },
  finance: {
    nom: "Dominique", role: "Finance, chiffres, conseil",
    accroche: "Dominique. J'ai vu passer beaucoup de tableaux : donne-moi du concret.",
    reactions: ["Noté.", "Clair.", "Bien. Continuons.", "D'accord, c'est précis.", "Je retiens."],
    image: dessin({ cle: "finance", fond: "#e6e3f2", peau: "#f2cbae", veste: "#3d3a5c", col: "#fbf8f3", sourcil: "#8a837c",
      derriere: '<circle cx="100" cy="30" r="20" fill="#a9a29b"/>',
      devant: '<path d="M57 94c-6-40 14-60 43-60s49 20 43 60c-5-22-12-32-20-38-16 12-40 16-58 12-4 8-6 16-8 26z" fill="#bdb6ae"/>',
      accessoires: '<g fill="none" stroke="#2b2520" stroke-width="2.6"><rect x="66" y="84" width="28" height="21" rx="9"/><rect x="106" y="84" width="28" height="21" rx="9"/><path d="M94 92q6-4 12 0"/></g>' }),
  },
  tech: {
    nom: "Samir", role: "Tech, produit, opérations",
    accroche: "Salut, moi c'est Samir. On va regarder ce que tu sais faire tourner.",
    reactions: ["Ok, je vois.", "Ça se tient.", "Cool.", "Bien reçu.", "Logique."],
    image: dessin({ cle: "tech", fond: "#e3f1e7", peau: "#c98e66", veste: "#2f4a43", col: "#f4eee5", sourcil: "#1f1a17",
      barbe: '<path d="M62 102c2 28 18 42 38 42s36-14 38-42c-6 12-12 12-18 10-8-4-32-4-40 0-6 2-12 2-18-10z" fill="#1f1a17" opacity=".92"/>',
      devant: '<path d="M58 88c-6-36 12-56 42-56 32 0 48 18 42 56-4-14-8-22-14-28-18 8-42 8-56-2-7 8-11 17-14 30z" fill="#1f1a17"/>' }),
  },
};

// ---------- voix ----------
let audio = null;
export function seTaire() {
  audio?.pause();
  audio = null;
  window.speechSynthesis?.cancel();
}

// Voix Piper du site si elle est installée, sinon une voix de l'ordinateur (jamais une voix en ligne).
export async function parler(texte, cle, { debut, fin }) {
  seTaire();
  try {
    const r = await fetch(`/api/voix?recruteur=${cle}&texte=${encodeURIComponent(texte.slice(0, 600))}`);
    if (!r.ok) throw new Error("pas de voix");
    const son = new Audio(URL.createObjectURL(await r.blob()));
    audio = son;
    son.onplay = debut;
    son.onpause = son.onended = () => { fin(); URL.revokeObjectURL(son.src); };
    await son.play();
  } catch {
    const voix = window.speechSynthesis?.getVoices().find(v => v.lang.startsWith("fr") && v.localService);
    if (!voix) { fin(); return; }
    const u = new SpeechSynthesisUtterance(texte);
    u.voice = voix; u.lang = voix.lang;
    u.onstart = debut; u.onend = u.onerror = fin;
    window.speechSynthesis.speak(u);
  }
}
