// app.js
const $ = (s) => document.querySelector(s);

// canvas
const canvas = $("#preview");
const ctx = canvas.getContext("2d");

// user interface :nerd:
const selects = {
  head: $("#headSelect"),
  hair: $("#hairSelect"),
  brows: $("#browSelect"),
  eyes: $("#eyeSelect"),
  mouth: $("#mouthSelect"),
  accessory: $("#accessorySelect"),
};
const colors = {
  skin: $("#skinColor"),
  hair: $("#hairColor"),
  brow: $("#browColor"),
  eye: $("#eyeColor"),
  mouth: $("#mouthColor"),
  accessory: $("#accessoryColor"),
};
const bgToggle = $("#bgToggle");
const bgColor = $("#bgColor");
const exportSize = $("#exportSize");

let MANIFEST = null;
const IMG_CACHE = new Map();

// utilities (cs2)
function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return { r: 0, g: 0, b: 0 };
  return {
    r: parseInt(m[1], 16),
    g: parseInt(m[2], 16),
    b: parseInt(m[3], 16),
  };
}
function loadImage(src) {
  if (IMG_CACHE.has(src)) return IMG_CACHE.get(src);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
  IMG_CACHE.set(src, p);
  return p;
}

// light recolor, aka, let the user make something unique
function recolorLightToColor(
  imageData,
  targetHex,
  minBrightness = 0.18,
  blackCutoff = 24
) {
  const { data } = imageData;
  const { r: R, g: G, b: B } = hexToRgb(targetHex);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2],
      a = data[i + 3];
    if (a === 0) continue;
    const avg = (r + g + b) / 3;
    if (avg <= blackCutoff) continue;
    const brightness = avg / 255;
    if (brightness >= minBrightness) {
      data[i] = Math.round(R * brightness);
      data[i + 1] = Math.round(G * brightness);
      data[i + 2] = Math.round(B * brightness);
      // alpha unchanged
    }
  }
  return imageData;
}

function clearCanvas() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function drawBackground() {
  if (!bgToggle.checked) return;
  ctx.fillStyle = bgColor.value;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function optionize(select, items) {
  select.innerHTML = "";
  for (const it of items) {
    const opt = document.createElement("option");
    opt.value = it.id;
    opt.textContent = it.name;
    opt.dataset.file = it.file;
    opt.dataset.mode = it.mode || "white";
    select.appendChild(opt);
  }
}

// layers
async function drawLayer(select, colorPicker) {
  const opt = select.selectedOptions[0];
  const file = opt?.dataset.file;
  const mode = opt?.dataset.mode || "white";
  if (!file) return;

  const img = await loadImage(file);
  const off = new OffscreenCanvas(canvas.width, canvas.height);
  const octx = off.getContext("2d");
  octx.clearRect(0, 0, canvas.width, canvas.height);
  octx.drawImage(img, 0, 0, canvas.width, canvas.height);

  if (mode === "white") {
    const data = octx.getImageData(0, 0, canvas.width, canvas.height);
    recolorLightToColor(
      data,
      colorPicker.value,
      0.18 /* min brightness */,
      24 /* black cutoff */
    );
    octx.putImageData(data, 0, 0);
  }

  ctx.drawImage(off, 0, 0);
}

async function render() {
  clearCanvas();

  // bg first
  await drawBackgroundLayer();

  // avatar layer order
  await drawLayer(selects.head, colors.skin);
  await drawLayer(selects.hair, colors.hair);
  await drawLayer(selects.brows, colors.brow);
  await drawLayer(selects.eyes, colors.eye);
  await drawLayer(selects.mouth, colors.mouth);
  await drawLayer(selects.accessory, colors.accessory);

  saveState();
}

// randomization
function randomFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomizeAll() {
  if (MANIFEST.background?.length) {
    bgSelect.value = randomFrom(MANIFEST.background).id;
  }
  selects.head.value = randomFrom(MANIFEST.head).id;
  selects.hair.value = randomFrom(MANIFEST.hair).id;
  selects.brows.value = randomFrom(MANIFEST.brows).id;
  selects.eyes.value = randomFrom(MANIFEST.eyes).id;
  selects.mouth.value = randomFrom(MANIFEST.mouth).id;
  selects.accessory.value = randomFrom(MANIFEST.accessory).id;

  // colors are determined by a randomhex
  colors.skin.value = randomHex();
  colors.hair.value = randomHex();
  colors.brow.value = randomHex();
  colors.eye.value = randomHex();
  colors.mouth.value = randomHex();
  colors.accessory.value = randomHex();

  bgTint.value = randomHex();

  // background enabled by default
  bgEnable.checked = true;
}

// save to localstorage, needs testing.
const LS_KEY = "goober_state_v2";

function saveState() {
  const state = {
    bg: {
      id: bgSelect.value,
      tint: bgTint.value,
      enabled: bgEnable.checked,
    },
    picks: {
      head: selects.head.value,
      hair: selects.hair.value,
      brows: selects.brows.value,
      eyes: selects.eyes.value,
      mouth: selects.mouth.value,
      accessory: selects.accessory.value,
    },
    colors: {
      skin: colors.skin.value,
      hair: colors.hair.value,
      brow: colors.brow.value,
      eye: colors.eye.value,
      mouth: colors.mouth.value,
      accessory: colors.accessory.value,
    },
  };
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch {}
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY));
  } catch {
    return null;
  }
}

function applyState(state) {
  if (!state) return;
  const setIf = (sel, id, list) => {
    if (list?.some((x) => x.id === id)) sel.value = id;
  };

  if (state.bg) {
    setIf(bgSelect, state.bg.id, MANIFEST.background);
    if (state.bg.tint) bgTint.value = state.bg.tint;
    bgEnable.checked = !!state.bg.enabled;
  }

  const p = state.picks || {};
  setIf(selects.head, p.head, MANIFEST.head);
  setIf(selects.hair, p.hair, MANIFEST.hair);
  setIf(selects.brows, p.brows, MANIFEST.brows);
  setIf(selects.eyes, p.eyes, MANIFEST.eyes);
  setIf(selects.mouth, p.mouth, MANIFEST.mouth);
  setIf(selects.accessory, p.accessory, MANIFEST.accessory);

  const c = state.colors || {};
  if (c.skin) colors.skin.value = c.skin;
  if (c.hair) colors.hair.value = c.hair;
  if (c.brow) colors.brow.value = c.brow;
  if (c.eye) colors.eye.value = c.eye;
  if (c.mouth) colors.mouth.value = c.mouth;
  if (c.accessory) colors.accessory.value = c.accessory;
}

// init
async function init() {
  const res = await fetch("manifest.json", { cache: "no-cache" });
  MANIFEST = await res.json();

  optionize(bgSelect, MANIFEST.background || []);
  optionize(selects.head, MANIFEST.head);
  optionize(selects.hair, MANIFEST.hair);
  optionize(selects.brows, MANIFEST.brows);
  optionize(selects.eyes, MANIFEST.eyes);
  optionize(selects.mouth, MANIFEST.mouth);
  optionize(selects.accessory, MANIFEST.accessory);

  // always start fresh random each load (conflicts with cookie storage)
  // will be turned into a button someday soon.
  randomizeAll();

  // (hey) Listen(!)ers
  [bgSelect, bgTint, bgEnable].forEach((el) =>
    el.addEventListener("change", render)
  );
  Object.values(selects).forEach((s) => s.addEventListener("change", render));
  Object.values(colors).forEach((c) => c.addEventListener("input", render));

  $("#randomBtn").addEventListener("click", () => {
    randomizeAll();
    render();
  });

  $("#loadBtn").addEventListener("click", async () => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "application/json";
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        applyState(data);
        render();
      } catch {
        alert("Invalid JSON");
      }
    };
    inp.click();
  });

  $("#exportBtn").addEventListener("click", () => {
    const size = Math.max(128, parseInt(exportSize.value, 10) || 1024);
    const out = document.createElement("canvas");
    out.width = size;
    out.height = size;
    const octx = out.getContext("2d");

    // bg
    if (bgToggle.checked) {
      octx.fillStyle = bgColor.value;
      octx.fillRect(0, 0, size, size);
    }

    const drawExportBackground = async () => {
      if (!bgEnable.checked) return;
      const opt = bgSelect.selectedOptions[0];
      const file = opt?.dataset.file;
      const mode = opt?.dataset.mode || "none";
      if (!file) return;
      const img = await loadImage(file);

      const off = new OffscreenCanvas(size, size);
      const offCtx = off.getContext("2d");
      offCtx.drawImage(img, 0, 0, size, size);
      if (mode === "white") {
        const data = offCtx.getImageData(0, 0, size, size);
        recolorLightToColor(data, bgTint.value, 0.18, 24);
        offCtx.putImageData(data, 0, 0);
      }
      octx.drawImage(off, 0, 0);
    };

    const drawExportLayer = async (select, colorPicker) => {
      const opt = select.selectedOptions[0];
      const file = opt?.dataset.file;
      const mode = opt?.dataset.mode || "white";
      if (!file) return;
      const img = await loadImage(file);

      const off = new OffscreenCanvas(size, size);
      const offCtx = off.getContext("2d");
      offCtx.drawImage(img, 0, 0, size, size);
      if (mode === "white") {
        const data = offCtx.getImageData(0, 0, size, size);
        recolorLightToColor(data, colorPicker.value, 0.18, 24);
        offCtx.putImageData(data, 0, 0);
      }
      octx.drawImage(off, 0, 0);
    };

    (async () => {
      await drawExportBackground();
      await drawExportLayer(selects.head, colors.skin);
      await drawExportLayer(selects.hair, colors.hair);
      await drawExportLayer(selects.brows, colors.brow);
      await drawExportLayer(selects.eyes, colors.eye);
      await drawExportLayer(selects.mouth, colors.mouth);
      await drawExportLayer(selects.accessory, colors.accessory);

      out.toBlob((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "goober.png";
        a.click();
        URL.revokeObjectURL(a.href);
      }, "image/png");
    })();
  });

  render();
}
const bgSelect = $("#bgSelect");
const bgTint = $("#bgTint");
const bgEnable = $("#bgEnable");

function randomHex() {
  return (
    "#" +
    Math.floor(Math.random() * 0xffffff)
      .toString(16)
      .padStart(6, "0")
  );
}

async function drawBackgroundLayer() {
  if (!bgEnable.checked) return;
  const opt = bgSelect.selectedOptions[0];
  const file = opt?.dataset.file;
  const mode = opt?.dataset.mode || "none";
  if (!file) return;

  const img = await loadImage(file);
  const off = new OffscreenCanvas(canvas.width, canvas.height);
  const octx = off.getContext("2d");
  octx.clearRect(0, 0, canvas.width, canvas.height);
  octx.drawImage(img, 0, 0, canvas.width, canvas.height);

  if (mode === "white") {
    const data = octx.getImageData(0, 0, canvas.width, canvas.height);
    recolorLightToColor(data, bgTint.value, 0.18, 24);
    octx.putImageData(data, 0, 0);
  }

  ctx.drawImage(off, 0, 0);
}

init().catch((err) => {
  console.error(err);
  alert("failed to load :(");
});
