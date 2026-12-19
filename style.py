"""Habillage commun des pages Streamlit : fond papier, en-tête Streamlit masqué."""
import streamlit as st

CSS = """
<style>
#MainMenu, footer, header[data-testid="stHeader"], [data-testid="stToolbar"],
[data-testid="stDecoration"], [data-testid="stStatusWidget"] { display: none !important; }
.stApp { background: #f7f4ee; color: #1f1b16; }
.block-container { padding: 8px 0 0 !important; max-width: none; }
/* Streamlit grise les éléments pendant qu'il recalcule : on le désactive, le jeu affiche son propre état */
[data-stale="true"], .stale-element, [data-testid="stElementContainer"][data-stale="true"] {
  opacity: 1 !important; transition: none !important; filter: none !important;
}
</style>
"""


def appliquer_style():
    st.markdown(CSS, unsafe_allow_html=True)
