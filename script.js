const STORAGE_KEYS = {
  completed: "bee-completed-lessons-v1",
  focus: "bee-focus-mode-v1",
  motion: "bee-calm-motion-v1",
  contrast: "bee-contrast-mode-v1"
};

const scrollProgress = document.getElementById("scroll-progress");
const lessonCountEl = document.getElementById("lesson-count");
const revealItems = document.querySelectorAll(".reveal");
const tocLinks = document.querySelectorAll(".toc-link");
const backToTopBtn = document.getElementById("back-to-top");
const lessonCards = Array.from(document.querySelectorAll(".lesson"));

const lessonSearchInput = document.getElementById("lesson-search");
const focusToggleBtn = document.getElementById("focus-toggle");
const motionToggleBtn = document.getElementById("motion-toggle");
const contrastToggleBtn = document.getElementById("contrast-toggle");
const completedCountEl = document.getElementById("completed-count");
const currentLessonEl = document.getElementById("current-lesson");

const gateSelect = document.getElementById("gate-select");
const bitButtons = document.querySelectorAll(".bit-toggle");
const outputValueEl = document.getElementById("output-value");
const outputLed = document.getElementById("output-led");
const gateFormulaEl = document.getElementById("gate-formula");
const truthTableBody = document.querySelector("#truth-table tbody");
const gateCards = document.querySelectorAll(".gate-card");

const appState = {
  gate: "AND",
  a: 0,
  b: 0,
  completedLessons: new Set()
};

let setCanvasPaused = null;

const gateFormulaMap = {
  BUFFER: "Formula: A",
  AND: "Formula: A &middot; B",
  OR: "Formula: A + B",
  NAND: "Formula: (A &middot; B)'",
  NOR: "Formula: (A + B)'",
  XOR: "Formula: A'B + AB'",
  XNOR: "Formula: AB + A'B'",
  NOT: "Formula: A'"
};

const gateEval = {
  BUFFER: (a) => a,
  AND: (a, b) => a & b,
  OR: (a, b) => a | b,
  NAND: (a, b) => Number(!(a & b)),
  NOR: (a, b) => Number(!(a | b)),
  XOR: (a, b) => a ^ b,
  XNOR: (a, b) => Number(!(a ^ b)),
  NOT: (a) => Number(!a)
};

function safeReadStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (_error) {
    return null;
  }
}

function safeWriteStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (_error) {
    // Ignore storage write failure to keep UI functional.
  }
}

function updateScrollProgress() {
  if (!scrollProgress) {
    return;
  }

  const scrollTop = window.scrollY;
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const progress = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
  scrollProgress.style.width = `${Math.min(100, Math.max(0, progress))}%`;
}

function animateLessonCount() {
  if (!lessonCountEl) {
    return;
  }

  const target = lessonCards.length;
  const duration = 900;
  const startTime = performance.now();

  function step(now) {
    const elapsed = now - startTime;
    const ratio = Math.min(elapsed / duration, 1);
    lessonCountEl.textContent = String(Math.floor(ratio * target));

    if (ratio < 1) {
      requestAnimationFrame(step);
    } else {
      lessonCountEl.textContent = String(target);
    }
  }

  requestAnimationFrame(step);
}

function setupRevealAnimation() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry, index) => {
        if (entry.isIntersecting) {
          setTimeout(() => {
            entry.target.classList.add("is-visible");
          }, index * 30);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
  );

  revealItems.forEach((item) => observer.observe(item));
}

function setupActiveNav() {
  const targets = Array.from(tocLinks)
    .map((link) => {
      const id = link.getAttribute("href");
      if (!id || !id.startsWith("#")) {
        return null;
      }
      const section = document.querySelector(id);
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if (!targets.length) {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) {
          return;
        }

        targets.forEach(({ link }) => link.classList.remove("active"));
        const active = targets.find(({ section }) => section === entry.target);
        if (active) {
          active.link.classList.add("active");
        }
      });
    },
    {
      threshold: 0.25,
      rootMargin: "-30% 0px -55% 0px"
    }
  );

  targets.forEach(({ section }) => observer.observe(section));
}

function setupBackToTop() {
  if (!backToTopBtn) {
    return;
  }

  backToTopBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function getLessonCode(lesson) {
  const heading = lesson.querySelector("h3");
  if (!heading) {
    return "Topic";
  }

  const match = heading.textContent.match(/^\d+\.\d+/);
  return match ? `Lesson ${match[0]}` : "Lesson";
}

function updateCompletionMetrics() {
  if (!completedCountEl) {
    return;
  }

  completedCountEl.textContent = `${appState.completedLessons.size} / ${lessonCards.length}`;
}

function applyCompletedState(lesson, isComplete) {
  lesson.classList.toggle("is-complete", isComplete);

  const button = lesson.querySelector(".complete-toggle");
  if (button) {
    button.setAttribute("aria-pressed", isComplete ? "true" : "false");
    button.textContent = isComplete ? "Completed" : "Mark Complete";
  }
}

function saveCompletedLessons() {
  safeWriteStorage(STORAGE_KEYS.completed, JSON.stringify(Array.from(appState.completedLessons)));
}

function loadCompletedLessons() {
  const raw = safeReadStorage(STORAGE_KEYS.completed);
  if (!raw) {
    return;
  }

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      appState.completedLessons = new Set(parsed);
    }
  } catch (_error) {
    appState.completedLessons = new Set();
  }
}

function setupLessonTools() {
  lessonCards.forEach((lesson) => {
    const tools = document.createElement("div");
    tools.className = "lesson-tools";

    const badge = document.createElement("span");
    badge.className = "lesson-badge";
    badge.textContent = getLessonCode(lesson);

    const completeButton = document.createElement("button");
    completeButton.type = "button";
    completeButton.className = "complete-toggle";
    completeButton.textContent = "Mark Complete";
    completeButton.setAttribute("aria-pressed", "false");

    completeButton.addEventListener("click", () => {
      const id = lesson.id;
      if (!id) {
        return;
      }

      if (appState.completedLessons.has(id)) {
        appState.completedLessons.delete(id);
      } else {
        appState.completedLessons.add(id);
      }

      applyCompletedState(lesson, appState.completedLessons.has(id));
      updateCompletionMetrics();
      saveCompletedLessons();
    });

    tools.appendChild(badge);
    tools.appendChild(completeButton);
    lesson.prepend(tools);
  });

  lessonCards.forEach((lesson) => {
    const isComplete = appState.completedLessons.has(lesson.id);
    applyCompletedState(lesson, isComplete);
  });

  updateCompletionMetrics();
}

function setupLessonSearch() {
  if (!lessonSearchInput) {
    return;
  }

  lessonSearchInput.addEventListener("input", () => {
    const query = lessonSearchInput.value.trim().toLowerCase();

    lessonCards.forEach((lesson) => {
      if (!query) {
        lesson.classList.remove("filtered-out");
        return;
      }

      const haystack = `${lesson.dataset.title || ""} ${lesson.textContent}`.toLowerCase();
      lesson.classList.toggle("filtered-out", !haystack.includes(query));
    });
  });
}

function setupCurrentLessonIndicator() {
  if (!currentLessonEl || !lessonCards.length) {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const activeEntries = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

      if (!activeEntries.length) {
        return;
      }

      const activeLesson = activeEntries[0].target;
      lessonCards.forEach((lesson) => lesson.classList.remove("current-learning"));
      activeLesson.classList.add("current-learning");

      const heading = activeLesson.querySelector("h3");
      currentLessonEl.textContent = heading ? heading.textContent : "Revision in Progress";
    },
    {
      threshold: [0.25, 0.4, 0.55],
      rootMargin: "-25% 0px -55% 0px"
    }
  );

  lessonCards.forEach((lesson) => observer.observe(lesson));
}

function applyFocusMode(enabled, persist = true) {
  document.body.classList.toggle("focus-mode", enabled);
  if (focusToggleBtn) {
    focusToggleBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
    focusToggleBtn.textContent = enabled ? "Focus Mode ON" : "Focus Mode";
  }

  if (persist) {
    safeWriteStorage(STORAGE_KEYS.focus, enabled ? "1" : "0");
  }
}

function applyCalmMotion(enabled, persist = true) {
  document.body.classList.toggle("calm-motion", enabled);
  if (motionToggleBtn) {
    motionToggleBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
    motionToggleBtn.textContent = enabled ? "Calm Motion ON" : "Calm Motion";
  }

  if (typeof setCanvasPaused === "function") {
    setCanvasPaused(enabled);
  }

  if (persist) {
    safeWriteStorage(STORAGE_KEYS.motion, enabled ? "1" : "0");
  }
}

function applyContrastMode(enabled, persist = true) {
  document.body.classList.toggle("contrast-boost", enabled);
  if (contrastToggleBtn) {
    contrastToggleBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
    contrastToggleBtn.textContent = enabled ? "Contrast ON" : "Contrast Boost";
  }

  if (persist) {
    safeWriteStorage(STORAGE_KEYS.contrast, enabled ? "1" : "0");
  }
}

function setupStudyControls() {
  if (focusToggleBtn) {
    focusToggleBtn.addEventListener("click", () => {
      const isOn = focusToggleBtn.getAttribute("aria-pressed") === "true";
      applyFocusMode(!isOn);
    });
  }

  if (motionToggleBtn) {
    motionToggleBtn.addEventListener("click", () => {
      const isOn = motionToggleBtn.getAttribute("aria-pressed") === "true";
      applyCalmMotion(!isOn);
    });
  }

  if (contrastToggleBtn) {
    contrastToggleBtn.addEventListener("click", () => {
      const isOn = contrastToggleBtn.getAttribute("aria-pressed") === "true";
      applyContrastMode(!isOn);
    });
  }

  applyFocusMode(safeReadStorage(STORAGE_KEYS.focus) === "1", false);
  applyCalmMotion(safeReadStorage(STORAGE_KEYS.motion) === "1", false);
  const savedContrast = safeReadStorage(STORAGE_KEYS.contrast);
  applyContrastMode(savedContrast === null ? true : savedContrast === "1", false);
}

function evaluateGate(gate, a, b) {
  const fn = gateEval[gate] || gateEval.AND;
  return fn(a, b);
}

function getTruthRows(gate) {
  if (gate === "NOT" || gate === "BUFFER") {
    return [
      { a: 0, b: "-", out: evaluateGate(gate, 0, 0) },
      { a: 1, b: "-", out: evaluateGate(gate, 1, 0) }
    ];
  }

  const combos = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1]
  ];

  return combos.map(([a, b]) => ({ a, b, out: evaluateGate(gate, a, b) }));
}

function syncActiveGateCard() {
  gateCards.forEach((card) => {
    const gateName = card.dataset.gate;
    card.classList.toggle("active-gate", gateName === appState.gate);
  });
}

function renderTruthTable() {
  if (!truthTableBody) {
    return;
  }

  const rows = getTruthRows(appState.gate);
  truthTableBody.innerHTML = rows
    .map(({ a, b, out }) => {
      const unaryGate = appState.gate === "NOT" || appState.gate === "BUFFER";
      const active = unaryGate
        ? Number(a) === appState.a
        : Number(a) === appState.a && Number(b) === appState.b;

      return `<tr class="${active ? "active" : ""}"><td>${a}</td><td>${b}</td><td>${out}</td></tr>`;
    })
    .join("");
}

function refreshLab() {
  if (!gateSelect || !outputValueEl || !outputLed || !gateFormulaEl) {
    return;
  }

  const output = evaluateGate(appState.gate, appState.a, appState.b);
  outputValueEl.textContent = String(output);
  outputLed.classList.toggle("on", output === 1);
  gateFormulaEl.innerHTML = gateFormulaMap[appState.gate] || gateFormulaMap.AND;

  bitButtons.forEach((button) => {
    const bit = button.dataset.bit;
    const value = bit === "a" ? appState.a : appState.b;
    button.textContent = `${bit.toUpperCase()}: ${value}`;
    button.dataset.on = value === 1 ? "true" : "false";
  });

  const disableB = appState.gate === "NOT" || appState.gate === "BUFFER";
  const bButton = Array.from(bitButtons).find((button) => button.dataset.bit === "b");
  if (bButton) {
    bButton.disabled = disableB;
    bButton.style.opacity = disableB ? "0.5" : "1";
    bButton.style.cursor = disableB ? "not-allowed" : "pointer";
  }

  gateSelect.value = appState.gate;
  renderTruthTable();
  syncActiveGateCard();
}

function setupLogicLab() {
  if (!gateSelect || !bitButtons.length) {
    return;
  }

  appState.gate = gateSelect.value || "AND";

  gateSelect.addEventListener("change", (event) => {
    appState.gate = event.target.value;
    refreshLab();
  });

  bitButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const bit = button.dataset.bit;
      if (!bit) {
        return;
      }

      if (bit === "b" && (appState.gate === "NOT" || appState.gate === "BUFFER")) {
        return;
      }

      appState[bit] = appState[bit] === 1 ? 0 : 1;
      refreshLab();
    });
  });

  gateCards.forEach((card) => {
    card.addEventListener("click", () => {
      const gateName = card.dataset.gate;
      if (!gateName) {
        return;
      }

      appState.gate = gateName;
      refreshLab();
      document.getElementById("logic-lab")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  refreshLab();
}

function setupCanvasBackground() {
  const canvas = document.getElementById("bg-canvas");
  if (!canvas) {
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  const pointer = { x: -9999, y: -9999 };
  let width = 0;
  let height = 0;
  let nodes = [];
  let paused = false;
  let phase = 0;

  function setPaused(value) {
    paused = value;
  }

  setCanvasPaused = setPaused;

  function setCanvasSize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.8);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.min(120, Math.max(40, Math.floor((width * height) / 24000)));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.42,
      r: Math.random() * 1.6 + 0.4
    }));
  }

  function drawFrame() {
    if (paused) {
      requestAnimationFrame(drawFrame);
      return;
    }

    phase += 0.014;
    ctx.clearRect(0, 0, width, height);

    if (pointer.x > -5000) {
      const glow = ctx.createRadialGradient(pointer.x, pointer.y, 6, pointer.x, pointer.y, 170);
      glow.addColorStop(0, "rgba(97, 246, 234, 0.22)");
      glow.addColorStop(0.55, "rgba(97, 246, 234, 0.06)");
      glow.addColorStop(1, "rgba(97, 246, 234, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 170, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      node.x += node.vx;
      node.y += node.vy;

      if (node.x < 0 || node.x > width) {
        node.vx *= -1;
      }
      if (node.y < 0 || node.y > height) {
        node.vy *= -1;
      }

      const dxPointer = node.x - pointer.x;
      const dyPointer = node.y - pointer.y;
      const pointerDistance = Math.sqrt(dxPointer * dxPointer + dyPointer * dyPointer);
      if (pointerDistance < 120) {
        node.vx += dxPointer * 0.00002;
        node.vy += dyPointer * 0.00002;
      }

      const pulse = 0.55 + 0.45 * Math.sin(phase * 2 + i * 0.42);
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r + pulse * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(148, 222, 255, ${0.36 + pulse * 0.34})`;
      ctx.fill();

      for (let j = i + 1; j < nodes.length; j += 1) {
        const neighbor = nodes[j];
        const dx = node.x - neighbor.x;
        const dy = node.y - neighbor.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 110) {
          const alpha = (1 - dist / 110) * (0.2 + pulse * 0.2);
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(neighbor.x, neighbor.y);
          ctx.strokeStyle = `rgba(53, 239, 221, ${alpha})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(drawFrame);
  }

  window.addEventListener("resize", setCanvasSize);
  window.addEventListener("pointermove", (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  window.addEventListener("pointerleave", () => {
    pointer.x = -9999;
    pointer.y = -9999;
  });

  setCanvasSize();
  drawFrame();
}

window.addEventListener("scroll", updateScrollProgress, { passive: true });
window.addEventListener("load", () => {
  updateScrollProgress();
  loadCompletedLessons();
  setupLessonTools();
  setupLessonSearch();
  setupCurrentLessonIndicator();
  animateLessonCount();
  setupRevealAnimation();
  setupActiveNav();
  setupBackToTop();
  setupLogicLab();
  setupCanvasBackground();
  setupStudyControls();
});
