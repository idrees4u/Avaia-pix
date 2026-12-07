const THEME_KEY = "pix_theme";
const STYLE_KEY = "pix_style";
const PENDING_KEY = "pix_pending";
const DB_NAME = "avaia_pix";
const STORE = "images";
const MAX_ITEMS = 30;

const STYLE_LABELS = {
  none: "Default",
  realistic: "Realistic",
  anime: "Anime",
  digital: "Digital art",
  watercolor: "Watercolor",
  "3d": "3D render",
  pixel: "Pixel art",
};

const ICON_TRASH =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';

const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("overlay");
const openSide = document.getElementById("open-side");
const closeSide = document.getElementById("close-side");
const newImageBtn = document.getElementById("new-image");
const galleryEl = document.getElementById("gallery");
const themeToggle = document.getElementById("theme-toggle");
const themeLabel = document.getElementById("theme-label");
const hero = document.getElementById("hero");
const stage = document.getElementById("stage");
const loadingEl = document.getElementById("loading");
const resultEl = document.getElementById("result");
const resultImg = document.getElementById("result-img");
const resultCaption = document.getElementById("result-caption");
const errorEl = document.getElementById("error");
const downloadBtn = document.getElementById("download");
const regenBtn = document.getElementById("regen");
const form = document.getElementById("gen-form");
const promptInput = document.getElementById("prompt");
const genBtn = document.getElementById("gen-btn");
const stylesEl = document.getElementById("styles");

let items = [];
let current = null;
let style = "none";
let busy = false;

/* ---------- small storage helpers ---------- */
function getPref(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (e) {
    return null;
  }
}

function setPref(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}

/* ---------- IndexedDB (gallery) ---------- */
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB not available"));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function run(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const request = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(request.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

const dbAll = () => run("readonly", (s) => s.getAll());
const dbPut = (item) => run("readwrite", (s) => s.put(item));
const dbDel = (id) => run("readwrite", (s) => s.delete(id));

/* ---------- views ---------- */
function showHero() {
  current = null;
  hero.hidden = false;
  stage.hidden = true;
  renderGallery();
}

function showLoading() {
  hero.hidden = true;
  stage.hidden = false;
  loadingEl.hidden = false;
  resultEl.hidden = true;
  errorEl.hidden = true;
}

function showError(message) {
  hero.hidden = true;
  stage.hidden = false;
  loadingEl.hidden = true;
  resultEl.hidden = true;
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function show(item) {
  current = item;
  hero.hidden = true;
  stage.hidden = false;
  loadingEl.hidden = true;
  errorEl.hidden = true;
  resultEl.hidden = false;
  resultImg.src = item.image;
  resultImg.alt = item.prompt;
  const label = item.style && item.style !== "none" ? " \u00B7 " + STYLE_LABELS[item.style] : "";
  resultCaption.textContent = item.prompt + label;
  renderGallery();
}

function renderGallery() {
  galleryEl.innerHTML = "";

  if (!items.length) {
    const p = document.createElement("p");
    p.className = "gallery-empty";
    p.textContent = "Your images will appear here.";
    galleryEl.appendChild(p);
    return;
  }

  items.forEach((item) => {
    const box = document.createElement("div");
    box.className = "thumb" + (current && current.id === item.id ? " active" : "");

    const open = document.createElement("button");
    open.className = "thumb-open";
    open.setAttribute("aria-label", "Open image: " + item.prompt);
    const img = document.createElement("img");
    img.src = item.image;
    img.alt = "";
    img.loading = "lazy";
    open.appendChild(img);
    open.addEventListener("click", () => {
      show(item);
      closeSidebar();
    });

    const del = document.createElement("button");
    del.className = "thumb-del";
    del.setAttribute("aria-label", "Delete image");
    del.innerHTML = ICON_TRASH;
    del.addEventListener("click", () => removeItem(item.id));

    box.append(open, del);
    galleryEl.appendChild(box);
  });
}

/* ---------- gallery data ---------- */
function loadGallery() {
  return dbAll()
    .then((list) => {
      items = (list || []).sort((a, b) => b.created - a.created);
    })
    .catch(() => {
      items = [];
    })
    .then(renderGallery);
}

function saveItem(item) {
  dbPut(item).catch(() => {});
  while (items.length > MAX_ITEMS) {
    const old = items.pop();
    dbDel(old.id).catch(() => {});
  }
}

function removeItem(id) {
  items = items.filter((i) => i.id !== id);
  dbDel(id).catch(() => {});
  if (current && current.id === id) {
    if (items.length) show(items[0]);
    else showHero();
  } else {
    renderGallery();
  }
}

/* ---------- generating ---------- */
async function generate(prompt, styleKey) {
  prompt = prompt.trim();
  if (busy || !prompt) return;

  busy = true;
  genBtn.disabled = true;
  showLoading();

  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: prompt, style: styleKey }),
    });

    let data = {};
    try {
      data = await res.json();
    } catch (e) {}

    if (!res.ok || !data.image) {
      throw new Error(data.error || "Something went wrong. Try again.");
    }

    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      prompt: prompt,
      style: styleKey,
      image: data.image,
      created: Date.now(),
    };
    items.unshift(item);
    saveItem(item);
    show(item);
    promptInput.value = "";
    promptInput.style.height = "auto";
    promptInput.style.overflowY = "hidden";
  } catch (err) {
    showError(
      err instanceof TypeError
        ? "Network problem. Check your connection and try again."
        : err.message
    );
  }

  busy = false;
  genBtn.disabled = false;
}

/* The prompt box is a <textarea>, so Enter inserts a new line by
   default — it never generates. Generating happens only from the
   generate button (form submit). The box grows with the text, up
   to about 6 lines, then scrolls inside itself. */
function autoGrow() {
  promptInput.style.height = "auto";
  promptInput.style.height = Math.min(promptInput.scrollHeight, 160) + "px";
  /* Only show the scrollbar once the text is tall enough to
     actually scroll — otherwise it sits there on an empty box. */
  promptInput.style.overflowY = promptInput.scrollHeight > 160 ? "auto" : "hidden";
}
promptInput.addEventListener("input", autoGrow);

form.addEventListener("submit", (e) => {
  e.preventDefault();
  generate(promptInput.value, style);
});

document.querySelectorAll(".suggestion").forEach((btn) => {
  btn.addEventListener("click", () => generate(btn.dataset.prompt, style));
});

regenBtn.addEventListener("click", () => {
  if (current) generate(current.prompt, current.style);
});

downloadBtn.addEventListener("click", () => {
  if (!current) return;
  const a = document.createElement("a");
  a.href = current.image;
  a.download = "avaia-pix-" + current.id + ".jpg";
  document.body.appendChild(a);
  a.click();
  a.remove();
});

/* ---------- styles ---------- */
function setStyle(key) {
  if (!STYLE_LABELS[key]) key = "none";
  style = key;
  setPref(STYLE_KEY, key);
  stylesEl.querySelectorAll(".style-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.style === key);
  });
}

stylesEl.addEventListener("click", (e) => {
  const chip = e.target.closest(".style-chip");
  if (chip) setStyle(chip.dataset.style);
});

/* ---------- sidebar ---------- */
function openSidebar() {
  sidebar.classList.add("open");
  overlay.classList.add("show");
  openSide.classList.add("is-hidden");
  openSide.setAttribute("aria-expanded", "true");
}

function closeSidebar() {
  sidebar.classList.remove("open");
  overlay.classList.remove("show");
  openSide.classList.remove("is-hidden");
  openSide.setAttribute("aria-expanded", "false");
}

openSide.addEventListener("click", openSidebar);
closeSide.addEventListener("click", closeSidebar);
overlay.addEventListener("click", closeSidebar);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSidebar();
});

newImageBtn.addEventListener("click", () => {
  showHero();
  closeSidebar();
  promptInput.focus();
});

/* ---------- theme ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeLabel.textContent = theme === "dark" ? "Light mode" : "Dark mode";
}

themeToggle.addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  setPref(THEME_KEY, next);
  applyTheme(next);
});

/* ---------- init ---------- */
(function init() {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(getPref(THEME_KEY) || (prefersDark ? "dark" : "light"));
  setStyle(getPref(STYLE_KEY) || "none");

  loadGallery().then(() => {
    let pending = null;
    try {
      pending = sessionStorage.getItem(PENDING_KEY);
      sessionStorage.removeItem(PENDING_KEY);
    } catch (e) {}
    if (pending) generate(pending, style);
  });
})();