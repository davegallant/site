// Low-poly mountain ranges whose shared vertices flex gently, so each range
// moves as one connected surface.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const colorScheme = matchMedia("(prefers-color-scheme: dark)");
const palettes = {
  dark: ["#304354", "#3c556b", "#486a81", "#547c95", "#628da6"],
  light: ["#325571", "#3d6581", "#49758e", "#58869d", "#6b97ac"],
};

// Parse palette colors once instead of for every triangle on every frame.
for (const theme of Object.keys(palettes)) {
  palettes[theme] = palettes[theme].map((color) =>
    [1, 3, 5].map((channel) => parseInt(color.slice(channel, channel + 2), 16)),
  );
}

function noise(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// Smooth 1D value noise in [0, 1], for a natural ridge line.
function smoothNoise(x, seed) {
  const i = Math.floor(x);
  const t = x - i;
  const s = t * t * (3 - 2 * t);
  return noise(i, seed) * (1 - s) + noise(i + 1, seed) * s;
}

// Peaks come from folded noise (sharp crests, round valleys) over a broad
// swell, which reads as mountains rather than rolling hills.
function ridgeNoise(x, seed) {
  const broad = smoothNoise(x / 260, seed);
  const crest = 1 - Math.abs(smoothNoise(x / 115, seed + 1) * 2 - 1);
  return broad * 0.4 + crest ** 2 * 0.6;
}

// The far range is taller, calmer and faded toward the page background,
// which reads as depth. Fading by mixing (not alpha) avoids visible seams.
const layers = [
  { seed: 7, top: 0.02, amp: 0.68, fade: 0.55, lift: 0.25, drift: 0.6 },
  { seed: 3, top: 0.22, amp: 0.62, fade: 0, lift: 0, drift: 1 },
];

function background() {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--bg")
    .trim();
  return /^#[0-9a-f]{6}$/i.test(value)
    ? [1, 3, 5].map((channel) =>
        parseInt(value.slice(channel, channel + 2), 16),
      )
    : null;
}

const snow = [226, 236, 244];
const snowLine = 0.3;

function shadeColor(palette, shade) {
  const scaled = Math.max(0, Math.min(1, shade)) * (palette.length - 1);
  const low = Math.floor(scaled);
  const high = Math.min(low + 1, palette.length - 1);
  const blend = scaled - low;
  return palette[low].map((from, channel) =>
    Math.round(from + (palette[high][channel] - from) * blend),
  );
}

document.querySelectorAll(".edge-art canvas").forEach((canvas) => {
  const context = canvas.getContext("2d");
  if (!context) return;
  let visible = false;
  let frame = 0;
  let lastDraw = -Infinity;

  function drawLayer(layer, width, height, size, time, palette, bg) {
    const rowHeight = size * 0.8;
    const columns = Math.ceil(width / size) + 3;
    const rows = Math.max(3, Math.ceil(height / rowHeight) + 1);
    const ridge = (x) =>
      height * (layer.top + layer.amp * (1 - ridgeNoise(x, layer.seed)));
    const driftTime = time * layer.drift;

    // Row 0 sits on the ridge; lower rows are spread evenly down to just
    // past the bottom edge, so peaks get taller facets than valleys.
    const points = [];
    for (let row = 0; row < rows; row++) {
      points[row] = [];
      for (let col = 0; col < columns; col++) {
        const restX = (col - 1 + (row % 2) * 0.5) * size;
        const top = ridge(restX);
        const restY = top + ((height + rowHeight - top) * row) / (rows - 1);
        const phase = noise(col + layer.seed, row) * Math.PI * 2;
        // Keep the silhouette steady; let the interior flex more.
        const sway = row === 0 ? 0.08 : 0.2;
        points[row][col] = {
          row,
          restY,
          x: restX + Math.sin(driftTime * 0.3 + phase) * size * sway,
          y:
            restY +
            Math.cos(driftTime * 0.24 + phase * 1.7) *
              rowHeight *
              (row === 0 ? 0.06 : 0.18),
        };
      }
    }

    function triangle(a, b, c, seed) {
      const x = (a.x + b.x + c.x) / 3;
      const y = (a.y + b.y + c.y) / 3;
      const depth = (a.restY + b.restY + c.restY) / 3 / height;
      const shimmer = Math.sin(x / 180 + y / 90 - time * 0.34);
      // Lighter toward the peaks, alternating facets for a cut-stone look,
      // plus per-facet variation and a slow travelling shimmer.
      const shade =
        0.75 -
        depth * 0.5 +
        (seed % 2) * 0.12 +
        (noise(seed, layer.seed + 3) - 0.5) * 0.3 +
        shimmer * 0.06 +
        layer.lift;
      let rgb = shadeColor(palette, shade);
      // Dust the highest summits with snow.
      const peak = Math.min(a.restY, b.restY, c.restY) / height;
      if (peak < snowLine && Math.min(a.row, b.row, c.row) === 0) {
        const amount = Math.min(1, (snowLine - peak) / 0.12) * 0.55;
        rgb = rgb.map((value, channel) =>
          Math.round(value + (snow[channel] - value) * amount),
        );
      }
      if (bg && layer.fade) {
        rgb = rgb.map((value, channel) =>
          Math.round(value + (bg[channel] - value) * layer.fade),
        );
      }
      context.fillStyle = `rgb(${rgb.join(",")})`;
      context.strokeStyle = context.fillStyle;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.lineTo(c.x, c.y);
      context.closePath();
      context.fill();
      context.stroke();
    }

    context.lineWidth = 0.6;
    for (let row = 0; row < rows - 1; row++) {
      for (let col = 0; col < columns - 1; col++) {
        const a = points[row][col];
        const b = points[row][col + 1];
        const c = points[row + 1][col];
        const d = points[row + 1][col + 1];
        const seed = row * columns + col;
        if (row % 2) {
          triangle(a, b, d, seed * 2);
          triangle(a, d, c, seed * 2 + 1);
        } else {
          triangle(a, b, c, seed * 2);
          triangle(b, d, c, seed * 2 + 1);
        }
      }
    }
  }

  function draw(now) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (!reducedMotion.matches && now - lastDraw < 1000 / 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastDraw = now;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const theme = document.documentElement.dataset.theme;
    const dark = theme === "dark" || (theme !== "light" && colorScheme.matches);
    const palette = palettes[dark ? "dark" : "light"];
    const time = (reducedMotion.matches ? 0 : now / 1000) + 17;
    const size = width < 768 ? 48 : 64;
    const bg = background();
    for (const layer of layers) {
      drawLayer(layer, width, height, size, time, palette, bg);
    }
    if (!reducedMotion.matches) frame = requestAnimationFrame(draw);
  }

  function start() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) start();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }).observe(canvas);
  document.addEventListener("visibilitychange", start);
  window.addEventListener("resize", start);
  reducedMotion.addEventListener("change", start);
  colorScheme.addEventListener("change", start);
  new MutationObserver(start).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
});
