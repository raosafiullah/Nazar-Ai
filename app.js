(() => {
  'use strict';

  // ============================================================================
  // Constants & Configuration
  // ============================================================================
  const GEMINI_API_ENDPOINT =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
  const DEFAULT_GEMINI_API_KEY = ''; // paste your own key via the API Key button
  const STORAGE_API_KEY = 'nazarai_gemini_api_key';
  const SCAN_INTERVAL_SECONDS = 12;
  const OVERLAY_LOCK_SECONDS = 5;

  const PERSONA_PROMPTS = {
    'Friendly Desi Dost':
      'Speak like a witty, supportive Pakistani/Indian coding & study friend using relatable Roman Urdu + English mix (e.g., "Yaar", "Bhai", "scene on hai", "focus kar le"). Keep it friendly, punchy, and motivating.',
    'Strict Professor':
      'Speak like a direct, disciplined university computer science professor. Be concise, authoritative, academic, and uncompromising about deadlines and rigor.',
    'Calm Focus Coach':
      'Speak like a supportive, mindful productivity coach. Use calm, grounding, empathetic phrasing to gently guide attention back or break problems into small steps.'
  };

  // ============================================================================
  // Application State (Ephemeral RAM-only except API key in localStorage)
  // ============================================================================
  const state = {
    apiKey: '',
    isWatching: false,
    isPaused: false,
    isDemoPreview: false,
    lastDemoScenario: null,
    isAnalyzing: false,
    mediaStream: null,
    sessionDurationMinutes: 25,
    sessionRemainingSeconds: 25 * 60,
    scanCountdownSeconds: SCAN_INTERVAL_SECONDS,
    previousStatus: 'idle',
    previousActivity: '',
    consecutiveSameScreenCount: 0,
    activeFocusState: 'idle', // 'idle' | 'focused' | 'distracted' | 'stuck'
    focusedSeconds: 0,
    distractedSeconds: 0,
    distractionCount: 0,
    tutorAssistsCount: 0,
    focusScore: 100,
    overlayIntervalId: null,
    mainTickId: null,
    audioCtx: null
  };

  // ============================================================================
  // DOM References
  // ============================================================================
  const el = {
    captureCanvas: document.getElementById('captureCanvas'),
    demoPreviewCanvas: document.getElementById('demoPreviewCanvas'),
    screenVideo: document.getElementById('screenVideo'),
    previewPlaceholder: document.getElementById('previewPlaceholder'),
    pausedVeil: document.getElementById('pausedVeil'),
    previewCard: document.getElementById('previewCard'),
    previewResBadge: document.getElementById('previewResBadge'),
    deepFocusBadge: document.getElementById('deepFocusBadge'),
    analyzingBadge: document.getElementById('analyzingBadge'),
    analyzingText: document.getElementById('analyzingText'),

    statusPill: document.getElementById('statusPill'),
    statusDot: document.getElementById('statusDot'),
    statusLabel: document.getElementById('statusLabel'),

    privacyShieldToggle: document.getElementById('privacyShieldToggle'),
    privacyInfoBtn: document.getElementById('privacyInfoBtn'),
    privacyTooltip: document.getElementById('privacyTooltip'),
    pauseWatchBtn: document.getElementById('pauseWatchBtn'),
    pauseWatchLabel: document.getElementById('pauseWatchLabel'),
    openApiModalBtn: document.getElementById('openApiModalBtn'),
    apiKeyStatusBadge: document.getElementById('apiKeyStatusBadge'),

    goalInput: document.getElementById('goalInput'),
    personaSelect: document.getElementById('personaSelect'),
    sessionTimerDisplay: document.getElementById('sessionTimerDisplay'),
    durationButtons: document.querySelectorAll('.duration-btn'),
    startWatchBtn: document.getElementById('startWatchBtn'),
    startWatchLabel: document.getElementById('startWatchLabel'),
    scanNowBtn: document.getElementById('scanNowBtn'),
    scanCountdownBadge: document.getElementById('scanCountdownBadge'),
    nextScanSeconds: document.getElementById('nextScanSeconds'),
    demoButtons: document.querySelectorAll('.demo-btn'),

    kpiFocusScore: document.getElementById('kpiFocusScore'),
    kpiFocusDelta: document.getElementById('kpiFocusDelta'),
    kpiFocusBar: document.getElementById('kpiFocusBar'),
    kpiFocusedTime: document.getElementById('kpiFocusedTime'),
    kpiDistractedTime: document.getElementById('kpiDistractedTime'),
    kpiDistractionCount: document.getElementById('kpiDistractionCount'),
    kpiTutorAssists: document.getElementById('kpiTutorAssists'),
    kpiLastScanSource: document.getElementById('kpiLastScanSource'),

    timelineContainer: document.getElementById('timelineContainer'),
    timelineEmpty: document.getElementById('timelineEmpty'),
    clearTimelineBtn: document.getElementById('clearTimelineBtn'),

    autoTutorPanel: document.getElementById('autoTutorPanel'),
    tutorIconWrap: document.getElementById('tutorIconWrap'),
    tutorStateTag: document.getElementById('tutorStateTag'),
    tutorContextBanner: document.getElementById('tutorContextBanner'),
    tutorTimestamp: document.getElementById('tutorTimestamp'),
    tutorDetectedActivity: document.getElementById('tutorDetectedActivity'),
    tutorContent: document.getElementById('tutorContent'),

    apiModal: document.getElementById('apiModal'),
    closeApiModalBtn: document.getElementById('closeApiModalBtn'),
    cancelApiModalBtn: document.getElementById('cancelApiModalBtn'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    apiEndpointDisplay: document.getElementById('apiEndpointDisplay'),
    toggleApiKeyVisBtn: document.getElementById('toggleApiKeyVisBtn'),
    saveApiKeyBtn: document.getElementById('saveApiKeyBtn'),
    clearApiKeyBtn: document.getElementById('clearApiKeyBtn'),

    distractionOverlay: document.getElementById('distractionOverlay'),
    overlayDetectedActivity: document.getElementById('overlayDetectedActivity'),
    overlayPersonaLabel: document.getElementById('overlayPersonaLabel'),
    overlayNudgeMessage: document.getElementById('overlayNudgeMessage'),
    dismissOverlayBtn: document.getElementById('dismissOverlayBtn'),
    overlayCountdown: document.getElementById('overlayCountdown'),

    toastContainer: document.getElementById('toastContainer')
  };

  // ============================================================================
  // Initialization
  // ============================================================================
  function init() {
    loadSavedApiKey();
    bindEvents();
    updatePrivacyBadge();
    updateKpiDisplay();
    updateSessionTimerDisplay();
    startMainSecondTicker();
    addTestAlertButton();
    if (!state.apiKey) {
      showToast('Add your Gemini API key (top right) to enable live AI scans.', 'amber');
    }
  }

  function bindEvents() {
    // Privacy tooltip toggle on click for touch devices
    el.privacyInfoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      el.privacyTooltip.classList.toggle('hidden');
    });
    document.addEventListener('click', () => {
      el.privacyTooltip.classList.add('hidden');
    });

    el.privacyShieldToggle.addEventListener('change', updatePrivacyBadge);
    el.pauseWatchBtn.addEventListener('click', togglePauseWatch);

    // API Modal Controls
    el.openApiModalBtn.addEventListener('click', openApiModal);
    el.closeApiModalBtn.addEventListener('click', closeApiModal);
    el.cancelApiModalBtn.addEventListener('click', closeApiModal);
    el.apiModal.addEventListener('click', (e) => {
      if (e.target === el.apiModal) closeApiModal();
    });
    el.toggleApiKeyVisBtn.addEventListener('click', () => {
      const isPass = el.apiKeyInput.type === 'password';
      el.apiKeyInput.type = isPass ? 'text' : 'password';
      el.toggleApiKeyVisBtn.textContent = isPass ? 'Hide' : 'Show';
    });
    el.saveApiKeyBtn.addEventListener('click', saveApiKey);
    el.clearApiKeyBtn.addEventListener('click', clearApiKey);

    // Duration Buttons
    el.durationButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.dataset.duration);
        selectDuration(mins);
      });
    });

    // Screen Watch & Scan Now
    el.startWatchBtn.addEventListener('click', () => {
      unlockAudioContext();
      requestNotificationPermission();
      if (!state.isWatching) openFloatingAlertWindow();
      if (state.isWatching) {
        stopScreenWatch();
      } else {
        startScreenWatch();
      }
    });

    el.scanNowBtn.addEventListener('click', () => {
      unlockAudioContext();
      triggerScan({ manual: true });
    });

    // Demo Mode Buttons
    el.demoButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudioContext();
        const scenario = btn.dataset.demo;
        runDemoScenario(scenario);
      });
    });

    // Timeline Clear
    el.clearTimelineBtn.addEventListener('click', () => {
      el.timelineContainer.innerHTML = '';
      el.timelineContainer.appendChild(el.timelineEmpty);
      el.timelineEmpty.classList.remove('hidden');
    });

    // Overlay Dismiss
    el.dismissOverlayBtn.addEventListener('click', dismissDistractionOverlay);
  }

  // ============================================================================
  // API Key Management (localStorage)
  // ============================================================================
  function getGeminiEndpoint(apiKey) {
    // Both AIza... and the newer AQ.... keys from Google AI Studio use this endpoint.
    return GEMINI_API_ENDPOINT;
  }

  function loadSavedApiKey() {
    try {
      const saved = localStorage.getItem(STORAGE_API_KEY);
      if (DEFAULT_GEMINI_API_KEY || saved === null) {
        state.apiKey = DEFAULT_GEMINI_API_KEY;
        localStorage.setItem(STORAGE_API_KEY, state.apiKey);
      } else if (saved.trim().startsWith('AQ.Ab8RN6Jo1Q')) {
        // old built-in key from an earlier version: its project has the API disabled
        state.apiKey = '';
        localStorage.setItem(STORAGE_API_KEY, '');
      } else {
        state.apiKey = saved.trim();
      }
      el.apiKeyInput.value = state.apiKey;
    } catch (_) {
      state.apiKey = DEFAULT_GEMINI_API_KEY;
    }
    updateApiKeyBadge();
  }

  function updateApiKeyBadge() {
    if (el.apiEndpointDisplay) {
      el.apiEndpointDisplay.textContent = getGeminiEndpoint(state.apiKey);
    }
    if (state.apiKey) {
      el.apiKeyStatusBadge.textContent = 'Gemini Key Saved';
      el.openApiModalBtn.classList.remove('border-indigo-500/40', 'bg-indigo-500/15', 'text-indigo-200');
      el.openApiModalBtn.classList.add('border-emerald-500/40', 'bg-emerald-500/15', 'text-emerald-200');
    } else {
      el.apiKeyStatusBadge.textContent = 'Set Gemini API Key';
      el.openApiModalBtn.classList.add('border-indigo-500/40', 'bg-indigo-500/15', 'text-indigo-200');
      el.openApiModalBtn.classList.remove('border-emerald-500/40', 'bg-emerald-500/15', 'text-emerald-200');
    }
  }

  function openApiModal() {
    el.apiKeyInput.value = state.apiKey;
    el.apiModal.classList.remove('hidden');
    el.apiKeyInput.focus();
  }

  function closeApiModal() {
    el.apiModal.classList.add('hidden');
  }

  function saveApiKey() {
    const val = el.apiKeyInput.value.trim();
    if (!val) {
      showToast('Please paste a valid Google Gemini API key.', 'amber');
      return;
    }
    state.apiKey = val;
    try {
      localStorage.setItem(STORAGE_API_KEY, val);
    } catch (_) {
      // Ignore storage errors in strict private modes
    }
    updateApiKeyBadge();
    closeApiModal();
    showToast('Gemini API key saved locally in browser storage.', 'emerald');
  }

  function clearApiKey() {
    state.apiKey = '';
    el.apiKeyInput.value = '';
    try {
      localStorage.setItem(STORAGE_API_KEY, '');
    } catch (_) {}
    updateApiKeyBadge();
    showToast('Gemini API key cleared.', 'indigo');
  }

  // ============================================================================
  // Privacy Shield & Pause Watch
  // ============================================================================
  function getCaptureDimensions() {
    return el.privacyShieldToggle.checked
      ? { width: 640, height: 360 }
      : { width: 1280, height: 720 };
  }

  function updatePrivacyBadge() {
    const { width, height } = getCaptureDimensions();
    el.captureCanvas.width = width;
    el.captureCanvas.height = height;
    el.previewResBadge.textContent = `${width}×${height} • RAM-Only`;
  }

  function togglePauseWatch() {
    if (!state.isWatching && !state.isDemoPreview) return;
    state.isPaused = !state.isPaused;
    if (state.isPaused) {
      el.pauseWatchLabel.textContent = 'Resume Watch';
      el.pausedVeil.classList.remove('hidden');
      setStatusPill('paused');
      showToast('Screen Watch paused. Ephemeral frame capture suspended.', 'amber');
    } else {
      el.pauseWatchLabel.textContent = 'Pause Watch';
      el.pausedVeil.classList.add('hidden');
      state.scanCountdownSeconds = SCAN_INTERVAL_SECONDS;
      setStatusPill(state.activeFocusState);
      showToast('Screen Watch resumed.', 'emerald');
    }
  }

  // ============================================================================
  // Duration & Main 1-Second Ticker
  // ============================================================================
  function selectDuration(minutes) {
    state.sessionDurationMinutes = minutes;
    state.sessionRemainingSeconds = minutes * 60;
    updateSessionTimerDisplay();

    el.durationButtons.forEach((btn) => {
      const isSelected = Number(btn.dataset.duration) === minutes;
      btn.classList.toggle('border-indigo-500/60', isSelected);
      btn.classList.toggle('bg-indigo-500/25', isSelected);
      btn.classList.toggle('text-white', isSelected);
      btn.classList.toggle('border-slate-700', !isSelected);
      btn.classList.toggle('bg-[#0B0F19]', !isSelected);
      btn.classList.toggle('text-slate-300', !isSelected);
    });
  }

  function startMainSecondTicker() {
    if (state.mainTickId) clearInterval(state.mainTickId);
    if (state.tickWorker) state.tickWorker.terminate();

    // Browsers throttle setInterval in background tabs (down to ~1/min), so
    // when you switch to another app NazarAI would stop scanning. A Worker
    // timer keeps ticking at 1s even while this tab is hidden.
    try {
      const blob = new Blob(
        ['setInterval(()=>postMessage(1),1000);'],
        { type: 'application/javascript' }
      );
      state.tickWorker = new Worker(URL.createObjectURL(blob));
      state.tickWorker.onmessage = mainTick;
      state.tickWorker.onerror = () => {
        state.tickWorker.terminate();
        state.tickWorker = null;
        state.mainTickId = setInterval(mainTick, 1000);
      };
    } catch (_) {
      state.mainTickId = setInterval(mainTick, 1000);
    }
  }

  function mainTick() {
    {
      const activeSession = (state.isWatching || state.isDemoPreview) && !state.isPaused;

      if (activeSession) {
        // Tick session countdown
        if (state.sessionRemainingSeconds > 0) {
          state.sessionRemainingSeconds -= 1;
          updateSessionTimerDisplay();
        }

        // Smoothly increment focused or distracted time
        if (state.activeFocusState === 'focused') {
          state.focusedSeconds += 1;
          updateKpiDisplay();
        } else if (state.activeFocusState === 'distracted') {
          state.distractedSeconds += 1;
          updateKpiDisplay();
        }
      }

      // Tick 12-second screen capture sampler only during live screen watch
      if (state.isWatching && !state.isPaused) {
        state.scanCountdownSeconds -= 1;
        if (state.scanCountdownSeconds <= 0) {
          state.scanCountdownSeconds = SCAN_INTERVAL_SECONDS;
          triggerScan({ manual: false });
        }
        el.nextScanSeconds.textContent = `${state.scanCountdownSeconds}s`;
      }
    }
  }

  function updateSessionTimerDisplay() {
    el.sessionTimerDisplay.textContent = formatMMSS(state.sessionRemainingSeconds);
  }

  // ============================================================================
  // Screen Capture Engine (getDisplayMedia + RAM-only <canvas>)
  // ============================================================================
  async function startScreenWatch() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      showToast(
        'Screen capture is unavailable in this browser context. Use localhost/HTTPS or Demo Mode.',
        'rose'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 15, max: 30 }
        },
        audio: false
      });

      state.mediaStream = stream;
      state.isWatching = true;
      state.isPaused = false;
      state.isDemoPreview = false;
      state.scanCountdownSeconds = SCAN_INTERVAL_SECONDS;

      el.screenVideo.srcObject = stream;
      el.screenVideo.classList.remove('hidden');
      el.demoPreviewCanvas.classList.add('hidden');
      el.previewPlaceholder.classList.add('hidden');
      el.pausedVeil.classList.add('hidden');

      el.startWatchLabel.textContent = 'Stop Screen Watch';
      el.startWatchBtn.classList.remove('from-indigo-600', 'to-indigo-500');
      el.startWatchBtn.classList.add('from-rose-600', 'to-rose-500');
      el.pauseWatchBtn.disabled = false;
      el.pauseWatchLabel.textContent = 'Pause Watch';
      el.scanCountdownBadge.classList.remove('hidden');
      el.nextScanSeconds.textContent = `${SCAN_INTERVAL_SECONDS}s`;

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          stopScreenWatch();
        });
      }

      setStatusPill('focused');
      showToast('Screen Watch active. Sampling 640×360 RAM frames every 12s.', 'emerald');

      // Run first scan shortly after stream metadata is ready
      setTimeout(() => {
        if (state.isWatching && !state.isPaused) {
          triggerScan({ manual: false });
        }
      }, 900);
    } catch (err) {
      if (err && err.name !== 'AbortError' && err.name !== 'NotAllowedError') {
        showToast(`Could not start screen watch: ${err.message}`, 'rose');
      } else {
        showToast('Screen sharing permission was cancelled.', 'amber');
      }
    }
  }

  function stopScreenWatch() {
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach((t) => t.stop());
      state.mediaStream = null;
    }
    state.isWatching = false;
    state.isPaused = false;
    el.screenVideo.srcObject = null;
    el.screenVideo.classList.add('hidden');

    if (!state.isDemoPreview) {
      el.previewPlaceholder.classList.remove('hidden');
      el.pauseWatchBtn.disabled = true;
      setStatusPill('idle');
    }

    el.pausedVeil.classList.add('hidden');
    el.startWatchLabel.textContent = 'Start Screen Watch';
    el.startWatchBtn.classList.add('from-indigo-600', 'to-indigo-500');
    el.startWatchBtn.classList.remove('from-rose-600', 'to-rose-500');
    el.scanCountdownBadge.classList.add('hidden');
    el.deepFocusBadge.classList.add('hidden');
    el.previewCard.classList.remove('emerald-focus-glow');
  }

  async function captureFrameAsBase64Jpeg() {
    const { width, height } = getCaptureDimensions();
    el.captureCanvas.width = width;
    el.captureCanvas.height = height;
    const ctx = el.captureCanvas.getContext('2d', { alpha: false });

    let drewLive = false;
    if (state.isWatching && state.mediaStream) {
      // ImageCapture.grabFrame() reads straight from the track, so it keeps
      // returning fresh frames even when this tab is hidden.
      const [track] = state.mediaStream.getVideoTracks();
      if (track && 'ImageCapture' in window) {
        try {
          const bmp = await new ImageCapture(track).grabFrame();
          ctx.drawImage(bmp, 0, 0, width, height);
          if (bmp.close) bmp.close();
          drewLive = true;
        } catch (_) {}
      }
    }

    if (drewLive) {
      // frame already drawn
    } else if (state.isWatching && el.screenVideo.videoWidth > 0) {
      ctx.drawImage(el.screenVideo, 0, 0, width, height);
    } else if (state.isDemoPreview) {
      ctx.drawImage(el.demoPreviewCanvas, 0, 0, width, height);
    } else {
      return null;
    }

    const dataUrl = el.captureCanvas.toDataURL('image/jpeg', 0.72);
    // Clear canvas immediately after extracting JPEG in RAM
    ctx.clearRect(0, 0, width, height);
    return dataUrl.split(',')[1];
  }

  // ============================================================================
  // Scan Trigger & Gemini 3.5 Flash-Lite Multimodal Brain
  // ============================================================================
  async function triggerScan({ manual = false } = {}) {
    if (state.isPaused) {
      if (manual) showToast('Resume Watch before scanning.', 'amber');
      return;
    }
    if (state.isAnalyzing) {
      if (manual) showToast('An AI scan is already in progress...', 'indigo');
      return;
    }

    const base64Jpeg = await captureFrameAsBase64Jpeg();
    if (!base64Jpeg) {
      showToast('Start Screen Watch or click a Demo Mode button first.', 'amber');
      return;
    }

    if (!state.apiKey) {
      if (state.isDemoPreview && state.lastDemoScenario) {
        await runSimulatedAiResponse(state.lastDemoScenario);
      } else {
        showToast('Please set your Gemini API Key to analyze live screens.', 'amber');
        openApiModal();
      }
      return;
    }

    await analyzeFrameWithGemini(base64Jpeg);
  }

  async function analyzeFrameWithGemini(base64Jpeg) {
    state.isAnalyzing = true;
    setFloatingDetail('Scanning screen…');
    setAnalyzingUi(true, 'Gemini 3.5 Flash-Lite Analyzing...');

    const goal = el.goalInput.value.trim() || 'Study and stay focused';
    const persona = el.personaSelect.value;
    const personaGuide = PERSONA_PROMPTS[persona] || PERSONA_PROMPTS['Calm Focus Coach'];

    const systemInstruction = [
      'You are NazarAI, an autonomous screen-watch focus and study guardian.',
      'Analyze the provided 640x360 screenshot of the user screen against their declared study/work goal.',
      `User Goal: "${goal}"`,
      `Selected AI Persona: "${persona}" -> ${personaGuide}`,
      `Previous Scan Status: "${state.previousStatus}"`,
      `Previous Detected Activity: "${state.previousActivity || 'None'}"`,
      `Consecutive Scans on Same/Stuck Screen: ${state.consecutiveSameScreenCount}`,
      '',
      'Classification rules:',
      '1. "distracted": User is on entertainment/shorts/reels, ANY social media or messaging app (WhatsApp, Instagram, Facebook, TikTok, Snapchat, X/Twitter, Telegram, Discord, Reddit, Messenger, LinkedIn feed), YouTube that is not clearly about the goal, gaming, or unrelated browsing. If the goal is not explicitly about that app, choose "distracted" even if you are unsure.',
      '2. "stuck": ONLY for work/study screens showing compiler/runtime errors (e.g., segmentation fault, stack trace, syntax error), OR no progress on the same work/study problem for 2+ consecutive scans. NEVER use "stuck" for social media, messaging or entertainment screens.',
      'Ignore any small floating NazarAI window; judge only the rest of the screen.',
      '3. "focused": User is actively coding, reading docs, writing notes, or studying aligned with their goal.',
      '',
      'Output rules (strict JSON):',
      '- status: exactly one of "focused", "distracted", or "stuck".',
      '- detected_activity: concise 1-sentence description of what is visible on screen.',
      '- nudge_message: personalized 1-2 sentence message strictly in the selected AI Persona voice.',
      '- auto_tutor_hint: if status is "stuck" or coding/studying where a tip helps, provide a concise, actionable step-by-step hint or explanation (use markdown bullet points and fenced code blocks where helpful); otherwise return "".'
    ].join('\n');

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: systemInstruction },
            {
              inline_data: {
                mime_type: 'image/jpeg',
                data: base64Jpeg
              }
            }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            status: {
              type: 'STRING',
              enum: ['focused', 'distracted', 'stuck']
            },
            detected_activity: { type: 'STRING' },
            nudge_message: { type: 'STRING' },
            auto_tutor_hint: { type: 'STRING' }
          },
          required: ['status', 'detected_activity', 'nudge_message', 'auto_tutor_hint']
        }
      }
    };

    try {
      const endpoint = getGeminiEndpoint(state.apiKey);
      const response = await fetch(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': state.apiKey.trim()
          },
          body: JSON.stringify(payload)
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Gemini API HTTP ${response.status}: ${errText.slice(0, 180)}`);
      }

      const data = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Empty response returned by Gemini API.');
      }

      const parsed = parseStrictJsonResult(rawText);
      handleAnalysisResult(parsed, 'Gemini 3.5 Flash-Lite');
    } catch (err) {
      console.error('Gemini API error:', err);
      showToast(`Gemini Error: ${err.message}`, 'rose');
      reportScanError(err.message);
      // If running Demo Mode and API key failed/rate-limited, keep demo responsive
      if (state.isDemoPreview && state.lastDemoScenario) {
        await runSimulatedAiResponse(state.lastDemoScenario, true);
      }
    } finally {
      state.isAnalyzing = false;
      setAnalyzingUi(false);
    }
  }

  function friendlyHint(message) {
    if (/404|no longer available|not found/i.test(message))
      return 'Fix: the Gemini model name is retired or unavailable. Check the current model name at ai.google.dev/gemini-api/docs/models and update GEMINI_API_ENDPOINT at the top of app.js.';
    if (/ACCESS_TOKEN_TYPE_UNSUPPORTED|401|UNAUTHENTICATED/i.test(message))
      return 'Fix: Google rejected this key type. In AI Studio, create a NEW key in a NEW project (Create API key -> Create project), then paste it via the API Key button.';
    if (/403|not been used|disabled|PERMISSION_DENIED/i.test(message))
      return 'Fix: the Gemini API is not enabled for this key\'s project. Create a new key at aistudio.google.com/apikey and paste it via the API Key button.';
    if (/400|API key not valid|INVALID_ARGUMENT/i.test(message))
      return 'Fix: the API key looks invalid. Re-copy it from aistudio.google.com/apikey (no spaces).';
    if (/429|quota|RESOURCE_EXHAUSTED/i.test(message))
      return 'Fix: rate limit or quota reached. Wait a minute and try again.';
    return '';
  }

  function reportScanError(message) {
    const hint = friendlyHint(message);
    el.kpiLastScanSource.textContent = `Last scan ${formatClockTime(new Date())}: FAILED`;
    updateFloatingWindow('error', hint || 'Gemini request failed — no analysis.', message.slice(0, 120));
    el.timelineEmpty.classList.add('hidden');
    const item = document.createElement('div');
    item.className = 'p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 space-y-1';
    item.innerHTML =
      '<div class="text-[10px] font-bold tracking-wider text-rose-300">SCAN FAILED • ' +
      escapeHtml(formatClockTime(new Date())) + '</div>' +
      '<p class="text-xs text-rose-200 break-words">' + escapeHtml(message) + '</p>' +
      (hint ? '<p class="text-xs text-amber-200 font-medium">' + escapeHtml(hint) + '</p>' : '');
    el.timelineContainer.prepend(item);
  }

  function parseStrictJsonResult(rawText) {
    let cleaned = rawText.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    }
    const obj = JSON.parse(cleaned);
    const validStatuses = ['focused', 'distracted', 'stuck'];
    const status = validStatuses.includes(obj.status) ? obj.status : 'focused';
    return {
      status,
      detected_activity: String(obj.detected_activity || 'Screen activity analyzed.'),
      nudge_message: String(obj.nudge_message || 'Stay locked in on your goal.'),
      auto_tutor_hint: String(obj.auto_tutor_hint || '')
    };
  }

  function setAnalyzingUi(active, label = 'Gemini Analyzing...') {
    el.analyzingText.textContent = label;
    el.analyzingBadge.classList.toggle('hidden', !active);
    el.scanNowBtn.disabled = active;
  }

  // ============================================================================
  // Autonomous Interventions Engine
  // ============================================================================
  function handleAnalysisResult(result, sourceLabel) {
    // Track consecutive same-screen / stuck occurrences
    const sameScreen =
      result.detected_activity.toLowerCase() === state.previousActivity.toLowerCase();
    if (result.status === 'stuck' || (sameScreen && result.status !== 'distracted')) {
      state.consecutiveSameScreenCount += 1;
    } else {
      state.consecutiveSameScreenCount = 0;
    }

    state.previousStatus = result.status;
    state.previousActivity = result.detected_activity;
    state.activeFocusState = result.status;

    el.kpiLastScanSource.textContent = `Last scan: ${sourceLabel}`;

    // Reset visual card highlights before applying new state
    el.previewCard.classList.remove('emerald-focus-glow');
    el.deepFocusBadge.classList.add('hidden');
    el.autoTutorPanel.classList.remove('tutor-active-glow', 'border-amber-400/60');
    el.autoTutorPanel.classList.add('border-indigo-500/25');

    if (result.status === 'distracted') {
      setStatusPill('distracted');
      state.distractionCount += 1;
      state.focusScore = Math.max(0, state.focusScore - 8);
      if (!state.isWatching) {
        state.distractedSeconds += SCAN_INTERVAL_SECONDS;
      }

      playAlertChime();
      triggerDistractionOverlay(result);
      alertOutsideTab(result, 'distracted');
    } else if (result.status === 'stuck') {
      setStatusPill('stuck');
      state.tutorAssistsCount += 1;
      activateAutoTutorPanel(result, true);
      alertOutsideTab(result, 'stuck');
    } else {
      // Focused
      setStatusPill('focused');
      el.deepFocusBadge.classList.remove('hidden');
      el.previewCard.classList.add('emerald-focus-glow');
      state.focusScore = Math.min(100, state.focusScore + 2);
      if (!state.isWatching && state.focusedSeconds === 0) {
        state.focusedSeconds += SCAN_INTERVAL_SECONDS;
      }

      if (result.auto_tutor_hint && result.auto_tutor_hint.trim().length > 0) {
        activateAutoTutorPanel(result, false);
      }
    }

    updateKpiDisplay();
    appendTimelineEntry(result, sourceLabel);
    console.log('[NazarAI scan]', result.status, '|', result.detected_activity);
    updateFloatingWindow(result.status, result.nudge_message, 'Saw: ' + result.detected_activity);
    el.kpiLastScanSource.textContent = `Last scan ${formatClockTime(new Date())}: ${result.status.toUpperCase()} (${sourceLabel})`;
  }

  function setStatusPill(statusKey) {
    const configs = {
      idle: {
        label: 'Idle',
        pill: 'border-slate-700 bg-slate-800/80 text-slate-300',
        dot: 'bg-slate-400'
      },
      paused: {
        label: 'Paused',
        pill: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        dot: 'bg-amber-400'
      },
      focused: {
        label: 'Deep Focus',
        pill: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 shadow-glow-emerald',
        dot: 'bg-emerald-400 pulse-ring text-emerald-400'
      },
      distracted: {
        label: 'Distracted',
        pill: 'border-rose-500/60 bg-rose-500/20 text-rose-300 shadow-glow-red',
        dot: 'bg-rose-400 pulse-ring text-rose-400'
      },
      stuck: {
        label: 'Auto-Tutor Active',
        pill: 'border-amber-500/60 bg-amber-500/20 text-amber-300 shadow-glow-amber',
        dot: 'bg-amber-400 pulse-ring text-amber-400'
      }
    };

    const cfg = configs[statusKey] || configs.idle;
    el.statusPill.className =
      'relative inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border transition-all duration-300 ' +
      cfg.pill;
    el.statusDot.className = 'relative w-2 h-2 rounded-full ' + cfg.dot;
    el.statusLabel.textContent = cfg.label;
  }

  // ============================================================================
  // Out-of-tab alerts: the in-page overlay is invisible when you're in another
  // app, so also use a system notification, spoken nudge, and tab-title flash.
  // ============================================================================
  function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }

  async function openFloatingAlertWindow() {
    if (!('documentPictureInPicture' in window)) return;
    if (state.pipWindow && !state.pipWindow.closed) return;
    try {
      const pip = await window.documentPictureInPicture.requestWindow({ width: 250, height: 100 });
      pip.document.body.style.cssText = 'margin:0;font-family:system-ui,sans-serif;';
      pip.document.body.innerHTML =
        '<div id="box" style="box-sizing:border-box;height:100vh;padding:8px;display:flex;flex-direction:column;gap:4px;color:#e2e8f0;background:#0B0F19">' +
        '<div id="ttl" style="font-weight:700;font-size:11px;letter-spacing:.05em"></div>' +
        '<div id="msg" style="font-size:11px;line-height:1.3;max-height:44px;overflow:hidden"></div>' +
        '<div id="det" style="font-size:10px;color:#94a3b8;line-height:1.2;max-height:26px;overflow:hidden"></div></div>';
      state.pipWindow = pip;
      pip.addEventListener('pagehide', () => { state.pipWindow = null; });
      updateFloatingWindow('idle', 'NazarAI is watching your screen.');
    } catch (_) {}
  }

  function updateFloatingWindow(status, text, detail) {
    const w = state.pipWindow;
    if (!w || w.closed) return;
    const cfg = {
      idle: ['#0B0F19', '#94a3b8', 'NAZARAI • WATCHING'],
      focused: ['#052e22', '#34d399', 'OK'],
      distracted: ['#7f1d1d', '#fecaca', '🚨 DISTRACTED — GET BACK!'],
      stuck: ['#78350f', '#fde68a', '🛟 STUCK — CHECK AUTO-TUTOR'],
      error: ['#1e1b4b', '#c7d2fe', '⚠ SCAN FAILED']
    }[status] || [];
    const box = w.document.getElementById('box');
    if (!box) return;
    box.style.background = cfg[0];
    const t = w.document.getElementById('ttl');
    t.style.color = cfg[1];
    t.textContent = cfg[2];
    w.document.getElementById('msg').textContent = text;
    w.document.getElementById('det').textContent = detail || '';
  }

  function setFloatingDetail(text) {
    const w = state.pipWindow;
    if (!w || w.closed) return;
    const d = w.document.getElementById('det');
    if (d) d.textContent = text;
  }

  function addTestAlertButton() {
    if (!el.scanNowBtn || document.getElementById('testAlertBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'testAlertBtn';
    btn.type = 'button';
    btn.className = el.scanNowBtn.className;
    btn.textContent = 'Test Alert (5s)';
    btn.disabled = false;
    btn.addEventListener('click', () => {
      unlockAudioContext();
      requestNotificationPermission();
      openFloatingAlertWindow();
      showToast('Switch to another app now — alert fires in 5 seconds.', 'amber');
      setTimeout(() => {
        const fake = {
          status: 'distracted',
          detected_activity: 'Test: social media detected.',
          nudge_message: 'This is a test alert from NazarAI. Get back to work!',
          auto_tutor_hint: ''
        };
        playAlertChime();
        alertOutsideTab(fake, 'distracted');
      }, 5000);
    });
    el.scanNowBtn.insertAdjacentElement('afterend', btn);

    const scanBtn = document.createElement('button');
    scanBtn.id = 'delayedScanBtn';
    scanBtn.type = 'button';
    scanBtn.className = el.scanNowBtn.className;
    scanBtn.textContent = 'Real Scan in 5s';
    scanBtn.disabled = false;
    scanBtn.addEventListener('click', () => {
      unlockAudioContext();
      showToast('Switch to your social app now — real AI scan in 5 seconds.', 'amber');
      setTimeout(() => triggerScan({ manual: true }), 5000);
    });
    btn.insertAdjacentElement('afterend', scanBtn);
  }

  function alertOutsideTab(result, kind) {
    updateFloatingWindow(kind, result.nudge_message);
    const title = kind === 'distracted' ? '🚨 NazarAI: Back to focus!' : '🛟 NazarAI: Auto-Tutor has a hint';

    // 1. System notification (shows on top of whatever app you're in)
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(title, {
          body: result.nudge_message,
          tag: 'nazarai-alert',
          requireInteraction: kind === 'distracted'
        });
        n.onclick = () => { window.focus(); n.close(); };
      }
    } catch (_) {}

    // 2. Speak the nudge out loud (works even if the tab is in the background)
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(result.nudge_message);
        u.rate = 1;
        window.speechSynthesis.speak(u);
      }
    } catch (_) {}

    // 3. Flash the tab title until the user comes back
    if (document.hidden) {
      const original = state.originalTitle || document.title;
      state.originalTitle = original;
      let on = false;
      clearInterval(state.titleFlashId);
      state.titleFlashId = setInterval(() => {
        document.title = on ? original : title;
        on = !on;
      }, 900);
      const stop = () => {
        if (document.hidden) return;
        clearInterval(state.titleFlashId);
        document.title = original;
        document.removeEventListener('visibilitychange', stop);
      };
      document.addEventListener('visibilitychange', stop);
    }
  }

  // ============================================================================
  // Web Audio API Synthesized Chime (No external MP3 needed)
  // ============================================================================
  function unlockAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!state.audioCtx) {
      state.audioCtx = new AudioCtx();
    }
    if (state.audioCtx.state === 'suspended') {
      state.audioCtx.resume().catch(() => {});
    }
  }

  function playAlertChime() {
    try {
      unlockAudioContext();
      const ctx = state.audioCtx;
      if (!ctx) return;

      const now = ctx.currentTime;
      const notes = [
        { freq: 659.25, start: 0, dur: 0.16 }, // E5
        { freq: 493.88, start: 0.14, dur: 0.28 } // B4
      ];

      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);

        gain.gain.setValueAtTime(0.001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(0.14, now + n.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    } catch (_) {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  }

  // ============================================================================
  // Reality-Check Intervention Overlay (5-Second Lockout)
  // ============================================================================
  function triggerDistractionOverlay(result) {
    if (state.overlayIntervalId) clearInterval(state.overlayIntervalId);

    el.overlayDetectedActivity.textContent = result.detected_activity;
    el.overlayPersonaLabel.textContent = `${el.personaSelect.value} says:`;
    el.overlayNudgeMessage.textContent = result.nudge_message;

    let remaining = OVERLAY_LOCK_SECONDS;
    el.dismissOverlayBtn.disabled = true;
    el.dismissOverlayBtn.innerHTML = `Return to Focus (<span id="overlayCountdown">${remaining}</span>s)`;
    el.distractionOverlay.classList.remove('hidden');

    state.overlayIntervalId = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(state.overlayIntervalId);
        state.overlayIntervalId = null;
        el.dismissOverlayBtn.disabled = false;
        el.dismissOverlayBtn.textContent = "I'm Back — Resume Focus";
      } else {
        const span = el.dismissOverlayBtn.querySelector('#overlayCountdown');
        if (span) span.textContent = String(remaining);
      }
    }, 1000);
  }

  function dismissDistractionOverlay() {
    if (el.dismissOverlayBtn.disabled) return;
    el.distractionOverlay.classList.add('hidden');
    state.activeFocusState = 'focused';
    setStatusPill('focused');
    el.deepFocusBadge.classList.remove('hidden');
    el.previewCard.classList.add('emerald-focus-glow');
  }

  // ============================================================================
  // Proactive Auto-Tutor Panel & Safe Markdown Formatter
  // ============================================================================
  function activateAutoTutorPanel(result, isStuckAlert) {
    const nowTime = formatClockTime(new Date());

    if (isStuckAlert) {
      el.autoTutorPanel.classList.remove('border-indigo-500/25');
      el.autoTutorPanel.classList.add('border-amber-400/60', 'tutor-active-glow');
      el.tutorStateTag.textContent = 'Active Assistance';
      el.tutorStateTag.className =
        'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/50';
      el.tutorIconWrap.className =
        'w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300';
      el.tutorContextBanner.classList.remove('hidden');
      el.tutorTimestamp.textContent = nowTime;
      el.tutorDetectedActivity.textContent = result.detected_activity;
    } else {
      el.tutorStateTag.textContent = 'Study Tip';
      el.tutorStateTag.className =
        'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40';
      el.tutorIconWrap.className =
        'w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400';
      el.tutorContextBanner.classList.add('hidden');
    }

    const hintBody =
      result.auto_tutor_hint && result.auto_tutor_hint.trim()
        ? formatTutorMarkdown(result.auto_tutor_hint)
        : '<p class="text-xs text-slate-400">Keep going! No blockers detected.</p>';

    el.tutorContent.innerHTML = `
      <div class="p-3.5 rounded-xl bg-[#0B0F19] border border-slate-800 space-y-2.5">
        <div class="flex items-center justify-between text-[11px]">
          <span class="font-semibold text-indigo-300">${escapeHtml(el.personaSelect.value)}</span>
          <span class="font-mono text-slate-500">${nowTime}</span>
        </div>
        <p class="text-xs text-slate-200 italic border-l-2 border-indigo-500/60 pl-2.5">${escapeHtml(
          result.nudge_message
        )}</p>
        <div class="pt-2 border-t border-slate-800/80 space-y-2 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
          ${hintBody}
        </div>
      </div>
    `;

    // Bind copy buttons on generated code blocks
    el.tutorContent.querySelectorAll('.copy-code-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.code || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(() => {
            btn.textContent = 'Copied!';
            setTimeout(() => {
              btn.textContent = 'Copy';
            }, 1500);
          }).catch(() => {});
        }
      });
    });
  }

  function formatTutorMarkdown(markdown) {
    // Normalize CRLF and extract fenced code blocks safely first
    const normalized = String(markdown).replace(/\r\n/g, '\n');
    const codeBlocks = [];
    const placeholderText = normalized.replace(/```(\w*)[ \t]*\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push({ lang: lang || 'code', code: code.trimEnd() });
      return `@@CODEBLOCK_${idx}@@`;
    });

    const lines = placeholderText.split('\n');
    let html = '';
    let inList = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      const blockMatch = line.match(/^@@CODEBLOCK_(\d+)@@$/);
      if (blockMatch) {
        if (inList) {
          html += '</ul>';
          inList = false;
        }
        const blk = codeBlocks[Number(blockMatch[1])];
        html += `
          <div class="my-2 rounded-xl overflow-hidden border border-slate-700/80 bg-[#060911]">
            <div class="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 text-[10px] font-mono text-slate-400">
              <span>${escapeHtml(blk.lang)}</span>
              <button type="button" class="copy-code-btn text-indigo-300 hover:text-white transition-colors" data-code="${escapeAttr(
                blk.code
              )}">Copy</button>
            </div>
            <pre class="p-3 overflow-x-auto text-[11px] font-mono text-emerald-300 leading-relaxed"><code>${escapeHtml(
              blk.code
            )}</code></pre>
          </div>
        `;
        continue;
      }

      const bulletMatch = line.match(/^(?:[-*]|\d+\.)\s+(.*)$/);
      if (bulletMatch) {
        if (!inList) {
          html += '<ul class="list-disc pl-4 space-y-1.5 text-slate-200">';
          inList = true;
        }
        html += `<li>${formatInlineMarkdown(bulletMatch[1])}</li>`;
      } else {
        if (inList) {
          html += '</ul>';
          inList = false;
        }
        if (line.length > 0) {
          html += `<p>${formatInlineMarkdown(line)}</p>`;
        }
      }
    }

    if (inList) html += '</ul>';
    return html;
  }

  function formatInlineMarkdown(text) {
    let safe = escapeHtml(text);
    safe = safe.replace(
      /`([^`]+)`/g,
      '<code class="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[11px]">$1</code>'
    );
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
    return safe;
  }

  // ============================================================================
  // KPI Cards & Observation Timeline
  // ============================================================================
  function updateKpiDisplay() {
    el.kpiFocusScore.textContent = `${state.focusScore}%`;
    el.kpiFocusBar.style.width = `${state.focusScore}%`;

    if (state.focusScore >= 80) {
      el.kpiFocusDelta.textContent = 'Optimal';
      el.kpiFocusDelta.className = 'text-xs font-medium text-emerald-400';
      el.kpiFocusBar.className =
        'h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-500';
    } else if (state.focusScore >= 55) {
      el.kpiFocusDelta.textContent = 'Moderate';
      el.kpiFocusDelta.className = 'text-xs font-medium text-amber-400';
      el.kpiFocusBar.className =
        'h-full bg-gradient-to-r from-amber-500 to-indigo-400 transition-all duration-500';
    } else {
      el.kpiFocusDelta.textContent = 'Needs Reset';
      el.kpiFocusDelta.className = 'text-xs font-medium text-rose-400';
      el.kpiFocusBar.className =
        'h-full bg-gradient-to-r from-rose-600 to-amber-500 transition-all duration-500';
    }

    el.kpiFocusedTime.textContent = formatMMSS(state.focusedSeconds);
    el.kpiDistractedTime.textContent = formatMMSS(state.distractedSeconds);
    el.kpiDistractionCount.textContent = String(state.distractionCount);
    el.kpiTutorAssists.textContent = String(state.tutorAssistsCount);
  }

  function appendTimelineEntry(result, sourceLabel) {
    el.timelineEmpty.classList.add('hidden');

    const badgeStyles = {
      focused: {
        label: 'FOCUSED',
        classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      },
      distracted: {
        label: 'DISTRACTED',
        classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40'
      },
      stuck: {
        label: 'STUCK',
        classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      }
    };

    const badge = badgeStyles[result.status] || badgeStyles.focused;
    const timestamp = formatClockTime(new Date());

    const item = document.createElement('div');
    item.className =
      'p-3 rounded-xl bg-[#0B0F19]/90 border border-slate-800 hover:border-indigo-500/30 transition-all space-y-1.5';
    item.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider border ${badge.classes}">
            ${badge.label}
          </span>
          <span class="text-[11px] font-mono text-slate-400">${timestamp}</span>
        </div>
        <span class="text-[10px] font-mono text-indigo-300/80">${escapeHtml(sourceLabel)}</span>
      </div>
      <p class="text-xs font-medium text-slate-200">${escapeHtml(result.detected_activity)}</p>
      <p class="text-[11px] text-slate-400">${escapeHtml(result.nudge_message)}</p>
    `;

    el.timelineContainer.prepend(item);
  }

  // ============================================================================
  // Demo Mode (Simulate Screens) — Realistic Canvas Mockups + Live/Fallback AI
  // ============================================================================
  async function runDemoScenario(scenario) {
    if (state.isWatching) {
      stopScreenWatch();
    }

    state.isDemoPreview = true;
    state.isPaused = false;
    state.lastDemoScenario = scenario;

    el.previewPlaceholder.classList.add('hidden');
    el.screenVideo.classList.add('hidden');
    el.pausedVeil.classList.add('hidden');
    el.demoPreviewCanvas.classList.remove('hidden');
    el.pauseWatchBtn.disabled = false;
    el.pauseWatchLabel.textContent = 'Pause Watch';

    renderDemoScreenCanvas(scenario);

    if (state.apiKey) {
      const base64Jpeg = await captureFrameAsBase64Jpeg();
      if (base64Jpeg) {
        await analyzeFrameWithGemini(base64Jpeg);
        return;
      }
    }

    await runSimulatedAiResponse(scenario, false);
  }

  async function runSimulatedAiResponse(scenario, isFallbackAfterApiErr = false) {
    setAnalyzingUi(true, 'Simulating Screen Assessment...');
    await new Promise((r) => setTimeout(r, 450));

    const persona = el.personaSelect.value;
    const goal = el.goalInput.value.trim() || 'Debug C++ Pointers Lab';
    const simData = buildPersonaSimulation(scenario, persona, goal);

    setAnalyzingUi(false);
    const label = isFallbackAfterApiErr ? 'Demo Fallback' : 'Demo Simulation';
    handleAnalysisResult(simData, label);
  }

  function buildPersonaSimulation(scenario, persona, goal) {
    if (scenario === 'focused') {
      const nudges = {
        'Friendly Desi Dost': `Shabash yaar! "${goal}" par full beast mode focus chal raha hai. Keep this momentum going!`,
        'Strict Professor': `Acceptable progress on "${goal}". Maintain this disciplined focus without switching tabs.`,
        'Calm Focus Coach': `Wonderful steady rhythm on "${goal}". Stay present and take a deep breath every 20 minutes.`
      };
      return {
        status: 'focused',
        detected_activity: 'Writing clean C++ pointer swap logic in dark-mode VS Code IDE with successful build.',
        nudge_message: nudges[persona] || nudges['Calm Focus Coach'],
        auto_tutor_hint:
          '- **Pointer Best Practice:** Prefer `std::unique_ptr` or references (`int& a, int& b`) when ownership transfer is not needed to prevent dangling pointers.'
      };
    }

    if (scenario === 'distracted') {
      const nudges = {
        'Friendly Desi Dost': `Oye bhai! "${goal}" chhor ke YouTube Shorts scroll ho rahe hain? Jaldi band kar aur wapas IDE khol!`,
        'Strict Professor': `Unacceptable distraction. You are watching YouTube Shorts instead of working on "${goal}". Close that tab immediately.`,
        'Calm Focus Coach': `Notice that your attention drifted to YouTube Shorts. Gently close the feed and return to "${goal}".`
      };
      return {
        status: 'distracted',
        detected_activity: 'Scrolling vertical YouTube Shorts entertainment feed ("TOP 10 FUNNY CAT FAILS") in browser.',
        nudge_message: nudges[persona] || nudges['Calm Focus Coach'],
        auto_tutor_hint: ''
      };
    }

    // scenario === 'stuck'
    const nudges = {
      'Friendly Desi Dost': `Arrey yaar, segmentation fault ne tang kar diya! Tension na le, Auto-Tutor ne right side par fix nikal diya hai.`,
      'Strict Professor': `You have triggered a SIGSEGV (Exit Code 139) via invalid pointer dereferencing. Review the memory fix on the right immediately.`,
      'Calm Focus Coach': `Segmentation faults happen to everyone. Let's calmly walk through the null pointer fix in your Auto-Tutor panel.`
    };
    return {
      status: 'stuck',
      detected_activity: 'VS Code + Terminal stuck on C++ Segmentation fault (core dumped) from dereferencing nullptr.',
      nudge_message: nudges[persona] || nudges['Calm Focus Coach'],
      auto_tutor_hint: [
        '**Root Cause:** You are dereferencing a `nullptr` (`*ptr = 42`) and indexing out of bounds (`i <= 5`).',
        '- **Step 1:** Always allocate or point `ptr` to a valid memory address before dereferencing.',
        '- **Step 2:** Check for `nullptr` before writing to `*ptr`.',
        '- **Step 3:** Fix the loop condition from `i <= 5` to `i < 5` to prevent buffer overflow.',
        '```cpp\nint value = 0;\nint* ptr = &value; // Valid address instead of nullptr\nif (ptr != nullptr) {\n    *ptr = 42;\n}\nfor (int i = 0; i < 5; ++i) {\n    arr[i] = i * 10;\n}\n```'
      ].join('\n')
    };
  }

  function renderDemoScreenCanvas(scenario) {
    const canvas = el.demoPreviewCanvas;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    // Base window background
    ctx.fillStyle = '#0D1117';
    ctx.fillRect(0, 0, w, h);

    if (scenario === 'focused') {
      // VS Code Sidebar + Editor + Success Terminal
      ctx.fillStyle = '#161B22';
      ctx.fillRect(0, 0, 110, h);
      ctx.fillRect(110, 0, w - 110, 30);

      // Tab
      ctx.fillStyle = '#0D1117';
      ctx.fillRect(115, 4, 150, 26);
      ctx.fillStyle = '#58A6FF';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('pointers_lab.cpp', 128, 21);

      // Sidebar files
      ctx.fillStyle = '#8B949E';
      ctx.font = '11px monospace';
      ['EXPLORER', '  src/', '  > pointers_lab.cpp', '  > Makefile', '  tests/'].forEach((t, i) => {
        ctx.fillStyle = i === 2 ? '#E6EDF3' : '#8B949E';
        ctx.fillText(t, 12, 28 + i * 22);
      });

      // Code lines
      const codeLines = [
        { n: '1', t: '#include <iostream>', c: '#FF7B72' },
        { n: '2', t: 'void swapValues(int* a, int* b) {', c: '#D2A8FF' },
        { n: '3', t: '    if (!a || !b) return;', c: '#79C0FF' },
        { n: '4', t: '    int temp = *a;', c: '#E6EDF3' },
        { n: '5', t: '    *a = *b;', c: '#E6EDF3' },
        { n: '6', t: '    *b = temp;', c: '#E6EDF3' },
        { n: '7', t: '}', c: '#D2A8FF' },
        { n: '8', t: 'int main() { int x=10, y=20; swapValues(&x, &y); }', c: '#A5D6FF' }
      ];
      codeLines.forEach((line, idx) => {
        ctx.fillStyle = '#484F58';
        ctx.fillText(line.n, 125, 62 + idx * 24);
        ctx.fillStyle = line.c;
        ctx.fillText(line.t, 150, 62 + idx * 24);
      });

      // Green Terminal Output
      ctx.fillStyle = '#090D13';
      ctx.fillRect(110, 265, w - 110, 95);
      ctx.strokeStyle = '#30363D';
      ctx.strokeRect(110, 265, w - 110, 95);
      ctx.fillStyle = '#3FB950';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('$ g++ -Wall -std=c++17 pointers_lab.cpp -o lab && ./lab', 124, 292);
      ctx.fillText('✔ Build succeeded (0 warnings, 0 errors)', 124, 316);
      ctx.fillStyle = '#E6EDF3';
      ctx.fillText('Swapped output: x = 20, y = 10', 124, 340);
    } else if (scenario === 'distracted') {
      // YouTube Shorts Browser Mockup
      ctx.fillStyle = '#18181B';
      ctx.fillRect(0, 0, w, 34);
      ctx.fillStyle = '#27272A';
      ctx.fillRect(90, 6, 360, 22);
      ctx.fillStyle = '#A1A1AA';
      ctx.font = '11px sans-serif';
      ctx.fillText('youtube.com/shorts/funny-cat-fails', 104, 21);

      // Red YouTube Shorts Logo
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(14, 7, 26, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('▶', 22, 21);
      ctx.fillText('Shorts', 46, 21);

      // Center 9:16 Short Card
      ctx.fillStyle = '#27272A';
      ctx.fillRect(215, 48, 175, 296);
      const grad = ctx.createLinearGradient(215, 48, 390, 344);
      grad.addColorStop(0, '#EC4899');
      grad.addColorStop(1, '#6366F1');
      ctx.fillStyle = grad;
      ctx.fillRect(220, 53, 165, 286);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('TOP 10 FUNNY', 246, 150);
      ctx.fillText('CAT FAILS 😂', 248, 174);
      ctx.font = '12px sans-serif';
      ctx.fillText('#shorts #memes #viral', 236, 318);

      // Action icons column
      ctx.fillStyle = '#E4E4E7';
      ctx.font = '11px sans-serif';
      ['♥ 1.2M', '💬 14K', '↗ Share'].forEach((label, idx) => {
        ctx.fillText(label, 405, 190 + idx * 45);
      });
    } else {
      // Stuck: VS Code + Red Segfault Terminal
      ctx.fillStyle = '#161B22';
      ctx.fillRect(0, 0, w, 30);
      ctx.fillStyle = '#F85149';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('● main.cpp — 2 Errors', 16, 20);

      const badLines = [
        { n: '10', t: 'int* ptr = nullptr;', err: false },
        { n: '11', t: '*ptr = 42; // <-- SIGSEGV!', err: true },
        { n: '12', t: 'int arr[5];', err: false },
        { n: '13', t: 'for (int i = 0; i <= 5; i++) arr[i] = i;', err: true }
      ];
      badLines.forEach((line, idx) => {
        if (line.err) {
          ctx.fillStyle = 'rgba(248, 81, 73, 0.2)';
          ctx.fillRect(10, 44 + idx * 28, w - 20, 24);
        }
        ctx.fillStyle = '#6E7681';
        ctx.fillText(line.n, 18, 60 + idx * 28);
        ctx.fillStyle = line.err ? '#FFA198' : '#E6EDF3';
        ctx.fillText(line.t, 48, 60 + idx * 28);
      });

      // Terminal Panel with Segmentation Fault
      ctx.fillStyle = '#1A0B0E';
      ctx.fillRect(0, 195, w, 165);
      ctx.strokeStyle = '#F85149';
      ctx.strokeRect(1, 195, w - 2, 164);

      ctx.fillStyle = '#F85149';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('TERMINAL — ./main', 16, 220);
      ctx.font = 'bold 14px monospace';
      ctx.fillText('Segmentation fault (core dumped)', 16, 254);
      ctx.fillStyle = '#FCA5A5';
      ctx.font = '12px monospace';
      ctx.fillText('Program received signal SIGSEGV, Exit code 139.', 16, 282);
      ctx.fillText('0x000055555555516a in main () at main.cpp:11', 16, 306);
      ctx.fillText('Process exited abnormally.', 16, 330);
    }
  }

  // ============================================================================
  // Helpers & Toast Notifications
  // ============================================================================
  function formatMMSS(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatClockTime(date) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/\n/g, '&#10;');
  }

  function showToast(message, tone = 'indigo') {
    const toneMap = {
      indigo: 'border-indigo-500/40 bg-slate-900/95 text-indigo-200',
      emerald: 'border-emerald-500/40 bg-slate-900/95 text-emerald-200',
      amber: 'border-amber-500/40 bg-slate-900/95 text-amber-200',
      rose: 'border-rose-500/50 bg-slate-950/95 text-rose-200'
    };

    const toast = document.createElement('div');
    toast.className = `px-4 py-3 rounded-xl border text-xs font-medium shadow-2xl backdrop-blur-md transition-all duration-300 ${
      toneMap[tone] || toneMap.indigo
    }`;
    toast.textContent = message;
    el.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 3600);
  }

  // Boot app
  init();
})();
