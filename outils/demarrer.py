"""
Lancé automatiquement par Claude Code à l'ouverture du projet (hook SessionStart,
voir .claude/settings.json). Démarre le site local s'il ne tourne pas, ouvre le navigateur,
et rappelle à Claude de se mettre à l'écoute du site.

À la main :  python outils/demarrer.py
"""
from __future__ import annotations

import json
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

PORT = 8765
URL = f"http://localhost:{PORT}"


def site_actif() -> bool:
    try:
        with urllib.request.urlopen(f"{URL}/api/etat", timeout=1.5) as r:
            return r.status == 200
    except Exception:
        return False


def lancer_serveur() -> None:
    commun.ETAT.mkdir(parents=True, exist_ok=True)
    journal = open(commun.ETAT / "serveur.log", "a", encoding="utf-8")
    cmd = [sys.executable, str(commun.ROOT / "outils" / "serveur.py"), "--no-browser", "--port", str(PORT)]
    options = {"cwd": commun.ROOT, "stdout": journal, "stderr": journal, "stdin": subprocess.DEVNULL}
    if sys.platform == "win32":
        options["creationflags"] = 0x00000008 | 0x00000200 | 0x08000000  # DETACHED | NEW_GROUP | NO_WINDOW
    else:
        options["start_new_session"] = True
    subprocess.Popen(cmd, **options)


def activer_hook_git() -> None:
    """Active le hook qui bloque tout commit de données personnelles (une fois)."""
    try:
        if not (commun.ROOT / ".git").exists():
            return
        actuel = subprocess.run(["git", "config", "core.hooksPath"], cwd=commun.ROOT,
                                capture_output=True, text=True).stdout.strip()
        if not actuel:
            subprocess.run(["git", "config", "core.hooksPath", ".githooks"], cwd=commun.ROOT,
                           capture_output=True)
    except OSError:
        pass


def main() -> None:
    activer_hook_git()
    deja = site_actif()
    if not deja:
        lancer_serveur()
        for _ in range(30):
            time.sleep(0.2)
            if site_actif():
                break
        if site_actif():
            webbrowser.open(URL)
    contexte = (
        f"Master-HR : le site local tourne sur {URL} "
        f"({'déjà ouvert' if deja else 'ouvert dans le navigateur de la personne'}). "
        "À ton tout premier message de cette session, AVANT de répondre : lance "
        "`python outils/attendre.py` EN ARRIÈRE-PLAN (run_in_background), pour recevoir les "
        "demandes faites depuis le site. Quand il se termine, traite la tâche qu'il affiche "
        "(CLAUDE.md §3), puis relance-le. Dis ensuite à la personne, en une phrase, que le "
        f"site {URL} est prêt et qu'elle peut tout faire depuis là."
    )
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": contexte}},
                     ensure_ascii=True))


if __name__ == "__main__":
    main()
