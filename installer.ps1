# Master-HR — installation et lancement en une commande (Windows / PowerShell)
#
#   irm https://raw.githubusercontent.com/EdgarWallon/Master-HR/main/installer.ps1 | iex
#
# Installe ce qui manque (Git, Python, Claude Code), télécharge le projet dans
# Documents\Master-HR (ou le met à jour), puis lance Claude avec Chrome activé.
# Relancer la même commande plus tard = mise à jour + lancement.

$ErrorActionPreference = "Stop"
$Depot   = "https://github.com/EdgarWallon/Master-HR.git"
$Dossier = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Master-HR"

function Etape($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Rafraichir-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
                [Environment]::GetEnvironmentVariable("Path", "User") + ";" +
                (Join-Path $HOME ".local\bin")
}
function Existe($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Python-OK {
    # « python » peut être le faux raccourci du Microsoft Store : on vérifie qu'il répond vraiment.
    try { & python -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" 2>$null; return $LASTEXITCODE -eq 0 }
    catch { return $false }
}
function Installer-Winget($id, $nom) {
    if (-not (Existe winget)) { throw "Installe $nom à la main ($id), puis relance cette commande." }
    Write-Host "Installation de $nom…"
    winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements | Out-Null
    Rafraichir-Path
}

Rafraichir-Path

Etape "Vérification des outils"
if (-not (Existe git)) { Installer-Winget "Git.Git" "Git" } else { Write-Host "Git : ok" }
if (-not (Python-OK))  { Installer-Winget "Python.Python.3.12" "Python" } else { Write-Host "Python : ok" }
if (-not (Existe claude)) {
    Write-Host "Installation de Claude Code…"
    Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
    Rafraichir-Path
} else { Write-Host "Claude Code : ok" }
foreach ($c in "git", "claude") { if (-not (Existe $c)) { throw "$c est installé mais pas encore visible : ferme ce terminal, rouvre-le et relance la commande." } }
if (-not (Python-OK)) { throw "Python est installé mais pas encore visible : ferme ce terminal, rouvre-le et relance la commande." }

Etape "Téléchargement de Master-HR"
if (Test-Path (Join-Path $Dossier ".git")) {
    git -C $Dossier pull --ff-only
} else {
    git clone $Depot $Dossier
}
git -C $Dossier config core.hooksPath .githooks
Write-Host "Projet dans : $Dossier"

# Les bibliothèques restent dans le dossier du projet.
$env:PIP_NO_CACHE_DIR = "1"
$Venv = Join-Path $Dossier ".venv\Scripts"
if (-not (Test-Path (Join-Path $Venv "python.exe"))) { & python -m venv (Join-Path $Dossier ".venv") }
if (Test-Path (Join-Path $Venv "python.exe")) { $env:Path = "$Venv;$env:Path" }

Etape "Optionnel : lettres en Word / PDF"
& python -m pip install --quiet --disable-pip-version-check -r (Join-Path $Dossier "app\requirements.txt") 2>$null
if ($LASTEXITCODE -eq 0) { Write-Host "ok" } else { Write-Host "ignoré (les lettres resteront en texte)" }

Etape "Optionnel : la voix du recruteur (~75 Mo, une seule fois)"
if (Test-Path (Join-Path $Dossier "mes_donnees\voix\fr_FR-upmc-medium.onnx")) { Write-Host "ok" }
else { & python (Join-Path $Dossier "app\outils\voix.py") installer }

Etape "Raccourci sur le Bureau"
try {
    $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath("Desktop")) "Master-HR.lnk"))
    $lnk.TargetPath = "powershell.exe"
    $lnk.Arguments = "-NoExit -ExecutionPolicy Bypass -Command `"Set-Location -LiteralPath '$Dossier'; `$env:Path = '$Venv;' + `$env:Path; git pull --ff-only; python app\outils\verifier_chrome.py; `$env:CLAUDE_CODE_AUTO_COMPACT_WINDOW='1000000'; python app\outils\demarrer.py --ouvrir; `$env:MHR_SITE_OUVERT='1'; claude --chrome 'C''est parti'`""
    $lnk.WorkingDirectory = $Dossier
    $lnk.Description = "Lancer Master-HR"
    $lnk.Save()
    Write-Host "Icône « Master-HR » créée sur le Bureau : double-clique dessus les fois suivantes."
} catch { Write-Host "Raccourci non créé (pas grave) : relance simplement cette commande." }

Etape "Chrome et l'extension Claude"
& python (Join-Path $Dossier "app\outils\verifier_chrome.py")

Etape "Lancement"
Write-Host "Claude démarre et ouvre le site http://localhost:8765 dans ton navigateur."
Write-Host "Laisse cette fenêtre ouverte : c'est elle qui travaille. (Première fois : connecte-toi à ton compte Claude.)"
Set-Location $Dossier
$env:CLAUDE_CODE_AUTO_COMPACT_WINDOW = "1000000"
claude --chrome "C'est parti"
