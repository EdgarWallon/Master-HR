"""
Empêche de commiter une donnée personnelle. Lancé par le hook .githooks/pre-commit,
ou à la main :

    python app/outils/verifier_confidentialite.py        # fichiers indexés (git add)
    python app/outils/verifier_confidentialite.py --tout # tous les fichiers suivis par git

Trois contrôles :
  1. chemins interdits (mes_donnees/, et les anciens emplacements mon_dossier/, profil.md, suivi/…, *.pdf, *.docx…) ;
  2. vos propres coordonnées, lues dans mes_donnees/infos.md (nom complet, email, téléphone) ;
  3. tout numéro de téléphone ou email qui ressemble à un vrai (hors exemples fictifs).
Code de sortie 1 si quelque chose est bloqué.
"""
from __future__ import annotations

import fnmatch
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

AUTORISES = {"mes_donnees/LISEZMOI.md"}
INTERDITS = [
    "mes_donnees/*",
    # anciens emplacements (avant décembre 2026), au cas où des données y traîneraient encore
    "mon_dossier/*", "profil.md", "criteres.md", "style_LM.md", "infos.md", "sources.local.json",
    "setup/*", "suivi/*", "candidatures/*", "offres/*", "etat/*", ".claude/settings.local.json",
    "*.pdf", "*.docx", "*.doc", "*.odt",
]
EMAILS_OK = re.compile(r"@(example\.(com|org|fr)|exemple\.(com|fr)|anthropic\.com|users\.noreply\.github\.com)$", re.I)
RE_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
RE_TEL = re.compile(r"(?<![\d])(?:\+33\s?|0)[1-9](?:[ .-]?\d{2}){4}(?![\d])")
TEL_FICTIF = re.compile(r"^(?:\+33\s?|0)[1-9](?:[ .-]?00){4}$")


def git(*args) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True,
                          encoding="utf-8", errors="replace").stdout


def contenu_indexe(chemin: str, indexe: bool) -> str:
    if indexe:
        return git("show", f":{chemin}")
    try:
        return (ROOT / chemin).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def mes_coordonnees() -> list[str]:
    p = ROOT / "mes_donnees" / "infos.md"
    if not p.is_file():
        p = ROOT / "infos.md"
    if not p.is_file():
        return []
    valeurs, prenom, nom = [], "", ""
    for ligne in p.read_text(encoding="utf-8").splitlines():
        cell = [c.strip() for c in ligne.strip().strip("|").split("|")]
        if len(cell) < 2:
            continue
        cle, val = cell[0].lower(), cell[1].strip("[]` ")
        if not val or val.lower().startswith(("laisser", "aucun")):
            continue
        if cle.startswith("prénom") or cle.startswith("prenom"):
            prenom = val
        elif cle.startswith("nom"):
            nom = val
        elif cle.startswith(("email", "téléphone", "telephone", "linkedin")):
            valeurs.append(val)
    if prenom and nom:
        valeurs += [f"{prenom} {nom}", f"{nom} {prenom}"]
    return [v for v in valeurs if len(v) >= 6]


def main() -> int:
    tout = "--tout" in sys.argv
    sortie = git("ls-files") if tout else git("diff", "--cached", "--name-only", "--diff-filter=ACMR")
    fichiers = [f for f in sortie.splitlines() if f]
    coord = mes_coordonnees()
    problemes: list[str] = []

    for f in fichiers:
        if f not in AUTORISES and any(fnmatch.fnmatch(f, motif) for motif in INTERDITS):
            problemes.append(f"{f} : fichier personnel (ne doit jamais être commité)")
            continue
        texte = contenu_indexe(f, indexe=not tout)
        if "\0" in texte[:2000]:
            continue  # binaire
        bas = texte.lower()
        for v in coord:
            if v.lower() in bas:
                problemes.append(f"{f} : contient une de tes coordonnées (« {v[:3]}… », lue dans infos.md)")
                break
        for m in RE_EMAIL.finditer(texte):
            if not EMAILS_OK.search(m.group()):
                problemes.append(f"{f} : email qui ressemble à un vrai ({m.group()})")
                break
        for m in RE_TEL.finditer(texte):
            if not TEL_FICTIF.match(m.group()):
                problemes.append(f"{f} : numéro de téléphone qui ressemble à un vrai ({m.group()})")
                break

    if problemes:
        print("⛔ Commit bloqué — données personnelles détectées :")
        for p in problemes:
            print("  -", p)
        print("\nRetire-les de l'index :  git rm --cached <fichier>   (le fichier reste sur ton disque)")
        print("Si c'est un faux positif (exemple fictif), utilise @example.com ou 06 00 00 00 00.")
        return 1
    print(f"✓ Confidentialité : {len(fichiers)} fichier(s) vérifié(s), rien de personnel.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
