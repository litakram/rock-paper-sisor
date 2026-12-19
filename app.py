"""Point d'entrée de l'application : jeu « Pierre · Feuille · Ciseaux » contre un robot.

Lancer en local :   streamlit run app.py
Pages : vues/jeu.py (le jeu) et vues/labo.py (tester une image, explications).
"""
import os
import streamlit as st
from PIL import Image

DOSSIER = os.path.dirname(os.path.abspath(__file__))
icone = Image.open(os.path.join(DOSSIER, "composant", "assets", "logo_rps.png"))

st.set_page_config(page_title="Pierre · Feuille · Ciseaux — contre le robot", page_icon=icone,
                   layout="wide", initial_sidebar_state="collapsed")

page = st.navigation([
    st.Page(os.path.join(DOSSIER, "vues", "jeu.py"), title="Jouer", default=True),
    st.Page(os.path.join(DOSSIER, "vues", "labo.py"), title="Labo IA"),
], position="hidden")
page.run()
