(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "cadencelock.profile.v2";
  const HISTORY_KEY = "cadencelock.history.v2";
  const MIN_PHRASE = 3, MAX_PHRASE = 48, REQUIRED_SAMPLES = 3;
  const state = { profile: null, history: [], sampleIndex: 0, samples: [], active: null, latest: null, toastTimer: null };

  const ui = {
    phrase: $("phrase"), enrollBtn: $("enrollBtn"), enrollCapture: $("enrollCapture"), enrollInput: $("enrollInput"),
    enrollPrompt: $("enrollPrompt"), enrollCount: $("enrollCount"), enrollFeedback: $("enrollFeedback"),
    sampleLabel: $("sampleLabel"), progressPercent: $("progressPercent"), progressBar: $("progressBar"), samplePills: $("samplePills"),
    enrollStatus: $("enrollStatus"), profileStatus: $("profileStatus"), verifyLock: $("verifyLock"),
    verifyCapture: $("verifyCapture"), verifyInput: $("verifyInput"), verifyCount: $("verifyCount"), verifyFeedback: $("verifyFeedback"),
    verifyBtn: $("verifyBtn"), resetBtn: $("resetBtn"), tolerance: $("tolerance"), toleranceValue: $("toleranceValue"),
    normalized: $("normalized"), resultCard: $("resultCard"), resultTitle: $("resultTitle"), resultText: $("resultText"),
    resultScore: $("resultScore"), chart: $("cadenceChart"), chartSummary: $("chartSummary"),
    historyBody: $("historyBody"), historyCount: $("historyCount"), clearHistoryBtn: $("clearHistoryBtn"), toast: $("toast")
  };

  function loadJSON(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; }
    catch { return fallback; }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.profile)); }
    catch { notify("Browser storage is unavailable. Your profile may not persist."); }
  }
  function saveHistory() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, 5))); }
    catch { notify("Could not save attempt history in this browser."); }
  }
  function notify(message) {
    ui.toast.textContent = message; ui.toast.classList.add("show");
    clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 2800);
  }
  function intervalsFrom(times) { return times.slice(1).map((t, i) => Math.max(0, t - times[i])); }
  function average(arr) { return arr.reduce((sum, n) => sum + n, 0) / arr.length; }
  function validPhrase(value) { return value.length >= MIN_PHRASE && value.length <= MAX_PHRASE; }
  function updateProgress() {
    const count = state.samples.length, pct = Math.round(count / REQUIRED_SAMPLES * 100);
    ui.sampleLabel.textContent = `SAMPLE ${count} OF ${REQUIRED_SAMPLES}`;
    ui.progressPercent.textContent = `${pct}%`; ui.progressBar.style.width = `${pct}%`;
    [...ui.samplePills.children].forEach((pill, i) => {
      pill.classList.toggle("done", i < count);
      pill.classList.toggle("active", i === count && count < REQUIRED_SAMPLES);
      pill.querySelector("i").textContent = i < count ? "SAVED" : "WAITING";
    });
  }
  function beginCapture(kind) {
    if (state.active) return;
    if (kind === "enroll") {
      const phrase = ui.phrase.value;
      if (!validPhrase(phrase)) { notify("Enter a passphrase between 3 and 48 characters."); ui.phrase.focus(); return; }
      if (state.samples.length && state.samples[0].phrase !== phrase) {
        state.samples = []; updateProgress(); notify("Passphrase changed. Enrollment samples restarted.");
      }
      state.active = { kind, phrase, times: [], text: "", target: phrase.length };
      ui.enrollCapture.hidden = false; ui.enrollInput.value = ""; ui.enrollInput.focus();
      ui.enrollPrompt.textContent = `TYPE SAMPLE ${state.samples.length + 1} OF 3`;
      ui.enrollCount.textContent = `0 / ${phrase.length}`;
      ui.enrollFeedback.textContent = "Type naturally. Each key-down is timestamped with performance.now().";
      ui.enrollBtn.disabled = true;
    } else {
      if (!state.profile) return;
      state.active = { kind, phrase: state.profile.phrase, times: [], text: "", target: state.profile.phrase.length };
      ui.verifyLock.hidden = true; ui.verifyCapture.hidden = false; ui.verifyInput.value = ""; ui.verifyInput.focus();
      ui.verifyCount.textContent = `0 / ${state.active.target}`; ui.verifyFeedback.textContent = "Type your enrolled passphrase at your natural pace.";
      ui.verifyBtn.disabled = true;
    }
  }
  function resetCaptureUI(kind) {
    if (kind === "enroll") { ui.enrollCapture.hidden = true; ui.enrollBtn.disabled = false; }
    else { ui.verifyCapture.hidden = true; ui.verifyBtn.disabled = !state.profile; ui.verifyLock.hidden = !!state.profile; }
    state.active = null;
  }
  function handleCaptureKey(event, kind) {
    const active = state.active;
    if (!active || active.kind !== kind) return;
    if (event.key === "Tab" || event.key === "Shift" || event.key === "Control" || event.key === "Alt" || event.key === "Meta" || event.key === "CapsLock") return;
    if (event.key === "Enter") { event.preventDefault(); return; }
    if (event.key === "Paste" || (event.ctrlKey || event.metaKey) && ["v", "x"].includes(event.key.toLowerCase())) { event.preventDefault(); notify("Paste and cut are disabled during capture."); return; }
    if (event.repeat) { event.preventDefault(); return; }
    if (event.key === "Backspace") {
      event.preventDefault();
      if (active.text.length) { active.text = active.text.slice(0, -1); active.times.pop(); }
      syncCapture(kind); return;
    }
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) { event.preventDefault(); return; }
    event.preventDefault();
    if (active.text.length >= active.target) return;
    active.text += event.key;
    active.times.push(performance.now());
    syncCapture(kind);
    if (active.text.length === active.target) completeCapture(kind);
  }
  function syncCapture(kind) {
    const a = state.active; if (!a) return;
    const count = a.text.length;
    if (kind === "enroll") { ui.enrollInput.value = "•".repeat(count); ui.enrollCount.textContent = `${count} / ${a.target}`; }
    else { ui.verifyInput.value = "•".repeat(count); ui.verifyCount.textContent = `${count} / ${a.target}`; }
  }
  function completeCapture(kind) {
    const active = state.active;
    if (!active || active.text !== active.phrase || active.times.length !== active.target) {
      notify("The captured phrase did not match. Please retry."); resetCaptureUI(kind); return;
    }
    const intervals = intervalsFrom(active.times);
    if (!intervals.length || intervals.some(v => !Number.isFinite(v) || v <= 0)) {
      notify("Timing sample was invalid. Please type again."); resetCaptureUI(kind); return;
    }
    if (kind === "enroll") {
      state.samples.push({ phrase: active.phrase, intervals });
      resetCaptureUI(kind); updateProgress();
      if (state.samples.length < REQUIRED_SAMPLES) {
        notify(`Sample ${state.samples.length} saved. Complete the next sample.`);
        ui.enrollPrompt.textContent = `TYPE SAMPLE ${state.samples.length + 1} OF 3`;
      } else finalizeEnrollment();
    } else {
      const result = compareIntervals(state.profile.intervals, intervals, Number(ui.tolerance.value), ui.normalized.checked);
      recordAttempt(result); renderResult(result); renderChart(state.profile.intervals, intervals);
      resetCaptureUI(kind); notify(result.pass ? "Cadence accepted." : "Cadence did not meet the threshold.");
    }
  }
  function finalizeEnrollment() {
    const phrase = state.samples[0].phrase;
    const length = state.samples[0].intervals.length;
    if (state.samples.some(s => s.phrase !== phrase || s.intervals.length !== length)) {
      state.samples = []; updateProgress(); notify("Samples were inconsistent. Please enroll again."); return;
    }
    const intervals = Array.from({ length }, (_, i) => average(state.samples.map(s => s.intervals[i])));
    state.profile = { phrase, intervals, enrolledAt: new Date().toISOString(), sampleCount: REQUIRED_SAMPLES };
    save(); state.samples = []; updateProgress(); renderProfileState();
    ui.enrollStatus.textContent = "PROFILE READY"; ui.enrollStatus.classList.add("ready");
    notify("Enrollment complete. Your cadence profile is saved locally.");
  }
  function compareIntervals(expected, actual, tolerance, normalized) {
    if (expected.length !== actual.length || !expected.length) return { pass: false, score: 0, matched: 0, total: expected.length, errors: [], mode: normalized ? "NORMALIZED" : "STRICT" };
    let exp = expected.slice(), act = actual.slice();
    if (normalized) {
      const expMean = average(exp), actMean = average(act);
      exp = exp.map(v => v / expMean); act = act.map(v => v / actMean);
    }
    const errors = exp.map((v, i) => Math.abs(act[i] - v) / Math.max(Math.abs(v), 0.001));
    const matched = errors.filter(e => e <= tolerance / 100).length;
    const score = Math.max(0, Math.round((1 - average(errors)) * 100));
    return { pass: matched / expected.length >= 0.7, score, matched, total: expected.length, errors, mode: normalized ? "NORMALIZED" : "STRICT", expected: expected.slice(), actual: actual.slice(), tolerance };
  }
  function renderResult(result) {
    ui.resultCard.classList.toggle("pass", result.pass); ui.resultCard.classList.toggle("fail", !result.pass);
    ui.resultTitle.textContent = result.pass ? "Cadence accepted" : "Cadence not recognized";
    ui.resultText.textContent = `${result.matched} of ${result.total} intervals were within ${result.tolerance}% tolerance. ${result.pass ? "The rhythm passed the demo threshold." : "Try again with a more familiar rhythm."}`;
    ui.resultScore.textContent = `${result.score}%`;
  }
  function renderChart(expected, actual) {
    const max = Math.max(...expected, ...actual, 1) * 1.12;
    ui.chart.innerHTML = "";
    expected.forEach((value, i) => {
      const pair = document.createElement("div"); pair.className = "bar-pair";
      const e = document.createElement("div"); e.className = "bar expected"; e.style.height = `${Math.max(2, value / max * 100)}%`; e.title = `Expected ${Math.round(value)} ms`;
      const a = document.createElement("div"); a.className = "bar actual"; a.style.height = `${Math.max(2, actual[i] / max * 100)}%`; a.title = `Actual ${Math.round(actual[i])} ms`;
      const label = document.createElement("span"); label.className = "bar-label"; label.textContent = `${i + 1}`;
      pair.append(e, a, label); ui.chart.append(pair);
    });
    ui.chartSummary.textContent = `${expected.length} INTERVALS · ${Math.round(average(expected))} MS AVG EXPECTED`;
  }
  function recordAttempt(result) {
    state.history.unshift({ pass: result.pass, score: result.score, matched: result.matched, total: result.total, mode: result.mode, at: new Date().toISOString() });
    state.history = state.history.slice(0, 5); saveHistory(); renderHistory();
  }
  function renderHistory() {
    ui.historyCount.textContent = `${state.history.length} / 5`;
    ui.historyBody.innerHTML = "";
    if (!state.history.length) {
      const tr = document.createElement("tr"); tr.className = "empty-row"; const td = document.createElement("td");
      td.colSpan = 5; td.textContent = "No verification attempts yet."; tr.append(td); ui.historyBody.append(tr); return;
    }
    state.history.forEach(item => {
      const tr = document.createElement("tr");
      const values = [
        (() => { const s = document.createElement("span"); s.className = `table-status ${item.pass ? "pass" : "fail"}`; s.textContent = item.pass ? "ACCEPTED" : "REJECTED"; return s; })(),
        document.createTextNode(new Date(item.at).toLocaleString()),
        document.createTextNode(`${item.score}%`),
        document.createTextNode(`${item.matched} / ${item.total}`),
        document.createTextNode(item.mode)
      ];
      values.forEach(v => { const td = document.createElement("td"); td.append(v); tr.append(td); }); ui.historyBody.append(tr);
    });
  }
  function renderProfileState() {
    const ready = !!state.profile;
    ui.profileStatus.textContent = ready ? "PROFILE ACTIVE" : "PROFILE LOCKED";
    ui.profileStatus.classList.toggle("ready", ready);
    ui.verifyBtn.disabled = !ready;
    ui.verifyLock.hidden = !ready;
    if (ready) { ui.verifyLock.innerHTML = '<div class="lock-icon">◈</div><strong>Profile ready</strong><span>Your enrolled cadence is ready for comparison.</span>'; }
  }
  function clearProfile() {
    if (state.active) resetCaptureUI(state.active.kind);
    state.profile = null; state.samples = [];
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    updateProgress(); renderProfileState();
    ui.enrollStatus.textContent = "NOT ENROLLED"; ui.enrollStatus.classList.remove("ready");
    ui.resultCard.className = "result-card"; ui.resultTitle.textContent = "Awaiting verification";
    ui.resultText.textContent = "Your latest comparison will appear here."; ui.resultScore.textContent = "—";
    ui.chart.innerHTML = '<div class="chart-empty"><span>〰</span>Complete enrollment and verification to see your rhythm comparison.</div>';
    ui.chartSummary.textContent = "NO COMPARISON DATA"; notify("Profile reset.");
  }
  function init() {
    state.profile = loadJSON(STORAGE_KEY, null);
    if (state.profile && (!Array.isArray(state.profile.intervals) || !state.profile.phrase)) state.profile = null;
    state.history = loadJSON(HISTORY_KEY, []).filter(x => x && typeof x.score === "number").slice(0, 5);
    updateProgress(); renderProfileState(); renderHistory();
    ui.enrollBtn.addEventListener("click", () => beginCapture("enroll"));
    ui.enrollInput.addEventListener("keydown", e => handleCaptureKey(e, "enroll"));
    ui.verifyBtn.addEventListener("click", () => beginCapture("verify"));
    ui.verifyInput.addEventListener("keydown", e => handleCaptureKey(e, "verify"));
    [ui.enrollInput, ui.verifyInput].forEach(input => {
      input.addEventListener("paste", e => { e.preventDefault(); notify("Paste is disabled during capture."); });
      input.addEventListener("drop", e => e.preventDefault());
      input.addEventListener("contextmenu", e => e.preventDefault());
    });
    ui.tolerance.addEventListener("input", () => { ui.toleranceValue.textContent = `${ui.tolerance.value}%`; });
    ui.resetBtn.addEventListener("click", clearProfile);
    ui.clearHistoryBtn.addEventListener("click", () => { state.history = []; saveHistory(); renderHistory(); notify("Attempt history cleared."); });
    const clock = $("clock");
    const updateClock = () => { clock.textContent = new Date().toLocaleTimeString([], { hour12: false }); };
    updateClock(); setInterval(updateClock, 1000);
  }
  init();
})();