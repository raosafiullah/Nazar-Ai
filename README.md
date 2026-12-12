# NazarAI — Autonomous Screen-Watch Focus & Study Guardian

A zero-build, single-page dark-mode web application built with **HTML5**, **Tailwind CSS (CDN)**, and **Vanilla JavaScript**.

## Features

1. **Header & Privacy-by-Design Controls**
   - Cyber-modern dark-mode UI (`#0B0F19`) with live status pill (`Idle`, `Deep Focus`, `Distracted`, `Auto-Tutor Active`, `Paused`).
   - **API Key Settings** stored exclusively in `localStorage` (`gemini-3.5-flash-lite` REST endpoint).
   - **Privacy Shield** (`640×360` ephemeral RAM `<canvas>` downscaling, zero disk/cloud storage) + instant **Pause Watch** button.

2. **Session Setup & Screen Capture Engine**
   - Customizable focus goal, session timer (`25m`, `45m`, `60m`), and AI Guardian Persona (`Friendly Desi Dost`, `Strict Professor`, `Calm Focus Coach`).
   - Live `getDisplayMedia()` screen/tab sharing with silent 12-second `640×360` JPEG sampling.
   - **Scan Now** button + **Demo Mode (Simulate Screens)** bar (`Focused`, `Distracted`, `Stuck`).

3. **Gemini Multimodal Brain & Strict JSON Schema**
   - Enforces `responseMimeType: "application/json"` and `responseSchema` for `{ status, detected_activity, nudge_message, auto_tutor_hint }`.
   - Passes previous scan status and consecutive same-screen counts to detect when a user is stuck for 2+ scans.

4. **Autonomous Interventions**
   - **Distracted**: Synthesized Web Audio API alert chime + glowing red Reality-Check Intervention Overlay with a 5-second countdown lock + Focus Score deduction.
   - **Stuck**: Automatically highlights and populates the **Proactive Auto-Tutor** side panel with formatted markdown hints & copyable code blocks.
   - **Focused**: Emerald `Deep Focus Verified` pulse and live Focused Time tracking.

5. **Live Analytics & Observation Timeline**
   - Real-time KPI cards (`Focus Score %`, `Focused vs. Distracted Time`, `Auto-Tutor Assists`) and a scrollable timestamped AI Observation Timeline.

## How to Run

Open [`index.html`](./index.html) directly in any modern browser (Chrome, Edge, Firefox), or serve the folder locally:

```bash
npx serve .
```
