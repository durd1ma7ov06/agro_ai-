const CAMERA_NAMES = ["left", "front", "right"];

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch((error) => {
      console.warn("Service worker ishlamadi", error);
    });
  });
}

const state = {
  speedLimit: 120,
  activeButtons: new Set(),
  availableCameras: new Set(),
  availablePumpZones: new Set(),
  focusedCamera: null,
  commandSeq: 0,
  commandTtlMs: 1200,
  serverClockOffsetMs: 0,
  activePage: "operator",
  autonomyRunning: false,
  turnBusy: false,
  manualSprayActive: false,
  manualSprayDesired: false,
  sprayLatchActive: false,
  sprayLatchDesired: false,
  sprayLatchPending: false,
  diagnosticsHistory: JSON.parse(localStorage.getItem("agro_diagnostics_history")) || [],
};

const chartState = {
  history: Array(10).fill(null).map((_, i) => ({
    time: -9 + i,
    left: 0,
    front: 0,
    right: 0
  }))
};

const TURN_FACTOR = 1.15;
const DRIVE_KEEPALIVE_MS = 250;
const DEFAULT_COMMAND_TTL_MS = 1200;
const COMMAND_TIMEOUT_GRACE_MS = 250;
const MANUAL_SPRAY_KEEPALIVE_MS = 350;
const TURN_SETTLE_MS = 180;
const DEFAULT_SEGMENTS = [
  { label: "Chel ustida oldinga", left: 0.55, right: 0.55, meters: 7.0 },
  { label: "Joyida burilish", left: -0.45, right: 0.45, seconds: 1.1 },
];
const FIELD_PRESET_POINTS = [
  { x: 0.14, y: 0.18 },
  { x: 0.83, y: 0.12 },
  { x: 0.9, y: 0.72 },
  { x: 0.63, y: 0.85 },
  { x: 0.18, y: 0.78 },
];
let driveHoldTimer = null;
let manualSprayHeartbeatTimer = null;
const manualSprayPointerIds = new Set();
const fieldPlanner = {
  points: [],
  routeRows: [],
  pathPoints: [],
  dragIndex: null,
  demoRunning: false,
  demoProgress: 0,
  lastFrameAt: 0,
  animationFrame: null,
};

const elements = {
  esp32Badge: document.getElementById("esp32Badge"),
  motionBadge: document.getElementById("motionBadge"),
  modeBadge: document.getElementById("modeBadge"),
  operatorEsp32Badge: document.getElementById("operatorEsp32Badge"),
  operatorCameraBadge: document.getElementById("operatorCameraBadge"),
  operatorMotionBadge: document.getElementById("operatorMotionBadge"),
  operatorPage: document.getElementById("operatorPage"),
  autonomyPage: document.getElementById("autonomyPage"),
  diagnosticsPage: document.getElementById("diagnosticsPage"),
  operatorPageButton: document.getElementById("operatorPageButton"),
  autonomyPageButton: document.getElementById("autonomyPageButton"),
  diagnosticsPageButton: document.getElementById("diagnosticsPageButton"),
  cameraPanel: document.getElementById("cameraPanel"),
  cameraCards: Array.from(document.querySelectorAll(".camera-card")),
  speedValue: document.getElementById("speedValue"),
  speedSlider: document.getElementById("speedSlider"),
  manualSprayButton: document.getElementById("manualSprayButton"),
  sprayLatchButton: document.getElementById("sprayLatchButton"),
  sprayLatchLabel: document.getElementById("sprayLatchLabel"),
  stopButton: document.getElementById("stopButton"),
  autoSprayToggle: document.getElementById("autoSprayToggle"),
  turnLeftButton: document.getElementById("turnLeftButton"),
  turnRightButton: document.getElementById("turnRightButton"),
  turnLeft90Button: document.getElementById("turnLeft90Button"),
  turnRight90Button: document.getElementById("turnRight90Button"),
  forwardButton: document.getElementById("forwardButton"),
  backwardButton: document.getElementById("backwardButton"),
  warningsList: document.getElementById("warningsList"),
  diagEsp32: document.getElementById("diagEsp32"),
  esp32Metric: document.getElementById("esp32Metric"),
  speedMetric: document.getElementById("speedMetric"),
  autoSprayMetric: document.getElementById("autoSprayMetric"),
  lastSprayMetric: document.getElementById("lastSprayMetric"),
  leftPumpState: document.getElementById("leftPumpState"),
  frontPumpState: document.getElementById("frontPumpState"),
  rightPumpState: document.getElementById("rightPumpState"),
  leftCameraBadge: document.getElementById("leftCameraBadge"),
  frontCameraBadge: document.getElementById("frontCameraBadge"),
  rightCameraBadge: document.getElementById("rightCameraBadge"),
  leftCameraMeta: document.getElementById("leftCameraMeta"),
  frontCameraMeta: document.getElementById("frontCameraMeta"),
  rightCameraMeta: document.getElementById("rightCameraMeta"),
  leftCameraStream: document.getElementById("leftCameraStream"),
  frontCameraStream: document.getElementById("frontCameraStream"),
  rightCameraStream: document.getElementById("rightCameraStream"),
  diagnosticCameraBadge: document.getElementById("diagnosticCameraBadge"),
  diagnosticFrontStream: document.getElementById("diagnosticFrontStream"),
  diagnosticModelBadge: document.getElementById("diagnosticModelBadge"),
  capturePlantButton: document.getElementById("capturePlantButton"),
  analyzePlantButton: document.getElementById("analyzePlantButton"),
  diagnosticSnapshot: document.getElementById("diagnosticSnapshot"),
  plantDiagnosisResult: document.getElementById("plantDiagnosisResult"),
  plantDiagnosisTitle: document.getElementById("plantDiagnosisTitle"),
  plantDiagnosisText: document.getElementById("plantDiagnosisText"),
  operatorAiBadge: document.getElementById("operatorAiBadge"),
  operatorAiTitle: document.getElementById("operatorAiTitle"),
  operatorAiText: document.getElementById("operatorAiText"),
  diagnosisProblemCell: document.getElementById("diagnosisProblemCell"),
  diagnosisActionCell: document.getElementById("diagnosisActionCell"),
  diagnosisSolutionCell: document.getElementById("diagnosisSolutionCell"),
  missionForm: document.getElementById("missionForm"),
  missionName: document.getElementById("missionName"),
  missionSpeed: document.getElementById("missionSpeed"),
  missionSpeedValue: document.getElementById("missionSpeedValue"),
  missionSegments: document.getElementById("missionSegments"),
  previewPlanButton: document.getElementById("previewPlanButton"),
  startPlanButton: document.getElementById("startPlanButton"),
  stopPlanButton: document.getElementById("stopPlanButton"),
  planStatusMetric: document.getElementById("planStatusMetric"),
  planProgressMetric: document.getElementById("planProgressMetric"),
  planRemainingMetric: document.getElementById("planRemainingMetric"),
  planCurrentMetric: document.getElementById("planCurrentMetric"),
  planPreview: document.getElementById("planPreview"),
  mapSearch: document.getElementById("mapSearch"),
  mapZoom: document.getElementById("mapZoom"),
  updateMapButton: document.getElementById("updateMapButton"),
  satelliteMapFrame: document.getElementById("satelliteMapFrame"),
  plannerSatelliteFrame: document.getElementById("plannerSatelliteFrame"),
  fieldPlannerCanvas: document.getElementById("fieldPlannerCanvas"),
  fieldPointCount: document.getElementById("fieldPointCount"),
  fieldAreaMetric: document.getElementById("fieldAreaMetric"),
  routeRowCount: document.getElementById("routeRowCount"),
  sprayCoverageMetric: document.getElementById("sprayCoverageMetric"),
  rowSpacingSlider: document.getElementById("rowSpacingSlider"),
  rowSpacingValue: document.getElementById("rowSpacingValue"),
  sprayWidthSlider: document.getElementById("sprayWidthSlider"),
  sprayWidthValue: document.getElementById("sprayWidthValue"),
  fieldPresetButton: document.getElementById("fieldPresetButton"),
  clearFieldButton: document.getElementById("clearFieldButton"),
  buildFieldPlanButton: document.getElementById("buildFieldPlanButton"),
  playFieldDemoButton: document.getElementById("playFieldDemoButton"),
  fieldPlannerStatus: document.getElementById("fieldPlannerStatus"),
  pumpCards: Array.from(document.querySelectorAll(".spray-card")),
  myLocationButton: document.getElementById("myLocationButton"),
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function setRangeProgress(element, value = Number(element.value), max = Number(element.max) || 100) {
  const percent = `${clamp((Number(value) / max) * 100, 0, 100)}%`;
  element.style.setProperty("--range-progress", percent);
}

function cameraCardFor(name) {
  return elements.cameraCards.find((card) => card.dataset.cameraCard === name) || null;
}

function renderCameraFocus() {
  const focusedName = state.focusedCamera;
  elements.cameraPanel.classList.toggle("focus-mode", Boolean(focusedName));
  elements.cameraPanel.classList.remove("focus-left", "focus-front", "focus-right");
  if (focusedName) {
    elements.cameraPanel.classList.add(`focus-${focusedName}`);
  }

  elements.cameraCards.forEach((card) => {
    const name = card.dataset.cameraCard;
    const title = card.querySelector("h2")?.textContent || "Kamera";
    const isDisabled = card.classList.contains("camera-disabled");
    const isFocused = focusedName === name;
    const isDimmed = Boolean(focusedName) && !isFocused;
    card.classList.toggle("focused-camera", isFocused);
    card.classList.toggle("dimmed-camera", isDimmed);
    card.setAttribute("aria-pressed", String(isFocused));
    card.setAttribute(
      "aria-label",
      isDisabled
        ? `${title} hozircha mavjud emas`
        : isFocused
          ? `${title} kattalashtirilgan. Oddiy ko'rinishga qaytish uchun qayta bosing.`
          : `${title} ni kattalashtirish`
    );
  });
}

function toggleFocusedCamera(name) {
  const card = cameraCardFor(name);
  if (!card || card.classList.contains("camera-disabled")) return;
  state.focusedCamera = state.focusedCamera === name ? null : name;
  renderCameraFocus();
}

function setCameraAvailability(name, available) {
  const card = cameraCardFor(name);
  if (!card) return;
  card.hidden = !available;
  card.classList.toggle("camera-disabled", !available);
  card.tabIndex = available ? 0 : -1;
  card.setAttribute("aria-disabled", String(!available));
  if (!available && state.focusedCamera === name) {
    state.focusedCamera = null;
  }
}

function throttle(callback, wait) {
  let lastRun = 0;
  let timeoutId = null;
  let lastArgs = null;
  return (...args) => {
    lastArgs = args;
    const now = Date.now();
    const remaining = wait - (now - lastRun);
    if (remaining <= 0) {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      lastRun = now;
      callback(...lastArgs);
    } else if (!timeoutId) {
      timeoutId = setTimeout(() => {
        lastRun = Date.now();
        timeoutId = null;
        callback(...lastArgs);
      }, remaining);
    }
  };
}

async function postJson(url, payload = {}) {
  const ttlMs = Number(state.commandTtlMs || DEFAULT_COMMAND_TTL_MS);
  const stampedPayload = stampRealtimeCommand(payload, ttlMs);
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort();
  }, ttlMs + COMMAND_TIMEOUT_GRACE_MS);

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(stampedPayload),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    return {
      ok: false,
      error: error?.name === "AbortError" ? "request_timeout" : "network_error",
      detail: String(error),
    };
  } finally {
    window.clearTimeout(timeoutId);
  }

  let body = await response.json().catch(() => ({
    ok: false,
    error: "bad_response",
  }));
  if (!body || typeof body !== "object") {
    body = { ok: response.ok, value: body };
  }
  if (!response.ok) body.http_status = response.status;
  return body;
}

async function postJsonRequest(url, payload = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    return {
      ok: false,
      error: error?.name === "AbortError" ? "request_timeout" : "network_error",
      detail: String(error),
    };
  } finally {
    window.clearTimeout(timeoutId);
  }

  let body = await response.json().catch(() => ({
    ok: false,
    error: "bad_response",
  }));
  if (!body || typeof body !== "object") {
    body = { ok: response.ok, value: body };
  }
  if (!response.ok) body.http_status = response.status;
  return body;
}

function serverNowMs() {
  return Math.round(Date.now() + state.serverClockOffsetMs);
}

function stampRealtimeCommand(payload, ttlMs) {
  const sentAtMs = serverNowMs();
  return {
    ...payload,
    seq: payload.seq ?? nextCommandSeq(),
    client_sent_at_ms: sentAtMs,
    expires_at_ms: sentAtMs + ttlMs,
    ttl_ms: ttlMs,
  };
}

function nextCommandSeq() {
  state.commandSeq += 1;
  return state.commandSeq;
}

function canSendManualDrive() {
  return !state.turnBusy && !state.autonomyRunning;
}

function delay(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function setPage(pageName, shouldStop = false) {
  const nextPage = ["autonomy", "diagnostics"].includes(pageName) ? pageName : "operator";
  state.activePage = nextPage;
  document.body.classList.toggle("operator-layout", nextPage === "operator");

  elements.operatorPage.hidden = nextPage !== "operator";
  elements.autonomyPage.hidden = nextPage !== "autonomy";
  elements.diagnosticsPage.hidden = nextPage !== "diagnostics";
  elements.operatorPage.classList.toggle("active-page", nextPage === "operator");
  elements.autonomyPage.classList.toggle("active-page", nextPage === "autonomy");
  elements.diagnosticsPage.classList.toggle("active-page", nextPage === "diagnostics");
  elements.operatorPageButton.classList.toggle("active-tab", nextPage === "operator");
  elements.autonomyPageButton.classList.toggle("active-tab", nextPage === "autonomy");
  elements.diagnosticsPageButton.classList.toggle("active-tab", nextPage === "diagnostics");

  if (shouldStop && nextPage !== "operator") {
    void clearDriveAndStop();
  }
  if (nextPage === "autonomy") {
    window.requestAnimationFrame(resizeFieldPlannerCanvas);
  }
}

elements.operatorPageButton.addEventListener("click", () => {
  history.replaceState(null, "", "#operator");
  setPage("operator");
});

elements.autonomyPageButton.addEventListener("click", () => {
  history.replaceState(null, "", "#autonomy");
  setPage("autonomy", true);
});

elements.diagnosticsPageButton.addEventListener("click", () => {
  history.replaceState(null, "", "#diagnostics");
  setPage("diagnostics", true);
});

window.addEventListener("hashchange", () => {
  const pageName = location.hash === "#diagnostics"
    ? "diagnostics"
    : location.hash === "#autonomy"
      ? "autonomy"
      : "operator";
  setPage(pageName, true);
});

function isEditableTarget(target) {
  return target instanceof HTMLElement && Boolean(target.closest("input, textarea"));
}

function blockSelectionAndCopyUI() {
  document.addEventListener("contextmenu", (event) => {
    if (!isEditableTarget(event.target)) {
      event.preventDefault();
    }
  }, { capture: true });

  document.addEventListener("selectstart", (event) => {
    if (!isEditableTarget(event.target)) {
      event.preventDefault();
    }
  }, { capture: true });

  document.addEventListener("dragstart", (event) => {
    if (!isEditableTarget(event.target)) {
      event.preventDefault();
    }
  }, { capture: true });
}

function getAxes() {
  const horizontal =
    Number(state.activeButtons.has("right")) - Number(state.activeButtons.has("left"));
  const vertical =
    Number(state.activeButtons.has("forward")) - Number(state.activeButtons.has("backward"));
  return { horizontal, vertical };
}

function getDriveValues() {
  const { horizontal, vertical } = getAxes();
  const left = clamp(vertical + horizontal * TURN_FACTOR, -1, 1);
  const right = clamp(vertical - horizontal * TURN_FACTOR, -1, 1);
  return { left, right, horizontal, vertical };
}

function motionLabel(horizontal, vertical) {
  if (horizontal === 0 && vertical === 0) return "stop";
  if (vertical > 0 && horizontal === 0) return "oldinga";
  if (vertical < 0 && horizontal === 0) return "orqaga";
  if (horizontal < 0 && vertical === 0) return "chapga";
  if (horizontal > 0 && vertical === 0) return "o'ngga";
  if (vertical > 0 && horizontal < 0) return "oldinga + chapga";
  if (vertical > 0 && horizontal > 0) return "oldinga + o'ngga";
  if (vertical < 0 && horizontal < 0) return "orqaga + chapga";
  return "orqaga + o'ngga";
}

async function sendDrivePayload(payload) {
  if (!canSendManualDrive()) return;
  try {
    const response = await postJson("/api/control/tank", payload);
    if (response?.applied === "offline") {
      elements.motionBadge.textContent = "Harakat: ESP offline";
      elements.operatorMotionBadge.textContent = "Harakat: ESP offline";
    }
  } catch (error) {
    elements.motionBadge.textContent = `Harakat: server xato`;
    elements.operatorMotionBadge.textContent = "Harakat: server xato";
  }
}

const sendDriveKeepalive = throttle(() => {
  const { left, right, horizontal, vertical } = getDriveValues();
  const label = `Harakat: ${motionLabel(horizontal, vertical)}`;
  elements.motionBadge.textContent = label;
  elements.operatorMotionBadge.textContent = label;
  void sendDrivePayload({
    left,
    right,
    speed_limit: state.speedLimit,
    seq: nextCommandSeq(),
  });
}, 90);

async function sendCurrentDriveState() {
  if (!canSendManualDrive()) return;
  const { left, right, horizontal, vertical } = getDriveValues();
  const label = `Harakat: ${motionLabel(horizontal, vertical)}`;
  elements.motionBadge.textContent = label;
  elements.operatorMotionBadge.textContent = label;

  if (horizontal === 0 && vertical === 0) {
    await postJson("/api/control/stop", { seq: nextCommandSeq() });
    return;
  }

  await sendDrivePayload({
    left,
    right,
    speed_limit: state.speedLimit,
    seq: nextCommandSeq(),
  });
}

function renderSpeed() {
  elements.speedValue.textContent = String(state.speedLimit);
  elements.speedMetric.textContent = String(state.speedLimit);
  setRangeProgress(elements.speedSlider, state.speedLimit, 255);
}

function markButtonActive() {
  elements.turnLeftButton.classList.toggle("active-drive", state.activeButtons.has("left"));
  elements.turnRightButton.classList.toggle("active-drive", state.activeButtons.has("right"));
  elements.forwardButton.classList.toggle("active-drive", state.activeButtons.has("forward"));
  elements.backwardButton.classList.toggle("active-drive", state.activeButtons.has("backward"));
}

function releaseDirection(key) {
  if (state.activeButtons.delete(key)) {
    markButtonActive();
    syncDriveHoldTimer();
    void sendCurrentDriveState();
  }
}

function attachDriveButton(element, key) {
  const activePointers = new Set();

  element.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (!canSendManualDrive()) return;
    activePointers.add(event.pointerId);
    state.activeButtons.add(key);
    element.setPointerCapture(event.pointerId);
    markButtonActive();
    syncDriveHoldTimer();
    void sendCurrentDriveState();
  });

  const release = (event) => {
    activePointers.delete(event.pointerId);
    if (activePointers.size === 0) releaseDirection(key);
  };

  element.addEventListener("pointerup", release);
  element.addEventListener("pointercancel", release);
  element.addEventListener("lostpointercapture", release);
}

function syncDriveHoldTimer() {
  if (state.activeButtons.size > 0) {
    if (!driveHoldTimer) {
      driveHoldTimer = setInterval(() => {
        void sendDriveKeepalive();
      }, DRIVE_KEEPALIVE_MS);
    }
    return;
  }

  if (driveHoldTimer) {
    clearInterval(driveHoldTimer);
    driveHoldTimer = null;
  }
}

function clearDriveAndStop({ force = false } = {}) {
  state.activeButtons.clear();
  markButtonActive();
  syncDriveHoldTimer();
  elements.motionBadge.textContent = "Harakat: stop";
  elements.operatorMotionBadge.textContent = "Harakat: stop";
  if (!force && !canSendManualDrive()) {
    return Promise.resolve({ ok: true, skipped: "autonomy" });
  }
  return postJson("/api/control/stop", { seq: nextCommandSeq() });
}

function setTurnBusy(isBusy) {
  state.turnBusy = isBusy;
  syncTurnButtons();
}

function syncTurnButtons() {
  const disabled = state.turnBusy || state.autonomyRunning;
  elements.turnLeft90Button.disabled = disabled;
  elements.turnRight90Button.disabled = disabled;
}

async function triggerTurn90(direction) {
  if (state.turnBusy) return;
  setTurnBusy(true);
  try {
    await clearDriveAndStop({ force: true });
    await delay(TURN_SETTLE_MS);
    const response = await postJson("/api/control/turn90", { direction });
    if (!response.ok) {
      elements.motionBadge.textContent = `Harakat: ${response.detail || response.error || "turn xato"}`;
      return;
    }
    state.autonomyRunning = true;
    syncTurnButtons();
    elements.motionBadge.textContent = `Harakat: 90° ${direction === "left" ? "chap" : "o'ng"}`;
  } finally {
    window.setTimeout(() => setTurnBusy(false), 250);
  }
}

attachDriveButton(elements.turnLeftButton, "left");
attachDriveButton(elements.turnRightButton, "right");
attachDriveButton(elements.forwardButton, "forward");
attachDriveButton(elements.backwardButton, "backward");

window.addEventListener("blur", () => {
  void clearDriveAndStop();
  manualSprayPointerIds.clear();
  void setManualSpray(false, { force: true });
});

elements.stopButton.addEventListener("click", async () => {
  await Promise.all([
    clearDriveAndStop({ force: true }),
    setManualSpray(false, { force: true }),
    setSprayLatch(false, { force: true }),
  ]);
});

elements.turnLeft90Button.addEventListener("click", async () => {
  await triggerTurn90("left");
});

elements.turnRight90Button.addEventListener("click", async () => {
  await triggerTurn90("right");
});

elements.speedSlider.addEventListener("input", () => {
  state.speedLimit = Number(elements.speedSlider.value);
  renderSpeed();
});

elements.speedSlider.addEventListener("change", async () => {
  await postJson("/api/control/speed", { speed_limit: state.speedLimit });
});

elements.autoSprayToggle.addEventListener("change", async () => {
  await postJson("/api/control/auto-spray", { enabled: elements.autoSprayToggle.checked });
});

function renderManualSprayButton(enabled) {
  elements.manualSprayButton.classList.toggle("spraying", enabled);
  elements.manualSprayButton.setAttribute("aria-pressed", String(enabled));
}

function renderSprayLatchButton(enabled, pending = false) {
  elements.sprayLatchButton.classList.toggle("latched", enabled);
  elements.sprayLatchButton.setAttribute("aria-pressed", String(enabled));
  elements.sprayLatchButton.disabled = pending;
  elements.sprayLatchLabel.textContent = pending
    ? (enabled ? "Sepish ON..." : "Sepish OFF...")
    : (enabled ? "Sepish ON" : "Sepish OFF");
}

function syncManualSprayHeartbeat() {
  if (state.manualSprayDesired) {
    if (!manualSprayHeartbeatTimer) {
      manualSprayHeartbeatTimer = window.setInterval(() => {
        if (state.manualSprayDesired) {
          void sendManualSprayCommand(true, { heartbeat: true });
        }
      }, MANUAL_SPRAY_KEEPALIVE_MS);
    }
    return;
  }

  if (manualSprayHeartbeatTimer) {
    window.clearInterval(manualSprayHeartbeatTimer);
    manualSprayHeartbeatTimer = null;
  }
}

async function sendManualSprayCommand(enabled, { heartbeat = false } = {}) {
  const response = await postJson("/api/control/spray", { enabled });
  if (!response.ok) {
    if (!heartbeat) {
      console.warn("Qo'lda sepish buyrug'i yuborilmadi", response);
    }
    return response;
  }

  if (!response.ignored && state.manualSprayDesired === enabled) {
    state.manualSprayActive = enabled;
    renderManualSprayButton(enabled);
  }
  if (!heartbeat && !response.ignored) {
    elements.motionBadge.textContent = enabled
      ? "Harakat: qo'lda sepish"
      : "Harakat: manual";
  }
  return response;
}

function setManualSpray(enabled, { force = false } = {}) {
  if (!force && state.manualSprayDesired === enabled) {
    return Promise.resolve({ ok: true, skipped: "same_state" });
  }
  state.manualSprayDesired = enabled;
  state.manualSprayActive = enabled;
  renderManualSprayButton(enabled);
  syncManualSprayHeartbeat();
  return sendManualSprayCommand(enabled);
}

elements.manualSprayButton.addEventListener("pointerdown", (event) => {
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();
  manualSprayPointerIds.add(event.pointerId);
  elements.manualSprayButton.setPointerCapture?.(event.pointerId);
  void setManualSpray(true);
});

function releaseManualSprayPointer(event) {
  const hadPointer = manualSprayPointerIds.delete(event.pointerId);
  if (!hadPointer || manualSprayPointerIds.size > 0) return;
  void setManualSpray(false, { force: true });
}

elements.manualSprayButton.addEventListener("pointerup", (event) => {
  releaseManualSprayPointer(event);
});

elements.manualSprayButton.addEventListener("pointercancel", (event) => {
  releaseManualSprayPointer(event);
});

elements.manualSprayButton.addEventListener("lostpointercapture", (event) => {
  releaseManualSprayPointer(event);
});

async function sendSprayLatchCommand(enabled) {
  const response = await postJson("/api/control/spray-latch", { enabled });
  if (!response.ok) {
    console.warn("Latch spray buyrug'i yuborilmadi", response);
  }
  return response;
}

async function setSprayLatch(enabled, { force = false } = {}) {
  if (state.sprayLatchPending && !force) {
    return { ok: false, error: "spray_latch_pending" };
  }
  if (!force && state.sprayLatchDesired === enabled) {
    return { ok: true, skipped: "same_state" };
  }

  const previousDesired = state.sprayLatchDesired;
  const previousActive = state.sprayLatchActive;
  state.sprayLatchDesired = enabled;
  state.sprayLatchActive = enabled;
  state.sprayLatchPending = true;
  renderSprayLatchButton(enabled, true);

  const response = await sendSprayLatchCommand(enabled);
  state.sprayLatchPending = false;
  if (!response.ok || response.ignored) {
    state.sprayLatchDesired = previousDesired;
    state.sprayLatchActive = previousActive;
    renderSprayLatchButton(previousActive, false);
    return response;
  }

  state.sprayLatchDesired = Boolean(response.enabled);
  state.sprayLatchActive = Boolean(response.enabled);
  renderSprayLatchButton(state.sprayLatchActive, false);
  elements.motionBadge.textContent = state.sprayLatchActive
    ? "Harakat: sepish ON"
    : "Harakat: sepish OFF";
  return response;
}

elements.sprayLatchButton.addEventListener("click", async () => {
  await setSprayLatch(!state.sprayLatchDesired);
});

function fieldCanvasFrame() {
  const canvas = elements.fieldPlannerCanvas;
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const width = rect.width > 20 ? rect.width : (canvas.clientWidth || 980);
  const height = rect.height > 20 ? rect.height : (canvas.clientHeight || 560);
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { canvas, context, width, height };
}

function pointToCanvas(point, width, height) {
  return { x: point.x * width, y: point.y * height };
}

function distanceBetween(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function polygonArea(points) {
  if (points.length < 3) return 0;
  let sum = 0;
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    sum += point.x * next.y - next.x * point.y;
  });
  return Math.abs(sum) / 2;
}

function scanlineIntersections(points, y) {
  const intersections = [];
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    const crosses = (point.y <= y && next.y > y) || (next.y <= y && point.y > y);
    if (!crosses) return;
    const ratio = (y - point.y) / (next.y - point.y);
    intersections.push(point.x + ratio * (next.x - point.x));
  });
  return intersections.sort((a, b) => a - b);
}

function buildFieldRouteRows() {
  const frame = fieldCanvasFrame();
  const points = fieldPlanner.points;
  if (!frame || points.length < 3) {
    fieldPlanner.routeRows = [];
    fieldPlanner.pathPoints = [];
    return;
  }

  const yValues = points.map((point) => point.y);
  const minY = Math.max(0.04, Math.min(...yValues));
  const maxY = Math.min(0.96, Math.max(...yValues));
  const spacingNorm = clamp(Number(elements.rowSpacingSlider.value) / frame.height, 0.025, 0.2);
  const rows = [];

  for (let y = minY + spacingNorm * 0.55; y < maxY; y += spacingNorm) {
    const intersections = scanlineIntersections(points, y);
    for (let index = 0; index < intersections.length - 1; index += 2) {
      const left = clamp(intersections[index], 0.04, 0.96);
      const right = clamp(intersections[index + 1], 0.04, 0.96);
      if (right - left < 0.045) continue;
      const reverse = rows.length % 2 === 1;
      rows.push({
        a: { x: reverse ? right : left, y },
        b: { x: reverse ? left : right, y },
      });
    }
  }

  fieldPlanner.routeRows = rows;
  fieldPlanner.pathPoints = rows.flatMap((row) => [row.a, row.b]);
}

function routePathLength(points) {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += distanceBetween(points[index - 1], points[index]);
  }
  return length;
}

function pointAlongRoute(progress) {
  const points = fieldPlanner.pathPoints;
  if (points.length === 0) return null;
  if (points.length === 1) return { point: points[0], angle: 0 };

  const total = Math.max(routePathLength(points), 0.001);
  let target = clamp(progress, 0, 1) * total;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const next = points[index];
    const segmentLength = distanceBetween(previous, next);
    if (target <= segmentLength) {
      const ratio = segmentLength <= 0 ? 0 : target / segmentLength;
      return {
        point: {
          x: previous.x + (next.x - previous.x) * ratio,
          y: previous.y + (next.y - previous.y) * ratio,
        },
        angle: Math.atan2(next.y - previous.y, next.x - previous.x),
      };
    }
    target -= segmentLength;
  }
  const previous = points[points.length - 2];
  const point = points[points.length - 1];
  return { point, angle: Math.atan2(point.y - previous.y, point.x - previous.x) };
}

function drawFieldPolygon(context, width, height) {
  const points = fieldPlanner.points;
  if (points.length === 0) return;

  context.beginPath();
  points.forEach((point, index) => {
    const canvasPoint = pointToCanvas(point, width, height);
    if (index === 0) context.moveTo(canvasPoint.x, canvasPoint.y);
    else context.lineTo(canvasPoint.x, canvasPoint.y);
  });
  if (points.length >= 3) context.closePath();

  context.fillStyle = "rgba(47, 230, 168, 0.12)";
  context.strokeStyle = points.length >= 3 ? "rgba(216, 255, 118, 0.86)" : "rgba(165, 175, 192, 0.64)";
  context.lineWidth = 2;
  context.fill();
  context.stroke();

  points.forEach((point, index) => {
    const canvasPoint = pointToCanvas(point, width, height);
    context.beginPath();
    context.arc(canvasPoint.x, canvasPoint.y, 6, 0, Math.PI * 2);
    context.fillStyle = index === fieldPlanner.dragIndex ? "#17edf6" : "#d8ff76";
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = "rgba(5, 8, 15, 0.9)";
    context.stroke();
  });
}

function drawFieldRoute(context, width, height) {
  if (fieldPlanner.routeRows.length === 0) return;

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.setLineDash([9, 8]);
  context.strokeStyle = "rgba(23, 237, 246, 0.34)";
  context.lineWidth = 2;
  context.beginPath();
  fieldPlanner.pathPoints.forEach((point, index) => {
    const canvasPoint = pointToCanvas(point, width, height);
    if (index === 0) context.moveTo(canvasPoint.x, canvasPoint.y);
    else context.lineTo(canvasPoint.x, canvasPoint.y);
  });
  context.stroke();

  context.setLineDash([]);
  fieldPlanner.routeRows.forEach((row, index) => {
    const a = pointToCanvas(row.a, width, height);
    const b = pointToCanvas(row.b, width, height);
    context.strokeStyle = index % 2 === 0 ? "rgba(216, 255, 118, 0.86)" : "rgba(83, 255, 70, 0.68)";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
  });
  context.restore();
}

function drawFieldBackground(context, width, height) {
  context.clearRect(0, 0, width, height);

  const shade = context.createLinearGradient(0, 0, width, height);
  shade.addColorStop(0, "rgba(4, 13, 10, 0.18)");
  shade.addColorStop(0.52, "rgba(5, 8, 15, 0.10)");
  shade.addColorStop(1, "rgba(2, 5, 10, 0.28)");
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);

  context.save();
  context.strokeStyle = "rgba(216, 255, 118, 0.12)";
  context.lineWidth = 1;
  const spacing = 28;
  for (let x = -height; x < width + height; x += spacing) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x + height, height);
    context.stroke();
  }
  context.strokeStyle = "rgba(23, 237, 246, 0.08)";
  for (let y = 22; y < height; y += 28) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.restore();

  // Draw TDIU stadium badge overlay
  context.save();
  context.fillStyle = "rgba(16, 27, 20, 0.75)";
  context.strokeStyle = "rgba(47, 230, 168, 0.35)";
  context.lineWidth = 1.5;
  context.beginPath();
  if (context.roundRect) {
    context.roundRect(15, 15, 340, 52, 10);
  } else {
    context.rect(15, 15, 340, 52);
  }
  context.fill();
  context.stroke();

  context.fillStyle = "#17edf6";
  context.font = "bold 11px Sora, sans-serif";
  context.fillText("📍 TDIU AQLLI AGRO-POLIGONI", 25, 32);

  context.fillStyle = "rgba(255, 255, 255, 0.65)";
  context.font = "9px Sora, sans-serif";
  context.fillText("Toshkent Davlat Iqtisodiyot Universiteti Tajriba Maydoni", 25, 48);
  context.restore();
}

function drawRover(context, width, height) {
  const progress = fieldPlanner.demoRunning ? fieldPlanner.demoProgress : (state.autonomyRunning ? state.autonomyProgress : 0);
  const current = pointAlongRoute(progress);
  if (!current) return;
  const point = pointToCanvas(current.point, width, height);
  const angle = current.angle;
  const pulse = performance.now() / 1000;

  if (fieldPlanner.demoRunning || state.autonomyRunning) {
    context.save();
    context.globalCompositeOperation = "screen";
    for (let index = 0; index < 18; index += 1) {
      const fan = (index / 17 - 0.5) * 1.25;
      const wave = Math.sin(pulse * 7 + index * 1.7) * 5;
      const distance = 18 + (index % 6) * 9 + wave;
      const sprayAngle = angle + Math.PI + fan;
      const x = point.x + Math.cos(sprayAngle) * distance;
      const y = point.y + Math.sin(sprayAngle) * distance;
      context.beginPath();
      context.arc(x, y, 2.2 + (index % 3), 0, Math.PI * 2);
      context.fillStyle = `rgba(23, 237, 246, ${0.18 + (index % 4) * 0.04})`;
      context.fill();
    }
    context.restore();
  }

  context.save();
  context.translate(point.x, point.y);
  context.rotate(angle);
  context.fillStyle = "#07100b";
  context.strokeStyle = "#d8ff76";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect?.(-13, -9, 26, 18, 6);
  if (!context.roundRect) {
    context.rect(-13, -9, 26, 18);
  }
  context.fill();
  context.stroke();
  context.fillStyle = "#d8ff76";
  context.beginPath();
  context.moveTo(15, 0);
  context.lineTo(4, -6);
  context.lineTo(4, 6);
  context.closePath();
  context.fill();
  context.restore();
}

function renderFieldPlannerMetrics() {
  const area = polygonArea(fieldPlanner.points);
  const areaHa = area * 1.35;
  const rowCount = fieldPlanner.routeRows.length;
  const spacing = Number(elements.rowSpacingSlider.value) || 28;
  const sprayWidth = Number(elements.sprayWidthSlider.value) || 22;
  const coverage = rowCount > 0 ? clamp(Math.round((sprayWidth / spacing) * 100), 20, 140) : 0;

  elements.fieldPointCount.textContent = `${fieldPlanner.points.length} nuqta`;
  elements.routeRowCount.textContent = `${rowCount} qator`;
  elements.fieldAreaMetric.textContent = `${areaHa.toFixed(2)} ga`;
  elements.sprayCoverageMetric.textContent = `${coverage}%`;
  elements.rowSpacingValue.textContent = String(spacing);
  elements.sprayWidthValue.textContent = String(sprayWidth);

  if (fieldPlanner.points.length < 3) {
    elements.fieldPlannerStatus.textContent = "Maydon uchun kamida 3 ta nuqta belgilang.";
  } else if (rowCount === 0) {
    elements.fieldPlannerStatus.textContent = "Qator oralig'i juda katta. Qator qiymatini kamaytiring.";
  } else {
    elements.fieldPlannerStatus.textContent = `${rowCount} qatorli sepish yo'li tayyor.`;
  }
}

function drawDiagnosticsOnPlanner(context, width, height) {
  if (!state.diagnosticsHistory || state.diagnosticsHistory.length === 0) return;
  
  state.diagnosticsHistory.forEach((item) => {
    if (!item.coords) return;
    const canvasPoint = pointToCanvas(item.coords, width, height);
    const isHealthy = item.analysis?.status?.toLowerCase() === "healthy";
    
    context.save();
    const pulse = Math.sin(performance.now() / 150) * 0.15 + 0.85;
    context.globalAlpha = pulse;
    
    // Draw glowing aura
    context.beginPath();
    context.arc(canvasPoint.x, canvasPoint.y, isHealthy ? 8 : 12, 0, Math.PI * 2);
    context.fillStyle = isHealthy ? "rgba(83, 255, 70, 0.25)" : "rgba(255, 70, 70, 0.35)";
    context.fill();
    
    // Draw core dot
    context.beginPath();
    context.arc(canvasPoint.x, canvasPoint.y, isHealthy ? 4.5 : 6, 0, Math.PI * 2);
    context.fillStyle = isHealthy ? "#53ff46" : "#ff4646";
    context.fill();
    
    context.lineWidth = 1.5;
    context.strokeStyle = "#ffffff";
    context.stroke();
    context.restore();
  });
}

function drawFieldPlanner() {
  const frame = fieldCanvasFrame();
  if (!frame) return;
  const { context, width, height } = frame;
  drawFieldBackground(context, width, height);
  drawFieldPolygon(context, width, height);
  drawFieldRoute(context, width, height);
  drawDiagnosticsOnPlanner(context, width, height);
  drawRover(context, width, height);
  renderFieldPlannerMetrics();
}

function resizeFieldPlannerCanvas() {
  buildFieldRouteRows();
  drawFieldPlanner();
}

function nearestFieldPoint(point) {
  const frame = fieldCanvasFrame();
  if (!frame) return -1;
  const threshold = 18 / Math.max(frame.width, frame.height);
  let nearestIndex = -1;
  let nearestDistance = Infinity;
  fieldPlanner.points.forEach((candidate, index) => {
    const distance = distanceBetween(candidate, point);
    if (distance < threshold && distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestIndex;
}

function eventToFieldPoint(event) {
  const rect = elements.fieldPlannerCanvas.getBoundingClientRect();
  return {
    x: clamp((event.clientX - rect.left) / Math.max(rect.width, 1), 0.03, 0.97),
    y: clamp((event.clientY - rect.top) / Math.max(rect.height, 1), 0.03, 0.97),
  };
}

function rebuildFieldPlanner() {
  buildFieldRouteRows();
  drawFieldPlanner();
}

function loadFieldPreset() {
  fieldPlanner.points = FIELD_PRESET_POINTS.map((point) => ({ ...point }));
  fieldPlanner.demoProgress = 0;
  rebuildFieldPlanner();
}

function generatedSegmentsFromField() {
  if (fieldPlanner.routeRows.length === 0) return DEFAULT_SEGMENTS;
  const visualMeters = 32;
  const segments = [];
  fieldPlanner.routeRows.forEach((row, index) => {
    const rowMeters = clamp(distanceBetween(row.a, row.b) * visualMeters, 1.5, 80);
    const pump = index % 2 === 0 ? "left" : "right";
    segments.push({
      label: `Qator ${index + 1} sepish`,
      left: 0.55,
      right: 0.55,
      meters: Number(rowMeters.toFixed(1)),
      pump,
    });
    if (index < fieldPlanner.routeRows.length - 1) {
      const turnLeft = index % 2 === 0;
      segments.push({
        label: "Keyingi qatorga o'tish",
        left: turnLeft ? -0.42 : 0.42,
        right: turnLeft ? 0.42 : -0.42,
        seconds: 0.75,
      });
    }
  });
  return segments;
}

function applyFieldPlanToSegments({ preview = false } = {}) {
  if (fieldPlanner.points.length < 3 || fieldPlanner.routeRows.length === 0) {
    rebuildFieldPlanner();
  }
  const segments = generatedSegmentsFromField();
  elements.missionSegments.value = JSON.stringify(segments, null, 2);
  if (!elements.missionName.value.trim()) {
    elements.missionName.value = "Dala sepish rejasi";
  }
  showPlanMessage(`Dala rejasidan ${segments.length} ta segment tayyorlandi.`, false);
  if (preview) {
    void previewMissionPlan();
  }
}

function renderFieldDemoButton() {
  elements.playFieldDemoButton.classList.toggle("demo-running", fieldPlanner.demoRunning);
  elements.playFieldDemoButton.textContent = fieldPlanner.demoRunning ? "Demo stop" : "Demo yurish";
}

function animateFieldDemo(timestamp) {
  if (!fieldPlanner.demoRunning) return;
  if (!fieldPlanner.lastFrameAt) {
    fieldPlanner.lastFrameAt = timestamp;
  }
  const delta = timestamp - fieldPlanner.lastFrameAt;
  fieldPlanner.lastFrameAt = timestamp;
  fieldPlanner.demoProgress = (fieldPlanner.demoProgress + delta * 0.000035) % 1;
  drawFieldPlanner();
  fieldPlanner.animationFrame = window.requestAnimationFrame(animateFieldDemo);
}

function startFieldDemo() {
  if (fieldPlanner.pathPoints.length < 2) {
    rebuildFieldPlanner();
  }
  if (fieldPlanner.pathPoints.length < 2) {
    elements.fieldPlannerStatus.textContent = "Demo uchun dala yo'li tayyor emas.";
    return;
  }
  fieldPlanner.demoRunning = true;
  fieldPlanner.lastFrameAt = 0;
  renderFieldDemoButton();
  if (fieldPlanner.animationFrame) {
    window.cancelAnimationFrame(fieldPlanner.animationFrame);
  }
  fieldPlanner.animationFrame = window.requestAnimationFrame(animateFieldDemo);
}

function stopFieldDemo() {
  fieldPlanner.demoRunning = false;
  fieldPlanner.lastFrameAt = 0;
  if (fieldPlanner.animationFrame) {
    window.cancelAnimationFrame(fieldPlanner.animationFrame);
    fieldPlanner.animationFrame = null;
  }
  renderFieldDemoButton();
  drawFieldPlanner();
}

function toggleFieldDemo() {
  if (fieldPlanner.demoRunning) stopFieldDemo();
  else startFieldDemo();
}

function attachFieldPlannerEvents() {
  const canvas = elements.fieldPlannerCanvas;
  if (!canvas) return;

  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    const point = eventToFieldPoint(event);
    const nearest = nearestFieldPoint(point);
    if (nearest >= 0) {
      fieldPlanner.dragIndex = nearest;
    } else {
      fieldPlanner.points.push(point);
      fieldPlanner.dragIndex = fieldPlanner.points.length - 1;
    }
    rebuildFieldPlanner();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (fieldPlanner.dragIndex === null) return;
    event.preventDefault();
    fieldPlanner.points[fieldPlanner.dragIndex] = eventToFieldPoint(event);
    rebuildFieldPlanner();
  });

  const finishDrag = (event) => {
    if (fieldPlanner.dragIndex === null) return;
    try {
      canvas.releasePointerCapture?.(event.pointerId);
    } catch (error) {
      // Pointer may already be released by the browser.
    }
    fieldPlanner.dragIndex = null;
    rebuildFieldPlanner();
  };
  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);
  canvas.addEventListener("lostpointercapture", finishDrag);

  elements.fieldPresetButton.addEventListener("click", () => {
    loadFieldPreset();
    applyFieldPlanToSegments();
  });
  elements.clearFieldButton.addEventListener("click", () => {
    stopFieldDemo();
    fieldPlanner.points = [];
    fieldPlanner.routeRows = [];
    fieldPlanner.pathPoints = [];
    rebuildFieldPlanner();
  });
  elements.buildFieldPlanButton.addEventListener("click", () => {
    applyFieldPlanToSegments({ preview: true });
  });
  elements.playFieldDemoButton.addEventListener("click", toggleFieldDemo);
  [elements.rowSpacingSlider, elements.sprayWidthSlider].forEach((slider) => {
    slider.addEventListener("input", () => {
      rebuildFieldPlanner();
      setRangeProgress(slider, Number(slider.value), Number(slider.max) || 100);
    });
    slider.addEventListener("change", () => {
      applyFieldPlanToSegments();
    });
  });
  window.addEventListener("resize", () => {
    window.requestAnimationFrame(resizeFieldPlannerCanvas);
  });
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(resizeFieldPlannerCanvas);
    });
    observer.observe(canvas);
  }
}

function renderMissionSpeed() {
  elements.missionSpeedValue.textContent = elements.missionSpeed.value;
  setRangeProgress(elements.missionSpeed, Number(elements.missionSpeed.value), 255);
}

function buildMissionPayload() {
  let parsed;
  try {
    parsed = JSON.parse(elements.missionSegments.value);
  } catch (error) {
    throw new Error("Segmentlar JSON formati noto'g'ri.");
  }

  const segments = Array.isArray(parsed) ? parsed : parsed.segments;
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new Error("Kamida bitta segment kerak.");
  }

  return {
    name: elements.missionName.value.trim() || "Agro Mission",
    speed_limit: Number(elements.missionSpeed.value),
    segments,
  };
}

function showPlanMessage(message, isError = false) {
  elements.planPreview.textContent = message;
  elements.planPreview.classList.toggle("error", isError);
}

function renderPlanResponse(response) {
  if (!response.ok) {
    showPlanMessage(response.detail || response.error || "Reja qabul qilinmadi.", true);
    return;
  }

  const plan = response.plan || response;
  showPlanMessage(JSON.stringify(plan, null, 2), false);
}

async function previewMissionPlan() {
  try {
    const payload = buildMissionPayload();
    const response = await postJson("/api/autonomy/plan", payload);
    renderPlanResponse(response);
  } catch (error) {
    showPlanMessage(error.message, true);
  }
}

async function startMissionPlan() {
  try {
    const payload = buildMissionPayload();
    const response = await postJson("/api/autonomy/start", payload);
    renderPlanResponse(response);
    if (response?.ok) {
      startFieldDemo();
    }
  } catch (error) {
    showPlanMessage(error.message, true);
  }
}

async function stopMissionPlan() {
  const response = await postJson("/api/autonomy/stop", {});
  renderPlanResponse(response);
  stopFieldDemo();
}

function satelliteMapUrl() {
  const query = encodeURIComponent(elements.mapSearch.value.trim() || "Tashkent Region, Uzbekistan");
  const zoom = clamp(Number(elements.mapZoom.value) || 18, 3, 21);
  elements.mapZoom.value = String(zoom);
  return `https://maps.google.com/maps?q=${query}&t=k&z=${zoom}&output=embed`;
}

function updateSatelliteMap() {
  const url = satelliteMapUrl();
  elements.satelliteMapFrame.src = url;
  if (elements.plannerSatelliteFrame) {
    elements.plannerSatelliteFrame.src = url;
  }
}

function requestRealLocation() {
  if ("geolocation" in navigator) {
    if (elements.myLocationButton) {
      elements.myLocationButton.disabled = true;
      elements.myLocationButton.style.opacity = "0.7";
      const span = elements.myLocationButton.querySelector("span");
      if (span) span.textContent = "Izlanmoqda...";
    }
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        if (elements.mapSearch) {
          elements.mapSearch.value = `${lat}, ${lon}`;
          updateSatelliteMap();
        }
        resetMyLocationButtonState();
      },
      (error) => {
        console.warn("GPS joylashuvni aniqlab bo'lmadi:", error);
        resetMyLocationButtonState();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  } else {
    alert("Brauzeringiz GPS aniqlashni qo'llab-quvvatlamaydi.");
  }
}

function resetMyLocationButtonState() {
  if (elements.myLocationButton) {
    elements.myLocationButton.disabled = false;
    elements.myLocationButton.style.opacity = "1";
    const span = elements.myLocationButton.querySelector("span");
    if (span) span.textContent = "GPS";
  }
}

function setDiagnosisTable(values = {}) {
  if (elements.diagnosisProblemCell) elements.diagnosisProblemCell.textContent = values.problem || "-";
  if (elements.diagnosisActionCell) elements.diagnosisActionCell.textContent = values.action || "-";
  if (elements.diagnosisSolutionCell) elements.diagnosisSolutionCell.textContent = values.solution || "-";
}

function setDiagnosisState(title, text, tone = "", tableValues = null) {
  elements.plantDiagnosisResult.classList.remove("healthy", "disease", "error", "loading");
  if (tone) elements.plantDiagnosisResult.classList.add(tone);
  elements.plantDiagnosisTitle.textContent = title;
  elements.plantDiagnosisText.textContent = text;
  
  if (elements.operatorAiTitle) {
    elements.operatorAiTitle.textContent = title;
    elements.operatorAiText.textContent = text;
    elements.operatorAiBadge.style.color = tone === "healthy" ? "var(--green)" : tone === "disease" ? "var(--amber)" : tone === "error" ? "var(--danger)" : "var(--green)";
    elements.operatorAiBadge.style.boxShadow = tone === "healthy" ? "0 0 12px rgba(83, 255, 70, 0.1)" : tone === "disease" ? "0 0 12px rgba(255, 198, 26, 0.15)" : tone === "error" ? "0 0 12px rgba(239, 92, 86, 0.15)" : "0 0 12px rgba(83, 255, 70, 0.1)";
    elements.operatorAiBadge.style.borderColor = tone === "healthy" ? "rgba(83, 255, 70, 0.3)" : tone === "disease" ? "rgba(255, 198, 26, 0.4)" : tone === "error" ? "rgba(239, 92, 86, 0.4)" : "rgba(83, 255, 70, 0.3)";
  }
  
  setDiagnosisTable(tableValues || {});
}

function captureDiagnosticSnapshot() {
  const url = `/api/diagnostics/capture?ts=${Date.now()}`;
  elements.diagnosticSnapshot.src = url;
  setDiagnosisState(
    "Rasm olindi",
    "Snapshot old kameradan yangilandi. AI diagnostika tugmasini bosing.",
    "",
    { problem: "Kadr tayyor", action: "AI diagnostika tugmasini bosing", solution: "-" }
  );
}

function formatDiagnosis(analysis, fallbackText) {
  if (!analysis || typeof analysis !== "object") {
    return {
      title: "AI javobi",
      text: fallbackText || "Natija matni bo'sh qaytdi.",
      tone: "",
      table: { problem: "Noma'lum", action: "Noma'lum", solution: fallbackText || "-" },
    };
  }

  const status = String(analysis.status || "uncertain").toLowerCase();
  const problem = analysis.muammo || "-";
  const action = analysis.nima_qilish_kerak || "-";
  const solution = analysis.yechim || "-";
  const lines = [problem !== "-" ? `Muammo: ${problem}` : "", action !== "-" ? `Harakat: ${action}` : ""].filter(Boolean);

  return {
    title: status === "healthy"
      ? "Sog'lom ko'rinadi"
      : status === "disease"
        ? "Kasallik ehtimoli bor"
        : "Aniq emas",
    text: lines.join("\n") || fallbackText || "Tahlil yakunlandi.",
    tone: status === "healthy" ? "healthy" : status === "disease" ? "disease" : "",
    table: {
      problem,
      action,
      solution,
    },
  };
}

async function analyzeDiagnosticSnapshot() {
  elements.analyzePlantButton.disabled = true;
  elements.capturePlantButton.disabled = true;
  setDiagnosisState(
    "AI tekshirmoqda",
    "Old kameradan kadr olinib Gemini modeliga yuborilmoqda...",
    "loading",
    { problem: "Tekshirilmoqda", action: "Kuting...", solution: "Internet va server javobi kutilmoqda" }
  );
  if (!elements.diagnosticSnapshot.getAttribute("src")) {
    captureDiagnosticSnapshot();
  }

  try {
    const response = await postJsonRequest("/api/diagnostics/analyze", { camera: "front" }, 30000);
    if (!response?.ok) {
      setDiagnosisState(
        "Diagnostika xato",
        response?.detail || response?.error || "AI diagnostika bajarilmadi.",
        "error",
        { problem: "Xato", action: response?.error || "Qayta urinib ko'ring", solution: "-" }
      );
      return;
    }

    const formatted = formatDiagnosis(response.analysis, response.text);
    setDiagnosisState(formatted.title, formatted.text, formatted.tone, formatted.table);
    elements.diagnosticModelBadge.textContent = response.model || "Gemini";

    // Persist diagnosis result to history and trigger UI redrawing
    if (response.analysis) {
      const diagItem = {
        id: Date.now(),
        time: new Date().toLocaleTimeString(),
        date: new Date().toLocaleDateString(),
        analysis: response.analysis,
        summary: response.text,
        imageSrc: elements.diagnosticSnapshot.src || "/api/diagnostics/capture",
        coords: {
          x: 0.15 + Math.random() * 0.7,
          y: 0.15 + Math.random() * 0.7
        }
      };
      state.diagnosticsHistory.push(diagItem);
      localStorage.setItem("agro_diagnostics_history", JSON.stringify(state.diagnosticsHistory));
      renderDiagnosticsHistoryList();
      drawFieldPlanner();
    }
  } catch (error) {
    setDiagnosisState("Server xato", String(error), "error", { problem: "Xato", action: "Serverni tekshiring", solution: "-" });
  } finally {
    elements.analyzePlantButton.disabled = false;
    elements.capturePlantButton.disabled = false;
  }
}

elements.missionSegments.value = JSON.stringify(DEFAULT_SEGMENTS, null, 2);
attachFieldPlannerEvents();
setRangeProgress(elements.rowSpacingSlider, Number(elements.rowSpacingSlider.value), Number(elements.rowSpacingSlider.max));
setRangeProgress(elements.sprayWidthSlider, Number(elements.sprayWidthSlider.value), Number(elements.sprayWidthSlider.max));
loadFieldPreset();
applyFieldPlanToSegments();
renderMissionSpeed();
updateSatelliteMap();

elements.missionSpeed.addEventListener("input", renderMissionSpeed);
elements.previewPlanButton.addEventListener("click", previewMissionPlan);
elements.startPlanButton.addEventListener("click", startMissionPlan);
elements.stopPlanButton.addEventListener("click", stopMissionPlan);
elements.updateMapButton.addEventListener("click", updateSatelliteMap);
if (elements.myLocationButton) {
  elements.myLocationButton.addEventListener("click", requestRealLocation);
}
elements.capturePlantButton.addEventListener("click", captureDiagnosticSnapshot);
elements.analyzePlantButton.addEventListener("click", analyzeDiagnosticSnapshot);
elements.mapSearch.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    updateSatelliteMap();
  }
});

document.querySelectorAll(".test-pump-button").forEach((button) => {
  button.addEventListener("click", async () => {
    const side = button.dataset.pump;
    button.disabled = true;
    await postJson("/api/control/pump", { side, enabled: true, auto_off_ms: 350 });
    window.setTimeout(() => {
      button.disabled = false;
    }, 350);
  });
});

function setBadge(element, isOnline, onlineText, offlineText) {
  element.classList.toggle("online", Boolean(isOnline));
  element.classList.toggle("offline", !isOnline);
  element.textContent = isOnline ? onlineText : offlineText;
}

function setCameraDisabled(name) {
  const mapping = {
    left: [elements.leftCameraBadge, elements.leftCameraMeta, elements.leftCameraStream],
    front: [elements.frontCameraBadge, elements.frontCameraMeta, elements.frontCameraStream],
    right: [elements.rightCameraBadge, elements.rightCameraMeta, elements.rightCameraStream],
  };
  const [badge, meta, stream] = mapping[name];
  setCameraAvailability(name, false);
  setBadge(badge, false, "online", "disabled");
  meta.textContent = "Config ichida yoqilmagan.";
  stream.removeAttribute("src");
}

function configureCameraCards(cameraList) {
  state.availableCameras = new Set(cameraList.map((camera) => camera.name));
  elements.cameraPanel.classList.remove("camera-count-1", "camera-count-2", "camera-count-3");
  elements.cameraPanel.classList.add(`camera-count-${Math.min(Math.max(state.availableCameras.size, 1), 3)}`);
  CAMERA_NAMES.forEach((name) => {
    const stream = elements[`${name}CameraStream`];
    if (state.availableCameras.has(name)) {
      setCameraAvailability(name, true);
      if (!stream.src) stream.src = stream.dataset.stream;
    } else {
      setCameraDisabled(name);
    }
  });
  renderCameraFocus();
}

function configurePumpCards(pumpZones) {
  state.availablePumpZones = new Set(pumpZones);
  elements.pumpCards.forEach((card) => {
    const zone = card.dataset.zone;
    const isVisible = state.availablePumpZones.has(zone);
    card.hidden = !isVisible;
  });
}

function cameraMeta(camera, fallback) {
  if (!camera) return fallback;
  if (!camera.online) return camera.error || "Offline";
  const detection = camera.last_detection;
  if (!detection) return `FPS ${camera.fps} | det ${camera.detections}`;
  const centered = detection.centered ? "CENTER" : "offset";
  const label = detection.label || "flower";
  const source = detection.source ? ` | ${detection.source}` : "";
  return `FPS ${camera.fps} | det ${camera.detections} | ${label} | ${centered} Y ${detection.offset_px}px | conf ${detection.confidence}${source}`;
}

function renderPumpStates(pumps) {
  const zones = state.availablePumpZones.size
    ? Array.from(state.availablePumpZones)
    : Object.keys(pumps || {});
  zones.forEach((zone) => {
    const element = elements[`${zone}PumpState`];
    if (!element) return;
    const enabled = Boolean(pumps?.[zone]);
    element.textContent = enabled ? "ON" : "OFF";
    element.classList.toggle("pump-on", enabled);
  });
}

function renderWarnings(items) {
  elements.warningsList.replaceChildren(
    ...items.map((item) => {
      const listItem = document.createElement("li");
      listItem.textContent = item;
      return listItem;
    })
  );
}

function renderDiagnostics(esp32, measurements, spray) {
  const rows = [
    `Transport: ${esp32.transport || "-"}`,
    `Base URL: ${esp32.base_url || "-"}`,
    `Serial port: ${esp32.serial_port || "-"}`,
    `Firmware: ${esp32.firmware_mode || "-"}`,
    `Reference margin: ${measurements.lane_margin_cm ?? "-"} sm`,
    `Spray count: ${spray.trigger_count || 0}`,
  ];
  elements.diagEsp32.replaceChildren(
    ...rows.map((row) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = row;
      return paragraph;
    })
  );
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    const config = await response.json();
    if (Number.isFinite(Number(config.server_time_ms))) {
      state.serverClockOffsetMs = Number(config.server_time_ms) - Date.now();
    }
    if (Number.isFinite(Number(config.command_ttl_ms))) {
      state.commandTtlMs = Number(config.command_ttl_ms);
    }
    configureCameraCards(config.cameras || []);
    configurePumpCards(config.auto_spray?.spray_zones || []);
    if (config.ai_diagnostics) {
      const model = config.ai_diagnostics.model || "Gemini";
      elements.diagnosticModelBadge.textContent = config.ai_diagnostics.has_api_key
        ? model
        : `${model} | kalit yo'q`;
    }
  } catch (error) {
    console.error("Config yuklanmadi", error);
  }
}

async function refreshState() {
  try {
    const response = await fetch("/api/state");
    const snapshot = await response.json();
    const measurements = snapshot.measurements || {};
    const esp32 = snapshot.esp32 || {};
    const control = snapshot.control || {};
    const spray = snapshot.spray || {};
    const autonomy = snapshot.autonomy || {};
    const cameras = snapshot.cameras || {};
    const lastSprayTargets = Array.isArray(spray.last_pumps) && spray.last_pumps.length
      ? spray.last_pumps.join(" + ")
      : spray.last_pump || "-";
    state.autonomyRunning = Boolean(autonomy.running);
    syncTurnButtons();

    setBadge(
      elements.esp32Badge,
      esp32.online,
      `ESP32: online | ${esp32.firmware_mode}`,
      `ESP32: offline | ${esp32.last_error || "javob yo'q"}`
    );
    setBadge(
      elements.operatorEsp32Badge,
      esp32.online,
      `ESP32 online | ${esp32.serial_port || "-"}`,
      `ESP32 offline | ${esp32.last_error || "javob yo'q"}`
    );
    elements.esp32Metric.textContent = esp32.online ? "online" : "offline";
    elements.modeBadge.textContent = `Mode: ${autonomy.running ? "autonomy" : control.mode || "manual"}`;
    elements.autoSprayMetric.textContent = control.auto_spray ? "ON" : "OFF";
    elements.lastSprayMetric.textContent = `${lastSprayTargets} | ${spray.last_trigger_at || "-"}`;
    const motionText = autonomy.running
      ? `Harakat: ${autonomy.current_label || autonomy.status || "autonomy"}`
      : `Harakat: ${control.last_command || "stop"}`;
    elements.motionBadge.textContent = motionText;
    elements.operatorMotionBadge.textContent = motionText;

    let onlineCameraCount = 0;
    CAMERA_NAMES.forEach((name) => {
      if (!state.availableCameras.has(name)) return;
      if (cameras[name]?.online) onlineCameraCount += 1;
      setBadge(elements[`${name}CameraBadge`], cameras[name]?.online, "online", "offline");
      elements[`${name}CameraMeta`].textContent = cameraMeta(cameras[name], `${name} kamera`);
    });
    if (elements.diagnosticCameraBadge) {
      setBadge(elements.diagnosticCameraBadge, cameras.front?.online, "online", "offline");
    }
    if (elements.diagnosticFrontStream && !elements.diagnosticFrontStream.src) {
      elements.diagnosticFrontStream.src = elements.diagnosticFrontStream.dataset.stream;
    }
    setBadge(
      elements.operatorCameraBadge,
      onlineCameraCount > 0,
      `Kamera ${onlineCameraCount}/${state.availableCameras.size || 0} online`,
      "Kamera offline"
    );

    renderPumpStates(snapshot.pumps || {});
    updateSprayChartData(snapshot.pumps || {});
    
    // Toggle camera card spray-pulsing class
    CAMERA_NAMES.forEach((name) => {
      const card = cameraCardFor(name);
      if (card) {
        card.classList.toggle("spray-pulsing", Boolean(snapshot.pumps?.[name]));
      }
    });

    state.autonomyRunning = Boolean(autonomy.running);
    state.autonomyProgress = Number(autonomy.progress || 0);

    elements.planStatusMetric.textContent = autonomy.status || "idle";
    elements.planProgressMetric.textContent = `${Math.round(Number(autonomy.progress || 0) * 100)}%`;
    elements.planRemainingMetric.textContent = `${Number(autonomy.remaining_seconds || 0).toFixed(1)}s`;
    elements.planCurrentMetric.textContent = autonomy.current_label || "-";

    if (state.autonomyRunning) {
      drawFieldPlanner();
    }

    renderWarnings(snapshot.warnings?.length ? snapshot.warnings : ["Ogohlantirish yo'q"]);
    renderDiagnostics(esp32, measurements, spray);

    elements.autoSprayToggle.checked = Boolean(control.auto_spray);
    if (manualSprayPointerIds.size === 0) {
      state.manualSprayActive = Boolean(control.manual_spray);
      state.manualSprayDesired = state.manualSprayActive;
      syncManualSprayHeartbeat();
      renderManualSprayButton(state.manualSprayActive);
    }
    if (!state.sprayLatchPending) {
      state.sprayLatchActive = Boolean(control.spray_latch);
      state.sprayLatchDesired = state.sprayLatchActive;
      renderSprayLatchButton(state.sprayLatchActive, false);
    }
    state.speedLimit = Number(control.speed_limit || state.speedLimit);
    elements.speedSlider.value = String(state.speedLimit);
    renderSpeed();
  } catch (error) {
    elements.esp32Badge.textContent = `Server xato: ${error}`;
    elements.esp32Metric.textContent = "server xato";
  }
}

renderSpeed();
elements.cameraCards.forEach((card) => {
  const name = card.dataset.cameraCard;
  card.addEventListener("click", () => {
    toggleFocusedCamera(name);
  });
  card.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggleFocusedCamera(name);
  });
});
blockSelectionAndCopyUI();
syncTurnButtons();
renderCameraFocus();
renderSprayLatchButton(false, false);
setPage(
  location.hash === "#diagnostics"
    ? "diagnostics"
    : location.hash === "#autonomy"
      ? "autonomy"
      : "operator"
);

// ═══════════════════════════════════════════
// PREMIUM AGRO AI HELPER METHODS
// ═══════════════════════════════════════════

function renderDiagnosticsHistoryList() {
  const container = document.getElementById("diagnosticsHistoryList");
  if (!container) return;
  if (!state.diagnosticsHistory || state.diagnosticsHistory.length === 0) {
    container.innerHTML = `<p class="empty-history-text" style="color: var(--muted); text-align: center; font-size: 0.85rem; padding: 20px 0; margin: 0;">Diagnostika tarixi bo'sh. Birorta o'simlikni AI orqali tekshiring.</p>`;
    return;
  }
  container.innerHTML = "";
  [...state.diagnosticsHistory].reverse().forEach((item) => {
    const isHealthy = item.analysis?.status?.toLowerCase() === "healthy";
    const tag = isHealthy 
      ? `<span class="history-item-healthy-badge">Sog'lom</span>` 
      : `<span class="history-item-confidence">${Math.round((item.analysis?.confidence || 0) * 100)}%</span>`;
    const diseaseName = isHealthy ? "Sog'lom o'simlik" : (item.analysis?.muammo || "Kasallik");
    
    const div = document.createElement("div");
    div.className = "history-item";
    div.innerHTML = `
      <img src="${item.imageSrc || '/api/diagnostics/capture'}" alt="Snapshot" />
      <div class="history-item-content">
        <h4 class="history-item-title">${isHealthy ? 'Sog\'lom barg' : 'Kasallangan barg'} <span class="time">${item.time}</span></h4>
        <p class="history-item-disease" style="display:flex; justify-content:space-between; align-items:center;">
          <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:140px;">${diseaseName}</span>
          ${tag}
        </p>
      </div>
    `;
    div.addEventListener("click", () => {
      elements.diagnosticSnapshot.src = item.imageSrc;
      const formatted = formatDiagnosis(item.analysis, item.summary || item.text);
      setDiagnosisState(formatted.title, formatted.text, formatted.tone, formatted.table);
    });
    container.appendChild(div);
  });
}

function updateSprayChartData(pumps) {
  const newEntry = {
    time: Date.now(),
    left: pumps?.left ? 5 : 0,
    front: pumps?.front ? 5 : 0,
    right: pumps?.right ? 5 : 0
  };
  chartState.history.shift();
  chartState.history.push(newEntry);
  renderSpraySVGChart();
}

function renderSpraySVGChart() {
  const leftPath = document.getElementById("leftPumpPath");
  const frontPath = document.getElementById("frontPumpPath");
  const rightPath = document.getElementById("rightPumpPath");
  const pointsGroup = document.getElementById("chartPointsGroup");
  if (!leftPath || !frontPath || !rightPath || !pointsGroup) return;

  const width = 440; // available X space from X=40 to X=480
  const height = 120; // available Y space from Y=20 to Y=140
  const startX = 40;
  const startY = 140;

  let leftPoints = [];
  let frontPoints = [];
  let rightPoints = [];
  pointsGroup.innerHTML = "";

  chartState.history.forEach((entry, idx) => {
    const x = startX + (idx / 9) * width;
    
    // Map 0-5 values to Y range (startY to startY-height)
    const yLeft = startY - (entry.left / 5) * height;
    const yFront = startY - (entry.front / 5) * height;
    const yRight = startY - (entry.right / 5) * height;

    leftPoints.push(`${x},${yLeft}`);
    frontPoints.push(`${x},${yFront}`);
    rightPoints.push(`${x},${yRight}`);

    // Draw dots where spray occurred
    if (entry.left > 0) drawChartDot(x, yLeft, "#53ff46");
    if (entry.front > 0) drawChartDot(x, yFront, "#17edf6");
    if (entry.right > 0) drawChartDot(x, yRight, "#ffc61a");
  });

  leftPath.setAttribute("d", "M " + leftPoints.join(" L "));
  frontPath.setAttribute("d", "M " + frontPoints.join(" L "));
  rightPath.setAttribute("d", "M " + rightPoints.join(" L "));

  function drawChartDot(cx, cy, color) {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", String(cx));
    circle.setAttribute("cy", String(cy));
    circle.setAttribute("r", "4");
    circle.setAttribute("fill", color);
    circle.setAttribute("stroke", "#05080f");
    circle.setAttribute("stroke-width", "1.5");
    pointsGroup.appendChild(circle);
  }
}

function exportReportToPdf() {
  let existing = document.getElementById("printableReportArea");
  if (existing) existing.remove();

  const reportDiv = document.createElement("div");
  reportDiv.id = "printableReportArea";
  
  let diagnosisRows = "";
  if (!state.diagnosticsHistory || state.diagnosticsHistory.length === 0) {
    diagnosisRows = `<tr><td colspan="5" style="text-align:center; padding:15px; color:#666;">Diagnostika ma'lumotlari mavjud emas.</td></tr>`;
  } else {
    state.diagnosticsHistory.forEach((item, idx) => {
      const isHealthy = item.analysis?.status?.toLowerCase() === "healthy";
      const statusTxt = isHealthy ? "Sog'lom" : "Kasallik";
      const statusStyle = isHealthy ? "color:#2e7d32; font-weight:bold;" : "color:#c62828; font-weight:bold;";
      diagnosisRows += `
        <tr style="border-bottom: 1px solid #ddd;">
          <td style="padding:10px; text-align:center;">${idx + 1}</td>
          <td style="padding:10px; text-align:center;">${item.date} ${item.time}</td>
          <td style="padding:10px; ${statusStyle}">${statusTxt}</td>
          <td style="padding:10px; font-weight:bold;">${item.analysis?.disease || '-'} (${Math.round((item.analysis?.confidence || 0)*100)}%)</td>
          <td style="padding:10px; font-size:0.9rem;">${item.analysis?.recommendation || item.analysis?.summary || '-'}</td>
        </tr>
      `;
    });
  }

  const totalChecks = state.diagnosticsHistory.length;
  const sickCount = state.diagnosticsHistory.filter(i => i.analysis?.status?.toLowerCase() === "disease").length;
  const healthyCount = totalChecks - sickCount;
  
  reportDiv.innerHTML = `
    <div style="max-width: 800px; margin: 0 auto;">
      <!-- Header -->
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #004d40; padding-bottom:15px; margin-bottom:20px;">
        <div>
          <h1 style="margin:0; font-size:2rem; color:#004d40; font-family:'Sora', sans-serif;">AGRO AI - FLOWER ROVER</h1>
          <p style="margin:5px 0 0 0; color:#555; font-size:0.95rem;">Aqlli Robotik Dala Diagnostikasi Tizimi</p>
        </div>
        <div style="text-align:right;">
          <h3 style="margin:0; color:#333; font-family:'Sora', sans-serif;">TDIU ILMIY MARKAZI</h3>
          <p style="margin:5px 0 0 0; color:#777; font-size:0.85rem;">Toshkent, O'zbekiston</p>
        </div>
      </div>

      <!-- Meta Grid -->
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:20px; background:#f9f9f9; padding:15px; border-radius:8px; margin-bottom:25px; border:1px solid #eaeaea; font-family:sans-serif;">
        <div>
          <p style="margin:4px 0;"><strong>Hujjat turi:</strong> Avtomatik Diagnostika Dalolati</p>
          <p style="margin:4px 0;"><strong>Sana / Vaqt:</strong> ${new Date().toLocaleString()}</p>
          <p style="margin:4px 0;"><strong>Maydon:</strong> TDIU (Toshkent Davlat Iqtisodiyot Universiteti) Stadioni</p>
        </div>
        <div>
          <p style="margin:4px 0;"><strong>Jami tekshirildi:</strong> ${totalChecks} ta o'simlik</p>
          <p style="margin:4px 0;"><strong>Sog'lom:</strong> <span style="color:#2e7d32; font-weight:bold;">${healthyCount} ta</span></p>
          <p style="margin:4px 0;"><strong>Kasallik ehtimoli:</strong> <span style="color:#c62828; font-weight:bold;">${sickCount} ta</span></p>
        </div>
      </div>

      <!-- Main Title -->
      <h2 style="color:#004d40; font-size:1.4rem; border-bottom:2px solid #eaeaea; padding-bottom:8px; margin-bottom:15px; font-family:'Sora', sans-serif;">Dala Salomatligi Hisoboti Tahlili</h2>
      <p style="font-size:0.95rem; line-height:1.6; color:#333; margin-bottom:25px; font-family:sans-serif;">
        Ushbu hisobot <strong>Agro AI Flower Rover</strong> avtonom agromobil tizimining <strong>Gemini Generative Engine</strong> sun'iy intellekti bilan integratsiyalangan holda TDIU tajriba maydonidagi o'simlik barglarini real-vaqt rejimida tekshirishi natijasida shakllantirildi. Aniqlangan kasalliklar bo'yicha tavsiyalar agro-kimyoviy me'yorlar asosida tayyorlangan.
      </p>

      <!-- Table -->
      <table style="width:100%; border-collapse:collapse; margin-bottom:30px; font-size:0.95rem; font-family:sans-serif;">
        <thead>
          <tr style="background:#004d40; color:#fff; text-align:left;">
            <th style="padding:12px 10px; text-align:center; width:50px;">#</th>
            <th style="padding:12px 10px; text-align:center; width:130px;">Vaqt</th>
            <th style="padding:12px 10px; width:100px;">Holat</th>
            <th style="padding:12px 10px; width:180px;">Kasallik turi (AI confidence)</th>
            <th style="padding:12px 10px;">Sun'iy intellekt tavsiyasi</th>
          </tr>
        </thead>
        <tbody>
          ${diagnosisRows}
        </tbody>
      </table>

      <!-- Signatures -->
      <div style="margin-top:60px; display:flex; justify-content:space-between; font-family:sans-serif;">
        <div style="border-top:1px solid #333; width:220px; text-align:center; padding-top:8px;">
          <p style="margin:0; font-weight:bold; font-size:0.9rem;">Mas'ul operator</p>
          <p style="margin:4px 0 0 0; font-size:0.8rem; color:#777;">(Imzo, F.I.Sh)</p>
        </div>
        <div style="border-top:1px solid #333; width:220px; text-align:center; padding-top:8px;">
          <p style="margin:0; font-weight:bold; font-size:0.9rem;">TDIU Agronom Mutaxassisi</p>
          <p style="margin:4px 0 0 0; font-size:0.8rem; color:#777;">(Imzo, Muhr)</p>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(reportDiv);
  window.print();
}

// Attach export button event handler
const exportBtn = document.getElementById("exportReportPdfButton");
if (exportBtn) {
  exportBtn.addEventListener("click", exportReportToPdf);
}

// Initial renders on load
renderDiagnosticsHistoryList();
renderSpraySVGChart();

loadConfig().finally(refreshState);
setInterval(refreshState, 1000);
