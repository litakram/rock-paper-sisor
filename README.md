# Démonstration : Pierre · Feuille · Ciseaux contre un robot

**Jouer en ligne : https://estc-game.streamlit.app**

Un jeu dans le navigateur : un robot affronte le joueur, un décompte vocal « Pierre… Feuille… Ciseaux… Shoot ! » se lance, la caméra prend la photo au « Shoot », et un modèle scikit-learn (SVM) reconnaît le geste.

## Déroulement d'une partie
1. **Chargement** : l'image du jeu apparaît et respire doucement pendant que le modèle se charge.
2. **Accueil** : règles, nombre de victoires pour gagner (1, 3 ou 5), bouton « Commencer la partie ».
3. **Un seul clic** : ensuite les manches s'enchaînent toutes seules. Après chaque résultat, une barre indique « Manche suivante dans 3 s ».
4. Chaque manche : le robot cache sa main derrière la tête, le décompte « Pierre, Feuille, Ciseaux, Shoot » s'allume et se dit à voix haute, puis la photo est prise au « Shoot ». Le robot montre son geste (tiré au hasard à cet instant), l'IA dessine le squelette de ta main et le point est attribué.
5. **Pause** à tout moment avec le bouton Pause ou la touche Espace.
6. Le premier à atteindre l'objectif gagne la partie (écran de fin, revanche).

Sans caméra (refusée ou absente), le jeu propose de jouer avec une photo de ta main.

## Design
Une table de jeu en papier : fond papier clair, encre noire, et les trois couleurs du dessin (bordeaux pour la pierre, bleu marine pour la feuille, vert pour les ciseaux) réservées aux gestes. Les disques de gestes (`composant/assets/geste_*.png`) sont découpés dans l'image du jeu.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `app.py` | Point d'entrée : configuration et navigation entre les pages |
| `vues/jeu.py` | Page du jeu : reçoit la photo, appelle le modèle, renvoie la prédiction |
| `vues/labo.py` | Page « Labo IA » : tester une image, explication du modèle |
| `composant/` | Le jeu lui-même (HTML, CSS, JavaScript) et l'image du jeu |
| `composant_jeu.py` | Branche le dossier `composant/` à Streamlit |
| `style.py` | Habillage sombre commun aux pages |
| `geste_utils.py` | Fonctions communes : détection de la main (MediaPipe), normalisation, prédiction |
| `notebook_demo_entrainement.ipynb` | Entraînement du modèle, très commenté (déjà exécuté) |
| `donnees/hagrid_points_main.npz` | Points de main extraits de HaGRID (6,5 Mo) |
| `modele/modele_demo.joblib` | Modèle scikit-learn entraîné |
| `modele/hand_landmarker.task` | Modèle MediaPipe de détection des 21 points de la main (Google, Apache 2.0) |
| `.streamlit/config.toml` | Thème sombre |
| `requirements.txt` | Versions exactes testées (Python 3.12) |

## Lancer le jeu sur votre PC

Depuis le dossier `demo` :

```powershell
pip install -r requirements.txt
streamlit run app.py
```

Ouvrez **http://localhost:8501** dans Chrome ou Edge et autorisez la caméra. La caméra ne fonctionne que sur `localhost` ou en `https`.

## Mettre le jeu en ligne
Ce dossier est un dépôt git prêt à publier : `app.py` est à la racine.
1. Publier le dépôt sur GitHub.
2. Sur https://share.streamlit.io, créer une application depuis ce dépôt : branche `main`, fichier principal `app.py`, et Python 3.12 dans les paramètres avancés.
3. `packages.txt` installe les bibliothèques Linux dont MediaPipe a besoin.
4. Le lien de l'application est en `https`, donc la caméra fonctionne.

## Ce qui a été vérifié
- Partie complète avec une photo (chargement, décompte, capture, révélation du robot, squelette, score, écran de fin, Labo IA), sans erreur.
- **Non testé : la caméra en direct**, et le son (voix et effets) sur un vrai haut-parleur.

## Sources et licences
- Données : HaGRID (Kapitanov et al.), licence CC BY-SA 4.0.
- Photos de validation externe : Rock-Paper-Scissors Images (Julien de la Bruère-Terreault), CC BY-SA 4.0.
- Détection de la main : MediaPipe (Google), Apache 2.0.
- Image du jeu (`composant/assets/logo_rps.png`) : fournie par le groupe. Si elle vient de Wikimedia Commons, citer son auteur et sa licence.
