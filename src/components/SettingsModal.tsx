import React, { useState, useEffect } from 'react';
import {
  Key,
  ShieldCheck,
  Eye,
  EyeOff,
  Lock,
  Server,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  ExternalLink,
  X,
  Sparkles,
} from 'lucide-react';
import {
  getUserCustomApiKey,
  getCredentialDisplayStatus,
  CredentialStatusInfo,
  getApiProxyUrl,
  setApiKey,
  setApiProxyUrl,
  clearAllCredentials,
  getStoragePreference,
  testApiKeyConnection,
} from '../services/apiKeyService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
  reason?: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  reason,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [proxyUrlInput, setProxyUrlInput] = useState('');
  const [persistLocally, setPersistLocally] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [credentialStatus, setCredentialStatus] = useState<CredentialStatusInfo | null>(null);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Load existing credentials when opening (only custom user key, never exposing raw fallback)
  useEffect(() => {
    if (isOpen) {
      getUserCustomApiKey().then((customKey) => {
        setApiKeyInput(customKey);
      });
      getCredentialDisplayStatus().then((status) => {
        setCredentialStatus(status);
      });
      setProxyUrlInput(getApiProxyUrl());
      setPersistLocally(getStoragePreference() === 'local');
      setTestResult(null);
      setSaveSuccess(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await testApiKeyConnection(apiKeyInput, proxyUrlInput);
      setTestResult(res);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    await setApiKey(apiKeyInput, persistLocally);
    setApiProxyUrl(proxyUrlInput, persistLocally);
    const updatedStatus = await getCredentialDisplayStatus();
    setCredentialStatus(updatedStatus);
    setSaveSuccess(true);
    if (onSaved) onSaved();
    setTimeout(() => {
      onClose();
    }, 600);
  };

  const handleClear = () => {
    clearAllCredentials();
    setApiKeyInput('');
    setProxyUrlInput('');
    setTestResult(null);
    getCredentialDisplayStatus().then((status) => {
      setCredentialStatus(status);
    });
    if (onSaved) onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col text-zinc-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/80 bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                AI Settings & Credentials
              </h2>
              <p className="text-xs text-zinc-400">
                Securely configure Google Gemini credentials or team proxy
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[75vh]">
          {/* Reason Notification if triggered by missing key */}
          {reason && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-300">
              <Sparkles className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold">Credentials Notice:</span>{' '}
                {reason}
              </div>
            </div>
          )}

          {/* Active Enterprise/CI Key Status if active */}
          {credentialStatus?.isEnvKey && (
            <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-300">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span className="font-semibold text-indigo-200">Production AI Key Active (Encrypted)</span>
                </div>
                <span className="font-mono text-[11px] text-indigo-200/90 bg-indigo-950/70 border border-indigo-800/60 px-2 py-0.5 rounded">
                  {credentialStatus.maskedKey}
                </span>
              </div>
              <p className="text-indigo-400/80 text-[11px] mt-1.5 leading-relaxed">
                vish.al is powered by your deployment's injected key. The raw secret is never stored in browser storage and is strictly masked in the interface.
              </p>
            </div>
          )}

          {/* Encryption Guarantee Notice */}
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-2.5 text-xs text-emerald-300">
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
            <div>
              <span className="font-medium">Client-Side Authenticated Encryption</span>
              <p className="text-emerald-400/80 text-[11px] mt-0.5 leading-relaxed">
                Any custom keys you save are encrypted using browser-native <strong>AES-256-GCM</strong> via Web Crypto before storage. Plaintext keys are never written to disk, session, or local storage.
              </p>
            </div>
          </div>

          {/* Gemini API Key Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-zinc-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                Custom Gemini API Key (Optional)
              </label>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-amber-400 hover:text-amber-300 flex items-center gap-1 hover:underline text-[11px]"
              >
                Get a free key
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                placeholder="Optional: Paste a personal Gemini API key to override..."
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setTestResult(null);
                }}
                className="w-full px-3.5 py-2.5 bg-zinc-950/80 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-amber-500/50 focus:border-amber-500 font-mono pr-10"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Leave blank to use corporate default or deterministic offline engines. Supported models: <code>gemini-2.5-flash</code>, <code>gemini-1.5-flash</code>.
            </p>
          </div>

          {/* Storage Scope Choice */}
          <div className="space-y-2 pt-1 border-t border-zinc-800/60">
            <label className="text-xs font-medium text-zinc-300 block">
              Storage Persistence
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPersistLocally(false)}
                className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1 ${
                  !persistLocally
                    ? 'border-amber-500/50 bg-amber-500/10 text-zinc-100 ring-1 ring-amber-500/30'
                    : 'border-zinc-800 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Session Storage (Encrypted)
                </span>
                <span className="text-[10px] text-zinc-400">
                  Recommended. AES-GCM encrypted; erased when browser tab closes.
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPersistLocally(true)}
                className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1 ${
                  persistLocally
                    ? 'border-amber-500/50 bg-amber-500/10 text-zinc-100 ring-1 ring-amber-500/30'
                    : 'border-zinc-800 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-amber-400" />
                  Local Storage (Encrypted)
                </span>
                <span className="text-[10px] text-zinc-400">
                  AES-256-GCM encrypted; persists across sessions on this device.
                </span>
              </button>
            </div>
          </div>

          {/* Optional Team Proxy URL */}
          <div className="space-y-1.5 pt-1 border-t border-zinc-800/60">
            <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-blue-400" />
              Corporate / Team Proxy URL (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. https://ai-proxy.internal.dazn.com"
              value={proxyUrlInput}
              onChange={(e) => {
                setProxyUrlInput(e.target.value);
                setTestResult(null);
              }}
              className="w-full px-3.5 py-2.5 bg-zinc-950/80 border border-zinc-800 rounded-xl text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500 font-mono"
            />
            <p className="text-[11px] text-zinc-500">
              When configured, requests are routed to your backend proxy which injects credentials server-side.
            </p>
          </div>

          {/* Test Connection Button & Result */}
          <div className="pt-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={handleTest}
                disabled={isTesting || (!apiKeyInput && !proxyUrlInput && !credentialStatus?.hasKey)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-750 text-zinc-200 text-xs font-medium border border-zinc-700 transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {isTesting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Testing Connection...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Test Connection
                  </>
                )}
              </button>

              {(apiKeyInput || proxyUrlInput) && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2.5 py-1.5 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Custom Key
                </button>
              )}
            </div>

            {testResult && (
              <div
                className={`mt-2.5 p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  testResult.success
                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-400" />
                )}
                <div>
                  <div className="font-semibold">
                    {testResult.success ? 'Validation Succeeded' : 'Validation Failed'}
                  </div>
                  <div className="text-[11px] opacity-90 mt-0.5">{testResult.message}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-zinc-800/80 bg-zinc-900/60">
          <div className="text-[11px] text-zinc-500">
            {saveSuccess ? (
              <span className="text-emerald-400 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Saved & Encrypted
              </span>
            ) : (
              'Key is stored securely'
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-zinc-950 transition shadow-lg shadow-amber-500/20"
            >
              Save Credentials
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
