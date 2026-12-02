const THEME_KEY = "pix_theme";
const PENDING_KEY = "pix_pending";
const LAST_KEY = "pix_last_greeting";

const GREETINGS = [
  "Hey Anon! Describe it. I'll draw it. No art degree required.",
  "Hey Anon! Your imagination, minus the paintbrush bill.",
  "Hey Anon! Faster than waiting for your designer friend to reply.",
  "Hey Anon! Type a wild idea. I won't judge. Much.",
  "Hey Anon! Cats in space? Cats in space. Go on.",
  "Hey Anon! Turning words into pictures, one prompt at a time.",
  "Hey Anon! Bad at drawing? Same. That's why I exist.",
  "Hey Anon! Dream big. Prompt bigger.",
  "Hey Anon! Slow, but still replies faster than your ex.",
  "Hey Anon! Stick figures welcome. I'll make them look fancy.",
];

const greeting = document.getElementById("greeting");
const promptForm = document.getElementById("prompt-form");
const promptInput = document.getElementById("prompt");
const themeToggle = document.getElementById("theme-toggle");

function pickGreeting() {
  let last = -1;
  try {
    last = parseInt(sessionStorage.getItem(LAST_KEY), 10);
  } catch (e) {}
  let i = Math.floor(Math.random() * GREETINGS.length);
  if (i === last) i = (i + 1) % GREETINGS.length;
  try {
    sessionStorage.setItem(LAST_KEY, String(i));
  } catch (e) {}
  return GREETINGS[i];
}

function goToStudio(text) {
  try {
    sessionStorage.setItem(PENDING_KEY, text);
  } catch (e) {}
  window.location.href = "/studio";
}

promptForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = promptInput.value.trim();
  if (text) goToStudio(text);
});

document.querySelectorAll(".suggestion").forEach((btn) => {
  btn.addEventListener("click", () => goToStudio(btn.dataset.prompt));
});

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

themeToggle.addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(next));
  } catch (e) {}
  applyTheme(next);
});

(function init() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(THEME_KEY));
  } catch (e) {}
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved || (prefersDark ? "dark" : "light"));

  greeting.textContent = pickGreeting();
})();