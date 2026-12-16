# Fabrique les textures du fond de la table (512 x 512, sans couture) à partir de textures CC0 d'ambientCG (dossier source en argument).
# Usage : python3 scripts/fabriquer-textures-table.py <dossier des *_1K-JPG_Color.jpg> public/table
import sys, numpy as np
from PIL import Image

src, sortie = sys.argv[1], sys.argv[2]
T = 512  # côté de la tuile finale

def charge(nom):  # image source réduite en tuile
    return Image.open(f"{src}/{nom}_1K-JPG_Color.jpg").convert("RGB").resize((T, T), Image.LANCZOS)

def bruit(graine, echelle):  # bruit lisse SANS couture (FFT : le motif boucle sur la tuile), moyenne 0, écart-type 1
    rng = np.random.default_rng(graine)
    f = np.fft.fft2(rng.standard_normal((T, T)))
    ky, kx = np.meshgrid(np.fft.fftfreq(T), np.fft.fftfreq(T), indexing="ij")
    f *= np.exp(-(kx**2 + ky**2) * (echelle * 40) ** 2 / 2)  # filtre passe-bas : plus l'échelle est grande, plus les taches sont larges
    b = np.real(np.fft.ifft2(f)); return (b - b.mean()) / b.std()

def lum(im):  # luminance 0..1
    a = np.asarray(im, dtype=np.float32) / 255; return a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)

def ecris(a, nom):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f"{sortie}/{nom}.jpg", quality=88, optimize=True, progressive=True)

def feutre(nom_src, base, nom, contraste=0.10):  # tapis feutré : couleur unie profonde, grain fin du tissu, nuages très doux
    g = lum(charge(nom_src)); g = (g - g.mean()) / g.std()
    fin = bruit(7, 0.04)  # grain de feutre
    nuage = bruit(11, 0.5)  # variations larges, à peine visibles
    k = 1 + contraste * g + 0.025 * fin + 0.035 * nuage
    ecris(np.array(base, dtype=np.float32) * k[..., None], nom)

def teinte(nom_src, nom, mult=(1, 1, 1), gamma=1.0, contraste=1.0, nuage=0.0, ech=0.35):  # texture d'origine, réglée (teinte, contraste, taches larges)
    a = np.asarray(charge(nom_src), dtype=np.float32) / 255
    m = a.mean(axis=(0, 1)); a = m + (a - m) * contraste
    a = np.clip(a, 0, 1) ** gamma * np.array(mult, dtype=np.float32)
    if nuage: a = a * (1 + nuage * bruit(3, ech))[..., None]
    ecris(a * 255, nom)

# Bois : noyer sombre verni (Wood051), chêne clair (Wood049).
teinte("Wood051", "bois", mult=(1.18, 1.05, 0.95), gamma=0.92, contraste=0.9, nuage=0.05)
teinte("Wood049", "bois-clair", mult=(1.05, 1.0, 0.95), gamma=1.05, contraste=0.85, nuage=0.04)
# Tapis feutrés (grain de Fabric034).
feutre("Fabric034", (22, 92, 62), "tapis-vert")
feutre("Fabric034", (24, 52, 112), "tapis-bleu")
# Parchemin : papier chaud (Paper005), grain très doux, taches de vieillissement larges.
teinte("Paper005", "parchemin", mult=(1.04, 0.97, 0.86), gamma=1.15, contraste=0.7, nuage=0.03, ech=0.7)
# Cuir brun : grain de peau fin et plis larges, sur un brun chaud (fabriqué, sans source).
g = bruit(31, 0.02); pli = bruit(32, 0.25); crev = np.abs(bruit(33, 0.06)) ** 1.5
c = 1 + 0.07 * g + 0.06 * pli - 0.05 * crev
ecris(np.array((104, 64, 38), dtype=np.float32) * c[..., None], "cuir")
# Ardoise : bruit fin et nuages sur un gris bleuté.
n = 1 + 0.07 * bruit(21, 0.03) + 0.05 * bruit(22, 0.12) + 0.06 * bruit(23, 0.5)
ecris(np.array((58, 63, 72), dtype=np.float32) * n[..., None], "ardoise")
