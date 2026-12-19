# CadenceLock — Behavioral Access Lab (Lite)

A responsive, vanilla HTML/CSS/JavaScript demonstration of **keystroke dynamics**. CadenceLock measures the time gaps between consecutive key presses and compares a later attempt with a locally stored typing profile.

> **Security note:** This is an educational prototype, not production authentication or a replacement for passwords/MFA. The passphrase and timing profile are stored in browser `localStorage` and are not protected against someone with access to the browser profile.

## Run locally

No build step, package manager, or backend is required.

1. Download and extract the project.
2. Open `index.html` in a modern browser, or serve the folder with VS Code Live Server.
3. Enter a passphrase of 3–48 characters.
4. Complete three enrollment samples, typing naturally each time.
5. Start verification and type the same passphrase again.

## Features

- Three-sample enrollment and per-position average inter-key latency profile.
- High-resolution timestamps using `performance.now()`.
- Verification with configurable relative timing tolerance.
- Optional normalized mode to compare rhythm shape independent of overall speed.
- Expected-versus-actual interval bar chart with hover values.
- Similarity score, matched-gap count, and pass/reject feedback.
- Last-five attempt history in local storage.
- Backspace removes the latest character and its matching timestamp.
- Repeated keydown events are ignored; paste, drop, and context-menu capture are blocked.
- Responsive layout, keyboard-operable controls, accessible live feedback, and reduced-motion support.

## Scoring model

For each expected interval `eᵢ` and actual interval `aᵢ`, relative error is:

`errorᵢ = |aᵢ − eᵢ| / max(|eᵢ|, 0.001)`

The similarity score is:

`score = max(0, round((1 − mean(errorᵢ)) × 100))`

An interval is counted as matched when its relative error is no greater than the selected tolerance. Verification passes when at least 70% of intervals match.

In normalized mode, each expected and actual interval vector is divided by its own mean before errors are calculated. This compares relative cadence shape rather than absolute typing speed.

### Required example

Expected gap = 200 ms; actual gap = 300 ms.

- Relative error = `|300 − 200| / 200 = 0.5` (50%).
- Similarity for this single-gap example = `max(0, (1 − 0.5) × 100) = 50%`.
- At 25% tolerance, the interval is not a match.
- At 60% tolerance, the interval is a match. With only one interval, the 70% pass threshold is met.

The tolerance changes the matched-gap decision and pass/reject result; it does not change the similarity score.

## Edge-case behavior

- **Backspace:** removes one character and the timestamp captured for that character. The next typed key is measured from the preceding retained key, keeping the text and timing arrays aligned.
- **Shift / modifier keys:** modifier keydowns are ignored. A shifted printable character is recorded once as the character, not as a separate Shift event.
- **Key repeat:** `event.repeat` is ignored to avoid duplicate timestamps when a key is held.
- **Wrong phrase / incomplete phrase:** no profile comparison is performed.
- **Storage errors:** the UI warns when browser storage cannot be written.
- **Different phrase during enrollment:** existing partial samples are discarded so all three samples belong to the same phrase.

## Project structure

```text
cadencelock-2/
├── index.html
├── styles.css
├── app.js
└── README.md
```

## Manual test checklist

- [ ] Enroll three times with the same phrase; profile becomes active.
- [ ] Enter a different phrase during enrollment; previous samples restart.
- [ ] Verify with the correct phrase and a natural cadence.
- [ ] Verify with an incorrect phrase; it must not produce a comparison.
- [ ] Press Backspace twice after five characters; then type a shifted capital letter. Confirm the capture still completes and timestamps remain aligned.
- [ ] Hold a key; repeated keydown events should not create extra characters.
- [ ] Try paste and drag/drop during capture; neither should insert text.
- [ ] Change tolerance and normalized mode; confirm the displayed mode is recorded in history.
- [ ] Reload the page; the enrolled profile and last five attempts should persist.
- [ ] Reset profile and clear history.

## Privacy and limitations

The browser stores the passphrase, interval profile, and attempt history in `localStorage`. Do not enroll a real account password or sensitive phrase. A production system would need secure credential handling, server-side threat modelling, robust statistical evaluation, anti-replay protections, rate limiting, and privacy/security review. Keystroke timing can vary with fatigue, keyboard hardware, device load, and environment.
