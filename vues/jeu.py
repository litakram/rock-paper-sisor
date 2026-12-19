"""Page « Jouer » : le jeu complet, dans un composant HTML/JavaScript.

Le navigateur gère le décompte, la caméra et le choix du robot. À chaque « SHOOT ! », il envoie la photo ici ;
Python la passe dans la chaîne MediaPipe -> normalisation -> SVM, puis renvoie la prédiction au jeu.
"""
import base64
import io
import threading

import joblib
import numpy as np
import streamlit as st
from PIL import Image, ImageOps

import geste_utils as g
from composant_jeu import jeu
from style import appliquer_style

SEUIL_CONFIANCE = 0.60          # sous ce niveau, le geste est « non reconnu » et la manche est rejouée

appliquer_style()


@st.cache_resource(show_spinner=False)
def charger_modele():
    """Charge une seule fois le détecteur MediaPipe et le modèle scikit-learn (partagés entre joueurs)."""
    return g.charger_detecteur(), joblib.load(g.CHEMIN_MODELE_ML)["modele"], threading.Lock()


def analyser(message):
    """Photo envoyée par le jeu -> prédiction du modèle (dictionnaire renvoyé au navigateur)."""
    _, donnees = message["image"].split(",", 1)                         # retire l'en-tête « data:image/jpeg;base64, »
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(base64.b64decode(donnees)))).convert("RGB")
    detecteur, modele, verrou = charger_modele()
    with verrou:                                                       # le détecteur MediaPipe n'est utilisé que par un joueur à la fois
        points, aspect = g.detecter_main(detecteur, np.asarray(image))
    if points is None:
        return {"id": message["id"], "detecte": False}
    classe, proba = g.predire(modele, points, aspect)
    confiance = float(np.max(proba))
    return {
        "id": message["id"],
        "detecte": True,
        "geste": classe,
        "confiance": confiance,
        "reconnu": classe in g.JEU and confiance >= SEUIL_CONFIANCE,
        "probas": {c: float(p) for c, p in zip(g.CLASSES, proba)},
        "points": points.tolist(),
    }


def traiter(message):
    """Traite un message du jeu une seule fois. Renvoie True si une nouvelle analyse a été faite."""
    if not message or not isinstance(message, dict):
        return False
    if message.get("type") == "nav":
        if message.get("id") not in st.session_state.navs:
            st.session_state.navs.add(message.get("id"))
            st.switch_page("vues/labo.py")
        return False
    if message.get("type") == "manche" and message.get("id") not in st.session_state.analyses:
        st.session_state.analyses = {message["id"]: analyser(message)}   # on ne garde que la dernière analyse
        return True
    return False


st.session_state.setdefault("analyses", {})
st.session_state.setdefault("navs", set())

# 1) Message reçu avant cet affichage (photo d'une manche) : on l'analyse tout de suite
precedent = st.session_state.get("jeu_pfc")
traiter(precedent)
resultat = None
if isinstance(precedent, dict) and precedent.get("type") == "manche":
    resultat = st.session_state.analyses.get(precedent.get("id"))

# 2) Affichage du jeu, avec la dernière analyse
message = jeu(resultat=resultat, sauter_intro=st.session_state.get("intro_vue", False), key="jeu_pfc")
st.session_state.intro_vue = True

# 3) Sécurité : si un message n'a pas encore été analysé, on l'analyse et on réaffiche
if traiter(message):
    st.rerun()

# 4) Pendant l'écran de chargement, on prépare le modèle pour que la première manche soit rapide
charger_modele()
