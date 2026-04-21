import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

type Settings = {
  openrouterApiKey: string;
  openrouterModel: string;
  agentPrompt: string;
};

type SettingsProps = {
  isOpen: boolean;
  onClose: () => void;
  settings: Settings | null;
  onSettingsChange: (settings: Settings) => void;
};

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSettingsChange,
}: SettingsProps) {
  const [localSettings, setLocalSettings] = useState<Settings | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setLocalSettings(settings);
    }
  }, [settings]);

  if (!isOpen || !localSettings) {
    return null;
  }

  async function handleSave() {
    if (!localSettings) return;

    setIsSaving(true);
    try {
      await invoke("save_settings", { settings: localSettings });
      onSettingsChange(localSettings);
      onClose();
    } catch (err) {
      console.error("Failed to save settings:", err);
    } finally {
      setIsSaving(false);
    }
  }

  function updateSetting(key: keyof Settings, value: string) {
    setLocalSettings((prev) =>
      prev ? { ...prev, [key]: value } : null
    );
  }

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div
        className="settings-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <header className="settings-header">
          <h2>Settings</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            close
          </button>
        </header>

        <div className="settings-content">
          <div className="settings-section">
            <fieldset className="settings-fieldset">
              <legend className="settings-legend">OpenRouter</legend>
              <div className="settings-field">
                <label htmlFor="api-key">API Key</label>
                <input
                  id="api-key"
                  type="password"
                  value={localSettings.openrouterApiKey}
                  onChange={(e) => updateSetting("openrouterApiKey", e.target.value)}
                  placeholder="sk-or-v3-..."
                />
              </div>
              <div className="settings-field">
                <label htmlFor="model">Model</label>
                <input
                  id="model"
                  type="text"
                  value={localSettings.openrouterModel}
                  onChange={(e) => updateSetting("openrouterModel", e.target.value)}
                  placeholder="google/gemma-4-26b-a4b-it:free"
                />
              </div>
            </fieldset>

            <fieldset className="settings-fieldset">
              <legend className="settings-legend">Agent Prompt</legend>
              <div className="settings-field">
                <textarea
                  id="agent-prompt"
                  value={localSettings.agentPrompt}
                  onChange={(e) => updateSetting("agentPrompt", e.target.value)}
                  placeholder="Enter the system prompt for the AI assistant"
                  rows={8}
                />
              </div>
            </fieldset>
          </div>
        </div>

        <footer className="settings-footer">
          <button
            type="button"
            className="btn btn-tertiary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? "Saving..." : "Save"}
          </button>
        </footer>
      </div>
    </div>
  );
}

export type { Settings };