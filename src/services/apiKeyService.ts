/**
 * Centralized API Key & Credential Service for DATK
 *
 * Provides:
 * 1. Zero hardcoded fallback credentials.
 * 2. Client-side authenticated encryption (AES-256-GCM via Web Crypto API)
 *    when storing keys in sessionStorage or localStorage.
 * 3. Support for custom Team Backend AI Proxies (Cloudflare Worker / AWS Lambda).
 * 4. In-memory decrypted caching for seamless, high-performance AI calls.
 * 5. Connection test utility to validate API keys before use.
 */

const STORAGE_KEY = 'DATK_SECURE_GEMINI_KEY';
const PROXY_KEY = 'DATK_AI_PROXY_URL';
const STORAGE_PREF_KEY = 'DATK_STORAGE_PREF'; // 'session' | 'local'

// In-memory cache for decrypted API key
let cachedDecryptedKey: string | null = null;
let cachedProxyUrl: string | null = null;

// Unique device/browser salt key stored once to bind encryption locally
const DEVICE_SALT_KEY = 'DATK_DEVICE_SALT';

function getOrCreateDeviceSalt(): Uint8Array {
  try {
    let saltHex = localStorage.getItem(DEVICE_SALT_KEY);
    if (!saltHex || saltHex.length !== 32) {
      const randomBytes = new Uint8Array(16);
      crypto.getRandomValues(randomBytes);
      saltHex = Array.from(randomBytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      localStorage.setItem(DEVICE_SALT_KEY, saltHex);
    }
    const match = saltHex.match(/.{1,2}/g) || [];
    return new Uint8Array(match.map((byte) => parseInt(byte, 16)));
  } catch {
    // Fallback ephemeral salt if localStorage is unavailable
    const fallback = new Uint8Array(16);
    crypto.getRandomValues(fallback);
    return fallback;
  }
}

/**
 * Derives an AES-GCM 256-bit encryption key using PBKDF2
 */
async function deriveEncryptionKey(salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  // Browser context binding phrase
  const baseEntropy = `${window.location.origin}-DATK-ARCHITECT-SECURE-VAULT`;
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(baseEntropy),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts a string using AES-256-GCM
 */
export async function encryptSecret(plaintext: string): Promise<string> {
  if (!plaintext) return '';
  const salt = getOrCreateDeviceSalt();
  const key = await deriveEncryptionKey(salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();

  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(plaintext)
  );

  const payload = {
    v: 1,
    iv: btoa(String.fromCharCode(...iv)),
    salt: btoa(String.fromCharCode(...salt)),
    data: btoa(String.fromCharCode(...new Uint8Array(ciphertextBuffer))),
  };

  return JSON.stringify(payload);
}

/**
 * Decrypts a string encrypted with AES-256-GCM
 */
export async function decryptSecret(encryptedJson: string): Promise<string> {
  if (!encryptedJson) return '';
  try {
    const payload = JSON.parse(encryptedJson);
    if (!payload.data || !payload.iv || !payload.salt) {
      return '';
    }

    const iv = new Uint8Array(
      atob(payload.iv)
        .split('')
        .map((c) => c.charCodeAt(0))
    );
    const salt = new Uint8Array(
      atob(payload.salt)
        .split('')
        .map((c) => c.charCodeAt(0))
    );
    const ciphertext = new Uint8Array(
      atob(payload.data)
        .split('')
        .map((c) => c.charCodeAt(0))
    );

    const key = await deriveEncryptionKey(salt);
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );

    return new TextDecoder().decode(decryptedBuffer);
  } catch (err) {
    console.warn('Failed to decrypt stored credential payload:', err);
    return '';
  }
}

/**
 * Retrieves the currently configured API key:
 * 1. In-memory cache
 * 2. sessionStorage (encrypted)
 * 3. localStorage (encrypted)
 * 4. import.meta.env.VITE_GEMINI_API_KEY (.env.local)
 */
export async function getApiKey(): Promise<string> {
  if (cachedDecryptedKey) {
    return cachedDecryptedKey;
  }

  // 1. Check sessionStorage
  try {
    const sessionEncrypted = sessionStorage.getItem(STORAGE_KEY);
    if (sessionEncrypted) {
      const decrypted = await decryptSecret(sessionEncrypted);
      if (decrypted) {
        cachedDecryptedKey = decrypted;
        return decrypted;
      }
    }
  } catch {
    // sessionStorage not available
  }

  // 2. Check localStorage
  try {
    const localEncrypted = localStorage.getItem(STORAGE_KEY);
    if (localEncrypted) {
      const decrypted = await decryptSecret(localEncrypted);
      if (decrypted) {
        cachedDecryptedKey = decrypted;
        return decrypted;
      }
    }
  } catch {
    // localStorage not available
  }

  // 3. Check environment variable (no fallback string)
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;

  if (envKey && typeof envKey === 'string' && envKey.trim().length > 0) {
    return envKey.trim();
  }

  return '';
}

/**
 * Synchronous read of in-memory cached key (useful for fast sync guards)
 */
export function getCachedApiKey(): string {
  if (cachedDecryptedKey) return cachedDecryptedKey;
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;
  return (envKey && typeof envKey === 'string' ? envKey.trim() : '');
}

/**
 * Retrieves the configured backend AI proxy URL if present
 */
export function getApiProxyUrl(): string {
  if (cachedProxyUrl) return cachedProxyUrl;

  try {
    const stored =
      sessionStorage.getItem(PROXY_KEY) || localStorage.getItem(PROXY_KEY);
    if (stored) {
      cachedProxyUrl = stored.trim();
      return cachedProxyUrl;
    }
  } catch {
    // Storage access issue
  }

  const envProxy = import.meta.env.VITE_AI_PROXY_URL;
  if (envProxy && typeof envProxy === 'string' && envProxy.trim().length > 0) {
    return envProxy.trim();
  }

  return '';
}

/**
 * Persists the API key (encrypted) to session or local storage
 */
export async function setApiKey(
  key: string,
  persistLocally: boolean = false
): Promise<void> {
  const cleanKey = key.trim();
  cachedDecryptedKey = cleanKey;

  if (!cleanKey) {
    clearApiKey();
    return;
  }

  const encrypted = await encryptSecret(cleanKey);

  try {
    if (persistLocally) {
      localStorage.setItem(STORAGE_KEY, encrypted);
      localStorage.setItem(STORAGE_PREF_KEY, 'local');
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, encrypted);
      localStorage.setItem(STORAGE_PREF_KEY, 'session');
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch (err) {
    console.error('Failed to save encrypted credential to storage:', err);
  }
}

/**
 * Configures the backend proxy URL
 */
export function setApiProxyUrl(
  url: string,
  persistLocally: boolean = false
): void {
  const cleanUrl = url.trim();
  cachedProxyUrl = cleanUrl;

  try {
    if (!cleanUrl) {
      sessionStorage.removeItem(PROXY_KEY);
      localStorage.removeItem(PROXY_KEY);
      return;
    }

    if (persistLocally) {
      localStorage.setItem(PROXY_KEY, cleanUrl);
      sessionStorage.removeItem(PROXY_KEY);
    } else {
      sessionStorage.setItem(PROXY_KEY, cleanUrl);
      localStorage.removeItem(PROXY_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

/**
 * Clears stored credentials completely
 */
export function clearApiKey(): void {
  cachedDecryptedKey = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Clears all credentials and proxy configurations
 */
export function clearAllCredentials(): void {
  clearApiKey();
  cachedProxyUrl = null;
  try {
    sessionStorage.removeItem(PROXY_KEY);
    localStorage.removeItem(PROXY_KEY);
    localStorage.removeItem(STORAGE_PREF_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Gets the current storage preference
 */
export function getStoragePreference(): 'session' | 'local' {
  try {
    const pref = localStorage.getItem(STORAGE_PREF_KEY);
    return pref === 'local' ? 'local' : 'session';
  } catch {
    return 'session';
  }
}

/**
 * Checks whether valid credentials or a proxy are available
 */
export async function hasConfiguredCredentials(): Promise<boolean> {
  const proxy = getApiProxyUrl();
  if (proxy) return true;
  const key = await getApiKey();
  return Boolean(key && key.length > 5);
}

/**
 * Checks whether an environment key was injected at build time (e.g. from GitHub Secrets)
 */
export function isEnvironmentKeyConfigured(): boolean {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;
  return Boolean(envKey && typeof envKey === 'string' && envKey.trim().length > 0);
}

/**
 * Retrieves ONLY the user's custom API key from encrypted storage (if set).
 * Never returns or exposes the CI/CD fallback environment key.
 */
export async function getUserCustomApiKey(): Promise<string> {
  try {
    const sessionEncrypted = sessionStorage.getItem(STORAGE_KEY);
    if (sessionEncrypted) {
      const decrypted = await decryptSecret(sessionEncrypted);
      if (decrypted) return decrypted;
    }
  } catch {}

  try {
    const localEncrypted = localStorage.getItem(STORAGE_KEY);
    if (localEncrypted) {
      const decrypted = await decryptSecret(localEncrypted);
      if (decrypted) return decrypted;
    }
  } catch {}

  return '';
}

/**
 * Returns a masked version of an API key for safe UI display (e.g. AIza••••••••••••••••••••••••••M0)
 */
export function maskApiKey(key: string): string {
  if (!key) return '';
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  const prefix = trimmed.slice(0, 4);
  const suffix = trimmed.slice(-3);
  const middleMask = '•'.repeat(Math.max(12, trimmed.length - 7));
  return `${prefix}${middleMask}${suffix}`;
}

export interface CredentialStatusInfo {
  hasKey: boolean;
  isCustomKey: boolean;
  isEnvKey: boolean;
  maskedKey: string;
  storageType: 'session' | 'local' | 'environment' | 'none';
}

/**
 * Returns credential display information without exposing plaintext secrets
 */
export async function getCredentialDisplayStatus(): Promise<CredentialStatusInfo> {
  const customKey = await getUserCustomApiKey();
  if (customKey) {
    const pref = getStoragePreference();
    return {
      hasKey: true,
      isCustomKey: true,
      isEnvKey: false,
      maskedKey: maskApiKey(customKey),
      storageType: pref === 'local' ? 'local' : 'session',
    };
  }

  const envKey = import.meta.env.VITE_GEMINI_API_KEY;

  if (envKey && typeof envKey === 'string' && envKey.trim().length > 0) {
    return {
      hasKey: true,
      isCustomKey: false,
      isEnvKey: true,
      maskedKey: maskApiKey(envKey.trim()),
      storageType: 'environment',
    };
  }

  return {
    hasKey: false,
    isCustomKey: false,
    isEnvKey: false,
    maskedKey: '',
    storageType: 'none',
  };
}

/**
 * Custom event dispatcher to open Settings modal from any service
 */
export const SETTINGS_OPEN_EVENT = 'datk:open-settings-modal';

export function requestOpenSettings(reason?: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SETTINGS_OPEN_EVENT, {
        detail: { reason: reason || 'Credentials required for AI feature' },
      })
    );
  }
}

/**
 * Resolves credentials.
 * NOTE: The API key is NOT mandatory. If provided by user or environment, it is returned.
 * If not provided, hasCredentials is false and caller should smoothly use local deterministic engines.
 */
export async function resolveApiCredentials(passedApiKey?: string): Promise<{
  key: string;
  proxyUrl: string;
  hasCredentials: boolean;
}> {
  const key = (passedApiKey && passedApiKey.trim()) || (await getApiKey());
  const proxyUrl = getApiProxyUrl();
  const hasCredentials = Boolean(key && key.trim().length > 0) || Boolean(proxyUrl && proxyUrl.trim().length > 0);

  return {
    key: key || '',
    proxyUrl: proxyUrl || '',
    hasCredentials,
  };
}

/**
 * Builds the URL and headers for a Gemini API call, supporting direct Google API
 * or routing through a team backend proxy.
 */
export function buildGeminiUrlAndHeaders(
  model: string,
  key: string,
  proxyUrl?: string
): { url: string; headers: Record<string, string> } {
  if (proxyUrl) {
    return {
      url: `${proxyUrl.replace(/\/+$/, '')}/v1beta/models/${model}:generateContent`,
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
    };
  }

  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      key.trim()
    )}`,
    headers: {
      'Content-Type': 'application/json',
    },
  };
}

/**
 * Validates an API key by making a lightweight test call
 */
export async function testApiKeyConnection(
  keyToTest?: string,
  proxyUrlToTest?: string
): Promise<{ success: boolean; message: string; latencyMs?: number }> {
  const proxy = proxyUrlToTest ?? getApiProxyUrl();
  const key = keyToTest ?? (await getApiKey());

  if (!proxy && (!key || key.trim().length === 0)) {
    return {
      success: false,
      message: 'No API key or proxy URL provided to test.',
    };
  }

  const startTime = Date.now();

  try {
    let url: string;
    let options: RequestInit;

    if (proxy) {
      // Test proxy
      url = proxy.replace(/\/+$/, '') + '/v1beta/models/gemini-2.5-flash:generateContent';
      options = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(key ? { Authorization: `Bearer ${key}` } : {}),
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Ping test. Reply with pong.' }] }],
          generationConfig: { maxOutputTokens: 5 },
        }),
      };
    } else {
      // Test Google Gemini directly
      url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        key.trim()
      )}`;
      options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Ping test. Reply with pong.' }] }],
          generationConfig: { maxOutputTokens: 5 },
        }),
      };
    }

    const response = await fetch(url, options);
    const latencyMs = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text();
      let errorMsg = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const parsed = JSON.parse(errorText);
        if (parsed.error?.message) {
          errorMsg = parsed.error.message;
        }
      } catch {
        // Use default errorMsg
      }
      return {
        success: false,
        message: errorMsg,
        latencyMs,
      };
    }

    return {
      success: true,
      message: `Connection successful (${latencyMs}ms)`,
      latencyMs,
    };
  } catch (err: unknown) {
    const latencyMs = Date.now() - startTime;
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      message: `Network error: ${msg}`,
      latencyMs,
    };
  }
}
