"""
Lancé automatiquement par Claude Code à l'ouverture du projet (hook SessionStart,
voir .claude/settings.json). Démarre le site local s'il ne tourne pas, ouvre le navigateur,
et rappelle à Claude de se mettre à l'écoute du site.

À la main :  python app/outils/demarrer.py
L'icône du Bureau lance `demarrer.py --ouvrir` avant Claude : le site s'affiche tout de suite
dans Chrome, sans attendre que Claude soit prêt.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402
import verifier_chrome  # noqa: E402

PORT = 8765
URL = f"http://localhost:{PORT}"


def etat_site() -> dict | None:
    try:
        with urllib.request.urlopen(f"{URL}/api/etat", timeout=1.5) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return None


def site_actif() -> bool:
    return etat_site() is not None


def code_modifie_depuis(debut: float) -> bool:
    """Vrai si un script Python a changé depuis le démarrage du serveur (ex. après un git pull)."""
    return any(p.stat().st_mtime > debut for p in (commun.APP / "outils").glob("*.py"))


def arreter_serveur() -> None:
    try:
        req = urllib.request.Request(f"{URL}/api/arreter", data=b"{}", method="POST",
                                     headers={"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=3).read()
    except Exception:
        pass
    for _ in range(25):
        if not site_actif():
            return
        time.sleep(0.2)


def lancer_serveur() -> None:
    commun.ETAT.mkdir(parents=True, exist_ok=True)
    journal = open(commun.ETAT / "serveur.log", "a", encoding="utf-8")
    cmd = [sys.executable, str(commun.APP / "outils" / "serveur.py"), "--no-browser", "--port", str(PORT)]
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


def reparer_raccourci() -> None:
    """Le raccourci « Master-HR » du bureau (installer.ps1) lançait outils/verifier_chrome.py,
    devenu app/outils/verifier_chrome.py : on corrige son chemin une fois."""
    if sys.platform != "win32":
        return
    script = (
        r"$s=New-Object -ComObject WScript.Shell;"
        r"foreach($d in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){"
        r"$f=Join-Path $d 'Master-HR.lnk'; if(Test-Path $f){$l=$s.CreateShortcut($f);"
        r"if($l.Arguments -like '*python outils\verifier_chrome.py*'){"
        r"$l.Arguments=$l.Arguments.Replace('python outils\verifier_chrome.py','python app\outils\verifier_chrome.py');$l.Save()}}}"
    )
    try:
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
                       capture_output=True, timeout=15, creationflags=0x08000000)
    except (OSError, subprocess.SubprocessError):
        pass


def afficher_le_site() -> None:
    verifier_chrome.ouvrir_dans_chrome(URL, verifier_chrome.executable_chrome())


def nouvelle_session() -> bool:
    """Le hook reçoit du JSON : on n'ouvre pas un onglet à chaque reprise ou résumé de session."""
    if sys.stdin is None or sys.stdin.isatty():
        return True
    try:
        return json.load(sys.stdin).get("source", "startup") == "startup"
    except (ValueError, OSError, AttributeError):
        return True


def main() -> None:
    depuis_icone = "--ouvrir" in sys.argv[1:]
    ouvrir = depuis_icone or (not os.environ.get("MHR_SITE_OUVERT") and nouvelle_session())
    activer_hook_git()
    etat = etat_site()
    relance, perime = False, False
    autre_dossier = etat is not None and etat.get("racine") != str(commun.ROOT)
    if etat and (autre_dossier or code_modifie_depuis(etat.get("demarre", 0))):
        # serveur d'une autre copie du projet, ou lancé avant une mise à jour : on relance le nôtre
        arreter_serveur()  # serveur lancé avant une mise à jour : on le relance avec le nouveau code
        if site_actif():
            perime = True  # très ancien serveur, sans /api/arreter
        else:
            etat, relance = None, True
    deplaces = commun.migrer_anciens_dossiers()
    reparer_raccourci()
    deja = etat is not None
    if not deja:
        lancer_serveur()
        for _ in range(30):
            time.sleep(0.2)
            if site_actif():
                break
    # à chaque lancement, même si le site tournait déjà ou vient d'être mis à jour
    if ouvrir and site_actif():
        afficher_le_site()
    if depuis_icone:
        print(f"Le site est ouvert : {URL}" if site_actif()
              else "Le site n'a pas démarré. Détails : mes_donnees/etat/serveur.log")
        return
    alerte = (
        "ATTENTION : le serveur du site a été lancé avant une mise à jour du code et n'a pas pu "
        "être arrêté automatiquement. Arrête le processus qui écoute sur le port 8765 (c'est "
        "`python app/outils/serveur.py` de ce projet), puis relance `python app/outils/demarrer.py`. "
    ) if perime else ""
    if deplaces:
        alerte += ("Info : le projet a été réorganisé. Les données personnelles (" + ", ".join(deplaces)
                   + ") ont été rangées automatiquement dans mes_donnees/. Le dire en une phrase à la personne. ")
    contexte = alerte + (
        f"Master-HR : le site local tourne sur {URL} "
        f"({'relancé avec le nouveau code' if relance else 'déjà lancé' if deja else 'lancé à l’instant'}). "
        "À ton tout premier message de cette session, AVANT de répondre : lance "
        "`python app/outils/attendre.py` EN ARRIÈRE-PLAN (run_in_background), pour recevoir les "
        "demandes faites depuis le site. Quand il se termine, traite la tâche qu'il affiche "
        "(CLAUDE.md §3), puis relance-le. Dis ensuite à la personne, en une phrase, que le "
        f"site {URL} est prêt et qu'elle peut tout faire depuis là."
    )
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": contexte}},
                     ensure_ascii=True))


if __name__ == "__main__":
    main()
