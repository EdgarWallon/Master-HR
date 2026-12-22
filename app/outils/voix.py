"""
La voix des recruteurs de l'entretien : moteur Piper, gratuit, qui tourne sur l'ordinateur
(aucun texte ni son n'est envoyé ailleurs). Facultatif : sans lui, le site utilise les voix
installées sur l'ordinateur, ou reste silencieux.

    python app/outils/voix.py installer     # installe Piper et télécharge la voix (~75 Mo)

Voix fr_FR-upmc-medium (Jessica et Pierre), corpus UPMC, licence CC BY-SA 4.0 :
https://huggingface.co/rhasspy/piper-voices/tree/main/fr/fr_FR/upmc/medium
Moteur : piper-tts (GPL-3.0), installé à part avec pip.
"""
from __future__ import annotations

import io
import os
import subprocess
import sys
import threading
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commun  # noqa: E402

NOM = "fr_FR-upmc-medium"
DOSSIER = commun.DONNEES / "voix"
MODELE = DOSSIER / f"{NOM}.onnx"
# recruteur → (locuteur, lenteur) : 0 = Jessica, 1 = Pierre
RECRUTEURS = {"creatif": (0, 1.0), "finance": (0, 1.08), "tech": (1, 1.0)}

_verrou = threading.Lock()
_voix = None


def disponible() -> bool:
    if not (MODELE.is_file() and Path(f"{MODELE}.json").is_file()):
        return False
    try:
        import piper  # noqa: F401
    except ImportError:
        return False
    return True


def dire(texte: str, recruteur: str) -> bytes:
    """Le texte lu à voix haute, au format WAV."""
    global _voix
    from piper import PiperVoice, SynthesisConfig
    locuteur, lenteur = RECRUTEURS.get(recruteur, RECRUTEURS["creatif"])
    sortie = io.BytesIO()
    with _verrou:  # une synthèse à la fois
        _voix = _voix or PiperVoice.load(MODELE)
        with wave.open(sortie, "wb") as w:
            _voix.synthesize_wav(texte, w, SynthesisConfig(speaker_id=locuteur, length_scale=lenteur))
    return sortie.getvalue()


def installer() -> int:
    DOSSIER.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    for commande in ([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "piper-tts", "certifi"],
                     None,
                     [sys.executable, "-m", "piper.download_voices", NOM, "--download-dir", str(DOSSIER)]):
        if commande is None:
            # Le Python de python.org sur Mac n'a pas de certificats : on prête ceux de certifi.
            r = subprocess.run([sys.executable, "-c", "import certifi; print(certifi.where())"],
                               capture_output=True, text=True)
            if not r.returncode:
                env.setdefault("SSL_CERT_FILE", r.stdout.strip())
            continue
        r = subprocess.run(commande, env=env, capture_output=True, text=True, errors="replace")
        if r.returncode:
            derniere = (r.stderr.strip().splitlines() or ["erreur inconnue"])[-1]
            print(f"La voix n'a pas pu être installée : l'entretien marche quand même, sans elle. ({derniere})")
            return 1
    print("Voix installée. Relance Master-HR pour l'activer.")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] != ["installer"]:
        sys.exit(__doc__)
    sys.exit(installer())
