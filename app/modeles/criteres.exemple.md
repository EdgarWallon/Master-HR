# Critères de sélection des offres — {{PRENOM}}

> L'agent lit ce fichier **avant de filtrer**. Il est mis à jour à chaque retour de {{PRENOM}}
> (voir le journal en bas). *Les valeurs entre crochets sont des exemples fictifs.*

## 1. Critères durs (élimination directe)
| Critère | Règle |
|---|---|
| Lieu | [Paris / Île-de-France, hybride OK, ou full remote France] |
| Contrat | [CDI. CDD seulement si score ≥ 8. Stage, alternance, freelance : exclus] |
| Salaire plancher | [45 k€ brut annuel **fixe**, hors variable]. Max affiché < plancher → exclu. Non affiché → gardé, signalé. |
| Langues | [Pas de poste exigeant l'allemand] |
| Secteurs exclus | [Tabac, armement, …] |
| Expérience maximale exigée | [Ne pas postuler si l'offre exige **4 ans ou plus**] (aussi dans le bloc `experience-max` ci-dessous, lu par le scanner) |
| Niveau visé | [Confirmé] (reconversion : [accepte un poste plus junior / un salaire plus bas]) |
| Entreprises exclues | Bloc `entreprises-exclues` ci-dessous (employeur actuel, boîtes déjà contactées…), lu par le scanner. |
| Points bloquants | [Manager dès l'arrivée, 100 % sur site, …] |
| Doublon | Offre déjà dans `mes_donnees/suivi/suivi.csv` → ignorée. |

## 2. Signaux d'alerte (à peser, pas éliminatoires)
- [5+ ans exigés dans la fonction exacte]
- [Poste purement exécutant]
- [Langue non maîtrisée « appréciée »]

## 3. Secteurs et stade
- Secteurs aimés : [fintech, santé, climat…]
- Stade : [seed → série B ; pas de grand groupe]
- Taille : [10 à 300 personnes]

## 4. Familles de postes visées
1. **[Ex. Business Operations / Ops Manager]**
2. **[Ex. Strategy & Operations / Chief of Staff]**
3. **[Ex. FP&A en startup]**

### Mots-clés pour le scanner (`app/outils/scanner_ats.py`)
<!-- Une ligne = un mot-clé ; le scanner garde les offres dont le titre en contient au moins un. -->
```mots-cles
operations
bizops
strategy
chief of staff
```
```mots-exclus
intern
internship
end-of-study
stage
alternance
senior staff
```
```experience-max
# offres exigeant ce nombre d'années ou plus : écartées par le scanner
4
```
```lieux
paris
remote
france
```
```entreprises-exclues
# une par ligne ; le scanner ne propose jamais leurs offres
[Employeur actuel]
```
```entreprises-reve
# une par ligne ; leurs offres passent en tête (★), et Claude regarde toutes leurs offres (« boîte d'abord »)
[Entreprise de rêve]
```

### Plan de sources (`app/outils/sources.py`)
<!-- Où chercher, dans l'ordre : Claude lit d'abord la 1re source et ne passe à la suivante que s'il
     lui faut plus d'offres. Il reprend chaque source là où il s'était arrêté. Réordonne si besoin.
     Sources connues : wttj, indeed, ats, vc, stationf, apec, service_public. -->
```sources
# [Ex. Startup tech visée : WTTJ et les API des boîtes tech d'abord, Indeed pour élargir]
wttj
ats
indeed
vc
```

## 5. Grille de score (/10)
**Priorités de {{PRENOM}}** (classement de l'entretien, `priorites`) :
1. [Mission et impact] · 2. [Apprendre et progresser] · 3. [Salaire] · 4. [Télétravail] · 5. [Équipe] · 6. [Stabilité]

Le score part de 4 points d'adéquation, plus 6 points répartis selon ce classement :

| Axe | Points | Comment noter |
|---|---|---|
| Adéquation poste ↔ preuves de `profil.md` | 0–4 | 4 = au moins 3 besoins de l'offre couverts par des preuves (en reconversion : par des compétences transférables) |
| Priorité n° 1 : [Mission et impact] | 0–3 | 3 = l'offre coche franchement ce critère ; 0 = elle va contre |
| Priorité n° 2 : [Apprendre et progresser] | 0–2 | |
| Priorité n° 3 : [Salaire] | 0–1 | |

Les priorités 4 à 6 ne rapportent pas de points mais servent à départager deux offres proches.
Sur la carte, `pourquoi` dit quelles priorités l'offre coche (« coche ta priorité n° 1 : … »).
Bonus hors grille : entreprise de rêve → toujours lue, même avec un score moyen, et signalée.

- **≥ 8** : priorité.
- **6–7** : bonne cible si la semaine n'est pas pleine.
- **< 6** : signalée, pas préparée (sauf exception salaire ci-dessous).

## 6. Exception salaire
Une offre à **≥ [55 k€] fixe** peut être présentée même si le fit est partiel (score < 6),
en le signalant clairement.

## 7. Rythme
[10] candidatures maximum par semaine. Mieux vaut 2 bonnes que 3 moyennes.

## 8. Journal des retours de {{PRENOM}}
<!-- AAAA-MM-JJ — retour — modification faite -->
- [AAAA-MM-JJ] — Version initiale issue de l'entretien de configuration.
