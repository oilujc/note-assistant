import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import ReactMarkdown from "react-markdown";
import SettingsModal, { Settings } from "./components/Settings";
import FileTree from "./components/FileTree";
import ContextMenu, { type ContextMenuItem } from "./components/ContextMenu";
import "./App.css";

type ViewMode = "selection" | "editor";

type Workspace = {
  id: string;
  name: string;
  folderPath: string;
  createdAt: number;
  updatedAt: number;
  isValid: boolean;
};

type CreateWorkspaceResult = {
  workspace: Workspace;
  created: boolean;
};

type DeleteWorkspaceResult = {
  workspaceId: string;
  removedMetadata: boolean;
};

type WorkspaceDocumentSummary = {
  name: string;
  relativePath: string;
  updatedAt: number;
  sizeBytes: number;
};

type WorkspaceDocumentData = {
  relativePath: string;
  content: string;
  updatedAt: number;
};

type SaveWorkspaceDocumentResult = {
  updatedAt: number;
};

type BackendStatus = {
  running: boolean;
  host: string | null;
  port: number | null;
};

type Agent = {
  id: string;
  name: string;
};

type SessionEntry = {
  session_id: string;
  session_name: string;
  created_at: number;
  updated_at?: number;
};

type ToolCall = {
  id: string;
  name: string;
  args: object;
  content?: string | null;
  result?: object | null;
} | null;

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  tool_calls: ToolCall[];
};

type SidebarTab = "workspaces" | "recent" | "templates";

const workspaceIcons: Record<string, string> = {
  project: "rocket_launch",
  phoenix: "rocket_launch",
  note: "edit_note",
  personal: "edit_note",
  tech: "terminal",
  dev: "terminal",
  novel: "book",
  draft: "book",
};

function getWorkspaceIcon(name: string): string {
  const lower = name.toLowerCase();
  for (const [key, icon] of Object.entries(workspaceIcons)) {
    if (lower.includes(key)) {
      return icon;
    }
  }
  return "folder";
}

function App() {
  const [view, setView] = useState<ViewMode>("selection");
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("workspaces");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedFolder, setSelectedFolder] = useState("");
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmWorkspace, setConfirmWorkspace] = useState<Workspace | null>(null);
  const [confirmText, setConfirmText] = useState("");

  const [documents, setDocuments] = useState<WorkspaceDocumentSummary[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [activeDocPath, setActiveDocPath] = useState<string | null>(null);
  const [activeDocContent, setActiveDocContent] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedAtLabel, setSavedAtLabel] = useState("Not saved yet");
  const [showPreview, setShowPreview] = useState(false);
  const [docFilter, setDocFilter] = useState("");
  const [composerInput, setComposerInput] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [backendStatus, setBackendStatus] = useState<BackendStatus | null>(null);
  const [isStartingBackend, setIsStartingBackend] = useState(false);

  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [sessions, setSessions] = useState<SessionEntry[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isAgentRunning, setIsAgentRunning] = useState(false);
  const lastContentRef = useRef("");
  const activeRunIdRef = useRef<string | null>(null);
  const runContentIndexRef = useRef(0);
  const activeWorkspaceRef = useRef<Workspace | null>(null);
  const activeDocPathRef = useRef<string | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    path: string;
    isFolder: boolean;
  } | null>(null);
  const [copyBuffer, setCopyBuffer] = useState<{ path: string; isCut: boolean } | null>(null);

  async function refreshWorkspaceView(delayMs = 120) {
    const ws = activeWorkspaceRef.current;
    if (!ws) {
      return;
    }

    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    await loadDocuments(ws.id);

    const docPath = activeDocPathRef.current;
    if (docPath) {
      await openDocument(docPath);
    }
  }

  useEffect(() => {
    activeWorkspaceRef.current = activeWorkspace;
  }, [activeWorkspace]);

  useEffect(() => {
    activeDocPathRef.current = activeDocPath;
  }, [activeDocPath]);

  const canDelete = confirmText === "DELETE";

  const getBackendStatus = async () => {
    try {
      const status = await invoke<BackendStatus>("get_backend_status");
      setBackendStatus(status);
    } catch (err) {
      console.error("Failed to get backend status:", err);
    }
  };

  const startBackend = async () => {
    if (!settings || !activeWorkspace) return;
    setIsStartingBackend(true);
    try {
      await invoke("start_backend", {
        settings,
        host: "127.0.0.1",
        port: 8000,
        workspace: activeWorkspace.folderPath,
      });
      await getBackendStatus();
    } catch (err) {
      console.error("Failed to start backend:", err);
    } finally {
      setIsStartingBackend(false);
    }
  };

  const getBackendUrl = () =>
    `http://${backendStatus?.host || "127.0.0.1"}:${backendStatus?.port || 8000}`;

  const stopBackend = async () => {
    try {
      await invoke("stop_backend");
      setBackendStatus({ running: false, host: null, port: null });
    } catch (err) {
      console.error("Failed to stop backend:", err);
    }
  };

  async function loadSettings() {
    try {
      const result = await invoke<Settings>("load_settings");
      setSettings(result);
    } catch (err) {
      console.error("Failed to load settings:", err);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadWorkspaces() {
    setError(null);
    try {
      const result = await invoke<Workspace[]>("list_workspaces");
      setWorkspaces(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }

  async function loadDocuments(workspaceId: string) {
    setDocumentsLoading(true);
    setEditorError(null);
    try {
      const result = await invoke<WorkspaceDocumentSummary[]>("list_workspace_documents", {
        workspaceId: workspaceId,
      });
      setDocuments(result);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    } finally {
      setDocumentsLoading(false);
    }
  }

  const fetchAgents = async () => {
    if (!backendStatus?.running) return;
    try {
      const res = await fetch(`${getBackendUrl()}/agents`);
      const data = await res.json();
      const agentList = Array.isArray(data) ? data : (data.agents || []);
      setAgents(agentList);
      if (agentList.length > 0 && !selectedAgent) {
        setSelectedAgent(agentList[0]);
      }
    } catch (err) {
      console.error("Failed to fetch agents:", err);
      setAgents([]);
    }
  };

  const fetchSessions = async () => {
    if (!backendStatus?.running) return;
    try {
      const res = await fetch(`${getBackendUrl()}/sessions`);
      const data = await res.json();
      const sessionList = Array.isArray(data) ? data : (data.sessions || []);
      setSessions(sessionList);
    } catch (err) {
      console.error("Failed to fetch sessions:", err);
      setSessions([]);
    }
  };

  const loadSessionHistory = async (sessionId: string) => {
    console.log("Loading session history for session ID:", sessionId);
    console.log("Current backend status:", backendStatus);

    try {
      const res = await fetch(`${getBackendUrl()}/sessions/${sessionId}?type=agent`);
      const data = await res.json();
      const history = Array.isArray(data.chat_history) ? data.chat_history : [];
      const messages: ChatMessage[] = history.map((msg: any) => ({
        role: msg.role === "user" ? "user" : "assistant",
        content: msg.content || "",
        tool_calls: msg.tool_calls || [],
      }));
      setChatHistory(messages);
      setCurrentSessionId(sessionId);
    } catch (err) {
      console.error("Failed to load session history:", err);
    }
  };

  const deleteSession = async (sessionId: string) => {
    if (!backendStatus?.running) return;
    try {
      await fetch(`${getBackendUrl()}/sessions/${sessionId}`, { method: "DELETE" });
      setSessions(sessions.filter((s) => s.session_id !== sessionId));
      if (currentSessionId === sessionId) {
        setCurrentSessionId(null);
        setChatHistory([]);
      }
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  };

  const runAgent = async (message: string) => {
    if (!selectedAgent || !backendStatus?.running || isAgentRunning) return;
    lastContentRef.current = "";
    runContentIndexRef.current = 0;
    activeRunIdRef.current = null;
    setIsAgentRunning(true);
    try {
      const formData = new FormData();
      formData.append("message", message);
      formData.append("stream", "true");
      formData.append("user_id", activeWorkspace?.id || "unknown");
      if (currentSessionId) {
        formData.append("session_id", currentSessionId);
      }
      const response = await fetch(
        `${getBackendUrl()}/agents/${selectedAgent.id}/runs`,
        {
          method: "POST",
          body: formData,
        }
      );
      if (!response.ok) {
        const errorText = await response.text();
        console.error("Agent run error:", response.status, errorText);
        setChatHistory((prev) => [
          ...prev,
          { role: "user", content: message, tool_calls: [] },
          { role: "assistant", content: `⚠️ Error: ${errorText || response.statusText}`, tool_calls: [] }
        ]);
        setIsAgentRunning(false);
        return;
      }
      if (!response.body) return;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let currentToolCall: ToolCall | null = null;
      let sessionCreated = false;
      setChatHistory((prev) => [...prev, { role: "user", content: message, tool_calls: [] }]);
      setChatHistory((prev) => [...prev, { role: "assistant", content: "", tool_calls: [] }]);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");
        for (const line of lines) {
          if (!line.trim()) continue;
          
          let jsonStr = line;
          if (line.startsWith("data: ")) {
            jsonStr = line.substring(6);
          } else if (line.startsWith("data:")) {
            jsonStr = line.substring(5);
          }
          
          if (!jsonStr.trim()) continue;
          
          try {
            let eventData: object;
            const parsed = JSON.parse(jsonStr);
            if (parsed.event === "message" && parsed.data) {
              const inner = typeof parsed.data === "string" ? JSON.parse(parsed.data) : parsed.data;
              eventData = inner;
            } else {
              eventData = parsed;
            }
            const event = (eventData as { event?: string }).event;
            const eventRunId = (eventData as { run_id?: string }).run_id || null;
            
            if (event === "RunStarted" && !sessionCreated) {
              const sessionId = (eventData as { session_id?: string }).session_id;
              if (sessionId) {
                activeRunIdRef.current = eventRunId;
                runContentIndexRef.current = 0;
                setCurrentSessionId(sessionId);
                const newSession: SessionEntry = {
                  session_id: sessionId,
                  session_name: `Session ${new Date().toLocaleTimeString()}`,
                  created_at: Date.now(),
                };
                setSessions((prev) => [newSession, ...prev]);
                sessionCreated = true;
              }
            } else if (event === "RunContent") {
              if (!activeRunIdRef.current || eventRunId !== activeRunIdRef.current) {
                continue;
              }
              let content = (eventData as { content?: string }).content || "";
              if (!content) continue;
              runContentIndexRef.current += 1;
              setChatHistory((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last?.role === "assistant") {
                  const newContent = last.content + content;
                  if (lastContentRef.current !== newContent) {
                    last.content = newContent;
                    lastContentRef.current = newContent;
                  }
                }
                return updated;
              });
            } else if (event === "ToolCallStarted") {
              const toolInfo = eventData as { tool?: { id: string; tool_name: string; tool_args: object } };
              if (toolInfo.tool) {
                currentToolCall = {
                  id: toolInfo.tool.id,
                  name: toolInfo.tool.tool_name,
                  args: toolInfo.tool.tool_args,
                  content: null,
                };
              }
            } else if (event === "ToolCallCompleted") {
              const toolInfo = eventData as { content?: string; tool?: { id: string; tool_name: string; tool_args: object } };
              console.log("ToolCallCompleted event received:", toolInfo);
              if (toolInfo.tool && currentToolCall) {
                currentToolCall.content = toolInfo.content || `✅ Tool ${toolInfo.tool.tool_name} completed. Result: ${JSON.stringify(toolInfo.tool.tool_args)}`;
                setChatHistory((prev) => {
                  const updated = [...prev];
                  const last = updated[updated.length - 1];
                  if (last?.role === "assistant") {
                    last.tool_calls = [...last.tool_calls, currentToolCall!];
                  }
                  return updated;
                });
                
                void refreshWorkspaceView();
              }
            } else if (event === "RunError" || event === "RunErrored") {
              const eventErrRunId = (eventData as { run_id?: string }).run_id;
              if (!activeRunIdRef.current || eventErrRunId !== activeRunIdRef.current) {
                setIsAgentRunning(false);
                activeRunIdRef.current = null;
                continue;
              }
              const errorContent = (eventData as { content?: string }).content || 
                                   (eventData as { error?: string }).error || 
                                   "Unknown error";
              setChatHistory((prev) => {
                const newHistory = prev.map(msg => ({ ...msg }));
                const last = newHistory[newHistory.length - 1];
                if (last?.role === "assistant") {
                  return newHistory.map((msg, idx) => 
                    idx === newHistory.length - 1 
                      ? { ...msg, content: msg.content + `\n\n⚠️ Error: ${errorContent}` }
                      : msg
                  );
                } else {
                  return [...newHistory, { role: "assistant" as const, content: `⚠️ Error: ${errorContent}`, tool_calls: [] }];
                }
              });
              activeRunIdRef.current = null;
              runContentIndexRef.current = 0;
              setIsAgentRunning(false);
            } else if (event === "RunCompleted") {
              const finalContent = (eventData as { content?: string }).content;
              if (finalContent && activeRunIdRef.current && eventRunId === activeRunIdRef.current) {
                setChatHistory((prev) => {
                  const updated = [...prev];
                  const last = updated[updated.length - 1];
                  if (last?.role === "assistant" && last.content !== finalContent) {
                    last.content = finalContent;
                    lastContentRef.current = finalContent;
                  }
                  return updated;
                });
              }
              activeRunIdRef.current = null;
              runContentIndexRef.current = 0;
              setIsAgentRunning(false);
            }
          } catch {
            // Skip non-JSON lines
          }
        }
      }
    } catch (err) {
      console.error("Failed to run agent:", err);
      setIsAgentRunning(false);
    }
  };

  const startNewSession = () => {
    setCurrentSessionId(null);
    setChatHistory([]);
  };

  useEffect(() => {
    loadWorkspaces();
  }, []);

  useEffect(() => {
    if (backendStatus?.running) {
      fetchAgents();
      fetchSessions();
    }
  }, [backendStatus?.running]);

  useEffect(() => {
    if (activeWorkspace && currentSessionId && selectedAgent) {
      void invoke("update_workspace_session_state", {
        workspaceId: activeWorkspace?.id,
        currentAgent: selectedAgent?.id || null,
        currentSessionId: currentSessionId || null,
      });
    }
  }, [selectedAgent, currentSessionId, activeWorkspace]);

  useEffect(() => {
    if (!activeWorkspace || !activeDocPath || !isDirty) {
      return;
    }

    const timer = window.setTimeout(() => {
      void saveCurrentDocument();
    }, 700);

    return () => window.clearTimeout(timer);
  }, [activeDocContent, activeWorkspace, activeDocPath, isDirty]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!activeWorkspace || !activeDocPath) {
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveCurrentDocument();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeWorkspace, activeDocPath, activeDocContent, isDirty]);

  async function chooseFolder() {
    setError(null);
    const selection = await open({
      directory: true,
      multiple: false,
      title: "Select Workspace Folder",
    });

    if (typeof selection === "string") {
      setSelectedFolder(selection);
    }
  }

  async function createWorkspace() {
    if (!selectedFolder) {
      setError("Select a folder before creating a workspace.");
      return;
    }

    setIsCreating(true);
    setError(null);
    setNotice(null);

    try {
      const result = await invoke<CreateWorkspaceResult>("create_workspace", {
        folderPath: selectedFolder,
      });

      await loadWorkspaces();
      setNotice(
        result.created
          ? `Workspace '${result.workspace.name}' created.`
          : `Workspace '${result.workspace.name}' already existed. Metadata was refreshed.`
      );
      setSelectedFolder("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreating(false);
    }
  }

  async function openWorkspace(workspace: Workspace) {
    setActiveWorkspace(workspace);
    setView("editor");
    setDocuments([]);
    setActiveDocPath(null);
    setActiveDocContent("");
    setIsDirty(false);
    setSavedAtLabel("Not saved yet");
    setEditorError(null);

    const status = await invoke<BackendStatus>("get_backend_status");

    if (!status.running) {
      setIsStartingBackend(true);
      try {
        await invoke("start_backend", {
          settings,
          host: "127.0.0.1",
          port: 8000,
          workspace: workspace.folderPath,
        });

        const maxAttempts = 30;
        const interval = 500;
        let attempts = 0;

        while (attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, interval));
          const healthCheck = await invoke<BackendStatus>("get_backend_status");
          if (healthCheck.running) break;
          attempts++;
        }

        setBackendStatus({ running: true, host: "127.0.0.1", port: 8000 });
      } catch (err) {
        console.error("Failed to start backend:", err);
      } finally {
        setIsStartingBackend(false);
      }
    }

    await fetchAgents();
    await fetchSessions();

    try {
      const sessionState = await invoke<{ currentAgent?: string; currentSessionId?: string }>(
        "get_workspace_session_state",
        { workspaceId: workspace.id }
      );


      console.log("Loaded session state:", sessionState);

      if (sessionState.currentAgent) {
        const agent = agents.find((a) => a.id === sessionState.currentAgent);
        if (agent) {
          setSelectedAgent(agent);
        }
      }
      if (sessionState.currentSessionId) {
        setCurrentSessionId(sessionState.currentSessionId);
        await loadSessionHistory(sessionState.currentSessionId);
      } 
    } catch (err) {
      console.error("Failed to load session state:", err);
      setCurrentSessionId(null);
      setChatHistory([]);
      setSessions([]);
    }

    await loadDocuments(workspace.id);
  }

  function askDelete(workspace: Workspace) {
    setConfirmWorkspace(workspace);
    setConfirmText("");
  }

  async function deleteWorkspace() {
    if (!confirmWorkspace) {
      return;
    }

    setDeletingId(confirmWorkspace.id);
    setError(null);
    setNotice(null);

    try {
      const result = await invoke<DeleteWorkspaceResult>("delete_workspace", {
        workspaceId: confirmWorkspace.id,
      });

      await loadWorkspaces();
      setNotice(
        result.removedMetadata
          ? "Workspace removed. '.note-agent/workspace.json' was deleted."
          : "Workspace removed from registry. Metadata file was already absent."
      );
      setConfirmWorkspace(null);
      setConfirmText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeletingId(null);
    }
  }

  async function createDocument() {
    if (!activeWorkspace) {
      return;
    }

    const suggestedName = `Untitled-${documents.length + 1}.md`;
    const fileName = window.prompt("New markdown file name", suggestedName);
    if (!fileName) {
      return;
    }

    try {
      const created = await invoke<WorkspaceDocumentSummary>("create_workspace_document", {
        workspaceId: activeWorkspace.id,
        fileName: fileName,
      });
      await loadDocuments(activeWorkspace.id);
      await openDocument(created.relativePath);
      setNotice(`Document '${created.name}' created.`);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }

  async function createFolder() {
    if (!activeWorkspace) {
      return;
    }

    const folderName = window.prompt("New folder name", "New Folder");
    if (!folderName) {
      return;
    }

    try {
      await invoke("create_workspace_folder", {
        workspaceId: activeWorkspace.id,
        folderPath: folderName,
      });
      await loadDocuments(activeWorkspace.id);
      setNotice(`Folder '${folderName}' created.`);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleContextMenu(event: React.MouseEvent, path: string, isFolder: boolean) {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({ x: event.clientX, y: event.clientY, path, isFolder });
  }

  function closeContextMenu() {
    setContextMenu(null);
  }

  async function handleRename() {
    if (!contextMenu || !activeWorkspace) return;

    const newName = window.prompt("Rename to:", contextMenu.path.split("/").pop() || "");
    if (!newName || newName.trim() === "") return;

    try {
      await invoke("rename_workspace_item", {
        workspaceId: activeWorkspace.id,
        oldPath: contextMenu.path,
        newName: newName.trim(),
      });
      await loadDocuments(activeWorkspace.id);
      setNotice(`Renamed to '${newName.trim()}'.`);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleCopy() {
    if (!contextMenu) return;
    setCopyBuffer({ path: contextMenu.path, isCut: false });
  }

  function handleCut() {
    if (!contextMenu) return;
    setCopyBuffer({ path: contextMenu.path, isCut: true });
  }

  async function handlePaste() {
    if (!copyBuffer || !activeWorkspace) return;

    const sourceName = copyBuffer.path.split("/").pop() || "";
    const destName = sourceName;
    const destPath = destName;

    try {
      await invoke("copy_workspace_item", {
        workspaceId: activeWorkspace.id,
        sourcePath: copyBuffer.path,
        destPath: destPath,
      });
      await loadDocuments(activeWorkspace.id);
      setCopyBuffer(null);
      setNotice(`${copyBuffer.isCut ? "Moved" : "Copied"} '${sourceName}'.`);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete() {
    if (!contextMenu || !activeWorkspace) return;

    const itemName = contextMenu.path.split("/").pop() || "";
    const confirmed = window.confirm(
      `Are you sure you want to delete '${itemName}'? This action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      await invoke("delete_workspace_item", {
        workspaceId: activeWorkspace.id,
        relativePath: contextMenu.path,
      });
      await loadDocuments(activeWorkspace.id);

      if (contextMenu.path === activeDocPath) {
        setActiveDocPath(null);
        setActiveDocContent("");
        setIsDirty(false);
        setSavedAtLabel("Not saved yet");
      }

      setCopyBuffer(null);
      setNotice(`Deleted '${itemName}'.`);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRevealInExplorer() {
    if (!contextMenu || !activeWorkspace) return;

    try {
      await invoke("reveal_in_explorer", {
        workspaceId: activeWorkspace.id,
        relativePath: contextMenu.path,
      });
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }

  function getContextMenuItems(): ContextMenuItem[] {
    if (!contextMenu) return [];

    const items: ContextMenuItem[] = [];

    items.push({ label: "Rename", onClick: handleRename });

    if (copyBuffer && copyBuffer.isCut) {
      items.push({ label: "Paste", onClick: handlePaste });
    } else {
      items.push({ label: "Copy", onClick: handleCopy });
      items.push({ label: "Cut", onClick: handleCut });
      if (copyBuffer) {
        items.push({ label: "Paste", onClick: handlePaste });
      }
    }

    items.push({ label: "Delete", onClick: handleDelete, danger: true });
    items.push({ label: "Reveal in Explorer", onClick: handleRevealInExplorer });

    return items;
  }

  async function openDocument(relativePath: string) {
    if (!activeWorkspace) {
      return;
    }

    setEditorError(null);
    try {
      const document = await invoke<WorkspaceDocumentData>("read_workspace_document", {
        workspaceId: activeWorkspace.id,
        relativePath: relativePath,
      });

      setActiveDocPath(document.relativePath);
      setActiveDocContent(document.content);
      setIsDirty(false);
      setSavedAtLabel(`Saved ${formatRelativeTime(document.updatedAt)}`);

      const nextOpenFiles = dedupePaths([document.relativePath]);
      const nextRecentFiles = dedupePaths([
        document.relativePath,
        ...documents.map((doc) => doc.relativePath).slice(0, 19),
      ]);

      await invoke("update_workspace_editor_state", {
        workspaceId: activeWorkspace.id,
        currentFile: document.relativePath,
        openFiles: nextOpenFiles,
        recentFiles: nextRecentFiles,
      });
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    }
  }

  async function saveCurrentDocument() {
    if (!activeWorkspace || !activeDocPath) {
      return;
    }

    setIsSaving(true);
    setEditorError(null);

    try {
      const result = await invoke<SaveWorkspaceDocumentResult>("save_workspace_document", {
        workspaceId: activeWorkspace.id,
        relativePath: activeDocPath,
        content: activeDocContent,
      });

      setIsDirty(false);
      setSavedAtLabel(`Saved ${formatRelativeTime(result.updatedAt)}`);

      setDocuments((previous) =>
        previous
          .map((doc) =>
            doc.relativePath === activeDocPath
              ? {
                  ...doc,
                  sizeBytes: new Blob([activeDocContent]).size,
                  updatedAt: result.updatedAt,
                }
              : doc
          )
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  }

  const sortedWorkspaces = useMemo(
    () => [...workspaces].sort((a, b) => b.updatedAt - a.updatedAt),
    [workspaces]
  );

  const recentWorkspaces = useMemo(
    () => [...workspaces].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 10),
    [workspaces]
  );

  const filteredDocuments = useMemo(() => {
    const query = docFilter.trim().toLowerCase();
    if (!query) {
      return documents;
    }
    return documents.filter(
      (doc) =>
        doc.name.toLowerCase().includes(query) ||
        doc.relativePath.toLowerCase().includes(query)
    );
  }, [documents, docFilter]);

  const wordCount = useMemo(() => {
    const trimmed = activeDocContent.trim();
    if (!trimmed) {
      return 0;
    }
    return trimmed.split(/\s+/).length;
  }, [activeDocContent]);

  const charCount = activeDocContent.length;

  function formatRelativeTime(timestamp: number) {
    const diff = Math.max(0, Date.now() - timestamp);
    if (diff < 4000) {
      return "just now";
    }
    const seconds = Math.floor(diff / 1000);
    if (seconds < 60) {
      return `${seconds}s ago`;
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return `${minutes}m ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  function formatTimeAgo(timestamp: number): string {
    const diff = Math.max(0, Date.now() - timestamp);
    const seconds = Math.floor(diff / 1000);
    if (seconds < 60) {
      return "just now";
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return `${minutes}m ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    if (days === 1) {
      return "yesterday";
    }
    if (days < 7) {
      return `${days} days ago`;
    }
    return new Date(timestamp).toLocaleDateString();
  }

  if (view === "editor" && activeWorkspace) {
    return (
      <main className="editor-page">
        <aside className="editor-sidebar panel-lite">
          <div className="sidebar-top">
            <button
              type="button"
              className="btn btn-tertiary"
              onClick={async () => {
                await stopBackend();
                setView("selection");
              }}
            >
              Back
            </button>
            <div>
              <p className="eyebrow">Workspace</p>
              <h2 className="workspace-title">{activeWorkspace.name}</h2>
            </div>
          </div>

          <input
            type="text"
            className="doc-search"
            placeholder="Search documents"
            value={docFilter}
            onChange={(event) => setDocFilter(event.currentTarget.value)}
          />

          <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
            <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={createDocument}>
              New Document
            </button>
            <button type="button" className="btn btn-secondary" onClick={createFolder}>
              New Folder
            </button>
          </div>

          <div className="doc-list-wrap">
            {documentsLoading ? <p className="status">Loading documents...</p> : null}
            {!documentsLoading && (
              <FileTree
                documents={filteredDocuments}
                activeDocPath={activeDocPath}
                onOpenDocument={openDocument}
                filter={docFilter.trim().toLowerCase()}
                onContextMenu={handleContextMenu}
              />
            )}
          </div>
        </aside>

        {contextMenu && (
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            items={getContextMenuItems()}
            onClose={closeContextMenu}
          />
        )}

        <section className="editor-main panel-lite">
          <header className="editor-header">
            <div>
              <p className="eyebrow">Document</p>
              <h2 className="workspace-title">{activeDocPath ?? "Select a markdown file"}</h2>
            </div>
            <div className="editor-actions">
              <button
                type="button"
                className="btn btn-tertiary"
                onClick={() => setShowPreview((value) => !value)}
              >
                {showPreview ? "Hide Preview" : "Preview"}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void saveCurrentDocument()}
                disabled={!activeDocPath || isSaving}
              >
                {isSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </header>

          <div className={showPreview ? "editor-grid with-preview" : "editor-grid"}>
            <textarea
              className="markdown-editor"
              value={activeDocContent}
              onChange={(event) => {
                setActiveDocContent(event.currentTarget.value);
                setIsDirty(true);
              }}
              placeholder="Start writing markdown..."
              disabled={!activeDocPath}
            />

            {showPreview ? (
              <article className="markdown-preview">
                <ReactMarkdown>{activeDocContent || "_No content yet_"}</ReactMarkdown>
              </article>
            ) : null}
          </div>

          <footer className="editor-footer">
            <span>{isSaving ? "Saving..." : isDirty ? "Unsaved changes" : savedAtLabel}</span>
            <span>{wordCount} Words</span>
            <span>{charCount} Characters</span>
          </footer>

          {editorError ? <p className="status status-error">{editorError}</p> : null}
        </section>

        <aside className="assistant-panel panel-lite">
          <div className="chat-header">
            <div className="chat-header-row">
              <span className={`backend-indicator ${backendStatus?.running ? "backend-running" : "backend-stopped"}`}>
                {backendStatus?.running ? "Connected" : "Disconnected"}
              </span>
              {!backendStatus?.running && settings && (
                <button
                  type="button"
                  className="btn btn-secondary btn-tiny"
                  onClick={startBackend}
                  disabled={isStartingBackend}
                >
                  {isStartingBackend ? "..." : "Start"}
                </button>
              )}
            </div>
            <div className="chat-agent-row">
              <select
                className="agent-select-mini"
                value={selectedAgent?.id || ""}
                onChange={(e) => {
                  const agent = (agents || []).find((a) => a.id === e.target.value);
                  setSelectedAgent(agent || null);
                }}
                disabled={(agents || []).length === 0}
              >
                {(agents || []).length === 0 ? (
                  <option value="">No agents</option>
                ) : (
                  (agents || []).map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                className="btn btn-icon"
                onClick={startNewSession}
                title="New Chat"
              >
                +
              </button>
              {(sessions || []).length > 0 && (
                <select
                  className="session-select-mini"
                  value={currentSessionId || ""}
                  onChange={(e) => {
                    if (e.target.value) {
                      loadSessionHistory(e.target.value);
                    }
                  }}
                >
                  <option value="">New</option>
                  {(sessions || []).map((session, idx) => (
                    <option key={`${session.session_id}-${idx}`} value={session.session_id}>
                      {session.session_name || session.session_id.slice(0, 6)}
                    </option>
                  ))}
                </select>
              )}
              {currentSessionId && (
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => deleteSession(currentSessionId)}
                  title="Delete"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div className="chat-messages" ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
            {(chatHistory || []).length === 0 ? (
              <div className="chat-empty">
                <p>Start a conversation</p>
              </div>
            ) : (
              (chatHistory || []).map((msg, idx) => (
                <div
                  key={idx}
                  className={`chat-bubble ${msg.role === "user" ? "user" : "assistant"}`}
                >
                  <div className="chat-bubble-header">
                    <span className="chat-avatar">
                      {msg.role === "user" ? "👤" : "🤖"}
                    </span>
                    <span className="chat-sender">
                      {msg.role === "user" ? "You" : selectedAgent?.name || "Assistant"}
                    </span>
                  </div>
                  <div className="chat-bubble-content">
                    {msg.content.split("\n").map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                    {(msg.tool_calls?.length ?? 0) > 0 && (
                      <div className="tool-calls-compact">
                        {(msg.tool_calls || []).filter((tc): tc is NonNullable<ToolCall> => tc !== null && tc !== undefined).map((tc, tcIdx) => (
                          <details key={tcIdx} className="tool-call-mini">
                            <summary>🔧 {tc.name}</summary>
                            <div className="tool-call-info">
                              <div className="tool-args">
                                <pre>{JSON.stringify(tc.args)}</pre>
                              </div>
                              {tc.content && (
                                <div className="tool-result-mini">
                                  <pre>{JSON.stringify(tc.content)}</pre>
                                </div>
                              )}
                            </div>
                          </details>
                        ))}
                      </div>
                    )}
                  </div>
                  {msg.role === "assistant" && isAgentRunning && idx === (chatHistory || []).length - 1 && (
                    <span className="typing-indicator">
                      <span>.</span><span>.</span><span>.</span>
                    </span>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            className="chat-compose"
            onSubmit={(event) => {
              event.preventDefault();
              if (composerInput.trim() && selectedAgent && !isAgentRunning) {
                runAgent(composerInput);
                setComposerInput("");
              }
            }}
          >
            <textarea
              className="chat-input"
              value={composerInput}
              onChange={(event) => setComposerInput(event.currentTarget.value)}
              placeholder={selectedAgent ? "Type a message..." : "Select an agent"}
              disabled={!selectedAgent || isAgentRunning}
              rows={2}
            />
            <button
              type="submit"
              className="btn btn-primary btn-send"
              disabled={!selectedAgent || !composerInput.trim() || isAgentRunning}
            >
              {isAgentRunning ? "..." : "Send"}
            </button>
          </form>
        </aside>
      </main>
    );
  }

  let displayedWorkspaces: Workspace[] = [];
  if (sidebarTab === "workspaces") {
    displayedWorkspaces = sortedWorkspaces;
  } else if (sidebarTab === "recent") {
    displayedWorkspaces = recentWorkspaces;
  } else if (sidebarTab === "templates") {
    displayedWorkspaces = [];
  }

  return (
    <main className="selection-page">
      <aside className="selection-sidebar">
        <div className="app-logo">
          <h1>Vellum</h1>
        </div>

        <nav className="sidebar-nav">
          <button
            type="button"
            className={sidebarTab === "workspaces" ? "nav-item nav-item-active" : "nav-item"}
            onClick={() => setSidebarTab("workspaces")}
          >
            Workspaces
          </button>
          <button
            type="button"
            className={sidebarTab === "recent" ? "nav-item nav-item-active" : "nav-item"}
            onClick={() => setSidebarTab("recent")}
          >
            Recent
          </button>
          <button
            type="button"
            className={sidebarTab === "templates" ? "nav-item nav-item-active" : "nav-item"}
            onClick={() => setSidebarTab("templates")}
          >
            Templates
          </button>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="icon-btn"
            title="Settings"
            onClick={() => setShowSettings(true)}
          >
            settings
          </button>
          <button type="button" className="icon-btn" title="Help">
            help
          </button>
        </div>
      </aside>

      <main className="selection-main">
        <header className="selection-header">
          <div>
            <h1>Select a Workspace</h1>
            <p className="subtitle">
              Choose a workspace to continue your writing, or create a new one to start a fresh project.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await chooseFolder();
            }}
          >
            + New Workspace
          </button>
        </header>

        {selectedFolder && (
          <section className="folder-panel">
            <p>Selected: {selectedFolder}</p>
            <div className="folder-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void createWorkspace()}
                disabled={isCreating}
              >
                {isCreating ? "Creating..." : "Create Workspace"}
              </button>
              <button
                type="button"
                className="btn btn-tertiary"
                onClick={() => setSelectedFolder("")}
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        <section className="workspaces-section">
          {isLoading ? (
            <p className="status">Loading workspaces...</p>
          ) : error ? (
            <p className="status status-error">{error}</p>
          ) : notice ? (
            <p className="status status-ok">{notice}</p>
          ) : null}

          {!isLoading && sidebarTab === "templates" ? (
            <div className="empty-state">
              <h3>No templates yet</h3>
              <p>Templates will appear here once available.</p>
            </div>
          ) : !isLoading && displayedWorkspaces.length === 0 ? (
            <div className="empty-state">
              <h3>No workspaces yet</h3>
              <p>Create your first workspace to start managing markdown files.</p>
            </div>
          ) : (
            <ul className="workspace-grid">
              {displayedWorkspaces.map((workspace) => (
                <li key={workspace.id} className="workspace-card-large">
                  <span className="workspace-icon">{getWorkspaceIcon(workspace.name)}</span>
                  <div className="workspace-info">
                    <h3>{workspace.name}</h3>
                    <p className="workspace-meta">
                      {workspace.isValid ? `${workspace.folderPath}` : "Missing metadata"}
                    </p>
                    <p className="workspace-time">
                      Edited {formatTimeAgo(workspace.updatedAt)}
                    </p>
                  </div>
                  <div className="workspace-card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void openWorkspace(workspace)}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      onClick={() => askDelete(workspace)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {confirmWorkspace ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal">
            <h3>Delete Workspace</h3>
            <p>
              This removes the workspace from the app and deletes
              <code> .note-agent/workspace.json</code>. Your markdown files are not deleted.
            </p>
            <p className="modal-target">Target: {confirmWorkspace.folderPath}</p>
            <label htmlFor="confirm-delete" className="confirm-label">
              Type <strong>DELETE</strong> to confirm
            </label>
            <input
              id="confirm-delete"
              value={confirmText}
              onChange={(event) => setConfirmText(event.currentTarget.value)}
              placeholder="DELETE"
            />
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-tertiary"
                onClick={() => setConfirmWorkspace(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={deleteWorkspace}
                disabled={!canDelete || deletingId === confirmWorkspace.id}
              >
                {deletingId === confirmWorkspace.id ? "Deleting..." : "Delete Workspace"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        settings={settings}
        onSettingsChange={(newSettings) => setSettings(newSettings)}
      />
    </main>
  );
}

function dedupePaths(paths: string[]) {
  return [...new Set(paths.filter((value) => value.trim().length > 0))];
}

export default App;
