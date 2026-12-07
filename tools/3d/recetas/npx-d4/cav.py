"""cavidad compartida de la máscara: cabeza + 5 mm, con alivio de confort en puente nasal y pómulos (C4)."""
import numpy as np, sys
sys.path.insert(0, __import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', '..'))); import vestir as VS
ALIVIO = [((0.0, 99.0, 6.0), 11.0, 2.2), ((52.0, 82.0, -14.0), 14.0, 1.8), ((-52.0, 82.0, -14.0), 14.0, 1.8)]   # centro, radio, mm extra
def cav(X, Y, Z):
    g = VS.head(X, Y, Z) - 5.0
    for (c, r, amt) in ALIVIO: g = g - amt * np.exp(-((X - c[0]) ** 2 + (Y - c[1]) ** 2 + (Z - c[2]) ** 2) / r ** 2)
    return g
