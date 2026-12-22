#!/usr/bin/env bash
# Master-HR — installation et lancement en une commande (macOS / Linux)
#
#   curl -fsSL https://raw.githubusercontent.com/EdgarWallon/Master-HR/main/installer.sh | bash
#
# Installe ce qui manque (Claude Code ; Git et Python doivent exister), télécharge le projet
# dans ~/Master-HR (ou le met à jour), puis lance Claude avec Chrome activé.
set -euo pipefail
DEPOT="https://github.com/EdgarWallon/Master-HR.git"
DOSSIER="$HOME/Master-HR"
export PATH="$HOME/.local/bin:$PATH"
etape() { printf '\n\033[36m==> %s\033[0m\n' "$1"; }

etape "Vérification des outils"
command -v git >/dev/null || { echo "Git manque. macOS : lance « xcode-select --install », puis relance cette commande."; exit 1; }
PY=$(command -v python3 || command -v python || true)
"$PY" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null \
  || { echo "Python 3.10+ manque : installe-le depuis https://www.python.org/downloads/ puis relance."; exit 1; }
command -v claude >/dev/null || { echo "Installation de Claude Code…"; curl -fsSL https://claude.ai/install.sh | bash; }

etape "Téléchargement de Master-HR"
if [ -d "$DOSSIER/.git" ]; then git -C "$DOSSIER" pull --ff-only; else git clone "$DEPOT" "$DOSSIER"; fi
git -C "$DOSSIER" config core.hooksPath .githooks

etape "Optionnel : lettres en Word / PDF"
"$PY" -m pip install --quiet --disable-pip-version-check -r "$DOSSIER/app/requirements.txt" 2>/dev/null \
  && echo ok || echo "ignoré (les lettres resteront en texte)"

etape "Optionnel : la voix du recruteur (~75 Mo, une seule fois)"
if [ -f "$DOSSIER/mes_donnees/voix/fr_FR-upmc-medium.onnx" ]; then echo ok; else "$PY" "$DOSSIER/app/outils/voix.py" installer || true; fi

etape "Chrome et l'extension Claude"
"$PY" "$DOSSIER/app/outils/verifier_chrome.py" </dev/tty || true

etape "Lancement"
echo "Claude démarre et ouvre le site http://localhost:8765. Laisse ce terminal ouvert."
cd "$DOSSIER"
exec claude --chrome "C'est parti" </dev/tty
