#!/usr/bin/env python3
# Usage: python3 scripts/header-mesh.py <seed> static/img
#
# Generates the header background tile, one SVG per theme: an even, faint
# triangulated mesh that repeats seamlessly across the header.
import random
import sys

W, H = 1600, 48  # H matches the header's height; CSS stretches to fit
COLS = 34  # mesh columns per tile
ROWS = 3  # mesh rows from top to bottom

# Fills and lines stay within a few shades of the header background.
themes = {
    "light": dict(
        fills=["#e1e1e8", "#dfdfe7", "#e3e3e9", "#dddde5"],
        line="#5a6b8c",
        line_opacity=0.1,
    ),
    "dark": dict(
        fills=["#262637", "#272738", "#252536", "#28283a"],
        line="#7fa6c9",
        line_opacity=0.14,
    ),
}

seed = int(sys.argv[1])
outdir = sys.argv[2]
r = random.Random(seed)
step = W / COLS

# Odd rows shift half a step so the grid splits into triangles; interior
# vertices are jittered so the mesh looks hand-cut rather than regular.
pts = []
for row in range(ROWS + 1):
    line = []
    for col in range(COLS + 1):
        x = col * step + (step / 2 if row % 2 else 0)
        y = H * row / ROWS
        if 0 < row < ROWS:
            y += r.uniform(-0.3, 0.3) * H / ROWS
            if 0 < col < COLS:
                x += r.uniform(-0.3, 0.3) * step
        line.append((x, y))
    # Wrap: the last vertex must match the first, shifted by W.
    line[-1] = (line[0][0] + W, line[0][1])
    pts.append(line)

tris = []
for row in range(ROWS):
    a, b = pts[row], pts[row + 1]
    for col in range(COLS):
        if row % 2 == 0:
            tris.append((a[col], a[col + 1], b[col]))
            tris.append((a[col + 1], b[col + 1], b[col]))
        else:
            tris.append((a[col], b[col + 1], b[col]))
            tris.append((a[col], a[col + 1], b[col + 1]))


def p(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def path(points):
    return "M" + " ".join(f"{p(x)} {p(y)}" for x, y in points) + "z"


for name, t in themes.items():
    fills = "".join(
        f'<path fill="{r.choice(t["fills"])}" d="{path(tri)}"/>' for tri in tris
    )
    lines = "".join(path(tri) for tri in tris)
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">'
        f"<g>{fills}</g>"
        f'<path d="{lines}" fill="none" stroke="{t["line"]}" stroke-width=".5" '
        f'stroke-opacity="{t["line_opacity"]}" stroke-linejoin="round"/>'
        "</svg>\n"
    )
    with open(f"{outdir}/header-mesh-{name}.svg", "w") as f:
        f.write(svg)
    print(name, len(svg), "bytes")
