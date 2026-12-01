"""Vérifie, avant de lancer Claude, que Google Chrome et l'extension Claude in Chrome sont installés.

Appelé par installer.ps1 / installer.sh et par l'icône du Bureau. S'il manque quelque chose,
ouvre la bonne page dans Chrome et attend que la personne l'ait fait (Entrée), ou qu'elle passe (p).
Ne bloque jamais le lancement : code de sortie toujours 0.

Limite : on voit si l'extension est installée, pas si elle est connectée au compte Claude.
Ça, seul Claude peut le vérifier une fois lancé (CLAUDE.md §0).
"""
from __future__ import annotations

import os
import platform
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path

ID_EXTENSION = "fcoeoabgfenejglbffodgkkbkcdhcgfn"  # Claude (Chrome Web Store)
PAGE_EXTENSION = f"https://chromewebstore.google.com/detail/{ID_EXTENSION}"
PAGE_CHROME = "https://www.google.com/chrome/"
SYSTEME = platform.system()

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def executable_chrome() -> str | None:
    if SYSTEME == "Windows":
        for var in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            base = os.environ.get(var)
            if base and (p := Path(base) / "Google/Chrome/Application/chrome.exe").is_file():
                return str(p)
        return None
    if SYSTEME == "Darwin":
        for base in (Path("/Applications"), Path.home() / "Applications"):
            if (base / "Google Chrome.app").exists():
                return "Google Chrome"
        return None
    return shutil.which("google-chrome") or shutil.which("google-chrome-stable")


def dossier_profils() -> Path:
    if SYSTEME == "Windows":
        return Path(os.environ.get("LOCALAPPDATA", "")) / "Google/Chrome/User Data"
    if SYSTEME == "Darwin":
        return Path.home() / "Library/Application Support/Google/Chrome"
    return Path.home() / ".config/google-chrome"


def extension_installee() -> bool:
    """Cherche l'extension dans tous les profils Chrome (Default, Profile 1, …)."""
    racine = dossier_profils()
    if not racine.is_dir():
        return False
    return any(any(d.iterdir()) for d in racine.glob(f"*/Extensions/{ID_EXTENSION}") if d.is_dir())


def ouvrir_dans_chrome(url: str, chrome: str | None) -> None:
    try:
        if chrome and SYSTEME == "Darwin":
            subprocess.Popen(["open", "-a", chrome, url])
        elif chrome:
            subprocess.Popen([chrome, url])
        else:
            webbrowser.open(url)
    except OSError:
        webbrowser.open(url)


def attendre(question: str) -> bool:
    """True = la personne dit que c'est fait ; False = elle passe (ou pas de terminal interactif)."""
    if not sys.stdin or not sys.stdin.isatty():
        return False
    try:
        return input(question).strip().lower() not in ("p", "passer")
    except EOFError:
        return False


def main() -> None:
    chrome = executable_chrome()
    while not chrome:
        print("\n⚠  Google Chrome n'est pas installé. Master-HR remplit les formulaires dans Chrome.")
        print(f"   J'ouvre la page de téléchargement : {PAGE_CHROME}")
        webbrowser.open(PAGE_CHROME)
        if not attendre("   Installe Chrome, puis appuie sur Entrée (ou tape p pour passer) : "):
            print("   On continue sans Chrome : la recherche marchera, pas le pré-remplissage.")
            return
        chrome = executable_chrome()

    if extension_installee():
        print("Extension Claude in Chrome : ok")
        return

    print("\n⚠  L'extension « Claude in Chrome » n'est pas installée dans ton Chrome.")
    print("   Sans elle, Claude ne peut ni lire tes matchs WTTJ ni remplir les formulaires.")
    print("   J'ouvre sa page dans Chrome. Clique sur « Ajouter à Chrome », puis sur l'icône Claude")
    print("   (en haut à droite de Chrome) et connecte-toi avec le même compte Claude qu'ici.")
    ouvrir_dans_chrome(PAGE_EXTENSION, chrome)
    while True:
        if not attendre("   Une fois fait, appuie sur Entrée (ou tape p pour passer) : "):
            print("   On continue sans l'extension. Tu pourras l'ajouter plus tard, puis taper /chrome dans Claude.")
            return
        if extension_installee():
            print("Extension Claude in Chrome : ok. Pense à te connecter dans l'extension si ce n'est pas fait.")
            return
        print("   Je ne la vois pas encore. Vérifie qu'elle apparaît dans chrome://extensions (même profil Chrome).")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # une vérification ratée ne doit jamais empêcher de lancer Master-HR
        print(f"(Vérification de Chrome impossible : {e})")
