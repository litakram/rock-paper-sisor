"""Page « Labo IA » : tester le modèle sur une image et comprendre comment il fonctionne."""
import joblib
import numpy as np
import pandas as pd
import streamlit as st
from PIL import Image, ImageOps

import geste_utils as g
from style import appliquer_style

appliquer_style()
st.markdown("""
<style>
.block-container { padding: 40px 32px !important; max-width: 1080px; margin: 0 auto; }
h1, h2, h3 { font-family: Georgia, serif !important; font-weight: 400 !important; letter-spacing: -0.02em; }
</style>
""", unsafe_allow_html=True)



@st.cache_resource(show_spinner="Chargement du modèle…")
def charger_modele():
    return g.charger_detecteur(), joblib.load(g.CHEMIN_MODELE_ML)["modele"]


if st.button("← Retour au jeu"):
    st.switch_page("vues/jeu.py")

st.title("Labo IA")
st.write("Envoie la photo d'une main (par exemple trouvée sur internet) : le modèle dit quel geste il reconnaît.")

detecteur, modele = charger_modele()
seuil = st.slider("Prudence du modèle", 0.30, 0.95, 0.60, 0.05,
                  help="Sous ce niveau de confiance, le modèle préfère dire « je ne sais pas ».")
fichier = st.file_uploader("Image (png, jpg)", type=["png", "jpg", "jpeg"])
if fichier is not None:
    image = np.asarray(ImageOps.exif_transpose(Image.open(fichier)).convert("RGB"))
    resultat = g.analyser_image(detecteur, modele, image, seuil)
    gauche, droite = st.columns([1.1, 1])
    with gauche:
        st.image(resultat["image"] if resultat["main_detectee"] else fichier, width="stretch",
                 caption="Squelette détecté" if resultat["main_detectee"] else "Image envoyée")
    with droite:
        if not resultat["main_detectee"]:
            st.warning("Aucune main détectée dans cette image.")
        else:
            if resultat["reconnu"]:
                st.success(f"Geste reconnu : **{resultat['geste']}** ({resultat['confiance']:.0%})")
            else:
                st.warning(f"Non reconnu comme pierre, feuille ou ciseaux (meilleure hypothèse : « {resultat['geste']} », {resultat['confiance']:.0%}).")
            serie = pd.Series({c: p * 100 for c, p in resultat["probas"].items()})
            st.bar_chart(serie, horizontal=True, height=230)

st.divider()
st.markdown("""
### Comment ça marche
1. **MediaPipe** (Google) repère la main et donne la position de **21 points** (poignet, articulations, bouts des doigts).
2. On **normalise** ces points : la position, la taille et l'inclinaison de la main ne comptent plus. Il reste **40 nombres**.
3. Un **SVM** (scikit-learn), entraîné sur des dizaines de milliers de mains de la base **HaGRID**, prédit : pierre, feuille, ciseaux ou autre.
4. Si le modèle hésite ou répond « autre », le jeu demande de rejouer la manche.

### Les résultats mesurés
| Test | Résultat |
|---|---|
| Mains de personnes jamais vues (HaGRID) | environ 99,5 % de bonnes réponses |
| Photos d'une autre source (Kaggle, autre angle) | environ 99 % (main détectée dans environ 94 % des cas) |

### Les limites
- Une seule main à la fois, bien visible et éclairée.
- Un pouce levé est probablement lu comme « pierre » (ce geste ne fait pas partie de la classe « autre »).
- Le jeu à la webcam n'a pas encore été mesuré sur un grand nombre de personnes.
""")
