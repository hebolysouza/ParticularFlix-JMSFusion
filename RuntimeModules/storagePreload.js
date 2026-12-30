// Compat Jellyfin 12: a autenticacao legada (X-Emby-Token, api_key) vem desligada.
// Para chamadas ao proprio servidor, converte X-Emby-Token em "Authorization: MediaBrowser Token" e
// api_key em ApiKey. Funciona tambem no 10.11. Desligar: localStorage jms:authCompat = "off".
(function installAuthCompat() {
  try {
    if (window.__jmsAuthCompat) return;
    let off = false;
    try { off = localStorage.getItem("jms:authCompat") === "off"; } catch {}
    if (off) return;
    window.__jmsAuthCompat = true;

    const sameOrigin = (u) => {
      try { return new URL(u, location.href).origin === location.origin; } catch { return false; }
    };
    const fixUrl = (u) => {
      try {
        const s = typeof u === "string" ? u : (u && u.url) || String(u);
        if (!/[?&]api_key=/i.test(s) || !sameOrigin(s)) return u;
        return s.replace(/([?&])api_key=/ig, "$1ApiKey=");
      } catch { return u; }
    };
    const bearer = (tok) => 'MediaBrowser Token="' + tok + '"';

    const origFetch = window.fetch;
    if (typeof origFetch === "function") {
      window.fetch = function (input, init) {
        try {
          const isReq = typeof Request !== "undefined" && input instanceof Request;
          const url = isReq ? input.url : input;
          if (sameOrigin(url) && !isReq) {
            input = fixUrl(input);
            if (init && init.headers) {
              const h = new Headers(init.headers);
              const tok = h.get("X-Emby-Token");
              if (tok && !h.has("Authorization")) {
                h.set("Authorization", bearer(tok));
                h.delete("X-Emby-Token");
                init = Object.assign({}, init, { headers: h });
              }
            }
          }
        } catch {}
        return origFetch.call(this, input, init);
      };
    }

    const XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
    if (XHR) {
      const open = XHR.open;
      const setHeader = XHR.setRequestHeader;
      XHR.open = function (method, url) {
        try {
          this.__jmsSame = sameOrigin(url);
          this.__jmsAuth = false;
          if (this.__jmsSame) arguments[1] = fixUrl(url);
        } catch {}
        return open.apply(this, arguments);
      };
      XHR.setRequestHeader = function (name, value) {
        try {
          if (this.__jmsSame) {
            const n = String(name).toLowerCase();
            if (n === "authorization") this.__jmsAuth = true;
            if (n === "x-emby-token" && !this.__jmsAuth && value) {
              this.__jmsAuth = true;
              return setHeader.call(this, "Authorization", bearer(value));
            }
          }
        } catch {}
        return setHeader.call(this, name, value);
      };
    }
  } catch {}
})();

const USER_SETTINGS_URL = "/Plugins/JMSFusion/UserSettings";
const SAVE_URL = "/Plugins/JMSFusion/UserSettings/Publish";
const SAVE_DEBOUNCE_MS = 500;

const EXPLICIT_KEYS = new Set([
  "jms:settingsTargetProfile",
  "settings.allowedTabs.v1",
  "lyricsMode",
  "lyricsOverwrite"
]);

const DENY_KEYS = new Set([
  "json-credentials",
  "api-key",
  "accessToken",
  "serverId",
  "userId",
  "deviceId",
  "sessionId",
  "jf_serverAddress",
  "jf_userId",
  "jf_api_deviceId",
  "jf_api_deviceName",
  "persist_user_id",
  "persist_device_id",
  "persist_device_name",
  "persist_server_id",
  "serverAddress",
  "currentUserIsAdmin",
  "emby.device.id",
  "emby.session.id",
  "jellyfin_credentials",
  "emby_credentials",
  "currentUserId",
  "currentUserName",
  "jf_debug_api",
  "jms:lastPlayNowDebug",
  "jms_backdrop_index",
  "userTopGenresCache",
  "userTopGenres_v2",
  // Fork ParticularFlix 4.0.0.18: dados derivados ou do aparelho, que nao sao preferencia. Eram ~95% do snapshot
  // (centenas de KB baixados a cada carga e regravados no servidor a cada mudanca) e o _deviceId2 fazia varios
  // navegadores usarem o mesmo aparelho. Continuam no localStorage de cada navegador, so nao sincronizam.
  "languageLabels",
  "backdropUrls",
  "_deviceId2",
  "JMS_UPT_LAST_CHECK",
  // Campos de um arquivo de backup do cache de listas carregado por engano como backup de configuracao.
  "data",
  "metadata",
  "scope",
  "title",
  "format",
  "exportedAt",
  "backupVersion",
  "cacheKey",
  "cacheType"
]);

const DENY_PREFIXES = [
  "persist_",
  "jf:",
  "emby.",
  "jms:debug:",
  "jms:trace:",
  "jms:focusedUserDataSync:",
  "jms:last",
  "jms_indexer_",
  "studioHub_",
  "avatar-",
  "jms:recentRows:",
  "jf_profileChooser_"
].map(prefix => prefix.toLowerCase());

// Copia do usuario que o jellyfin-web guarda ("user-<id>-<servidor>").
const DENY_CACHED_USER = /^user-[0-9a-f]{32}-[0-9a-f]{32}$/;

const managedKeys = new Set(EXPLICIT_KEYS);
const profile = detectProfile();

let forceGlobal = false;
let rev = 0;
let state = {};
let serverSnapshotEmpty = true;
let saveTimer = null;
let savePromise = null;
let saveQueued = false;
let queuedPersistPromise = null;
let resolveQueuedPersist = null;
let rejectQueuedPersist = null;
let activePersistJson = null;
let lastPersistedJson = null;
let suspendSync = false;
let bootstrappedLocal = false;
let snapshotLoaded = false;
// Fork ParticularFlix 4.0.0.12: so grava depois de ter carregado o estado do servidor NESTA pagina. Se a leitura
// falhou (Jellyfin reiniciando, rede caindo), o localStorage pode ter um estado velho (471/519 chaves em vez de 612)
// e gravar republicava esse estado por cima do servidor. Sem leitura, nada e gravado ate recarregar a pagina.
let serverStateLoaded = false;
let persistBlockedReason = "";
let persistBlockedWarned = false;
let allowShrinkPending = false;
let lastPersistError = null;
let lastLifecycleFlushAt = 0;
// Fork ParticularFlix: contador de alteracoes do localStorage. Quem guarda copias de
// configuracao (config.js) o usa para saber se precisa reler os valores.
let storageVersion = 0;

const storage = window.localStorage;
const originalGetItem = storage.getItem.bind(storage);
const originalSetItem = storage.setItem.bind(storage);
const originalRemoveItem = storage.removeItem.bind(storage);
const originalClear = storage.clear.bind(storage);

// Fork ParticularFlix: identifica o usuario Jellyfin logado para que cada perfil tenha
// o proprio snapshot de configuracoes no servidor.
function readAuthContext() {
  try {
    const raw = originalGetItem("jellyfin_credentials");
    if (!raw) return { token: "", userId: "" };
    const servers = JSON.parse(raw)?.Servers;
    if (!Array.isArray(servers)) return { token: "", userId: "" };
    const origin = window.location.origin.toLowerCase();
    const match =
      servers.find(sv => sv?.AccessToken && String(sv?.ManualAddress || sv?.LocalAddress || "").toLowerCase().startsWith(origin)) ||
      servers.find(sv => sv?.AccessToken);
    return {
      token: String(match?.AccessToken || ""),
      userId: String(match?.UserId || "").replace(/-/g, "").toLowerCase()
    };
  } catch {
    return { token: "", userId: "" };
  }
}

// Fork ParticularFlix: depois de uma troca de perfil com token revogado e de um login sem "Lembrar-me", o
// jellyfin_credentials guarda um token morto e o valido so existe no ApiClient. Gravar com o token guardado dava
// 401, a configuracao nao chegava ao servidor e o proximo carregamento a trocava pela copia antiga ("reset").
function readLiveApiClientAuth() {
  try {
    const api = window.ApiClient;
    if (!api) return null;
    const token = String((typeof api.accessToken === "function" ? api.accessToken() : api._accessToken) || "");
    const userId = String((typeof api.getCurrentUserId === "function" ? api.getCurrentUserId() : api._currentUserId) || "")
      .replace(/-/g, "").toLowerCase();
    return token && userId ? { token, userId } : null;
  } catch {
    return null;
  }
}

function buildAuthHeaders() {
  const { token, userId } = readLiveApiClientAuth() || readAuthContext();
  const headers = {};
  if (token) headers["X-Emby-Token"] = token;
  if (userId) headers["X-Emby-UserId"] = userId;
  return headers;
}

let loadedUserId = null;

// Se o usuario logado mudou depois que o snapshot foi carregado (login, troca de perfil,
// logout), recarrega a pagina para carregar o snapshot certo e nunca grava o estado de
// um usuario no snapshot de outro.
function userChangedSinceLoad() {
  if (loadedUserId === null) return false;
  const current = readAuthContext().userId;
  if (current === loadedUserId) return false;
  try {
    const key = "jms:userSwitchReload";
    const last = JSON.parse(sessionStorage.getItem(key) || "null");
    const recent = last && last.to === current && (Date.now() - Number(last.at || 0)) < 15000;
    if (!recent) {
      sessionStorage.setItem(key, JSON.stringify({ to: current, at: Date.now() }));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
  return true;
}

function detectProfile() {
  try {
    const coarse = window.matchMedia?.("(pointer: coarse)")?.matches === true;
    const small = window.matchMedia?.("(max-width: 900px)")?.matches === true;
    const uaMobile = /Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(navigator.userAgent);
    return (coarse || (small && uaMobile)) ? "mobile" : "desktop";
  } catch {
    return "desktop";
  }
}

// Fork ParticularFlix: o resultado depende somente do nome da chave (listas fixas),
// e getConfig() registra centenas de chaves a cada chamada. O cache evita refazer
// as comparacoes e a expressao regular para a mesma chave.
const deniedKeyCache = new Map();

function computeDeniedKey(normalized) {
  const lowered = normalized.toLowerCase();
  if (DENY_KEYS.has(normalized)) return true;
  if (DENY_PREFIXES.some(prefix => lowered.startsWith(prefix))) return true;
  if (/token|credential|session/i.test(normalized)) return true;
  if (DENY_CACHED_USER.test(lowered)) return true;
  return false;
}

function isDeniedKey(key) {
  const normalized = String(key || "").trim();
  if (!normalized) return true;
  let denied = deniedKeyCache.get(normalized);
  if (denied === undefined) {
    denied = computeDeniedKey(normalized);
    if (deniedKeyCache.size >= 4000) deniedKeyCache.clear();
    deniedKeyCache.set(normalized, denied);
  }
  return denied;
}

function registerKeys(keys = []) {
  for (const key of keys) {
    const normalized = String(key || "").trim();
    if (!normalized || isDeniedKey(normalized)) continue;
    managedKeys.add(normalized);
    if (snapshotLoaded && !serverSnapshotEmpty && !Object.prototype.hasOwnProperty.call(state, normalized)) {
      suspendSync = true;
      try {
        originalRemoveItem(normalized);
        storageVersion += 1;
      } finally {
        suspendSync = false;
      }
    }
  }
}

function shouldPersistKey(key) {
  const normalized = String(key || "").trim();
  if (!normalized || isDeniedKey(normalized)) return false;
  return managedKeys.has(normalized);
}

function normalizeValueForStorage(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (Array.isArray(value) || typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  return String(value);
}

function normalizeSnapshot(source) {
  const out = {};
  for (const [key, value] of Object.entries(source || {})) {
    if (isDeniedKey(key)) continue;
    const normalizedValue = normalizeValueForStorage(value);
    if (normalizedValue === null) continue;
    out[key] = normalizedValue;
  }
  return out;
}

function serializeSnapshot(snapshot) {
  return JSON.stringify(normalizeSnapshot(snapshot));
}

function getQueuedPersistPromise() {
  if (!queuedPersistPromise) {
    queuedPersistPromise = new Promise((resolve, reject) => {
      resolveQueuedPersist = resolve;
      rejectQueuedPersist = reject;
    });
  }
  return queuedPersistPromise;
}

function applySnapshotToStorage(snapshot) {
  registerKeys(Object.keys(snapshot || {}));
  suspendSync = true;
  try {
    for (const [key, value] of Object.entries(snapshot || {})) {
      if (!shouldPersistKey(key)) continue;
      originalSetItem(key, value);
    }
  } finally {
    storageVersion += 1;
    suspendSync = false;
  }
}

function buildSnapshotFromStorage() {
  const out = {};
  for (const key of managedKeys) {
    if (!shouldPersistKey(key)) continue;
    const raw = originalGetItem(key);
    if (raw !== null) {
      out[key] = raw;
    }
  }
  return out;
}

function persistBlockedResult() {
  if (!persistBlockedWarned) {
    persistBlockedWarned = true;
    console.warn(
      "[JMSFusion] Configuracoes NAO serao gravadas nesta pagina: o estado do servidor nao foi carregado (" +
      (persistBlockedReason || "not-loaded") + "). Recarregue a pagina."
    );
  }
  return { ok: false, skipped: true, reason: "not-loaded", profile, rev };
}

async function persistSnapshot(snapshot, options = {}) {
  if (userChangedSinceLoad()) {
    return { ok: true, skipped: true, reason: "user-changed", profile, rev };
  }
  if (!serverStateLoaded) {
    return persistBlockedResult();
  }
  const payload = normalizeSnapshot(snapshot);
  const payloadJson = JSON.stringify(payload);
  state = payload;
  serverSnapshotEmpty = Object.keys(payload).length === 0;

  if (savePromise) {
    if (payloadJson === activePersistJson) {
      return savePromise;
    }
    saveQueued = true;
    return getQueuedPersistPromise();
  }

  if (payloadJson === lastPersistedJson) {
    return { ok: true, skipped: true, profile, rev };
  }

  // Fork ParticularFlix 4.0.0.12: o servidor so aceita gravacao de quem carregou o estado (loaded) e recusa
  // queda grande de chaves sem allowShrink (so o Resetar pede). baseRev vai para a trilha de auditoria.
  const allowShrink = allowShrinkPending === true || options?.allowShrink === true;
  allowShrinkPending = false;

  // Fork ParticularFlix 3.8.2.41: navegadores recusam keepalive acima de 64 KB ("Failed to fetch").
  const bodyText = JSON.stringify({
    global: payload,
    profile,
    loaded: true,
    baseRev: rev,
    allowShrink
  });
  const requestInit = {
    keepalive: options?.keepalive === true && bodyText.length < 60000,
    method: "POST",
    cache: "no-store",
    headers: {
      "Accept": "application/json",
      "Content-Type": "application/json",
      ...buildAuthHeaders()
    },
    body: bodyText
  };

  activePersistJson = payloadJson;
  savePromise = fetch(`${SAVE_URL}?profile=${encodeURIComponent(profile)}&ts=${Date.now()}`, requestInit).then(async response => {
    if (!response.ok) {
      const raw = await response.text().catch(() => "");
      let info = null;
      try { info = JSON.parse(raw); } catch {}
      const err = new Error(
        info?.error === "shrink"
          ? `JMSFusion: gravacao recusada pelo servidor (${info.keysBefore} -> ${info.keysAfter} chaves). Recarregue a pagina.`
          : info?.error === "not-loaded"
            ? "JMSFusion: gravacao recusada (estado do servidor nao carregado). Recarregue a pagina."
            : (raw || `UserSettings publish HTTP ${response.status}`)
      );
      err.jmsCode = info?.error || `http-${response.status}`;
      err.jmsInfo = info;
      throw err;
    }
    return response.json().catch(() => ({}));
  }).then(result => {
    lastPersistError = null;
    rev = Number(result?.rev || rev || 0);
    bridge.bootstrapOverride = { forceGlobal, global: payload, rev, profile };
    lastPersistedJson = payloadJson;
    return result;
  }).catch(error => {
    lastPersistError = error;
    console.warn("[JMSFusion] Managed storage persist failed:", error);
    throw error;
  }).finally(() => {
    const runQueued = saveQueued;
    const queuedResolve = resolveQueuedPersist;
    const queuedReject = rejectQueuedPersist;
    saveQueued = false;
    queuedPersistPromise = null;
    resolveQueuedPersist = null;
    rejectQueuedPersist = null;
    savePromise = null;
    activePersistJson = null;
    if (runQueued) {
      persistSnapshot(buildSnapshotFromStorage()).then(
        result => queuedResolve?.(result),
        error => queuedReject?.(error)
      );
    }
  });

  return savePromise;
}

// Fork ParticularFlix: durante o carregamento da home a publicacao das configuracoes disputa a
// fila do servidor com o primeiro slide. Ela espera o primeiro slide ficar pronto (no maximo
// ~12 s) e, ao sair da pagina, o flush do ciclo de vida continua gravando de imediato.
const BOOT_DEFER_MAX_MS = 12000;
const bootStartedAt = Date.now();

function isFirstSlideReady() {
  try {
    // Perfil com tudo bloqueado nao tem slider: sem isto cada gravacao esperava os 12 s inteiros.
    if (document.documentElement.classList.contains("jms-access-blocked")) return true;
    return performance.getEntriesByName("jms:first-slide-ready").length > 0;
  } catch {
    return true;
  }
}

function schedulePersist() {
  if (saveTimer) clearTimeout(saveTimer);
  const fire = () => {
    if (!isFirstSlideReady() && (Date.now() - bootStartedAt) < BOOT_DEFER_MAX_MS) {
      saveTimer = setTimeout(fire, 1000);
      return;
    }
    saveTimer = null;
    void persistSnapshot(buildSnapshotFromStorage());
  };
  saveTimer = setTimeout(fire, SAVE_DEBOUNCE_MS);
}

function flushPendingSnapshotOnPageLifecycle() {
  if (!snapshotLoaded) return;
  if (saveTimer == null && !savePromise) return;

  const now = Date.now();
  if ((now - lastLifecycleFlushAt) < 1000) return;
  lastLifecycleFlushAt = now;

  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }

  void persistSnapshot(buildSnapshotFromStorage(), { keepalive: true });
}

function patchLocalStorage() {
  storage.setItem = function patchedSetItem(key, value) {
    const normalizedKey = String(key || "");
    const normalizedValue = String(value);
    const previousValue = originalGetItem(normalizedKey);
    originalSetItem(normalizedKey, normalizedValue);
    if (previousValue === normalizedValue) return;
    storageVersion += 1;
    if (suspendSync) return;
    if (!shouldPersistKey(normalizedKey)) return;
    state[normalizedKey] = normalizedValue;
    schedulePersist();
  };

  storage.removeItem = function patchedRemoveItem(key) {
    const normalizedKey = String(key || "");
    const previousValue = originalGetItem(normalizedKey);
    originalRemoveItem(normalizedKey);
    if (previousValue === null) return;
    storageVersion += 1;
    if (suspendSync) return;
    if (!shouldPersistKey(normalizedKey)) return;
    delete state[normalizedKey];
    schedulePersist();
  };

  storage.clear = function patchedClear() {
    originalClear();
    storageVersion += 1;
    if (suspendSync) return;
    let changed = false;
    for (const key of [...managedKeys]) {
      if (Object.prototype.hasOwnProperty.call(state, key)) {
        delete state[key];
        changed = true;
      }
    }
    if (changed) schedulePersist();
  };
}

// Fork ParticularFlix 4.0.0.18: tira do navegador as sobras que o snapshot antigo espalhava e que nada le.
function dropLegacyDerivedKeys() {
  try {
    const stale = ["languageLabels", "backdropUrls"];
    if (originalGetItem("backupVersion") !== null && originalGetItem("cacheType") !== null) {
      stale.push("data", "metadata", "scope", "title", "format", "exportedAt", "backupVersion", "cacheKey", "cacheType");
    }
    for (const key of stale) originalRemoveItem(key);
  } catch {}
}

async function loadServerSnapshot() {
  dropLegacyDerivedKeys();
  loadedUserId = readAuthContext().userId;
  try {
    const payload = await loadSharedUserSettingsSnapshot(profile);
    forceGlobal = payload?.forceGlobal === true;
    rev = Number(payload?.rev || 0);

    const snapshot = normalizeSnapshot(payload?.global || {});
    state = snapshot;
    serverSnapshotEmpty = Object.keys(snapshot).length === 0;
    lastPersistedJson = serializeSnapshot(snapshot);
    applySnapshotToStorage(snapshot);
    bridge.bootstrapOverride = { forceGlobal, global: snapshot, rev, profile };
    serverStateLoaded = true;
  } catch (error) {
    persistBlockedReason = String(error?.message || error || "load-failed");
    console.warn("[JMSFusion] Managed storage preload failed (gravacao bloqueada nesta pagina):", error);
    bridge.bootstrapOverride = { forceGlobal: false, global: {}, rev: 0, profile };
  } finally {
    snapshotLoaded = true;
  }
}

function loadSharedUserSettingsSnapshot(targetProfile) {
  const cleanProfile = String(targetProfile || "desktop").trim() || "desktop";
  const existingSnapshot = window.__JMS_USER_SETTINGS_SNAPSHOT__;
  if (existingSnapshot?.profile === cleanProfile && existingSnapshot?.payload) {
    return Promise.resolve(existingSnapshot.payload);
  }

  const existingPromise = window.__JMS_USER_SETTINGS_PROMISE__;
  if (existingPromise?.profile === cleanProfile && existingPromise?.promise) {
    return existingPromise.promise;
  }

  const promise = fetch(`${USER_SETTINGS_URL}?profile=${encodeURIComponent(cleanProfile)}&ts=${Date.now()}`, {
    method: "GET",
    cache: "no-store",
    headers: {
      "Accept": "application/json",
      ...buildAuthHeaders()
    }
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`UserSettings HTTP ${response.status}`);
      }
      return response.json().catch(() => ({}));
    })
    .then((payload) => {
      window.__JMS_USER_SETTINGS_SNAPSHOT__ = {
        profile: cleanProfile,
        payload: payload || {},
        at: Date.now()
      };
      return payload || {};
    })
    .finally(() => {
      if (window.__JMS_USER_SETTINGS_PROMISE__?.promise === promise) {
        window.__JMS_USER_SETTINGS_PROMISE__ = null;
      }
    });

  window.__JMS_USER_SETTINGS_PROMISE__ = {
    profile: cleanProfile,
    promise
  };
  return promise;
}

const bridge = {
  bootstrapOverride: { forceGlobal: false, global: {}, rev: 0, profile },
  registerKeys,
  maybeBootstrapFromLocal(snapshot) {
    // So semeia o servidor com o estado local quando ele foi lido e esta realmente vazio; leitura que falhou
    // tambem deixa serverSnapshotEmpty verdadeiro e era um dos caminhos da sobrescrita automatica.
    if (!serverStateLoaded) return;
    if (!serverSnapshotEmpty || bootstrappedLocal) return;
    const normalized = normalizeSnapshot(snapshot);
    if (!Object.keys(normalized).length) return;
    bootstrappedLocal = true;
    registerKeys(Object.keys(normalized));
    state = normalized;
    schedulePersist();
  },
  async flush(options = {}) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (!serverStateLoaded) {
      persistBlockedResult();
      const err = new Error("JMSFusion: as configuracoes nao foram gravadas porque o estado do servidor nao carregou nesta pagina. Recarregue a pagina e tente de novo.");
      err.jmsCode = "not-loaded";
      throw err;
    }
    return persistSnapshot(buildSnapshotFromStorage(), options);
  },
  // Fork ParticularFlix 4.0.0.12: o Resetar apaga muitas chaves de proposito; libera a proxima gravacao.
  allowShrinkNext() {
    allowShrinkPending = true;
  },
  get loaded() {
    return serverStateLoaded;
  },
  get persistBlocked() {
    return !serverStateLoaded;
  },
  get lastError() {
    return lastPersistError;
  },
  get rev() {
    return rev;
  },
  get profile() {
    return profile;
  },
  get forceGlobal() {
    return forceGlobal;
  },
  get serverSnapshotEmpty() {
    return serverSnapshotEmpty;
  },
  get version() {
    return storageVersion;
  },
  get state() {
    return { ...state };
  }
};

window.__JMS_MANAGED_STORAGE__ = bridge;
patchLocalStorage();
// Alteracoes feitas por outras abas tambem invalidam as copias de configuracao.
window.addEventListener("storage", () => { storageVersion += 1; });
window.addEventListener("pagehide", flushPendingSnapshotOnPageLifecycle, { capture: true });
window.addEventListener("beforeunload", flushPendingSnapshotOnPageLifecycle, { capture: true });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    flushPendingSnapshotOnPageLifecycle();
  }
});
await loadServerSnapshot();
