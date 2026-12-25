#!/usr/bin/env python3
"""Dot map behind the small locator maps on the News page (images/europe.svg).

Draws Europe as a field of dots, in the hand of the entrance sculpture,
and prints where each city falls on it. The page uses the file as a CSS
mask, so the dots take their colour from the palette and follow dark mode.

Usage:  python3 tools/europe_map.py path/to/land-50m.json
The input is Natural Earth land (public domain) as packaged in the npm
module world-atlas 2.0.2. No other requirements. Output is deterministic.

To put a new city on a post: add it to CITIES, run, and copy the printed
style onto the post's .post-place. Cities outside the frame will not work.
"""
import json
import math
import random
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'images' / 'europe.svg'

LON0, LAT0 = 10, 50                          # Lambert azimuthal equal-area centre
X0, X1, Y0, Y1 = -1950, 1900, -1680, 880     # frame, km from the centre
STEP = 34                                    # km between dots
W = 1000                                     # drawing width
H = round(W * (Y1 - Y0) / (X1 - X0))

CITIES = {
    'Istanbul': (28.98, 41.01), 'Lund': (13.19, 55.70), 'Utrecht': (5.12, 52.09),
    "L'Aquila": (13.40, 42.35), 'València': (-0.38, 39.47), 'Pavia': (9.16, 45.19),
    'Athens': (23.73, 37.98), 'Antwerp': (4.40, 51.22), 'Turin': (7.69, 45.07),
    'Budapest': (19.04, 47.50), 'Bordeaux': (-0.58, 44.84), 'Munich': (11.58, 48.14),
    'Sofia': (23.32, 42.70),
}


def project(lon, lat):
    l, p, p0 = math.radians(lon - LON0), math.radians(lat), math.radians(LAT0)
    c = 1 + math.sin(p0) * math.sin(p) + math.cos(p0) * math.cos(p) * math.cos(l)
    k = 6371 * math.sqrt(2 / max(c, 1e-9))
    return (k * math.cos(p) * math.sin(l),
            k * (math.cos(p0) * math.sin(p) - math.sin(p0) * math.cos(p) * math.cos(l)))


def unproject(x, y):
    rho = math.hypot(x, y)
    if rho == 0:
        return LON0, LAT0
    c, p0 = 2 * math.asin(rho / (2 * 6371)), math.radians(LAT0)
    lat = math.asin(math.cos(c) * math.sin(p0) + y * math.sin(c) * math.cos(p0) / rho)
    lon = math.atan2(x * math.sin(c),
                     rho * math.cos(p0) * math.cos(c) - y * math.sin(p0) * math.sin(c))
    return LON0 + math.degrees(lon), math.degrees(lat)


def rings(path):
    """Every ring of the land layer, decoded from TopoJSON."""
    topo = json.loads(Path(path).read_text())
    (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
    arcs = []
    for arc in topo['arcs']:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    for geom in topo['objects']['land']['geometries']:
        polys = geom['arcs'] if geom['type'] == 'MultiPolygon' else [geom['arcs']]
        for poly in polys:
            for ring in poly:
                pts = []
                for i in ring:
                    part = arcs[i] if i >= 0 else arcs[~i][::-1]
                    pts += part[1:] if pts else part
                yield pts


def is_land(lon, lat, near):
    inside = False
    for (ax, ay), (bx, by) in near:
        if (ay > lat) != (by > lat) and lon < (bx - ax) * (lat - ay) / (by - ay) + ax:
            inside = not inside
    return inside


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    # edges bucketed by whole degree of latitude, so each dot tests a few
    rows = {}
    for ring in rings(sys.argv[1]):
        for a, b in zip(ring, ring[1:]):
            for d in range(math.floor(min(a[1], b[1])), math.floor(max(a[1], b[1])) + 1):
                rows.setdefault(d, []).append((a, b))

    rnd = random.Random(7)
    scale = W / (X1 - X0)
    dots, y, row = [], Y1 - STEP / 2, 0
    while y > Y0:
        x = X0 + STEP / 2 + (STEP / 2 if row % 2 else 0)
        while x < X1:
            lon, lat = unproject(x, y)
            if is_land(lon, lat, rows.get(math.floor(lat), ())):
                # a slight tremble, so it reads as placed by hand
                px = x + rnd.uniform(-.13, .13) * STEP
                py = y + rnd.uniform(-.13, .13) * STEP
                dots.append((round((px - X0) * scale), round((Y1 - py) * scale)))
            x += STEP
        y -= STEP * .866
        row += 1

    d = ''.join(f'M{x} {y}h0' for x, y in dots)
    OUT.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">'
                   f'<path d="{d}" fill="none" stroke="#000" stroke-width="4.6" '
                   f'stroke-linecap="round"/></svg>\n')
    print(f'{len(dots)} dots, viewBox {W} x {H}, {OUT.stat().st_size} bytes')
    for name, at in CITIES.items():
        x, y = project(*at)
        print(f'{name:10} style="--x: {(x - X0) * scale / W * 100:.1f}; '
              f'--y: {(Y1 - y) * scale / H * 100:.1f}"')


if __name__ == '__main__':
    main()
