"""Fonctions communes au notebook d'entraînement et à l'application.

Chaîne complète : image -> MediaPipe (21 points de la main) -> normalisation -> modèle scikit-learn.
Le notebook et l'application utilisent EXACTEMENT les mêmes fonctions, pour que les nombres envoyés
au modèle soient calculés de la même façon qu'à l'entraînement.
"""
import os
import numpy as np

DOSSIER = os.path.dirname(os.path.abspath(__file__))
CHEMIN_MODELE_MAIN = os.path.join(DOSSIER, "modele", "hand_landmarker.task")   # modèle MediaPipe (détection des points)
CHEMIN_MODELE_ML = os.path.join(DOSSIER, "modele", "modele_demo.joblib")       # modèle scikit-learn entraîné

CLASSES = ["pierre", "feuille", "ciseaux", "autre"]   # ordre des numéros de classe 0, 1, 2, 3

# Gestes HaGRID utilisés pour chaque classe. La classe « autre » ne contient PAS les gestes qui ressemblent à un poing
# (pouce levé, etc.) : ils étaient confondus avec la pierre (voir le notebook d'entraînement, section 9).
GESTES_AUTRE_RETIRES = {"like", "dislike", "grip", "grabbing", "mute", "holy", "xsign", "timeout"}

# Les 21 points de la main sont reliés par ces 21 segments (pour dessiner le squelette)
CONNEXIONS = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8), (5, 9), (9, 10), (10, 11),
              (11, 12), (9, 13), (13, 14), (14, 15), (15, 16), (13, 17), (17, 18), (18, 19), (19, 20), (0, 17)]
ASPECT_HAGRID = 16 / 9                                 # HaGRID : images Full HD (1920 x 1080), donc largeur / hauteur = 16/9


def normaliser(points, aspect, miroir=False):
    """Transforme (n, 21, 2) points normalisés en (n, 40) nombres indépendants de la position, de la taille et de l'inclinaison.

    points : positions x, y des 21 points, entre 0 et 1 (comme MediaPipe et HaGRID les fournissent)
    aspect : largeur / hauteur de l'image d'origine (pour retrouver les vraies proportions)
    miroir : si True, retourne la main gauche-droite (sert à l'augmentation de données)
    """
    P = np.asarray(points, dtype=np.float64).copy()
    if P.ndim == 2:                                    # une seule main -> on ajoute la dimension « nombre de mains »
        P = P[None]
    P[..., 0] *= aspect                                # x et y sont normalisés séparément : on rétablit les proportions réelles
    P = P - P[:, :1, :]                                # le poignet (point 0) devient l'origine
    v = P[:, 9, :]                                     # vecteur poignet -> base du majeur (point 9)
    angle = np.arctan2(v[:, 0], v[:, 1])               # angle de ce vecteur par rapport à la verticale
    c, s = np.cos(angle), np.sin(angle)
    R = np.stack([np.stack([c, -s], -1), np.stack([s, c], -1)], -2)   # matrices de rotation (une par main)
    P = np.einsum("nij,npj->npi", R, P)                # on tourne la main pour que le majeur pointe vers le haut
    taille = np.linalg.norm(P[:, 9, :], axis=1)[:, None, None] + 1e-9  # taille de la main = longueur poignet -> majeur
    P = P / taille                                     # toutes les mains ont la même taille
    if miroir:
        P[..., 0] *= -1                                # symétrie gauche-droite
    return P[:, 1:, :].reshape(len(P), -1)             # on enlève le poignet (toujours à 0) : 20 points x 2 = 40 nombres


def charger_detecteur():
    """Crée le détecteur de main MediaPipe (une main, image fixe)."""
    import mediapipe as mp
    from mediapipe.tasks import python as mpp
    from mediapipe.tasks.python import vision
    options = vision.HandLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_path=CHEMIN_MODELE_MAIN),
        num_hands=1,                                   # on ne cherche qu'une main
        min_hand_detection_confidence=0.4,             # seuil de détection : plus bas = détecte plus facilement
    )
    return vision.HandLandmarker.create_from_options(options)


def detecter_main(detecteur, image_rgb):
    """image_rgb : tableau numpy (hauteur, largeur, 3) en uint8.
    Renvoie (points (21, 2), aspect) ou (None, aspect) si aucune main n'est détectée."""
    import mediapipe as mp
    h, l = image_rgb.shape[:2]
    image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(image_rgb))
    resultat = detecteur.detect(image)
    if not resultat.hand_landmarks:
        return None, l / h
    pts = np.array([[p.x, p.y] for p in resultat.hand_landmarks[0]], dtype=np.float64)
    return pts, l / h


def predire(modele, points, aspect):
    """Renvoie (nom_classe, probabilités par classe) pour une main."""
    x = normaliser(points, aspect)
    proba = modele.predict_proba(x)[0]
    return CLASSES[int(np.argmax(proba))], proba


# ----------------------------------------------------------------------------------------------
# Fonctions utilisées par l'application (app.py)
# ----------------------------------------------------------------------------------------------
GAGNANTS = {("pierre", "ciseaux"), ("ciseaux", "feuille"), ("feuille", "pierre")}   # (gagnant, perdant)
JEU = ["pierre", "feuille", "ciseaux"]                                              # les trois gestes du jeu


def resoudre_manche(joueur, ordinateur):
    """Renvoie 'joueur', 'ordinateur' ou 'egalite'."""
    if joueur == ordinateur:
        return "egalite"
    return "joueur" if (joueur, ordinateur) in GAGNANTS else "ordinateur"


def dessiner_squelette(image_rgb, points):
    """Dessine les 21 points et leurs liaisons sur une copie de l'image. Renvoie une image PIL."""
    from PIL import Image, ImageDraw
    img = Image.fromarray(image_rgb).copy()
    dessin = ImageDraw.Draw(img)
    l, h = img.size
    px = [(float(x) * l, float(y) * h) for x, y in points]                    # points en pixels
    epaisseur = max(2, l // 200)
    for a, b in CONNEXIONS:
        dessin.line([px[a], px[b]], fill=(66, 133, 244), width=epaisseur)
    r = max(3, l // 130)
    for x, y in px:
        dessin.ellipse([x - r, y - r, x + r, y + r], fill=(255, 107, 87), outline=(255, 255, 255))
    return img


def analyser_image(detecteur, modele, image_rgb, seuil=0.6):
    """Chaîne complète pour une image. Renvoie un dictionnaire :
    main_detectee (bool), geste (nom ou None), confiance (0 à 1), probas (dict), image (image annotée), reconnu (bool)."""
    points, aspect = detecter_main(detecteur, image_rgb)
    if points is None:
        return {"main_detectee": False, "geste": None, "confiance": 0.0, "probas": {}, "image": None, "reconnu": False}
    classe, proba = predire(modele, points, aspect)
    confiance = float(np.max(proba))
    reconnu = classe in JEU and confiance >= seuil                              # « autre » ou hésitation = non reconnu
    return {"main_detectee": True, "geste": classe, "confiance": confiance,
            "probas": {c: float(p) for c, p in zip(CLASSES, proba)},
            "image": dessiner_squelette(image_rgb, points), "reconnu": reconnu}
