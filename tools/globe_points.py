#!/usr/bin/env python3
"""Land points for the journey between scenes (images/globe.json).

Between two buildings the entrance sculpture becomes a globe. This picks
the points its land is drawn with, on an even spiral lattice over the
sphere, and stores them as three lists of [lon, lat]:

  0 Europe, dense      1 the rest of the land, sparse      2 North America

sculpt.js deals particles out of these lists before every flight, more
from Europe for a hop within it, from both shores for the ocean.

Usage:  python3 tools/globe_points.py path/to/land-50m.json
The input is Natural Earth land (public domain) as packaged in the npm
module world-atlas 2.0.2. No other requirements. Output is deterministic.
"""
import json
import math
import random
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'images' / 'globe.json'


def europe(lon, lat):
    return -12 < lon < 46 and 33 < lat < 71


def america(lon, lat):
    return -128 < lon < -52 and 24 < lat < 62


def elsewhere(lon, lat):
    return (-170 < lon < 100 and lat > -5
            and not europe(lon, lat) and not america(lon, lat))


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
    # edges bucketed by whole degree of latitude, so each point tests a few
    rows = {}
    for ring in rings(sys.argv[1]):
        for a, b in zip(ring, ring[1:]):
            for d in range(math.floor(min(a[1], b[1])), math.floor(max(a[1], b[1])) + 1):
                rows.setdefault(d, []).append((a, b))

    def lattice(n, keep):
        """The points of an n-point spiral over the whole sphere that fall on
        land inside the region: n sets the density."""
        out = []
        for i in range(n):
            lat = math.degrees(math.asin(1 - 2 * (i + .5) / n))
            lon = (i * 137.50776405) % 360 - 180
            if keep(lon, lat) and is_land(lon, lat, rows.get(math.floor(lat), ())):
                out.append((round(lon, 1), round(lat, 1)))
        return out

    # shuffled, so any prefix covers its region evenly
    rnd = random.Random(3)
    land = [lattice(190000, europe), lattice(15000, elsewhere), lattice(62000, america)]
    for i in (0, 1, 2):
        rnd.shuffle(land[i])
    OUT.write_text(json.dumps(land, separators=(',', ':')))
    print([len(part) for part in land], OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
