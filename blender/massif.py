# Massif enneigé de l'accueil : un sommet par rubrique (Projets, Parcours, Compétences)
# et un alpiniste en tenue noire (doudoune, short baggy), piolet en main, sur un rocher au premier plan face aux sommets (Contact).
# Usage : blender --background --factory-startup --python blender/massif.py -- <dossier glb> <dossier aperçus>
#
# Le relief est un champ de hauteurs construit en trois temps :
#   1. formes : pyramides à arêtes pour les sommets, lignes de crête qui les relient avec des cols,
#      éperons qui descendent vers la vallée, le tout déformé (crêtes sinueuses) et strié de bruit ;
#   2. érosion : ruissellement (loi de puissance du courant, résolue implicitement) qui creuse
#      couloirs et ravines, puis éboulis qui adoucissent les pentes trop raides ;
#   3. précalculs par sommet, rangés dans l'attribut couleur « donnees » du glb :
#      R = neige (pente, altitude, couloirs), G = occlusion ambiante (horizon), B = écoulement.
# Une chaîne lointaine, plus grossière, donne la profondeur derrière le massif.
# Les deux reliefs sont simplifiés par un Decimate pondéré (arêtes et premier plan gardent leurs
# facettes) pour rester légers sur le web. La lumière, la brume et le grain de la neige sont
# calculés par le shader du site (et par le matériau ci-dessous pour les aperçus Blender).
# Chaque sommet est exporté comme un nœud vide « sommet-<id> » placé sur son point culminant,
# l'alpiniste comme un maillage « alpiniste » avec un nœud vide « alpiniste-tete », le feu de camp
# posé sur un replat à côté de lui comme un maillage « feu » avec un nœud vide « feu-flamme ».

import heapq
import json
import math
import os
import random
import struct
import sys
import time

import bpy
import numpy as np
from mathutils import Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT_DIR = os.path.abspath(argv[0] if argv else "public/models")
PREVIEW_DIR = os.path.abspath(argv[1] if len(argv) > 1 else "blender/previews")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)
T0 = time.time()


def log(*args):
    print(f"[{time.time() - T0:5.1f}s]", *args, flush=True)


# ---------- relief ----------
# y croît vers le fond, la caméra regarde depuis y négatif.
# (id, x, y, hauteur, rayon, faces de la pyramide, orientation des faces)
PEAKS = [
    ("projets", 0.0, 2.4, 6.6, 3.3, 3, 1.75),
    ("parcours", -7.0, 3.6, 5.3, 3.0, 4, 0.55),
    ("competences", 6.8, 3.2, 5.6, 3.0, 3, 2.05),
]
# sommets sans nom, pour l'impression de massif : (x, y, hauteur, rayon, faces, orientation)
FILLERS = [
    (-10.5, 9.5, 4.0, 3.2, 3, 0.3), (-3.2, 10.5, 4.3, 3.4, 4, 1.1), (4.0, 11.0, 4.2, 3.3, 3, 2.6),
    (11.5, 9.0, 3.9, 3.1, 4, 0.8), (-15.0, 7.0, 3.3, 3.0, 3, 1.9), (15.5, 6.0, 3.2, 2.9, 3, 0.2),
    (0.8, 7.2, 4.0, 2.6, 3, 0.9), (-12.5, 2.2, 3.0, 2.4, 4, 2.2), (12.0, 1.8, 2.8, 2.3, 3, 1.4),
    (-3.8, -0.4, 2.6, 1.9, 3, 0.7), (3.6, -0.1, 2.4, 1.8, 3, 2.4), (8.0, 13.5, 3.8, 3.0, 3, 1.2),
    (-8.0, 13.8, 3.6, 3.0, 4, 0.1),
    # derrière la chaîne principale : on les découvre en montant vers un sommet
    (-3.6, 6.2, 3.5, 2.0, 3, 0.4), (3.9, 6.6, 3.4, 2.0, 4, 1.7), (9.6, 6.2, 3.2, 2.1, 3, 2.9),
    (-10.2, 6.1, 3.1, 2.1, 3, 1.2), (-0.6, 12.6, 3.7, 2.4, 3, 2.2),
]
# lignes de crête : points (x, y, hauteur) reliés deux à deux ; « creux » = profondeur des cols
CHAIN = [(-18.5, 5.8, 2.2), (-12.5, 2.2, 3.0), (-7.0, 3.6, 5.3), (0.0, 2.4, 6.6), (6.8, 3.2, 5.6), (12.0, 1.8, 2.8), (18.5, 4.6, 2.2)]
SAGS = [0.6, 0.9, 2.2, 2.6, 2.0, 0.6]
BACK_CHAIN = [(-18.5, 9.0, 2.8), (-10.5, 9.5, 4.0), (-3.2, 10.5, 4.3), (4.0, 11.0, 4.2), (11.5, 9.0, 3.9), (18.5, 8.5, 2.8)]
BACK_SAGS = [1.2, 2.2, 2.4, 2.2, 1.3]
# éperons : arêtes qui descendent des sommets vers la vallée ou vers la crête du fond
SPURS = [
    ((0.0, 2.4, 6.6), (-1.9, -1.4, 2.0), 1.3), ((0.0, 2.4, 6.6), (2.3, -0.9, 2.2), 1.2),
    ((0.0, 2.4, 6.6), (0.8, 7.2, 4.0), 1.6), ((-7.0, 3.6, 5.3), (-5.4, 0.0, 1.8), 1.2),
    ((-7.0, 3.6, 5.3), (-10.5, 9.5, 4.0), 1.5), ((6.8, 3.2, 5.6), (5.0, -0.4, 1.9), 1.2),
    ((6.8, 3.2, 5.6), (9.3, 0.2, 2.0), 1.1), ((6.8, 3.2, 5.6), (4.0, 11.0, 4.2), 1.5),
    ((0.8, 7.2, 4.0), (-3.2, 10.5, 4.3), 1.4),
]
# rocher du premier plan où se tient l'alpiniste : (x, y, hauteur, rayon)
OUTCROP = (3.6, -5.0, 1.6, 1.2)
# feu de camp sur un replat de l'épaule du rocher, à la gauche de l'alpiniste (vu de la caméra),
# un peu en retrait vers les sommets : il reste au-dessus du pied de page de l'accueil
FIRE = (2.5, -4.3)
# taille de l'alpiniste : assez grand pour se détacher dans la vue d'ensemble
CLIMBER_SCALE = 1.2

CELL = 0.12
X0, X1, Y0, Y1 = -18.0, 18.0, -9.0, 15.0
NX, NY = round((X1 - X0) / CELL), round((Y1 - Y0) / CELL)
TARGET_FACES = 19000
FAR_FACES = 2400

OFF8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def sample(gx, gy, fn):
    """Évalue une fonction de bruit (x, y) -> valeur(s) sur toute la grille."""
    vals = [fn(x, y) for x, y in zip(gx.ravel().tolist(), gy.ravel().tolist())]
    return np.array(vals).reshape(gx.shape + np.shape(vals[0]))


def pyramid(gx, gy, cx, cy, h, r, n, rot):
    """Sommet pyramidal : n faces presque planes qui se rejoignent en arêtes, profil concave."""
    dx, dy = gx - cx, (gy - cy) * 1.1
    rng = random.Random(round(cx * 1000 + cy * 37))
    dp = None
    for k in range(n):
        a = rot + 2 * math.pi * k / n + rng.uniform(-0.3, 0.3)
        s = rng.uniform(0.8, 1.25)  # faces plus ou moins raides : sommet dissymétrique
        proj = (dx * math.cos(a) + dy * math.sin(a)) * s
        dp = proj if dp is None else np.maximum(dp, proj)
    d = 0.72 * np.maximum(dp, 0.0) + 0.28 * np.hypot(dx, dy)
    return h * np.exp(-d / r)


def ridge(gx, gy, a, b, w, sag):
    """Arête de a à b : crête vive (profil en exponentielle) qui s'abaisse en col au milieu."""
    (ax, ay, ah), (bx, by, bh) = a, b
    vx, vy = bx - ax, by - ay
    t = np.clip(((gx - ax) * vx + (gy - ay) * vy) / (vx * vx + vy * vy), 0.0, 1.0)
    d = np.hypot(gx - (ax + t * vx), gy - (ay + t * vy))
    crest = ah + (bh - ah) * t - sag * 4.0 * t * (1.0 - t)
    return crest * np.exp(-d / w)


def priority_fill(H):
    """Comble les cuvettes (priority-flood) pour que toute l'eau rejoigne un bord."""
    ny, nx = H.shape
    h = H.ravel().tolist()
    done = bytearray(nx * ny)
    heap = []
    for j in range(ny):
        for i in range(nx):
            if j in (0, ny - 1) or i in (0, nx - 1):
                k = j * nx + i
                done[k] = 1
                heap.append((h[k], k))
    heapq.heapify(heap)
    while heap:
        hv, k = heapq.heappop(heap)
        j, i = divmod(k, nx)
        for dj, di in OFF8:
            jj, ii = j + dj, i + di
            if 0 <= jj < ny and 0 <= ii < nx:
                kk = jj * nx + ii
                if not done[kk]:
                    done[kk] = 1
                    if h[kk] <= hv:
                        h[kk] = hv + 1e-5
                    heapq.heappush(heap, (h[kk], kk))
    return np.array(h).reshape(ny, nx)


def receivers(H, cell):
    """Voisin de plus grande pente pour chaque case (D8) et distance jusqu'à lui."""
    ny, nx = H.shape
    P = np.pad(H, 1, mode="edge")
    J, I = np.indices(H.shape)
    best = np.zeros_like(H)
    rec = (J * nx + I).copy()
    dist = np.full(H.shape, cell)
    for dj, di in OFF8:
        nb = P[1 + dj:1 + dj + ny, 1 + di:1 + di + nx]
        dd = cell * math.hypot(dj, di)
        s = (H - nb) / dd
        better = s > best
        best = np.where(better, s, best)
        rec = np.where(better, np.clip(J + dj, 0, ny - 1) * nx + np.clip(I + di, 0, nx - 1), rec)
        dist = np.where(better, dd, dist)
    return rec.ravel(), dist.ravel()


def drainage(H, rec, cell):
    """Surface drainée par chaque case (unités²), en descendant du plus haut au plus bas."""
    order = np.argsort(H, axis=None)
    A = [cell * cell] * H.size
    rl = rec.tolist()
    for k in reversed(order.tolist()):
        r = rl[k]
        if r != k:
            A[r] += A[k]
    return np.array(A), order


def stream_power(H, cell, iters, K, m, mask):
    """Érosion par ruissellement, dh/dt = -K A^m S, schéma implicite (Braun & Willett 2013)."""
    for it in range(iters):
        rec, dist = receivers(H, cell)
        A, order = drainage(H, rec, cell)
        F = (K * mask.ravel() * A ** m / dist).tolist()
        h = H.ravel().tolist()
        rl = rec.tolist()
        for k in order.tolist():  # du plus bas au plus haut : le receveur est déjà à jour
            r = rl[k]
            if r != k:
                h[k] = (h[k] + F[k] * h[r]) / (1.0 + F[k])
        H = np.array(h).reshape(H.shape)
    rec, _ = receivers(H, cell)
    A, _ = drainage(H, rec, cell)
    return H, A.reshape(H.shape)


def blur(F, sigma):
    """Flou gaussien séparable (bords recopiés)."""
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    P = np.pad(F, r, mode="edge")
    P = np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 0, P)
    return np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 1, P)


def shifted(H, dj, di):
    """H décalé : valeur de la case voisine (j+dj, i+di), bords recopiés."""
    ny, nx = H.shape
    P = np.pad(H, 1, mode="edge")
    return P[1 + dj:1 + dj + ny, 1 + di:1 + di + nx]


def thermal(H, cell, iters, talus, rate):
    """Éboulis : la matière glisse vers le voisin tant que la pente dépasse l'angle de talus."""
    ny, nx = H.shape
    for _ in range(iters):
        dH = np.zeros_like(H)
        for dj, di in OFF8:
            dd = cell * math.hypot(dj, di)
            excess = H - shifted(H, dj, di) - talus * dd
            move = np.where(excess > 0, rate * excess / 8.0, 0.0)
            # pas d'échange avec l'extérieur de la grille
            if dj < 0:
                move[0, :] = 0
            if dj > 0:
                move[-1, :] = 0
            if di < 0:
                move[:, 0] = 0
            if di > 0:
                move[:, -1] = 0
            dH -= move
            dst = dH[max(dj, 0):ny + min(dj, 0), max(di, 0):nx + min(di, 0)]
            dst += move[max(-dj, 0):ny + min(-dj, 0), max(-di, 0):nx + min(-di, 0)]
        H = H + dH
    return H


def horizon_ao(H, cell, dirs=16, steps=(1, 2, 3, 5, 7, 10, 14, 19, 26, 35, 48)):
    """Occlusion ambiante par horizon : part du ciel cachée par le relief dans chaque direction."""
    ny, nx = H.shape
    J, I = np.indices(H.shape)
    occ = np.zeros_like(H)
    for k in range(dirs):
        a = 2 * math.pi * (k + 0.5) / dirs
        ux, uy = math.cos(a), math.sin(a)
        maxtan = np.zeros_like(H)
        for s in steps:
            di, dj = round(ux * s), round(uy * s)
            nb = H[np.clip(J + dj, 0, ny - 1), np.clip(I + di, 0, nx - 1)]
            maxtan = np.maximum(maxtan, (nb - H) / (cell * math.hypot(di, dj)))
        occ += maxtan / np.sqrt(1.0 + maxtan * maxtan)  # sinus de l'angle d'horizon
    return np.clip(1.0 - occ / dirs, 0.0, 1.0)


def snow_cover(H, A, cell, gx, gy):
    """Neige : tient sur les replats, remplit les couloirs, quitte les arêtes battues par le vent."""
    gyy, gxx = np.gradient(H, cell)
    nz = 1.0 / np.sqrt(1.0 + gxx * gxx + gyy * gyy)
    patch = sample(gx, gy, lambda x, y: noise.noise(Vector((x * 0.45, y * 0.45, 9.1)), noise_basis="PERLIN_ORIGINAL"))
    flat = smoothstep(0.6 + 0.1 * patch, 0.8 + 0.1 * patch, nz)
    flow = np.log(A / (cell * cell))
    couloir = smoothstep(2.2, 5.0, flow) * smoothstep(0.3, 0.5, nz)
    lap = (shifted(H, 1, 0) + shifted(H, -1, 0) + shifted(H, 0, 1) + shifted(H, 0, -1) - 4 * H) / (cell * cell)
    crest = smoothstep(0.4, 2.5, -lap) * (1.0 - smoothstep(0.55, 0.8, nz))
    high = smoothstep(4.4, 5.8, H) * smoothstep(0.32, 0.5, nz)  # plaques accrochées près des sommets
    snow = np.maximum(np.maximum(flat, 0.92 * couloir), high) * (1.0 - 0.6 * crest)
    return np.clip(snow, 0.0, 1.0), np.clip(flow / 9.0, 0.0, 1.0), lap


def build_mesh(name, gx, gy, H, data, weight):
    """Maillage triangulé de la grille, avec l'attribut « donnees » et un groupe « detail »."""
    ny, nx = H.shape
    verts = np.stack([gx.ravel(), gy.ravel(), H.ravel()], axis=1)
    j, i = np.meshgrid(np.arange(ny - 1), np.arange(nx - 1), indexing="ij")
    a = (j * nx + i).ravel()
    quads = np.stack([a, a + 1, a + nx + 1, a + nx], axis=1)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.astype(np.float32).ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set("vertex_index", quads.astype(np.int32).ravel())
    me.polygons.add(len(quads))
    me.polygons.foreach_set("loop_start", (np.arange(len(quads)) * 4).astype(np.int32))
    me.update(calc_edges=True)
    me.validate()
    attr = me.color_attributes.new("donnees", "BYTE_COLOR", "POINT")
    rgba = np.concatenate([data.reshape(-1, 3), np.ones((data.shape[0] * data.shape[1], 1))], axis=1)
    attr.data.foreach_set("color", rgba.astype(np.float32).ravel())
    me.color_attributes.active_color = attr
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    vg = obj.vertex_groups.new(name="detail")
    for w in np.unique(np.round(weight.ravel(), 2)):
        idx = np.nonzero(np.round(weight.ravel(), 2) == w)[0].tolist()
        vg.add(idx, float(w), "REPLACE")
    return obj


def decimate(obj, target):
    """Simplifie en gardant plus de facettes là où le groupe « detail » pèse lourd."""
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    dec = obj.modifiers.new("simplifier", "DECIMATE")
    dec.ratio = target / (len(obj.data.polygons) * 2)
    dec.use_collapse_triangulate = True
    dec.vertex_group = "detail"
    dec.invert_vertex_group = True  # poids fort = sommet préservé
    dec.vertex_group_factor = 4.0
    bpy.ops.object.modifier_apply(modifier=dec.name)
    obj.vertex_groups.clear()
    for p in obj.data.polygons:
        p.use_smooth = False
    log("DECIMATE", obj.name, len(obj.data.polygons), "faces", len(obj.data.vertices), "sommets")


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- 1. formes ----------
xs = np.linspace(X0, X1, NX + 1)
ys = np.linspace(Y0, Y1, NY + 1)
GX, GY = np.meshgrid(xs, ys)
warp = sample(GX, GY, lambda x, y: tuple(noise.noise_vector(Vector((x * 0.085, y * 0.085, 4.2)), noise_basis="PERLIN_ORIGINAL"))[:2])
# déformation plus faible près des sommets nommés : ils restent où le site les attend
calm = np.ones_like(GX)
for _, cx, cy, _, r, _, _ in PEAKS:
    calm = np.minimum(calm, 0.35 + 0.65 * smoothstep(0.0, r * 0.9, np.hypot(GX - cx, GY - cy)))
WX = GX + 1.5 * calm * warp[..., 0]
WY = GY + 1.5 * calm * warp[..., 1]

H = np.zeros_like(GX)
for _, cx, cy, h, r, n, rot in PEAKS:
    H = np.maximum(H, pyramid(WX, WY, cx, cy, h, r, n, rot))
for cx, cy, h, r, n, rot in FILLERS:
    H = np.maximum(H, pyramid(WX, WY, cx, cy, h, r, n, rot))
for chain, sags, w in ((CHAIN, SAGS, 1.9), (BACK_CHAIN, BACK_SAGS, 1.4)):
    for a, b, sag in zip(chain, chain[1:], sags):
        H = np.maximum(H, ridge(WX, WY, a, b, w, sag))
for a, b, w in SPURS:
    H = np.maximum(H, ridge(WX, WY, a, b, w, 0.25))
ox, oy, oh, orad = OUTCROP
H = np.maximum(H, pyramid(GX, GY, ox, oy, oh, orad, 4, 0.6))

# stries de crêtes (bruit « ridged » déformé) et grain fin, surtout en altitude
det = sample(WX, WY, lambda x, y: (
    noise.ridged_multi_fractal(Vector((x * 0.19, y * 0.19, 0.0)), 1.0, 2.0, 5, 1.0, 2.0, noise_basis="PERLIN_ORIGINAL"),
    noise.fractal(Vector((x * 0.55, y * 0.55, 7.7)), 0.7, 2.0, 3, noise_basis="PERLIN_ORIGINAL"),
))
rid = (det[..., 0] - det[..., 0].mean()) / det[..., 0].std()
env = smoothstep(0.6, 3.2, H)
H = H + env * 0.24 * rid + 0.035 * det[..., 1]
# vallée douce au premier plan, qui remonte légèrement vers le fond
H = H + 0.2 * np.clip((GY - Y0) / (Y1 - Y0), 0.0, 1.0)
H = np.maximum(H, 0.0)
log("FORMES", H.shape, round(float(H.max()), 2))

# ---------- 2. érosion ----------
H = priority_fill(H)
H0 = H.copy()
erodible = smoothstep(0.7, 2.2, H)  # le fond de vallée enneigé reste lisse
H, A = stream_power(H, CELL, iters=40, K=0.0065, m=0.5, mask=erodible)
# couloirs élargis : un sillon d'une case disparaîtrait à la simplification
H = H0 - 1.25 * blur(H0 - H, 1.3)
log("RUISSELLEMENT", round(float((H0 - H).max()), 2), "de creusement au plus profond")
H = thermal(H, CELL, iters=24, talus=1.35, rate=0.35)
log("EBOULIS")
# les sommets nommés retrouvent leur altitude (repères du site)
for _, cx, cy, h, r, _, _ in PEAKS:
    d = np.hypot(GX - cx, GY - cy)
    near = d < r * 0.6
    top = float(H[near].max())
    H = H + (h - top) * np.exp(-((d / (r * 0.75)) ** 2))
H = np.maximum(H, 0.0)
# replat du bivouac : la pente est aplanie à sa hauteur moyenne sous le feu (autant de déblai que
# de remblai), avec un raccord doux : pas de paroi taillée, la neige y tient
D_FIRE = np.hypot(GX - FIRE[0], GY - FIRE[1])
ledge = float(H[D_FIRE < 0.6].mean())
terrace = 1.0 - smoothstep(0.55, 1.5, D_FIRE)
log("REPLAT", round(ledge, 2), "pente avant", round(float(H[D_FIRE < 1.5].max() - H[D_FIRE < 1.5].min()), 2))
H = H * (1.0 - terrace) + ledge * terrace

# ---------- 3. précalculs ----------
rec, _ = receivers(H, CELL)
A, _ = drainage(H, rec, CELL)
A = A.reshape(H.shape)
AO = horizon_ao(H, CELL)
SNOW, FLOW, LAP = snow_cover(H, A, CELL, GX, GY)
SNOW = np.maximum(SNOW, 1.0 - smoothstep(1.0, 1.8, D_FIRE))  # bivouac : neige tassée tout autour du feu
log("PRECALCULS", "neige", round(float(SNOW.mean()), 2), "occlusion", round(float(AO.mean()), 2))
data = np.stack([SNOW, AO, FLOW], axis=-1)
# poids de détail : arêtes et couloirs marqués, premier plan (rocher de l'alpiniste) et sommets
weight = 0.2 + np.clip(np.abs(LAP) * 0.22, 0.0, 1.0) * 0.6
weight = np.maximum(weight, 0.8 * smoothstep(-1.0, -5.5, GY))
weight = np.maximum(weight, 0.95 * (1.0 - smoothstep(0.7, 1.6, D_FIRE)))  # bord net du replat
for _, cx, cy, _, r, _, _ in PEAKS:
    weight = np.maximum(weight, 0.6 * (1.0 - smoothstep(0.0, r * 0.5, np.hypot(GX - cx, GY - cy))))

# champ de neige devant le massif : en portrait la caméra recule et voit loin devant le relief.
# Rangées de plus en plus espacées, soudées au bord du massif (un seul maillage, pas de couture).
APRON = [31.0, 27.0, 21.8, 17.2, 13.4, 10.3, 7.8, 5.8, 4.2, 3.0, 2.1, 1.4, 0.9, 0.55, 0.3, 0.12]
AX, AY = np.meshgrid(xs, Y0 - np.array(APRON))
blend = smoothstep(0.0, 6.0, Y0 - AY)
dunes = sample(AX, AY, lambda x, y: noise.noise(Vector((x * 0.16, y * 0.16, 2.9)), noise_basis="PERLIN_ORIGINAL"))
AH = np.maximum((1.0 - blend) * H[0] + blend * (0.3 + 0.35 * dunes), 0.0)
adata = (1.0 - blend)[..., None] * data[0] + blend[..., None] * np.array([1.0, 1.0, 0.0])
terrain = build_mesh("massif", np.vstack([AX, GX]), np.vstack([AY, GY]), np.vstack([AH, H]),
                     np.concatenate([adata, data]), np.vstack([np.full(AH.shape, 0.05), weight]))
decimate(terrain, TARGET_FACES)

# ---------- chaîne lointaine ----------
FAR_CELL = 0.6
fx = np.linspace(-75.0, 75.0, 251)
fy = np.linspace(14.0, 55.0, 69)
FX, FY = np.meshgrid(fx, fy)
fw = sample(FX, FY, lambda x, y: tuple(noise.noise_vector(Vector((x * 0.04, y * 0.04, 2.3)), noise_basis="PERLIN_ORIGINAL"))[:2])
FWX, FWY = FX + 6.0 * fw[..., 0], FY + 6.0 * fw[..., 1]
fr = sample(FWX, FWY, lambda x, y: noise.ridged_multi_fractal(Vector((x * 0.07, y * 0.07, 5.0)), 1.0, 2.0, 5, 1.0, 2.0, noise_basis="PERLIN_ORIGINAL"))
fr = (fr - fr.min()) / (fr.max() - fr.min())
FH = (1.2 + 5.6 * fr ** 1.7) * smoothstep(14.0, 26.0, FY)
# au centre, la chaîne lointaine reste sous les sommets du massif : elle ne leur vole pas la vedette
FH = FH * (0.7 + 0.3 * smoothstep(10.0, 40.0, np.abs(FX))) + 0.03 * (FY - 14.0)
far_ao = horizon_ao(FH, FAR_CELL, dirs=8, steps=(1, 2, 4, 7, 11))
gyy, gxx = np.gradient(FH, FAR_CELL)
fnz = 1.0 / np.sqrt(1.0 + gxx * gxx + gyy * gyy)
far_data = np.stack([smoothstep(0.45, 0.7, fnz), far_ao, np.zeros_like(FH)], axis=-1)
far = build_mesh("lointain", FX, FY, FH, far_data, np.zeros_like(FH))
decimate(far, FAR_FACES)

# ---------- sommets : nœud vide sur le point culminant de chaque pic ----------
summits = {}
for pid, cx, cy, _, r, _, _ in PEAKS:
    best = None
    for v in terrain.data.vertices:
        if math.hypot(v.co.x - cx, v.co.y - cy) < r * 0.6 and (best is None or v.co.z > best.z):
            best = v.co.copy()
    summits[pid] = best
    e = bpy.data.objects.new(f"sommet-{pid}", None)
    e.empty_display_type = "CONE"
    e.empty_display_size = 0.3
    e.location = best
    scene.collection.objects.link(e)
    log("SOMMET", pid, tuple(round(c, 2) for c in best))

# ---------- alpiniste ----------
ox, oy = OUTCROP[0], OUTCROP[1]
base = None
for v in terrain.data.vertices:
    if math.hypot(v.co.x - ox, v.co.y - oy) < 0.55 and (base is None or v.co.z > base.z):
        base = v.co.copy()
base.z -= 0.04  # pieds légèrement enfoncés dans la neige

parts = []

# couleurs de la tenue (linéaires) : stockées dans l'attribut « couleur » du maillage
JACKET = (0.012, 0.012, 0.014)   # doudoune noire
JACKET_DK = (0.004, 0.004, 0.005)  # coutures matelassées
SHORTS = (0.016, 0.016, 0.018)   # short baggy noir
LEGS = (0.006, 0.006, 0.007)     # collant noir sous le short
GAITER = (0.01, 0.01, 0.012)     # guêtres
BOOT = (0.02, 0.018, 0.017)      # chaussures
PACK = (0.03, 0.03, 0.034)       # sac
ROPE = (0.5, 0.26, 0.08)         # corde lovée, seule touche chaude
GLOVE = (0.008, 0.008, 0.009)
METAL = (0.5, 0.53, 0.58)        # tête du piolet
SHAFT = (0.02, 0.02, 0.024)

def part(obj, color):
    me = obj.data
    attr = me.color_attributes.new("couleur", "BYTE_COLOR", "CORNER")
    for d in attr.data:
        d.color = (*color, 1.0)
    parts.append(obj)
    return obj


def limb(a, b, r1, r2, color, verts=8):
    """Segment conique de a à b (bras, jambe, manche)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return part(o, color)


def ball(r, loc, color, scale=(1, 1, 1), seg=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2 + 1, radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    return part(o, color)


def box(size, loc, color, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    return part(o, color)


def ring(major, minor, loc, color, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=14, minor_segments=5, major_radius=major, minor_radius=minor, location=loc, rotation=rot)
    return part(bpy.context.object, color)


# Alpiniste d'environ 1,8 unité, face à +y : il regarde le massif et tourne le dos à la caméra.
# Pied droit posé plus haut sur le rocher, main droite sur la tête du piolet planté dans la neige.
# jambes : cheville -> genou -> hanche
L_ANKLE, L_KNEE, L_HIP = (-0.12, 0.0, 0.14), (-0.12, -0.02, 0.52), (-0.1, -0.02, 0.92)
R_ANKLE, R_KNEE, R_HIP = (0.14, 0.22, 0.3), (0.15, 0.3, 0.64), (0.1, 0.02, 0.92)
for ankle, knee, hip in ((L_ANKLE, L_KNEE, L_HIP), (R_ANKLE, R_KNEE, R_HIP)):
    a, k, h = Vector(ankle), Vector(knee), Vector(hip)
    limb(ankle, a.lerp(k, 0.45), 0.075, 0.07, GAITER)             # guêtre
    limb(a.lerp(k, 0.4), knee, 0.065, 0.06, LEGS)                 # mollet
    ball(0.062, knee, LEGS)
    # short baggy : large, évasé, il tombe juste sous le genou
    limb(k.lerp(h, -0.12), h, 0.165, 0.13, SHORTS, 10)
box((0.13, 0.3, 0.13), (-0.12, 0.05, 0.065), BOOT)                       # chaussure gauche
box((0.13, 0.3, 0.13), (0.14, 0.27, 0.215), BOOT, (math.radians(-8), 0, 0))  # chaussure droite, sur une marche
ball(0.19, (0, -0.02, 0.93), SHORTS, (1.2, 0.9, 0.7))                   # bassin, dans le short

# doudoune matelassée : buste ovale et bandes plus sombres
ball(0.25, (0, -0.02, 1.2), JACKET, (0.95, 0.72, 1.18), seg=12)
for z in (1.02, 1.17, 1.32):
    limb((0, -0.02, z - 0.025), (0, -0.02, z + 0.025), 0.232 - abs(z - 1.2) * 0.25, 0.232 - abs(z - 1.2) * 0.25, JACKET_DK, 12)
ball(0.2, (0, -0.02, 1.43), JACKET, (1.25, 0.85, 0.45))                  # épaules
limb((0, -0.02, 1.47), (0, -0.01, 1.55), 0.085, 0.08, JACKET)           # col montant

# tête sous la capuche de la doudoune
ball(0.11, (0, 0.0, 1.63), GLOVE)
ball(0.14, (0, -0.025, 1.645), JACKET, (1.0, 1.08, 1.12))

# bras : épaule -> coude -> main
R_SH, R_EL, R_HAND = (0.25, -0.02, 1.4), (0.33, 0.12, 1.16), (0.32, 0.3, 1.0)
L_SH, L_EL, L_HAND = (-0.25, -0.02, 1.4), (-0.31, -0.02, 1.13), (-0.3, 0.06, 0.9)
for sh, el, hand in ((R_SH, R_EL, R_HAND), (L_SH, L_EL, L_HAND)):
    limb(sh, el, 0.085, 0.075, JACKET)
    limb(el, hand, 0.075, 0.06, JACKET)
    ball(0.08, el, JACKET)
    ball(0.065, hand, GLOVE)

# piolet : manche planté dans la neige devant lui, main posée sur la tête
limb((0.33, 0.33, 0.97), (0.34, 0.42, 0.02), 0.02, 0.016, SHAFT, 6)
box((0.035, 0.32, 0.045), (0.33, 0.33, 1.0), METAL, (math.radians(-6), 0, 0))
limb((0.33, 0.49, 1.0), (0.33, 0.53, 0.95), 0.02, 0.004, METAL, 4)     # pointe du pic

# sac à dos (côté caméra) avec corde lovée
ball(1.0, (0, -0.24, 1.2), PACK, (0.19, 0.12, 0.29), seg=10)            # corps du sac, arrondi
ring(0.12, 0.032, (0, -0.24, 1.5), ROPE, (0, 0, 0))                     # corde lovée sous le rabat
ball(1.0, (0, -0.24, 1.56), PACK, (0.16, 0.11, 0.06), seg=10)           # rabat
box((0.2, 0.05, 0.14), (0, -0.37, 1.1), PACK)                            # poche frontale
limb((-0.13, -0.15, 1.45), (-0.14, -0.13, 1.0), 0.02, 0.02, PACK, 4)    # bretelles
limb((0.13, -0.15, 1.45), (0.14, -0.13, 1.0), 0.02, 0.02, PACK, 4)

bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
climber = bpy.context.object
climber.name = "alpiniste"
climber.data.name = "alpiniste"
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
climber.location = base
# tourné vers le sommet des Projets (à sa gauche), de trois quarts pour la caméra
climber.rotation_euler = (0, 0, math.radians(18))
climber.scale = (CLIMBER_SCALE,) * 3
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for p in climber.data.polygons:
    p.use_smooth = False
head = bpy.data.objects.new("alpiniste-tete", None)
head.location = base + Vector((0, 0, 1.85 * CLIMBER_SCALE))
scene.collection.objects.link(head)
log("ALPINISTE", tuple(round(c, 2) for c in base), len(climber.data.polygons), "faces")

# ---------- feu de camp ----------
# Lit de cendres et de braises, cercle de pierres, bûches en tipi et réserve de bois couchée.
# Les flammes, les braises qui s'envolent et la lumière sont animées par le site (feu.ts),
# à partir du nœud vide « feu-flamme ».
ASH = (0.03, 0.027, 0.025)
EMBER = (0.62, 0.16, 0.025)      # braises : seule partie qui rougeoie d'elle-même sur le site
LOG = (0.06, 0.035, 0.018)       # écorce
CHAR = (0.018, 0.014, 0.012)     # bois calciné
hit, ground, *_ = terrain.ray_cast(Vector((FIRE[0], FIRE[1], 50.0)), Vector((0.0, 0.0, -1.0)))
if not hit:
    ground = Vector((FIRE[0], FIRE[1], base.z - 0.5))
parts = []
rng = random.Random(3)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.34, depth=0.06, location=(0, 0, 0))
part(bpy.context.object, ASH)
bpy.ops.mesh.primitive_cylinder_add(vertices=9, radius=0.2, depth=0.05, location=(0, 0, 0.02))
part(bpy.context.object, EMBER)
for k in range(10):
    a = 2 * math.pi * k / 10 + rng.uniform(-0.15, 0.15)
    r = 0.43 + rng.uniform(-0.03, 0.04)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.085, 0.13), location=(r * math.cos(a), r * math.sin(a), 0.03))
    stone = bpy.context.object
    stone.scale = (1.25, 1.0, 0.7)
    stone.rotation_euler = (0, 0, a)
    g = rng.uniform(0.05, 0.09)
    part(stone, (g, g, g * 1.06))
for k in range(5):  # tipi : les bûches se rejoignent au-dessus du foyer
    a = 2 * math.pi * k / 5 + 0.3
    limb((0.27 * math.cos(a), 0.27 * math.sin(a), 0.0), (0.03 * math.cos(a + 1), 0.03 * math.sin(a + 1), 0.46), 0.045, 0.03, CHAR if k % 2 else LOG, 6)
for dx, dy, z in ((-0.62, 0.55, 0.05), (-0.5, 0.68, 0.05), (-0.56, 0.61, 0.14)):  # réserve de bois
    limb((dx - 0.3, dy - 0.12, z), (dx + 0.3, dy + 0.12, z), 0.05, 0.05, LOG, 7)
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
campfire = bpy.context.object
campfire.name = "feu"
campfire.data.name = "feu"
campfire.location = ground
campfire.rotation_euler = (0, 0, math.radians(25))
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for p in campfire.data.polygons:
    p.use_smooth = False
flame_anchor = bpy.data.objects.new("feu-flamme", None)
flame_anchor.location = ground + Vector((0, 0, 0.04))
scene.collection.objects.link(flame_anchor)
log("FEU", tuple(round(c, 2) for c in ground), len(campfire.data.polygons), "faces")


# ---------- matériaux des aperçus : mêmes règles que le shader du site ----------
def sock(node, name, kind=None, out=False):
    """Prise d'un nœud par nom (et type, quand plusieurs prises portent le même nom)."""
    for s in node.outputs if out else node.inputs:
        if s.name == name and (kind is None or s.type == kind):
            return s
    raise KeyError(f"{node.bl_idname}.{name}")


def srgb(hexa):
    """Couleur CSS (sRGB) vers les valeurs linéaires de Blender."""
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


SKY_TOP, SKY_HORIZON, FOG = srgb("#04060c"), srgb("#18233a"), srgb("#0e1626")
MOON_DIR = Vector((-0.55, -0.56, 0.62)).normalized()     # MOON_DIR du site, repère Blender
MOON_SKY = Vector((0.42, 0.88, 0.2)).normalized()        # direction du disque lunaire

mat = bpy.data.materials.new("neige-roche")
mat.use_nodes = True
nt = mat.node_tree
nt.nodes.clear()
N = nt.nodes.new
L = nt.links.new
out = N("ShaderNodeOutputMaterial")
attr = N("ShaderNodeVertexColor")
attr.layer_name = "donnees"
sep = N("ShaderNodeSeparateColor")
L(attr.outputs["Color"], sep.inputs[0])
geo = N("ShaderNodeNewGeometry")
sep_n = N("ShaderNodeSeparateXYZ")
L(geo.outputs["True Normal"], sep_n.inputs[0])
# neige de facette : la pente décide (limite nette), la neige précalculée déplace le seuil
shift = N("ShaderNodeMath")
shift.operation = "MULTIPLY_ADD"
shift.inputs[1].default_value = 0.34
shift.inputs[2].default_value = -0.17
L(sock(sep, "Red", out=True), shift.inputs[0])
tilt = N("ShaderNodeMath")
tilt.operation = "ADD"
L(sep_n.outputs["Z"], tilt.inputs[0])
L(shift.outputs[0], tilt.inputs[1])
facet = N("ShaderNodeMapRange")
facet.inputs["From Min"].default_value = 0.5
facet.inputs["From Max"].default_value = 0.55
L(tilt.outputs[0], facet.inputs["Value"])
mix = N("ShaderNodeMix")
mix.data_type = "RGBA"
sock(mix, "A", "RGBA").default_value = (0.03, 0.035, 0.05, 1)    # roche
sock(mix, "B", "RGBA").default_value = (0.62, 0.7, 0.88, 1)      # neige bleutée
L(facet.outputs["Result"], sock(mix, "Factor", "VALUE"))
ao = N("ShaderNodeMix")
ao.data_type = "RGBA"
ao.blend_type = "MULTIPLY"
sock(ao, "Factor", "VALUE").default_value = 1.0
L(sock(mix, "Result", "RGBA", out=True), sock(ao, "A", "RGBA"))
L(sock(sep, "Green", out=True), sock(ao, "B", "RGBA"))
bsdf = N("ShaderNodeBsdfPrincipled")
bsdf.inputs["Roughness"].default_value = 0.8
L(sock(ao, "Result", "RGBA", out=True), bsdf.inputs["Base Color"])
# brume : distance à la caméra et nappe basse, comme dans le shader du site
cam_info = N("ShaderNodeCameraData")
dist_fog = N("ShaderNodeMath")
dist_fog.operation = "MULTIPLY"
dist_fog.inputs[1].default_value = -0.02
L(cam_info.outputs["View Distance"], dist_fog.inputs[0])
expo = N("ShaderNodeMath")
expo.operation = "EXPONENT"
L(dist_fog.outputs[0], expo.inputs[0])
one_minus = N("ShaderNodeMath")
one_minus.operation = "SUBTRACT"
one_minus.inputs[0].default_value = 1.0
L(expo.outputs[0], one_minus.inputs[1])
pos = N("ShaderNodeSeparateXYZ")
L(geo.outputs["Position"], pos.inputs[0])
low = N("ShaderNodeMapRange")
low.inputs["From Min"].default_value = 0.0
low.inputs["From Max"].default_value = 1.6
low.inputs["To Min"].default_value = 0.55
low.inputs["To Max"].default_value = 0.0
L(pos.outputs["Z"], low.inputs["Value"])
fog_amt = N("ShaderNodeMath")
fog_amt.operation = "MAXIMUM"
L(one_minus.outputs[0], fog_amt.inputs[0])
L(low.outputs["Result"], fog_amt.inputs[1])
fog_clamp = N("ShaderNodeMath")
fog_clamp.operation = "MINIMUM"
fog_clamp.inputs[1].default_value = 0.88
L(fog_amt.outputs[0], fog_clamp.inputs[0])
fog_em = N("ShaderNodeEmission")
fog_em.inputs["Color"].default_value = FOG
fog_em.inputs["Strength"].default_value = 1.0
mixs = N("ShaderNodeMixShader")
L(fog_clamp.outputs[0], mixs.inputs[0])
L(bsdf.outputs[0], mixs.inputs[1])
L(fog_em.outputs[0], mixs.inputs[2])
L(mixs.outputs[0], out.inputs["Surface"])
terrain.data.materials.append(mat)
far.data.materials.append(mat)

outfit = bpy.data.materials.new("tenue")
outfit.use_nodes = True
cn =outfit.node_tree.nodes.new("ShaderNodeVertexColor")
cn.layer_name = "couleur"
pb = outfit.node_tree.nodes["Principled BSDF"]
pb.inputs["Roughness"].default_value = 0.75
outfit.node_tree.links.new(cn.outputs["Color"], pb.inputs["Base Color"])
climber.data.materials.append(outfit)
campfire.data.materials.append(outfit)

# ---------- export : positions, indices et attributs couleur (données du relief, tenue) ----------
bpy.ops.object.select_all(action="DESELECT")
for o in (terrain, far, climber, head, campfire, flame_anchor, *(bpy.data.objects[f"sommet-{pid}"] for pid in summits)):
    o.select_set(True)
glb = os.path.join(OUT_DIR, "massif.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_yup=True,
                          export_apply=True, export_normals=False, export_texcoords=False, export_materials="NONE",
                          export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True)


def compact_colors(path):
    """COLOR_0 en octets normalisés (glTF 2.0 de base) au lieu de flottants : le glb maigrit."""
    with open(path, "rb") as f:
        raw = f.read()
    jlen = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20 + jlen])
    bin_off = 20 + jlen + 8
    blob = raw[bin_off:bin_off + struct.unpack_from("<I", raw, 20 + jlen)[0]]
    views = doc["bufferViews"]
    accs = doc["accessors"]
    chunks, offset = [], 0
    targets = {}
    for mesh in doc["meshes"]:
        for prim in mesh["primitives"]:
            c = prim["attributes"].get("COLOR_0")
            if c is not None:
                targets[c] = True
    new_views = []
    remap = {}
    for vi, v in enumerate(views):
        data = blob[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        users = [ai for ai, a in enumerate(accs) if a.get("bufferView") == vi]
        if users and all(u in targets for u in users) and len(users) == 1:
            a = accs[users[0]]
            n = {"VEC3": 3, "VEC4": 4}[a["type"]]
            if a["componentType"] == 5126:
                arr = np.frombuffer(data, dtype="<f4").reshape(-1, n)
            elif a["componentType"] == 5123:
                arr = np.frombuffer(data, dtype="<u2").reshape(-1, n) / 65535.0
            else:
                arr = None
            if arr is not None:
                data = np.round(np.clip(arr, 0, 1) * 255).astype(np.uint8).tobytes()
                a["componentType"] = 5121
                a["normalized"] = True
                v = {k: val for k, val in v.items() if k != "byteStride"}
        pad = (-offset) % 4
        chunks.append(b"\0" * pad)
        offset += pad
        nv = dict(v)
        nv["byteOffset"] = offset
        nv["byteLength"] = len(data)
        chunks.append(data)
        offset += len(data)
        remap[vi] = len(new_views)
        new_views.append(nv)
    doc["bufferViews"] = new_views
    body = b"".join(chunks)
    body += b"\0" * ((-len(body)) % 4)
    doc["buffers"] = [{"byteLength": len(body)}]
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(body)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(body), 0x004E4942) + body)


before = os.path.getsize(glb)
compact_colors(glb)
log("GLB", glb, before // 1024, "->", os.path.getsize(glb) // 1024, "Ko")

# ---------- aperçus ----------
world = bpy.data.worlds.new("nuit")
world.use_nodes = True
wn = world.node_tree.nodes
wl = world.node_tree.links.new
wn.clear()
w_out = wn.new("ShaderNodeOutputWorld")
coord = wn.new("ShaderNodeTexCoord")
dir_sep = wn.new("ShaderNodeSeparateXYZ")
wl(coord.outputs["Generated"], dir_sep.inputs[0])
grad = wn.new("ShaderNodeMapRange")
grad.inputs["From Min"].default_value = -0.02
grad.inputs["From Max"].default_value = 0.45
grad.interpolation_type = "SMOOTHSTEP"
wl(dir_sep.outputs["Z"], grad.inputs["Value"])
sky_mix = wn.new("ShaderNodeMix")
sky_mix.data_type = "RGBA"
sock(sky_mix, "A", "RGBA").default_value = SKY_HORIZON
sock(sky_mix, "B", "RGBA").default_value = SKY_TOP
wl(grad.outputs["Result"], sock(sky_mix, "Factor", "VALUE"))
# étoiles : cellules de Voronoï très fines, seulement au-dessus de l'horizon
vor = wn.new("ShaderNodeTexVoronoi")
vor.inputs["Scale"].default_value = 400.0
wl(coord.outputs["Generated"], vor.inputs["Vector"])
star = wn.new("ShaderNodeMapRange")
star.inputs["From Min"].default_value = 0.0
star.inputs["From Max"].default_value = 0.04
star.inputs["To Min"].default_value = 1.0
star.inputs["To Max"].default_value = 0.0
wl(vor.outputs["Distance"], star.inputs["Value"])
pick = wn.new("ShaderNodeMath")
pick.operation = "GREATER_THAN"
pick.inputs[1].default_value = 0.6
wl(sock(vor, "Color", out=True), pick.inputs[0])
star_mask = wn.new("ShaderNodeMath")
star_mask.operation = "MULTIPLY"
wl(star.outputs["Result"], star_mask.inputs[0])
wl(pick.outputs[0], star_mask.inputs[1])
above = wn.new("ShaderNodeMath")
above.operation = "MULTIPLY"
wl(star_mask.outputs[0], above.inputs[0])
wl(grad.outputs["Result"], above.inputs[1])
star_gain = wn.new("ShaderNodeMath")
star_gain.operation = "MULTIPLY"
star_gain.inputs[1].default_value = 3.2
wl(above.outputs[0], star_gain.inputs[0])
# halo de la lune : lueur autour de sa direction
moon_dot = wn.new("ShaderNodeVectorMath")
moon_dot.operation = "DOT_PRODUCT"
moon_dot.inputs[1].default_value = MOON_SKY
wl(coord.outputs["Generated"], moon_dot.inputs[0])
halo = wn.new("ShaderNodeMapRange")
halo.inputs["From Min"].default_value = 0.994
halo.inputs["From Max"].default_value = 1.0
wl(moon_dot.outputs["Value"], halo.inputs["Value"])
halo_pow = wn.new("ShaderNodeMath")
halo_pow.operation = "POWER"
halo_pow.inputs[1].default_value = 3.0
wl(halo.outputs["Result"], halo_pow.inputs[0])
disc = wn.new("ShaderNodeMath")
disc.operation = "GREATER_THAN"
disc.inputs[1].default_value = 0.99985
wl(moon_dot.outputs["Value"], disc.inputs[0])
glow = wn.new("ShaderNodeMath")
glow.operation = "MULTIPLY_ADD"
glow.inputs[1].default_value = 0.1
wl(halo_pow.outputs[0], glow.inputs[0])
wl(star_gain.outputs[0], glow.inputs[2])
lit = wn.new("ShaderNodeMath")
lit.operation = "MULTIPLY_ADD"
lit.inputs[1].default_value = 3.0
wl(disc.outputs[0], lit.inputs[0])
wl(glow.outputs[0], lit.inputs[2])
add_sky = wn.new("ShaderNodeMix")
add_sky.data_type = "RGBA"
add_sky.blend_type = "ADD"
sock(add_sky, "B", "RGBA").default_value = (0.85, 0.9, 1.0, 1.0)
wl(lit.outputs[0], sock(add_sky, "Factor", "VALUE"))
wl(sock(sky_mix, "Result", "RGBA", out=True), sock(add_sky, "A", "RGBA"))
bg = wn.new("ShaderNodeBackground")
wl(sock(add_sky, "Result", "RGBA", out=True), bg.inputs["Color"])
wl(bg.outputs[0], w_out.inputs["Surface"])
scene.world = world

moon = bpy.data.lights.new("lune", "SUN")
moon.energy = 2.6
moon.color = (0.74, 0.82, 1.0)
moon.angle = math.radians(1.5)
moon_obj = bpy.data.objects.new("lune", moon)
moon_obj.rotation_euler = MOON_DIR.to_track_quat("Z", "Y").to_euler()
scene.collection.objects.link(moon_obj)
# ciel de nuit : faible lumière ambiante bleutée venue d'en haut
fill = bpy.data.lights.new("ciel", "SUN")
fill.energy = 0.6
fill.color = (0.5, 0.6, 0.9)
fill.angle = math.radians(60)
fill_obj = bpy.data.objects.new("ciel", fill)
scene.collection.objects.link(fill_obj)

# feu de camp pour les rendus Blender seulement (le site anime ses propres flammes) :
# flammes émissives et lumière orangée qui chauffe la neige et l'alpiniste
def flame_material(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    em = m.node_tree.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = color
    em.inputs["Strength"].default_value = strength
    o = m.node_tree.nodes.new("ShaderNodeOutputMaterial")
    m.node_tree.links.new(em.outputs[0], o.inputs["Surface"])
    return m


for name, radius, depth, color, strength in (("flamme", 0.17, 0.62, (1.0, 0.4, 0.08, 1), 9.0), ("flamme-coeur", 0.09, 0.4, (1.0, 0.82, 0.45, 1), 14.0)):
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=radius, radius2=0.0, depth=depth, location=ground + Vector((0, 0, 0.06 + depth / 2)))
    cone = bpy.context.object
    cone.name = name
    cone.data.materials.append(flame_material(name, color, strength))
fire_lamp = bpy.data.lights.new("feu", "POINT")
fire_lamp.energy = 260
fire_lamp.color = (1.0, 0.5, 0.18)
fire_lamp.shadow_soft_size = 0.2
fire_lamp_obj = bpy.data.objects.new("lumiere-feu", fire_lamp)
fire_lamp_obj.location = ground + Vector((0, 0, 0.5))
scene.collection.objects.link(fire_lamp_obj)

cam_data = bpy.data.cameras.new("camera")
cam_data.lens = 32
cam_data.clip_end = 400
cam = bpy.data.objects.new("camera", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in engines else ("BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "CYCLES")
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x, scene.render.resolution_y = 1600, 900


def look(cam_obj, eye, target):
    cam_obj.location = eye
    cam_obj.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()


def shot(name, eye, target):
    look(cam, eye, target)
    scene.render.filepath = os.path.join(PREVIEW_DIR, name)
    bpy.ops.render.render(write_still=True)


# même cadrage que la vue d'ensemble du site en 16:9 (voir fitOverview dans massif3d.ts)
cam_data.sensor_fit = "VERTICAL"
cam_data.sensor_height = 24
cam_data.lens = 12 / math.tan(math.radians(18))
shot("massif-ensemble.png", (-0.6, -16.95, 5.33), (-0.6, 2.5, 3.6))
shot("massif-alpiniste.png", (base.x + 1.6, base.y - 4.2, base.z + 2.4), (base.x, base.y + 0.4, base.z + 1.3))
shot("massif-feu.png", (ground.x - 1.4, ground.y - 3.4, ground.z + 1.5), (ground.x + 0.5, ground.y + 0.3, ground.z + 0.7))
shot("massif-projets.png", (summits["projets"].x + 1.6, summits["projets"].y - 4.2, summits["projets"].z + 0.3),
     (summits["projets"].x, summits["projets"].y, summits["projets"].z - 0.3))

# image de fond de l'accueil (pendant le chargement, et sans WebGL)
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 80
look(cam, (-0.6, -16.95, 5.33), (-0.6, 2.5, 3.6))
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.filepath = os.path.join(os.path.dirname(OUT_DIR), "assets", "massif.webp")
bpy.ops.render.render(write_still=True)
log("RENDUS")

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), "massif.blend"))
