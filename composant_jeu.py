"""Déclare le composant Streamlit du jeu (dossier composant/ : HTML, CSS et JavaScript)."""
import os
import streamlit.components.v1 as components

_DOSSIER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "composant")
_jeu = components.declare_component("jeu_pierre_feuille_ciseaux", path=_DOSSIER)


def jeu(resultat=None, sauter_intro=False, key=None):
    """Affiche le jeu. Renvoie le dernier message du jeu (photo d'une manche ou navigation), ou None.

    resultat : analyse de la dernière photo, renvoyée au jeu pour afficher la réponse du modèle
    sauter_intro : True pour ne pas rejouer l'écran de chargement (retour depuis le Labo IA)
    """
    return _jeu(resultat=resultat, sauter_intro=sauter_intro, key=key, default=None)
