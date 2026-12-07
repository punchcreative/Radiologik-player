const TRANSLATIONS = {
  nl: {
    html_lang: "nl-NL",
    locale: "nl-NL",
    loading: "Laden...",
    playlist_data: "afspeellijst gegevens",
    schedule_loading: "Programma laden...",
    schedule_title: "Programmaoverzicht",
    roster_loading: "Laden programmering...",
    close: "Sluiten",
    live_badge: "NU",
    non_stop: "Non-stop",
    schedule_load_error: "Fout bij laden programmering",
    next_song: "Volgend nummer...",
    playlist_failed_title: "Afspeellijst ophalen mislukt",
    playlist_failed_local:
      "⚠️ Kan geen live afspeellijst ophalen tijdens localhost-ontwikkeling. Trackinformatie kan verouderd zijn.",
    playlist_failed_prod:
      "⚠️ Kan huidige afspeellijst niet ophalen. Trackinformatie kan verouderd zijn tot de verbinding is hersteld.",
    click_to_dismiss: "Klik om te sluiten",
    update_available: "App-update beschikbaar!",
    update_now: "Nu updaten",
    update_later: "Later",
    stream_unreachable: "De streamingserver is op dit moment niet bereikbaar.",
    config_failed: "Kan applicatieconfiguratie niet laden.",
    private_stream: "Privé-stream",
    password_prompt: "Voer het wachtwoord in om te luisteren:",
    password_incorrect: "Onjuist wachtwoord.",
    password_show: "Toon wachtwoord",
    password_submit: "Inloggen",
    password_https_error: "Fout: versleuteling vereist een HTTPS-verbinding.",
    days: {
      Sun: "Zo",
      Mon: "Ma",
      Tue: "Di",
      Wed: "Wo",
      Thu: "Do",
      Fri: "Vr",
      Sat: "Za",
    },
  },
  en: {
    html_lang: "en-US",
    locale: "en-GB",
    loading: "Loading...",
    playlist_data: "playlist data",
    schedule_loading: "Loading schedule...",
    schedule_title: "Program schedule",
    roster_loading: "Loading schedule...",
    close: "Close",
    live_badge: "LIVE",
    non_stop: "Non-stop",
    schedule_load_error: "Error loading schedule",
    next_song: "Next song...",
    playlist_failed_title: "Playlist Fetch Failed",
    playlist_failed_local:
      "⚠️ Cannot fetch live playlist data during localhost development. The displayed track information may be outdated.",
    playlist_failed_prod:
      "⚠️ Failed to fetch current playlist data. Track information may be outdated until connection is restored.",
    click_to_dismiss: "Click to dismiss",
    update_available: "App update available!",
    update_now: "Update Now",
    update_later: "Later",
    stream_unreachable: "Streaming server is not reachable at the moment.",
    config_failed: "Failed to load application configuration.",
    private_stream: "Private Stream",
    password_prompt: "Please enter the password to access this content:",
    password_incorrect: "Incorrect password.",
    password_show: "Show password",
    password_submit: "Submit",
    password_https_error: "Error: Hashing requires HTTPS context.",
    days: {
      Sun: "Sun",
      Mon: "Mon",
      Tue: "Tue",
      Wed: "Wed",
      Thu: "Thu",
      Fri: "Fri",
      Sat: "Sat",
    },
  },
};

function getActiveLang() {
  const raw = (typeof CONFIG !== "undefined" && CONFIG?.LANGUAGE) || "nl";
  return raw.toString().toLowerCase().startsWith("en") ? "en" : "nl";
}

function t(key) {
  const lang = getActiveLang();
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.nl[key] ?? key;
}

function applyTranslations() {
  document.documentElement.lang = t("html_lang");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria");
    if (key) el.setAttribute("aria-label", t(key));
  });
}

let APP_VERSION,
  APP_NAME,
  APP_DESCRIPTION,
  APP_AUTHOR,
  RADIO_NAME,
  STREAM_URL,
  DEFAULT_VOLUME,
  THEME_COLOR,
  PLAYLIST,
  APP_URL,
  fetchIntervalId,
  audio,
  userInitiatedPause = false,
  isReconnecting = false;

async function sha256(str) {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

let URL_STREAMING;
let correctPasswordHash = "default-hash-please-configure";
let correctPasswordHashPromise;

function debugLog(...args) {
  if (typeof CONFIG !== "undefined" && CONFIG?.DEBUG_MODE === true) {
    console.log(...args);
  }
}

debugLog.warn = (...args) => {
  if (typeof CONFIG !== "undefined" && CONFIG?.DEBUG_MODE === true) {
    console.warn(...args);
  }
};

debugLog.error = (...args) => {
  console.error(...args);
};

function isPlaceholderValue(value) {
  if (value === null || value === undefined) return true;
  const trimmed = value.toString().trim();
  return trimmed === "" || trimmed === "-" || trimmed.startsWith("<rl-");
}

function setPlayerIcon(isPlaying) {
  const playerButton = document.getElementById("playerButton");
  if (playerButton) {
    playerButton.src = isPlaying
      ? "assets/icons/circle-pause.svg"
      : "assets/icons/circle-play.svg";
    playerButton.alt = isPlaying ? "Pause" : "Play";
  }
}

function isPlayerIconPaused() {
  const playerButton = document.getElementById("playerButton");
  return playerButton && playerButton.src.includes("circle-pause.svg");
}

function showLoader() {
  var nameToSplit = RADIO_NAME || "LOADING";
  const player = document.getElementById("player");
  if (player) player.style.display = "none";

  let existing = document.getElementById("radioLoader");
  if (existing) existing.remove();

  const loader = document.createElement("div");
  loader.id = "radioLoader";
  loader.className = "radio-loader";
  loader.style.position = "fixed";
  loader.style.top = "0";
  loader.style.left = "0";
  loader.style.width = "100vw";
  loader.style.height = "100vh";
  loader.style.display = "flex";
  loader.style.alignItems = "center";
  loader.style.justifyContent = "center";
  loader.style.background = "rgba(0,0,0,0.8)";
  loader.style.zIndex = "99999";

  const lettersContainer = document.createElement("div");
  lettersContainer.className = "radio-loader-letters";
  lettersContainer.style.display = "flex";
  lettersContainer.style.gap = "0.2em";
  lettersContainer.style.fontSize = "2em";
  lettersContainer.style.fontWeight = "light";
  lettersContainer.style.color = "#fff";
  lettersContainer.style.letterSpacing = "0.15em";

  for (let i = 0; i < nameToSplit.length; i++) {
    const span = document.createElement("span");
    span.textContent = nameToSplit[i];
    span.className = "radio-loader-letter";
    span.style.opacity = "0";
    span.style.transition = "opacity 0.5s";
    lettersContainer.appendChild(span);
  }

  loader.appendChild(lettersContainer);
  document.body.appendChild(loader);

  let idx = 0;
  let direction = 1;
  const spans = lettersContainer.querySelectorAll(".radio-loader-letter");
  function animateLetters() {
    spans.forEach((span, i) => {
      span.style.opacity =
        i === idx && direction === 1
          ? "1"
          : i === idx && direction === -1
            ? "0"
            : span.style.opacity;
    });
    if (direction === 1) {
      idx++;
      if (idx >= spans.length) {
        direction = -1;
        idx = spans.length - 1;
        // HIER ZIT DE MAGIC: Verhoogd van 400 naar 1500 (1.5 seconde)
        setTimeout(animateLetters, 1500);
        return;
      }
    } else {
      idx--;
      if (idx < 0) {
        direction = 1;
        idx = 0;
        // Tijd voordat hij weer opnieuw begint met indaden
        setTimeout(animateLetters, 400);
        return;
      }
    }
    setTimeout(animateLetters, 200);
  }
  animateLetters();
}

function hideLoader() {
  const loader = document.getElementById("radioLoader");
  if (loader) loader.remove();
  const player = document.getElementById("player");
  if (player) player.style.display = "";
}

function showPlaylistErrorNotification(url, error) {
  const existingNotification = document.getElementById(
    "playlistErrorNotification",
  );
  if (existingNotification) existingNotification.remove();

  const notification = document.createElement("div");
  notification.id = "playlistErrorNotification";
  notification.style.position = "fixed";
  notification.style.top = "100px";
  notification.style.right = "20px";
  notification.style.background = "#ff4444";
  notification.style.color = "white";
  notification.style.padding = "12px 16px";
  notification.style.borderRadius = "6px";
  notification.style.zIndex = "10000";
  notification.style.maxWidth = "300px";
  notification.style.fontSize = "14px";
  notification.style.boxShadow = "0 4px 12px rgba(0,0,0,0.3)";

  const isLocalhost =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";
  const message = isLocalhost
    ? t("playlist_failed_local")
    : t("playlist_failed_prod");

  notification.innerHTML = `
    <div style="font-weight: bold; margin-bottom: 4px;">${t("playlist_failed_title")}</div>
    <div style="font-size: 12px;">${message}</div>
    <div style="font-size: 11px; margin-top: 6px;">${t("click_to_dismiss")}</div>
  `;

  notification.style.cursor = "pointer";
  notification.onclick = () => notification.remove();

  setTimeout(() => {
    if (notification.parentNode) notification.remove();
  }, 8000);

  document.body.appendChild(notification);
}

window.addEventListener("load", async () => {
  registerServiceWorker();
  await loadAppVars();
});

window.addEventListener("DOMContentLoaded", showLoader);

async function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    try {
      const registration =
        await navigator.serviceWorker.register("service-worker.js");
      debugLog("Service Worker registered successfully:", registration);

      registration.addEventListener("updatefound", () => {
        const newWorker = registration.installing;
        debugLog("Service Worker update found");

        newWorker.addEventListener("statechange", () => {
          if (
            newWorker.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            debugLog("New service worker available, showing update prompt");
            showUpdateNotification();
          }
        });
      });

      setInterval(
        () => {
          if (document.visibilityState === "visible") registration.update();
        },
        7 * 24 * 60 * 60 * 1000,
      );
    } catch (err) {
      debugLog("Service Worker registration failed:", err);
    }
  }
}

function checkForUpdates() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration().then((registration) => {
      if (registration)
        registration
          .update()
          .then(() => debugLog("Service worker update check completed"));
    });
  }
}

window.checkForUpdates = checkForUpdates;

function showUpdateNotification() {
  const updateDiv = document.createElement("div");
  updateDiv.id = "update-notification";
  updateDiv.innerHTML = `
    <div style="position: fixed; top: 10px; right: 10px; background: #031521; color: white; padding: 10px; border-radius: 5px; z-index: 10000; box-shadow: 0 2px 10px rgba(0,0,0,0.5);">
      <p style="margin: 0 0 10px 0;">${t("update_available")}</p>
      <button id="update-btn" style="background: #007bff; color: white; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer;">${t("update_now")}</button>
      <button id="dismiss-btn" style="background: #6c757d; color: white; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer; margin-left: 5px;">${t("update_later")}</button>
    </div>
  `;
  document.body.appendChild(updateDiv);

  document.getElementById("update-btn").addEventListener("click", () => {
    navigator.serviceWorker.getRegistration().then((registration) => {
      const waitingWorker = registration?.waiting;
      if (!waitingWorker) {
        window.location.reload();
        return;
      }
      navigator.serviceWorker.addEventListener("controllerchange", () =>
        window.location.reload(),
      );
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
    });
  });

  document
    .getElementById("dismiss-btn")
    .addEventListener("click", () => updateDiv.remove());
}

let playlistData = "playlist.json";
const isPhone = /iPhone|Android.*Mobile|Windows Phone|iPod/i.test(
  navigator.userAgent,
);
let initialVol = DEFAULT_VOLUME || 100;

async function setStreamingUrl(url) {
  try {
    const response = await fetch(url, { method: "GET", mode: "cors" });
    if (response.ok) {
      URL_STREAMING = url;
      return;
    }
    debugLog.warn(`Stream URL ${url} returned status: ${response.status}`);
  } catch (error) {}
  alert(t("stream_unreachable"));
}

function setVolume(volume) {
  if (!audio) return;
  if (typeof Storage !== "undefined" && !isPhone) {
    const volumeLocalStorage =
      parseInt(localStorage.getItem("volume"), 10) || 100;
    const volumeElement = document.getElementById("volume");
    if (volumeElement) volumeElement.value = volumeLocalStorage;
    audio.volume = intToDecimal(volumeLocalStorage);
  } else {
    audio.volume = intToDecimal(volume);
  }
}

function changeVolumeLocalStorage(volume) {
  if (typeof Storage !== "undefined" && !isPhone) {
    localStorage.setItem("volume", volume);
  }
}

function initializePlayer() {
  debugLog("Initializing player...");
  changeTitlePage();
  setCopyright();
  waitForServiceWorkerThenStart();
}

async function waitForServiceWorkerThenStart() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.ready;
      await new Promise((resolve) => setTimeout(resolve, 100));
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  setTimeout(() => {
    if (isFirstLoad) {
      hideLoader();
      isFirstLoad = false;
    }
  }, 10000);

  const isLocalhost =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";
  const interval = isLocalhost ? 5000 : 1000;
  getStreamingData();
  fetchIntervalId = setInterval(getStreamingData, interval);
}

function loadConfigJS() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "config.js";
    script.onload = () => {
      if (typeof CONFIG !== "undefined") resolve();
      else reject(new Error("config.js loaded but CONFIG not defined"));
    };
    script.onerror = () => reject(new Error("config.js not found"));
    document.head.appendChild(script);
  });
}

async function loadAppVars() {
  let envLoaded = false;
  if (window.envLoader) {
    envLoaded = await window.envLoader.loadEnv();
    if (envLoaded) {
      window.CONFIG = window.envLoader.createConfig();
      window.envLoader.validateConfig();
    } else {
      try {
        await loadConfigJS();
      } catch (error) {
        window.CONFIG = {
          PASSWORD_HASH: "default-hash-please-configure",
          ENABLE_PASSWORD_PROTECTION: false,
          ENABLE_SCHEDULE: false,
          LANGUAGE: "nl",
          APP_CONFIG: {
            scope: "/",
            background_color: "#031521",
            theme_color: "#031521",
            station_name: "Setup Required",
            stream_url: "https://example.com",
            app_url: "https://example.com",
            default_volume: 100,
            dim_volume_sleep_timer: 50,
            countdown_buffer_seconds: 8,
          },
        };
      }
    }
  }

  applyTranslations();

  correctPasswordHash =
    CONFIG?.PASSWORD_HASH || "default-hash-please-configure";
  correctPasswordHashPromise = Promise.resolve(correctPasswordHash);

  if (CONFIG?.APP_CONFIG) {
    if (CONFIG.APP_CONFIG.station_name === "Your Radio Name")
      debugLog.warn("Using default APP_CONFIG values!");
  }

  Promise.all([
    fetch("app.json").then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    }),
    fetch("manifest.json").then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    }),
  ])
    .then(([appConfig, manifest]) => {
      APP_VERSION = appConfig.version;
      APP_NAME = appConfig.name;
      APP_DESCRIPTION = appConfig.description;
      APP_AUTHOR = appConfig.author;

      if (CONFIG?.APP_CONFIG) {
        RADIO_NAME =
          CONFIG.APP_CONFIG.station_name ||
          manifest.custom_radio_config.station_name;
        STREAM_URL =
          CONFIG.APP_CONFIG.stream_url ||
          manifest.custom_radio_config.stream_url;
        DEFAULT_VOLUME =
          CONFIG.APP_CONFIG.default_volume ||
          manifest.custom_radio_config.default_volume;
        THEME_COLOR =
          CONFIG.APP_CONFIG.theme_color ||
          manifest.custom_radio_config.theme_color;
        APP_URL =
          CONFIG.APP_CONFIG.app_url || manifest.custom_radio_config.app_url;
      } else {
        RADIO_NAME = manifest.custom_radio_config.station_name;
        STREAM_URL = manifest.custom_radio_config.stream_url;
        DEFAULT_VOLUME = manifest.custom_radio_config.default_volume;
        THEME_COLOR = manifest.custom_radio_config.theme_color;
        APP_URL = manifest.custom_radio_config.app_url;
      }

      if (APP_URL && !APP_URL.endsWith("/")) APP_URL = APP_URL + "/";

      PLAYLIST =
        CONFIG?.PLAYLIST_ENDPOINT ||
        manifest.api_endpoints.playlist ||
        "playlist.json";
      playlistData = PLAYLIST;

      if (typeof STREAM_URL === "string" && STREAM_URL.trim() !== "")
        setStreamingUrl(STREAM_URL);

      const existingLoader = document.getElementById("radioLoader");
      if (existingLoader) {
        const lettersContainer = existingLoader.querySelector(
          ".radio-loader-letters",
        );
        if (lettersContainer) {
          lettersContainer.innerHTML = "";
          for (let i = 0; i < RADIO_NAME.length; i++) {
            const span = document.createElement("span");
            span.textContent = RADIO_NAME[i];
            span.className = "radio-loader-letter";
            span.style.opacity = "0";
            span.style.transition = "opacity 0.5s";
            lettersContainer.appendChild(span);
          }
        }
      }

      if (CONFIG?.ENABLE_SCHEDULE === true) {
        initScheduleModule();
      }

      if (CONFIG?.ENABLE_PASSWORD_PROTECTION === true) {
        checkPassword();
      } else {
        initializePlayer();
      }
    })
    .catch(() => {
      alert(t("config_failed"));
    });
}

function checkPassword() {
  const storedHash = localStorage.getItem("passwordAccepted");

  if (
    storedHash &&
    storedHash.toLowerCase() === correctPasswordHash.trim().toLowerCase()
  ) {
    initializePlayer();
  } else {
    const modal = document.createElement("div");
    modal.style.position = "fixed";
    modal.style.top = "0";
    modal.style.left = "0";
    modal.style.width = "100vw";
    modal.style.height = "100vh";
    modal.style.background = "rgba(0,0,0,0.85)";
    modal.style.display = "flex";
    modal.style.alignItems = "center";
    modal.style.justifyContent = "center";
    modal.style.zIndex = "99999";

    const box = document.createElement("div");
    box.style.background = "#fff";
    box.style.padding = "24px";
    box.style.borderRadius = "8px";
    box.style.textAlign = "center";
    box.style.minWidth = "280px";
    box.style.color = "#333";

    box.innerHTML = `
      <strong style="display:block; margin-bottom:10px; font-size:1.1em;">${t("private_stream")}</strong>
      <p style="margin-bottom:10px;">${t("password_prompt")}</p>
      <input type="password" id="passwordInput" style="width: 80%; padding: 8px; font-size: 1em; border: 1px solid #ccc; border-radius: 4px;" autofocus autocomplete="off" />
      <p id="passwordError" style="color:red; font-size:0.9em; display:none; margin-top:8px;">${t("password_incorrect")}</p>
      <br>
      <label style="font-size:0.9em; cursor:pointer; display:inline-block; margin-top:10px;">
        <input type="checkbox" id="togglePassword" style="margin-right:4px;" /> ${t("password_show")}
      </label>
      <br><br>
      <button id="submitPassword" style="padding: 8px 20px; background: #031521; color: #fff; border: none; border-radius: 4px; cursor:pointer;">${t("password_submit")}</button>
    `;

    modal.appendChild(box);
    document.body.appendChild(modal);

    const passwordInput = box.querySelector("#passwordInput");
    const togglePassword = box.querySelector("#togglePassword");
    const errorText = box.querySelector("#passwordError");

    passwordInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") box.querySelector("#submitPassword").click();
    });

    togglePassword.addEventListener("change", function () {
      passwordInput.type = this.checked ? "text" : "password";
    });

    box.querySelector("#submitPassword").onclick = function () {
      const password = passwordInput.value;
      errorText.style.display = "none";

      if (!window.crypto || !window.crypto.subtle) {
        errorText.textContent = t("password_https_error");
        errorText.style.display = "block";
        return;
      }

      sha256(password)
        .then((hash) => {
          correctPasswordHashPromise.then((correctHash) => {
            if (hash.toLowerCase() === correctHash.trim().toLowerCase()) {
              localStorage.setItem("passwordAccepted", correctHash.trim());
              document.body.removeChild(modal);
              initializePlayer();
            } else {
              errorText.style.display = "block";
              passwordInput.value = "";
              passwordInput.focus();
            }
          });
        })
        .catch((err) => {
          console.error("Hashing failed:", err);
        });
    };
  }
}

function changeTitlePage(title = RADIO_NAME) {
  document.title = title;
}

function applySongMarquee(song) {
  const currentSong = document.getElementById("currentSongDisplay");
  if (!currentSong) return;

  currentSong.classList.remove("marquee-container");
  currentSong.textContent = song;

  // Meet de werkelijke tekstbreedte op 1 regel (inclusief hoofdletters uit CSS)
  const computedStyle = window.getComputedStyle(currentSong);
  const measureSpan = document.createElement("span");
  measureSpan.style.font = computedStyle.font;
  measureSpan.style.fontSize = computedStyle.fontSize;
  measureSpan.style.fontWeight = computedStyle.fontWeight;
  measureSpan.style.fontFamily = computedStyle.fontFamily;
  measureSpan.style.letterSpacing = computedStyle.letterSpacing;
  measureSpan.style.textTransform = computedStyle.textTransform;
  measureSpan.style.whiteSpace = "nowrap";
  measureSpan.style.visibility = "hidden";
  measureSpan.style.position = "absolute";
  measureSpan.textContent = song;

  document.body.appendChild(measureSpan);
  const textWidth = measureSpan.getBoundingClientRect().width;
  document.body.removeChild(measureSpan);

  // Bepaal de beschikbare breedte van het tekstvak (ook binnen een max-width op iPad)
  const container = currentSong.parentElement || currentSong;
  const containerStyle = window.getComputedStyle(container);
  const paddingX =
    parseFloat(containerStyle.paddingLeft || 0) +
    parseFloat(containerStyle.paddingRight || 0);
  let availableWidth =
    (container.getBoundingClientRect().width || window.innerWidth) - paddingX;

  if (
    computedStyle.maxWidth &&
    computedStyle.maxWidth !== "none" &&
    computedStyle.maxWidth.endsWith("px")
  ) {
    availableWidth = Math.min(
      availableWidth,
      parseFloat(computedStyle.maxWidth),
    );
  }

  if (availableWidth <= 0) {
    availableWidth = window.innerWidth - 32;
  }

  if (textWidth > availableWidth - 4) {
    const span = document.createElement("span");
    span.className = "marquee-content";
    span.textContent = song;
    currentSong.innerHTML = "";
    currentSong.appendChild(span);
    currentSong.classList.add("marquee-container");
  }
}

let marqueeResizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(marqueeResizeTimer);
  marqueeResizeTimer = setTimeout(() => {
    if (musicActual) {
      applySongMarquee(musicActual);
    }
  }, 200);
});

function refreshCurrentSong(
  song,
  artist,
  duration,
  startTime,
  nextTrackStarttime,
) {
  const currentSong = document.getElementById("currentSongDisplay");
  const currentArtist = document.getElementById("currentArtistDisplay");
  const currentDuration = document.getElementById("currentDurationDisplay");

  if (
    song !== currentSong.textContent ||
    artist !== currentArtist.textContent
  ) {
    currentSong.classList.add("fade-out");
    currentArtist.classList.add("fade-out");

    setTimeout(function () {
      currentSong.textContent = song;
      currentArtist.textContent = artist;

      // Controleer op basis van de werkelijke breedte of de titel moet scrollen
      applySongMarquee(song);

      displayTrackCountdown(song, duration, startTime, nextTrackStarttime);

      currentSong.classList.remove("fade-out");
      currentSong.classList.add("fade-in");
      currentArtist.classList.remove("fade-out");
      currentArtist.classList.add("fade-in");
      currentDuration.classList.remove("fade-out");
      currentDuration.classList.add("fade-in");

      if ("mediaSession" in navigator) {
        const cacheBuster = Date.now();
        const artworkUrl = `${APP_URL}albumart/art-00.jpg?cb=${cacheBuster}`;
        navigator.mediaSession.metadata = new MediaMetadata({
          title: song,
          artist: artist,
          album: RADIO_NAME,
          artwork: [{ src: artworkUrl, sizes: "200x200", type: "image/jpg" }],
        });
        navigator.mediaSession.setActionHandler("play", () => togglePlay());
        navigator.mediaSession.setActionHandler("pause", () => togglePlay());
        navigator.mediaSession.setActionHandler("stop", () => {
          if (isPlayerIconPaused()) {
            userInitiatedPause = true;
            setPlayerIcon(false);
            document.getElementById("playerButton").style.textShadow =
              "0 0 5px black";
            audio.pause();
            audio.src = "";
          }
        });
      }
    }, 100);

    setTimeout(function () {
      currentSong.classList.remove("fade-in");
      currentArtist.classList.remove("fade-in");
      currentDuration.classList.remove("fade-in");
    }, 200);
  }
}

let musicActual = null;
let isFirstLoad = true;
let jsonErrorRetryCount = 0;
const MAX_JSON_ERROR_RETRIES = 3;
let awaitingNextSong = false;

async function getStreamingData() {
  try {
    let data = await fetchStreamingData(playlistData);

    if (isFirstLoad) {
      hideLoader();
      isFirstLoad = false;
    }

    if (data) {
      if (jsonErrorRetryCount > 0) jsonErrorRetryCount = 0;

      var currentSong = data.Current.Title;
      var charsToplayTitle = 25;
      var charsPlayingTitle = 40;
      var nrToplay = 5;
      var nrHistory = 3;
      const currentArtistVal = data.Current.Artist;
      let currentDurationVal = data.Current.Duration;
      let currentStartTime = data.Current.Starttime;

      const safeCurrentSong = (currentSong || "")
        .replace(/'/g, "'")
        .replace(/&/g, "&")
        .trim();
      const safeCurrentArtist = (currentArtistVal || "")
        .replace(/'/g, "'")
        .replace(/&/g, "&")
        .trim();

      const cleanArtist = isPlaceholderValue(safeCurrentArtist)
        ? ""
        : safeCurrentArtist;
      const cleanSong = isPlaceholderValue(safeCurrentSong)
        ? ""
        : safeCurrentSong;

      if (isPlaceholderValue(currentDurationVal)) currentDurationVal = null;
      if (isPlaceholderValue(currentStartTime)) currentStartTime = null;

      const toplayArray = data.Next
        ? data.Next.map((item) => ({
            Title: (item.Title || "").trim(),
            Artist: (item.Artist || "").trim(),
          }))
        : [];
      const historyArray = data.Last
        ? data.Last.map((item) => ({
            Title: (item.Title || "").trim(),
            Artist: (item.Artist || "").trim(),
          }))
        : [];

      const validToplay = toplayArray.filter(
        (item) =>
          !isPlaceholderValue(item.Title) || !isPlaceholderValue(item.Artist),
      );
      const validHistory = historyArray.filter(
        (item) =>
          !isPlaceholderValue(item.Title) || !isPlaceholderValue(item.Artist),
      );

      function renderTrackList(
        containerId,
        sectionSelector,
        list,
        sectionName,
      ) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = "";
        const section = document.querySelector(sectionSelector);
        if (section) section.style.display = list.length === 0 ? "none" : "";

        const maxItems = sectionName === "toplay" ? nrToplay : nrHistory;
        const limited = list.slice(Math.max(0, list.length - maxItems));

        limited.forEach((songInfo, index) => {
          const textSize = `text-size-${index}`;
          const article = document.createElement("article");
          article.classList.add("col-12");

          const validArtist = !isPlaceholderValue(songInfo.Artist)
            ? songInfo.Artist
            : "";
          const validTitle = !isPlaceholderValue(songInfo.Title)
            ? songInfo.Title
            : "";

          if (!validArtist && !validTitle) return;

          let displayTitle = validTitle;
          if (displayTitle.length > charsToplayTitle)
            displayTitle = displayTitle.substring(0, charsToplayTitle) + "...";

          const songDisplay =
            validArtist && validTitle
              ? `${validArtist} - ${displayTitle}`
              : validArtist || displayTitle;

          article.innerHTML = `<div class="music-info text-center"><p class="song ${textSize}">${songDisplay}</p></div>`;
          container.appendChild(article);
        });
      }

      let nextTrackStarttime =
        data.Next && data.Next.length > 0 ? data.Next[0].Starttime : null;
      if (isPlaceholderValue(nextTrackStarttime)) nextTrackStarttime = null;

      if (cleanSong !== musicActual) {
        if (awaitingNextSong) {
          awaitingNextSong = false;
          const currentDuration = document.getElementById(
            "currentDurationDisplay",
          );
          if (currentDuration) {
            currentDuration.style.opacity = "1";
            currentDuration.style.animation = "";
          }
        }

        const hasDuration =
          !isPlaceholderValue(currentDurationVal) &&
          !isPlaceholderValue(currentStartTime);
        if (hasDuration) {
          if (fetchIntervalId) {
            clearInterval(fetchIntervalId);
            fetchIntervalId = null;
          }
        }

        musicActual = cleanSong;
        refreshCurrentSong(
          cleanSong,
          cleanArtist,
          currentDurationVal,
          currentStartTime,
          nextTrackStarttime,
        );
        document.title = `${RADIO_NAME} | ${cleanSong}${cleanArtist ? " - " + cleanArtist : ""}`;
      }

      renderTrackList("toplaySong", ".toplay", validToplay, "toplay");
      renderTrackList("historicSong", ".historic", validHistory, "historic");
    }
  } catch (error) {
    if (
      (error.message && error.message.includes("JSON")) ||
      error.name === "SyntaxError"
    ) {
      if (jsonErrorRetryCount < MAX_JSON_ERROR_RETRIES) {
        jsonErrorRetryCount++;
        setTimeout(() => getStreamingData(), 15000);
      } else {
        setTimeout(() => {
          jsonErrorRetryCount = 0;
        }, 300000);
      }
    }
  }
}

function displayTrackCountdown(song, duration, startTime, nextTrackStarttime) {
  const currentDurationElem = document.getElementById("currentDurationDisplay");
  let countdownInterval;
  const COUNTDOWN_BUFFER_SECONDS =
    CONFIG?.APP_CONFIG?.countdown_buffer_seconds || 8;

  if (!currentDurationElem) return;

  if (isPlaceholderValue(duration) || isPlaceholderValue(startTime)) {
    currentDurationElem.textContent = "";
    currentDurationElem.style.display = "none";
    return;
  }

  currentDurationElem.style.display = "";
  if (window.countdownInterval) {
    clearInterval(window.countdownInterval);
    window.countdownInterval = null;
  }

  function startCountdown(duration, startTime, nextTrackStarttime) {
    let totalSeconds = 0;

    if (typeof duration === "number") {
      totalSeconds = duration;
    } else if (
      typeof duration === "string" ||
      (typeof duration === "number" && duration.toString().includes(":"))
    ) {
      const durationStr = duration.toString();
      const parts = durationStr.split(":").map(Number);
      if (parts.length === 0 || parts.some(isNaN)) return;
      if (parts.length === 3)
        totalSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
      else if (parts.length === 2) totalSeconds = parts[0] * 60 + parts[1];
      else if (parts.length === 1) totalSeconds = parts[0];
    } else {
      totalSeconds = parseInt(duration, 10);
    }

    totalSeconds += COUNTDOWN_BUFFER_SECONDS;
    let elapsedSeconds = 0;
    let countdownStartTime = Date.now();

    if (startTime) {
      try {
        let isoStartTime = startTime;
        if (startTime.includes(" ") && !startTime.includes("T"))
          isoStartTime = startTime.replace(" ", "T");
        const songStartTime = new Date(isoStartTime).getTime();
        const now = Date.now();
        elapsedSeconds = Math.floor((now - songStartTime) / 1000);
        elapsedSeconds = Math.max(0, Math.min(elapsedSeconds, totalSeconds));
      } catch (error) {
        elapsedSeconds = 0;
      }
    }

    let remainingSeconds;
    let useNextTrackTiming = false;

    if (nextTrackStarttime) {
      try {
        let isoNextStartTime = nextTrackStarttime;
        if (
          nextTrackStarttime.includes(" ") &&
          !nextTrackStarttime.includes("T")
        )
          isoNextStartTime = nextTrackStarttime.replace(" ", "T");
        const nextTrackTime = new Date(isoNextStartTime).getTime();
        const now = Date.now();
        remainingSeconds = Math.floor((nextTrackTime - now) / 1000);

        if (remainingSeconds > 0 && remainingSeconds < totalSeconds + 30) {
          useNextTrackTiming = true;
        }
      } catch (error) {}
    }

    if (!useNextTrackTiming) remainingSeconds = totalSeconds - elapsedSeconds;

    let pollBeforeEnd;
    let pollDelay;

    if (useNextTrackTiming) {
      if (remainingSeconds <= 10) pollBeforeEnd = 1;
      else if (remainingSeconds <= 30)
        pollBeforeEnd = Math.max(1, Math.floor(remainingSeconds * 0.3));
      else pollBeforeEnd = 10;
      pollDelay = Math.max(1000, (remainingSeconds - pollBeforeEnd) * 1000);
    } else {
      if (totalSeconds < 10) pollBeforeEnd = 1;
      else if (totalSeconds < 30)
        pollBeforeEnd = Math.max(1, Math.floor(remainingSeconds * 0.5));
      else pollBeforeEnd = 30;
      pollDelay = Math.max(1000, (remainingSeconds - pollBeforeEnd) * 1000);
    }

    setTimeout(() => {
      if (fetchIntervalId) {
        clearInterval(fetchIntervalId);
        fetchIntervalId = null;
      }
      const isLocalhost =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";
      const interval = isLocalhost ? 5000 : 1000;
      fetchIntervalId = setInterval(getStreamingData, interval);
    }, pollDelay);

    function updateCountdown() {
      const now = Date.now();
      const totalElapsed =
        elapsedSeconds + Math.floor((now - countdownStartTime) / 1000);
      const remaining = Math.max(totalSeconds - totalElapsed, 0);
      const min = Math.floor(remaining / 60);
      const sec = remaining % 60;

      if (remaining > 0 && remaining <= COUNTDOWN_BUFFER_SECONDS) {
        currentDurationElem.style.opacity = "0.8";
        currentDurationElem.style.color = "#ffd700";
      } else {
        currentDurationElem.style.opacity = "0,8";
        currentDurationElem.style.color = "";
      }

      if (remaining === 0 && !awaitingNextSong) {
        awaitingNextSong = true;
        currentDurationElem.textContent = t("next_song");
        currentDurationElem.style.opacity = "0.8";
        currentDurationElem.style.color = "";
        currentDurationElem.style.animation = "pulse 1.5s ease-in-out infinite";

        if (fetchIntervalId) {
          clearInterval(fetchIntervalId);
          fetchIntervalId = null;
        }

        fetchIntervalId = setInterval(getStreamingData, 500);
        getStreamingData();

        setTimeout(() => {
          if (awaitingNextSong) {
            awaitingNextSong = false;
            currentDurationElem.textContent = "0:00";
            currentDurationElem.style.opacity = "0.8";
            currentDurationElem.style.animation = "";
            getStreamingData();
          }
        }, 15000);
      } else if (remaining > 0) {
        currentDurationElem.textContent = `${min}:${sec.toString().padStart(2, "0")}`;
        currentDurationElem.style.opacity = "0.8";
        currentDurationElem.style.animation = "";
      }
    }

    updateCountdown();
    window.countdownInterval = setInterval(() => {
      updateCountdown();
    }, 1000);
  }

  if (currentDurationElem && song && duration)
    startCountdown(duration, startTime, nextTrackStarttime);
}

async function fetchStreamingData(apiUrl) {
  let actualUrl = apiUrl;
  try {
    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";

    if (isLocalhost && !apiUrl.startsWith("http")) {
      const productionBaseUrl = CONFIG?.APP_CONFIG?.app_url;
      if (
        !productionBaseUrl ||
        productionBaseUrl === "https://your-domain.com/app/"
      ) {
        showPlaylistErrorNotification(
          "Configuration Error",
          "VITE_APP_URL is not configured.",
        );
        throw new Error("Missing VITE_APP_URL configuration");
      }
      actualUrl = new URL(apiUrl, productionBaseUrl).href;
    }

    const isExternalUrl =
      actualUrl.startsWith("http://") || actualUrl.startsWith("https://");
    let fetchUrl = actualUrl;
    let usingProxy = false;

    if (isLocalhost && isExternalUrl && !actualUrl.includes("localhost")) {
      if (
        actualUrl.includes("eajt.nl") &&
        actualUrl.includes("playlist.json")
      ) {
        const corsProxyUrl = actualUrl.replace(
          "playlist.json",
          "cors-playlist.php",
        );
        try {
          fetchUrl = corsProxyUrl;
          const response = await fetch(fetchUrl, {
            method: "GET",
            headers: { "Cache-Control": "no-cache" },
          });
          if (response.ok) {
            const text = await response.text();
            return JSON.parse(text);
          } else {
            throw new Error(`CORS proxy failed: ${response.status}`);
          }
        } catch (corsError) {}
      }

      const corsProxies = [
        `https://api.allorigins.win/get?url=${encodeURIComponent(actualUrl)}`,
        `https://corsproxy.io/?${encodeURIComponent(actualUrl)}`,
        `https://cors-anywhere.herokuapp.com/${actualUrl}`,
      ];

      for (let i = 0; i < corsProxies.length; i++) {
        try {
          fetchUrl = corsProxies[i];
          usingProxy = true;
          break;
        } catch (error) {
          if (i === corsProxies.length - 1) throw error;
        }
      }
    }

    const response = await fetch(fetchUrl, {
      method: "GET",
      headers: { "Cache-Control": "no-cache" },
    });
    if (!response.ok)
      throw new Error(
        `Error fetching playlist: ${response.status} ${response.statusText}`,
      );

    const text = await response.text();
    let actualText = text;
    if (usingProxy) {
      try {
        if (fetchUrl.includes("allorigins.win")) {
          const proxyResponse = JSON.parse(text);
          actualText = proxyResponse.contents;
        } else if (
          fetchUrl.includes("corsproxy.io") ||
          fetchUrl.includes("cors-anywhere")
        ) {
          actualText = text;
        } else {
          try {
            const proxyResponse = JSON.parse(text);
            actualText = proxyResponse.contents || proxyResponse.data || text;
          } catch {
            actualText = text;
          }
        }
      } catch (error) {
        actualText = text;
      }
    } else {
      actualText = text;
    }
    return JSON.parse(actualText);
  } catch (error) {
    throw error;
  }
}

function setCopyright() {
  var appVersion = APP_VERSION;
  var appName = APP_NAME;
  var appAuthor = APP_AUTHOR;

  var copy = document.getElementById("copy");
  let jaar = new Date().getFullYear();
  if (copy) copy.textContent = appName + " " + appVersion + " | © 2024-" + jaar;

  const versionInfo = document.getElementById("version-info");
  if (versionInfo) versionInfo.textContent = `v${appVersion}`;

  setupAudioPlayer();
}

async function setupAudioPlayer() {
  audio = new Audio(URL_STREAMING);
  audio.crossOrigin = "anonymous";
  audio.preload = "metadata";
  audio.autoplay = false;
  audio.loop = false;
  audio.muted = false;
  // Voorkom dat iOS de stream-URL direct naar een oude Apple TV stuurt, fix voor oude Apple TV 3
  audio.setAttribute("x-webkit-airplay", "deny");
  audio.disableRemotePlayback = true;

  if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = false;
  if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = false;

  setupAudioEventListeners();

  const volumeSlider = document.getElementById("volume");
  if (volumeSlider) {
    volumeSlider.oninput = function () {
      changeVolumeLocalStorage(this.value);
      audio.volume = intToDecimal(this.value);
    };
  }

  const playerButton = document.getElementById("playerButton");
  if (playerButton) playerButton.addEventListener("click", togglePlay);
}

function reconnectStream() {
  if (userInitiatedPause || !isPlayerIconPaused()) return;
  if (audio && !audio.paused && audio.readyState >= 3) return;

  if (!audio) {
    setupAudioPlayer();
  }

  isReconnecting = true;
  audio.src = URL_STREAMING;
  audio.load();
  const playPromise = audio.play();
  if (playPromise !== undefined) {
    playPromise
      .then(() => {
        isReconnecting = false;
      })
      .catch(() => {
        isReconnecting = false;
      });
  } else {
    isReconnecting = false;
  }
}

function setupAudioEventListeners() {
  if (!audio) return;

  let retryCount = 0;
  let retryTimer = null;
  let bufferingTimeout = null;
  let healthCheckInterval = null;
  const RETRY_DELAYS = [2000, 3000, 5000, 8000, 10000, 15000, 15000, 15000];

  function resetButtonState() {
    const playerButton = document.getElementById("playerButton");
    if (playerButton && isPlayerIconPaused()) setPlayerIcon(false);
  }

  function startHealthCheck() {
    if (healthCheckInterval) clearInterval(healthCheckInterval);
    healthCheckInterval = setInterval(() => {
      const playerButton = document.getElementById("playerButton");
      if (playerButton && isPlayerIconPaused() && !userInitiatedPause) {
        if (audio.paused || audio.ended || audio.readyState < 2) {
          reconnectStream();
        }
      }
    }, 3000);
  }

  function stopHealthCheck() {
    if (healthCheckInterval) {
      clearInterval(healthCheckInterval);
      healthCheckInterval = null;
    }
  }

  function handleStreamError(eventType = "unknown") {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (bufferingTimeout) {
      clearTimeout(bufferingTimeout);
      bufferingTimeout = null;
    }

    if (userInitiatedPause) return;

    if (retryCount < RETRY_DELAYS.length) {
      const delay = RETRY_DELAYS[retryCount];
      retryCount++;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        reconnectStream();
      }, delay);
    } else {
      resetButtonState();
      retryCount = 0;
    }
  }

  audio.addEventListener("error", () => handleStreamError("error"));
  audio.addEventListener("ended", () => handleStreamError("ended"));
  audio.addEventListener("stalled", () => {
    setTimeout(() => {
      if (audio.readyState < 2 && !userInitiatedPause) {
        handleStreamError("stalled");
      }
    }, 5000);
  });

  let suspendCount = 0;
  audio.addEventListener("suspend", () => {
    suspendCount++;
    if (suspendCount > 3 && audio.readyState < 2) {
      handleStreamError("suspend");
      suspendCount = 0;
    }
  });

  audio.addEventListener("abort", () => {});
  audio.addEventListener("emptied", () => {});

  audio.addEventListener("pause", () => {
    if (isReconnecting) return;

    // Geen streamfout en stream niet afgebroken? Dan heeft iOS/systeem gepauzeerd
    // (bijv. dicteren, telefoontje of Bedieningspaneel) -> respecteer de pauze.
    if (!audio.error && !audio.ended) {
      userInitiatedPause = true;
      setPlayerIcon(false);
      const playerButton = document.getElementById("playerButton");
      if (playerButton) playerButton.style.textShadow = "0 0 5px black";
      stopHealthCheck();

      if (audio) {
        audio.removeAttribute("src");
        audio.load();
      }
    } else {
      handleStreamError("unexpected pause");
    }
  });

  audio.addEventListener("play", () => {
    userInitiatedPause = false;
    isReconnecting = false;
    setPlayerIcon(true);
    const playerButton = document.getElementById("playerButton");
    if (playerButton) playerButton.style.textShadow = "none";
    retryCount = 0;
    suspendCount = 0;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (bufferingTimeout) {
      clearTimeout(bufferingTimeout);
      bufferingTimeout = null;
    }
    startHealthCheck();
  });

  audio.addEventListener("waiting", () => {
    if (bufferingTimeout) clearTimeout(bufferingTimeout);
    bufferingTimeout = setTimeout(() => {
      if (audio.readyState < 3 && !audio.paused) {
        handleStreamError("buffering timeout");
      }
    }, 10000);
  });

  audio.addEventListener("canplaythrough", () => {
    if (bufferingTimeout) {
      clearTimeout(bufferingTimeout);
      bufferingTimeout = null;
    }
  });

  audio.addEventListener("playing", () => {
    isReconnecting = false;
    retryCount = 0;
    suspendCount = 0;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (bufferingTimeout) {
      clearTimeout(bufferingTimeout);
      bufferingTimeout = null;
    }
    startHealthCheck();
  });
}

function togglePlay() {
  const playerButton = document.getElementById("playerButton");
  const isPlaying = isPlayerIconPaused();

  if (isPlaying) {
    setPlayerIcon(false);
    playerButton.style.textShadow = "0 0 5px black";

    if (audio) {
      userInitiatedPause = true;
      audio.pause();
      audio.currentTime = 0;
    }
  } else {
    userInitiatedPause = false;
    setPlayerIcon(true);
    playerButton.style.textShadow = "0 0 5px black";

    if (!audio) {
      audio = new Audio(URL_STREAMING);
      audio.crossOrigin = "anonymous";
      audio.preload = "none";
      audio.autoplay = false;
      audio.loop = false;
      audio.muted = false;
      // Voorkom dat iOS de stream-URL direct naar een oude Apple TV stuurt
      audio.setAttribute("x-webkit-airplay", "deny");
      audio.disableRemotePlayback = true;

      setupAudioEventListeners();
    } else {
      // BELANGRIJK: Forceer altijd een verse connectie om stale buffers te voorkomen
      isReconnecting = true;
      audio.src = URL_STREAMING;
      audio.load();
    }

    setVolume(initialVol);

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          isReconnecting = false;
        })
        .catch(() => {
          isReconnecting = false;
          setPlayerIcon(false);
        });
    } else {
      isReconnecting = false;
    }
  }
}

function intToDecimal(vol) {
  return vol / 100;
}

(function () {
  function initNightshift() {
    const night = document.getElementById("nightshift");
    if (!night) return;

    try {
      const pref = localStorage.getItem("rl_lightmode");
      if (pref === "1") {
        document.body.classList.add("lightmode");
        night.src = "assets/icons/lightbulb-dark.svg";
        night.alt = "Light mode on";
      }
    } catch (e) {}

    night.addEventListener("click", function () {
      const isOn = document.body.classList.toggle("lightmode");
      try {
        if (isOn) {
          localStorage.setItem("rl_lightmode", "1");
          night.src = "assets/icons/lightbulb-dark.svg";
          night.alt = "Light mode on";
        } else {
          localStorage.removeItem("rl_lightmode");
          night.src = "assets/icons/lightbulb-light.svg";
          night.alt = "Light mode off";
        }
      } catch (e) {}
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initNightshift);
  } else {
    initNightshift();
  }
})();

// Herstel de audio netjes als de app terugkomt op de voorgrond
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    // Als de app UI aangeeft dat hij hoort te spelen:
    if (audio && isPlayerIconPaused()) {
      // Controleer of de audio daadwerkelijk stilstaat. Zo niet: blijf er vanaf!
      if (audio.paused || audio.readyState === 0) {
        reconnectStream();
      }
    }
  }
});

// Spatiebalk voor pauzeren op computers
document.addEventListener("keydown", (event) => {
  // Controleer of de ingedrukte toets de spatiebalk is
  if (event.code === "Space" || event.key === " ") {
    // Zorg dat je nog wel spaties kunt typen in een inputveld (zoals het wachtwoordscherm)
    if (
      document.activeElement.tagName === "INPUT" ||
      document.activeElement.tagName === "TEXTAREA"
    ) {
      return;
    }

    // Voorkom de standaard browseractie (de pagina naar beneden scrollen)
    event.preventDefault();

    // Roep de bestaande functie aan
    togglePlay();
  }
});

// Luister naar verbroken en herstelde netwerkverbindingen (Wifi <-> 4G)
function handleNetworkChange() {
  if (!userInitiatedPause && isPlayerIconPaused() && audio) {
    setTimeout(() => reconnectStream(), 1500);
    setTimeout(() => reconnectStream(), 5000);
  }
}

window.addEventListener("online", handleNetworkChange);
if (navigator.connection) {
  navigator.connection.addEventListener("change", handleNetworkChange);
}

/* =========================
   Programmaoverzicht (Schedule)
   ========================= */
function initScheduleModule() {
  const MONTH_MAP = {
    Jan: 0,
    Feb: 1,
    Mar: 2,
    Apr: 3,
    May: 4,
    Jun: 5,
    Jul: 6,
    Aug: 7,
    Sep: 8,
    Oct: 9,
    Nov: 10,
    Dec: 11,
  };

  const openBtn = document.getElementById("openScheduleBtn");
  const closeBtn = document.getElementById("closeScheduleBtn");
  const overlay = document.getElementById("scheduleOverlay");
  const currentShowLabel = document.getElementById("currentShowLabel");
  const carousel = document.getElementById("schedule-carousel");
  const pillsContainer = document.getElementById("day-pills");
  const dateLabel = document.getElementById("current-date-label");

  if (!openBtn || !overlay) return;
  openBtn.classList.remove("d-none");

  let daysData = [];
  let todayIndex = 0;
  let activeDayIndex = 0;
  let lastScheduleHtml = "";

  function formatScheduleHeaderDate(headerText) {
    const match = headerText.match(/(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/);
    if (!match) return headerText;

    const [, day, monthStr, year] = match;
    const monthIndex = MONTH_MAP[monthStr];
    if (monthIndex === undefined) return headerText;

    const date = new Date(Number(year), monthIndex, Number(day));
    const formatted = date.toLocaleDateString(t("locale"), {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  function toMinutes(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  }

  function add30Minutes(hhmm) {
    const total = toMinutes(hhmm) + 30;
    const h = String(Math.floor(total / 60)).padStart(2, "0");
    const m = String(total % 60).padStart(2, "0");
    return `${h}:${m}`;
  }

  function updateActiveDay(index) {
    activeDayIndex = index;
    const buttons = pillsContainer.querySelectorAll(".day-pill");
    buttons.forEach((b, i) => {
      b.classList.toggle("btn-primary", i === index);
      b.classList.toggle("btn-outline-secondary", i !== index);
    });
    if (daysData[index] && dateLabel) {
      dateLabel.textContent = formatScheduleHeaderDate(
        daysData[index].headerText,
      );
    }
  }

  function renderSchedule() {
    if (!daysData.length) return;

    const dayMap = t("days");
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const todayShortEng = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
      now.getDay()
    ];

    todayIndex = daysData.findIndex((d) =>
      d.headerText.startsWith(todayShortEng),
    );
    if (todayIndex === -1) todayIndex = 0;

    pillsContainer.innerHTML = "";
    carousel.innerHTML = "";

    let liveShowText = t("schedule_title");

    daysData.forEach((day, idx) => {
      const shortEng = day.headerText.slice(0, 3);
      const shortLabel = dayMap[shortEng] || shortEng;
      const isToday = idx === todayIndex;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn btn-sm day-pill ${isToday ? "btn-primary is-today" : "btn-outline-secondary"}`;
      btn.textContent = shortLabel;
      btn.addEventListener("click", () => {
        carousel.scrollTo({
          left: idx * carousel.clientWidth,
          behavior: "smooth",
        });
      });
      pillsContainer.appendChild(btn);

      const slide = document.createElement("div");
      slide.className = "day-slide";

      day.blocks.forEach((block) => {
        const isLive =
          isToday &&
          currentMinutes >= toMinutes(block.startTime) &&
          currentMinutes < toMinutes(block.endTime);

        if (isLive) {
          liveShowText = `${block.title} (${block.startTime} – ${block.endTime})`;
        }

        const card = document.createElement("div");
        card.className = `show-card ${isLive ? "is-live" : ""}`;
        card.style.backgroundColor = block.bgColor;
        card.style.color = block.textColor;

        card.innerHTML = `
          <span class="show-time">${block.startTime} – ${block.endTime}</span>
          <span class="show-title">${block.title}</span>
          ${isLive ? `<span class="badge bg-white text-dark">${t("live_badge")}</span>` : ""}
        `;
        slide.appendChild(card);
      });

      carousel.appendChild(slide);
    });

    currentShowLabel.textContent = liveShowText;

    // Behoud de gekozen dag als de overlay al open staat, anders spring naar vandaag
    const isOverlayOpen = overlay.classList.contains("is-open");
    const targetIndex = isOverlayOpen ? activeDayIndex : todayIndex;

    updateActiveDay(targetIndex);
    if (isOverlayOpen) {
      carousel.scrollTo({
        left: targetIndex * carousel.clientWidth,
        behavior: "instant",
      });
    }
  }

  async function loadScheduleData() {
    try {
      const response = await fetch(`WeekSchedule.html?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!response.ok)
        throw new Error("WeekSchedule.html (HTTP " + response.status + ")");

      const htmlText = await response.text();

      // Als het bestand niet is aangepast, alleen de "NU"-status verversen
      if (htmlText === lastScheduleHtml) {
        renderSchedule();
        return;
      }

      lastScheduleHtml = htmlText;
      const doc = new DOMParser().parseFromString(htmlText, "text/html");

      const headers = Array.from(doc.querySelectorAll("table.rlsc thead th"))
        .slice(1)
        .map((th) => th.textContent.trim());

      const rows = Array.from(doc.querySelectorAll("table.rlsc tbody tr"));

      daysData = headers.map((headerText, dayIndex) => {
        const blocks = [];

        rows.forEach((row) => {
          const cells = row.querySelectorAll("td");
          const time = cells[0].textContent.trim();
          const cell = cells[dayIndex + 1];
          if (!cell) return;

          const title = cell.textContent.trim();
          const bgColor = cell.style.backgroundColor || "rgb(40, 40, 40)";
          const textColor = cell.style.color || "#111111";

          const lastBlock = blocks[blocks.length - 1];

          if (lastBlock && (title === "" || title === lastBlock.title)) {
            lastBlock.endTime = add30Minutes(time);
          } else {
            blocks.push({
              title: title || t("non_stop"),
              startTime: time,
              endTime: add30Minutes(time),
              bgColor,
              textColor,
            });
          }
        });

        return { headerText, blocks };
      });

      renderSchedule();
    } catch (err) {
      // Toon alleen een foutmelding als er nog helemaal geen rooster was geladen
      if (!daysData.length) {
        currentShowLabel.textContent = t("schedule_title");
        carousel.innerHTML = `<div class="alert alert-danger mx-3 w-100">${t("schedule_load_error")}: ${err.message}</div>`;
      }
    }
  }

  function openOverlay() {
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    updateActiveDay(todayIndex);
    carousel.scrollTo({
      left: todayIndex * carousel.clientWidth,
      behavior: "instant",
    });

    // Controleer bij openen direct op de achtergrond of er wijzigingen zijn
    loadScheduleData();
  }

  function closeOverlay() {
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
  }

  openBtn.addEventListener("click", openOverlay);
  closeBtn.addEventListener("click", closeOverlay);

  carousel.addEventListener("scroll", () => {
    const index = Math.round(carousel.scrollLeft / carousel.clientWidth);
    if (index >= 0 && index < daysData.length) {
      updateActiveDay(index);
    }
  });

  // Sluit overlay ook met Escape op desktop
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && overlay.classList.contains("is-open")) {
      closeOverlay();
    }
  });

  // Ververs direct zodra de PWA vanuit de achtergrond weer wordt geopend
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      loadScheduleData();
    }
  });

  // Direct laden, elke minuut de "NU"-status updaten, en elke 2 minuten op wijzigingen checken
  loadScheduleData();
  setInterval(renderSchedule, 60000);
  setInterval(loadScheduleData, 120000);
}
