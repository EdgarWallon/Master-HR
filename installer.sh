#!/usr/bin/env bash
# Master-HR — installation et lancement en une commande (macOS / Linux)
#
#   curl -fsSL https://raw.githubusercontent.com/EdgarWallon/Master-HR/main/installer.sh | bash
#
# Sur Mac, installe ce qui manque (Git, Python, Claude Code), télécharge le projet dans
# ~/Master-HR (ou le met à jour), pose une icône « Master-HR » sur le Bureau et lance Claude
# avec Chrome activé. Les bibliothèques vont dans ~/Master-HR/.venv et le détail technique dans
# ~/Master-HR/mes_donnees/etat/installation.log : supprimer le dossier enlève tout.
set -euo pipefail
DEPOT="https://github.com/EdgarWallon/Master-HR.git"
DOSSIER="$HOME/Master-HR"
JOURNAL="${TMPDIR:-/tmp}/master-hr-installation.log"  # rangé dans le dossier une fois créé
PAGE_PYTHON="https://www.python.org/ftp/python/3.13.9/python-3.13.9-macos11.pkg"
export PATH="$HOME/.local/bin:$PATH"

titre() { printf '\n\033[1m%s\033[0m\n' "$1"; }
fait()  { printf '  \033[32m✓\033[0m %s\n' "$1"; }
note()  { printf '  %s\n' "$1"; }
stop()  { printf '\n  %s\n  Détails : %s\n' "$1" "$JOURNAL"; exit 1; }
mac()   { [ "$(uname)" = "Darwin" ]; }

# Le premier Python 3.10 ou plus récent (celui livré avec macOS est trop ancien).
trouver_python() {
  local p
  for p in "$(command -v python3 || true)" "$(command -v python || true)" \
           /usr/local/bin/python3 /opt/homebrew/bin/python3 \
           /Library/Frameworks/Python.framework/Versions/3.1*/bin/python3; do
    if [ -n "$p" ] && [ -x "$p" ] && "$p" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' </dev/null >/dev/null 2>&1; then
      echo "$p"; return 0
    fi
  done
  return 1
}

preparer_git() {
  if mac; then
    if ! xcode-select -p >/dev/null 2>&1; then
      note "Une fenêtre va s'ouvrir : clique sur « Installer » et patiente (quelques minutes)."
      xcode-select --install </dev/null >>"$JOURNAL" 2>&1 || true
      until xcode-select -p >/dev/null 2>&1; do sleep 5; done
    fi
  else
    command -v git >/dev/null || stop "Installe Git, puis relance cette commande."
  fi
}

preparer_python() {
  PY=$(trouver_python) && return 0
  mac || stop "Installe Python 3.10 ou plus récent, puis relance cette commande."
  note "Installation de Python : une fenêtre va s'ouvrir, clique sur « Continuer » jusqu'à la fin."
  curl -fsSL "$PAGE_PYTHON" -o "${TMPDIR:-/tmp}/python-master-hr.pkg" || stop "Le téléchargement de Python a échoué."
  open "${TMPDIR:-/tmp}/python-master-hr.pkg"
  until PY=$(trouver_python); do sleep 5; done
  rm -f "${TMPDIR:-/tmp}/python-master-hr.pkg"
}

# Icône du Bureau : elle ouvre son propre Terminal, met à jour puis lance Master-HR.
creer_icone() {
  ICONE="$HOME/Desktop/Master-HR.command"
  mkdir -p "$HOME/Desktop"
  cat > "$ICONE" <<EOF
#!/usr/bin/env bash
export PATH="$DOSSIER/.venv/bin:$(dirname "$PY"):\$HOME/.local/bin:\$PATH"
cd "$DOSSIER" || exit 1
git pull -q --ff-only 2>/dev/null || true
clear
# Contexte d'un million de tokens avant que Claude ne résume la conversation.
export CLAUDE_CODE_AUTO_COMPACT_WINDOW=1000000
python3 app/outils/demarrer.py --ouvrir </dev/null && export MHR_SITE_OUVERT=1
echo
echo "  Tout se passe dans Chrome. Laisse cette fenêtre ouverte (tu peux la réduire)."
echo "  La première fois seulement : si elle te pose une question, réponds Yes avec Entrée."
echo
exec claude --chrome "C'est parti"
EOF
  chmod +x "$ICONE"
}

principal() {
  : > "$JOURNAL"
  titre "Master-HR s'installe. Quelques minutes, tu n'as presque rien à faire."

  titre "1/3  Les outils"
  preparer_git
  preparer_python
  if ! command -v claude >/dev/null; then
    note "Installation de Claude Code…"
    curl -fsSL https://claude.ai/install.sh | bash >>"$JOURNAL" 2>&1 || stop "Claude Code n'a pas pu s'installer."
  fi
  fait "Outils prêts"

  titre "2/3  Master-HR"
  if [ -d "$DOSSIER/.git" ]; then
    git -C "$DOSSIER" pull --ff-only </dev/null >>"$JOURNAL" 2>&1 || note "Mise à jour impossible : on garde ta version."
  else
    git clone "$DEPOT" "$DOSSIER" </dev/null >>"$JOURNAL" 2>&1 || stop "Le téléchargement a échoué : vérifie ta connexion."
  fi
  git -C "$DOSSIER" config core.hooksPath .githooks
  mkdir -p "$DOSSIER/mes_donnees/etat"
  mv "$JOURNAL" "$DOSSIER/mes_donnees/etat/installation.log" && JOURNAL="$DOSSIER/mes_donnees/etat/installation.log"
  fait "Projet téléchargé"
  # Les bibliothèques restent dans le dossier du projet.
  if [ -x "$DOSSIER/.venv/bin/python3" ] || "$PY" -m venv "$DOSSIER/.venv" </dev/null >>"$JOURNAL" 2>&1; then
    PY="$DOSSIER/.venv/bin/python3"
    export PATH="$DOSSIER/.venv/bin:$PATH" PIP_NO_CACHE_DIR=1
  else
    rm -rf "$DOSSIER/.venv"
  fi
  # Facultatif : si ça échoue, Master-HR marche quand même.
  "$PY" -m pip install --quiet --disable-pip-version-check -r "$DOSSIER/app/requirements.txt" </dev/null >>"$JOURNAL" 2>&1 \
    && fait "Lettres en Word / PDF" || note "Les lettres resteront en texte."
  if [ -f "$DOSSIER/mes_donnees/voix/fr_FR-upmc-medium.onnx" ]; then
    fait "Voix du recruteur"
  else
    note "Téléchargement de la voix du recruteur (environ 75 Mo)…"
    "$PY" "$DOSSIER/app/outils/voix.py" installer </dev/null >>"$JOURNAL" 2>&1 \
      && fait "Voix du recruteur" || note "Sans la voix pour l'instant : l'entretien marche quand même."
  fi

  titre "3/3  Chrome"
  "$PY" "$DOSSIER/app/outils/verifier_chrome.py" </dev/tty || true

  titre "C'est prêt."
  note "La première fois, connecte-toi à ton compte Claude et accepte ce que Claude demande."
  cd "$DOSSIER"
  if mac; then
    creer_icone
    printf '\n  \033[1mPour relancer Master-HR : double-clique sur l’icône « Master-HR » de ton Bureau.\033[0m\n\n'
    note "Je l'ouvre maintenant pour toi. Tu peux fermer cette fenêtre-ci."
    open "$ICONE"
  else
    note "Laisse ce terminal ouvert : le site s'ouvre sur http://localhost:8765."
    export CLAUDE_CODE_AUTO_COMPACT_WINDOW=1000000
    exec claude --chrome "C'est parti" </dev/tty
  fi
}

# Tout est dans une fonction : rien ne s'exécute si le téléchargement du script est coupé.
principal
