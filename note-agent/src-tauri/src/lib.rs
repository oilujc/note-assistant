use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Child;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct WorkspaceRecord {
    id: String,
    name: String,
    folder_path: String,
    created_at: u64,
    updated_at: u64,
}

#[derive(Debug, Serialize, Deserialize, Default)]
struct WorkspaceRegistry {
    workspaces: Vec<WorkspaceRecord>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EditorState {
    current_file: Option<String>,
    open_files: Vec<String>,
    recent_files: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct SessionState {
    current_session_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceJson {
    id: String,
    name: String,
    root_path: String,
    created_at: u64,
    updated_at: u64,
    editor: EditorState,
    #[serde(default)]
    session: SessionState,
    #[serde(default)]
    current_agent: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct WorkspaceSummary {
    id: String,
    name: String,
    folder_path: String,
    created_at: u64,
    updated_at: u64,
    is_valid: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CreateWorkspaceResult {
    workspace: WorkspaceSummary,
    created: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DeleteWorkspaceResult {
    workspace_id: String,
    removed_metadata: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceDocumentSummary {
    name: String,
    relative_path: String,
    updated_at: u64,
    size_bytes: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceDocumentData {
    relative_path: String,
    content: String,
    updated_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SaveWorkspaceDocumentResult {
    updated_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateEditorStateResult {
    updated_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateSessionStateResult {
    updated_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceSessionState {
    current_agent: Option<String>,
    current_session_id: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CreateWorkspaceFolderResult {
    relative_path: String,
    updated_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RenameWorkspaceItemResult {
    old_path: String,
    new_path: String,
    updated_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CopyWorkspaceItemResult {
    source_path: String,
    dest_path: String,
    updated_at: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DeleteWorkspaceItemResult {
    relative_path: String,
    updated_at: u64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Settings {
    #[serde(rename = "openrouterApiKey")]
    openrouter_api_key: String,
    #[serde(rename = "openrouterModel")]
    openrouter_model: String,
    #[serde(rename = "agentPrompt")]
    agent_prompt: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            openrouter_api_key: String::new(),
            openrouter_model: String::new(),
            agent_prompt: default_agent_prompt(),
        }
    }
}

fn default_agent_prompt() -> String {
    "You are a helpful AI writing assistant. You help users with their markdown documents, providing suggestions for improving clarity, structure, and style. You respond in a concise, helpful manner. When relevant, you can suggest edits, offer formatting tips, and help organize content.".to_string()
}

fn settings_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data directory: {err}"))?;

    fs::create_dir_all(&app_data_dir)
        .map_err(|err| format!("Failed to create app data directory: {err}"))?;

    Ok(app_data_dir.join("settings.json"))
}

#[derive(Debug, Serialize, Deserialize)]
struct LegacySettings {
    agent: LegacyAgentSettings,
    workspace: LegacyWorkspaceSettings,
}

#[derive(Debug, Serialize, Deserialize)]
struct LegacyAgentSettings {
    api_key: String,
    model: String,
    prompt: String,
}

#[derive(Debug, Serialize, Deserialize, Default)]
struct LegacyWorkspaceSettings {
    open_folders: Vec<String>,
}

fn load_settings_from_file(app: &AppHandle) -> Result<Settings, String> {
    let settings_path = settings_file_path(app)?;

    if !settings_path.exists() {
        let legacy_settings_path = app
            .path()
            .app_config_dir()
            .map_err(|err| format!("Failed to resolve app config directory: {err}"))?
            .join("settings.json");

        if legacy_settings_path.exists() {
            let content = fs::read_to_string(&legacy_settings_path)
                .map_err(|err| format!("Failed to read legacy settings file: {err}"))?;

            let legacy: LegacySettings = serde_json::from_str(&content)
                .map_err(|err| format!("Failed to parse legacy settings file: {err}"))?;

            let settings = Settings {
                openrouter_api_key: legacy.agent.api_key,
                openrouter_model: legacy.agent.model,
                agent_prompt: legacy.agent.prompt,
            };

            save_settings_to_file(app, &settings)?;
            let _ = fs::remove_file(&legacy_settings_path);

            return Ok(settings);
        }

        return Ok(Settings::default());
    }

    let content = fs::read_to_string(&settings_path)
        .map_err(|err| format!("Failed to read settings file: {err}"))?;

    let settings: Settings = serde_json::from_str(&content)
        .map_err(|err| format!("Failed to parse settings file: {err}"))?;

    Ok(settings)
}

fn save_settings_to_file(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let settings_path = settings_file_path(app)?;

    let content = serde_json::to_string_pretty(settings)
        .map_err(|err| format!("Failed to serialize settings: {err}"))?;

    fs::write(&settings_path, content)
        .map_err(|err| format!("Failed to write settings file: {err}"))?;

    Ok(())
}

fn registry_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data directory: {err}"))?;

    fs::create_dir_all(&app_data_dir)
        .map_err(|err| format!("Failed to create app data directory: {err}"))?;

    Ok(app_data_dir.join("workspaces.json"))
}

fn load_registry(app: &AppHandle) -> Result<WorkspaceRegistry, String> {
    let registry_path = registry_file_path(app)?;

    if !registry_path.exists() {
        return Ok(WorkspaceRegistry::default());
    }

    let content = fs::read_to_string(&registry_path)
        .map_err(|err| format!("Failed to read workspace registry file: {err}"))?;

    let registry: WorkspaceRegistry = serde_json::from_str(&content)
        .map_err(|err| format!("Failed to parse workspace registry file: {err}"))?;

    Ok(registry)
}

fn save_registry(app: &AppHandle, registry: &WorkspaceRegistry) -> Result<(), String> {
    let registry_path = registry_file_path(app)?;

    let content = serde_json::to_string_pretty(registry)
        .map_err(|err| format!("Failed to serialize workspace registry: {err}"))?;

    fs::write(&registry_path, content)
        .map_err(|err| format!("Failed to write workspace registry file: {err}"))?;

    Ok(())
}

fn workspace_folder(workspace: &WorkspaceRecord) -> PathBuf {
    PathBuf::from(&workspace.folder_path)
}

fn workspace_root_from_id(app: &AppHandle, workspace_id: &str) -> Result<PathBuf, String> {
    let registry = load_registry(app)?;

    let workspace = registry
        .workspaces
        .iter()
        .find(|ws| ws.id == workspace_id)
        .ok_or_else(|| "Workspace not found.".to_string())?;

    Ok(workspace_folder(workspace))
}

fn workspace_record_from_summary(summary: &WorkspaceSummary) -> WorkspaceRecord {
    WorkspaceRecord {
        id: summary.id.clone(),
        name: summary.name.clone(),
        folder_path: summary.folder_path.clone(),
        created_at: summary.created_at,
        updated_at: summary.updated_at,
    }
}

fn to_summary(record: &WorkspaceRecord) -> WorkspaceSummary {
    let workspace_root = PathBuf::from(&record.folder_path);
    let is_valid = workspace_root.exists() && workspace_root.is_dir();

    WorkspaceSummary {
        id: record.id.clone(),
        name: record.name.clone(),
        folder_path: record.folder_path.clone(),
        created_at: record.created_at,
        updated_at: record.updated_at,
        is_valid,
    }
}

fn workspace_root_dir(app: &AppHandle, workspace_id: &str) -> Result<PathBuf, String> {
    workspace_root_from_id(app, workspace_id)
}

fn workspace_json_path(workspace_root: &Path) -> PathBuf {
    workspace_root.join(".note-agent").join("workspace.json")
}

fn load_workspace_json(workspace_root: &Path) -> Result<WorkspaceJson, String> {
    let json_path = workspace_json_path(workspace_root);

    if !json_path.exists() {
        return Err("Workspace metadata not found.".to_string());
    }

    let content = fs::read_to_string(&json_path)
        .map_err(|err| format!("Failed to read workspace metadata file: {err}"))?;

    let workspace: WorkspaceJson = serde_json::from_str(&content)
        .map_err(|err| format!("Failed to parse workspace metadata file: {err}"))?;

    Ok(workspace)
}

fn save_workspace_json(workspace_root: &Path, workspace: &WorkspaceJson) -> Result<(), String> {
    let json_path = workspace_json_path(workspace_root);

    if let Some(parent) = json_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Failed to create workspace metadata directory: {err}"))?;
    }

    let content = serde_json::to_string_pretty(workspace)
        .map_err(|err| format!("Failed to serialize workspace metadata: {err}"))?;

    fs::write(&json_path, content)
        .map_err(|err| format!("Failed to write workspace metadata file: {err}"))?;

    Ok(())
}

fn touch_workspace_updated(
    app: &AppHandle,
    workspace_id: &str,
    updated_at: u64,
) -> Result<(), String> {
    let mut registry = load_registry(app)?;

    if let Some(record) = registry.workspaces.iter_mut().find(|ws| ws.id == workspace_id) {
        record.updated_at = updated_at;
        save_registry(app, &registry)?;
    }

    Ok(())
}

fn system_time_to_millis(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn now_millis() -> u64 {
    system_time_to_millis(SystemTime::now())
}

fn relative_path_string(workspace_root: &Path, path: &Path) -> Result<String, String> {
    let relative = path
        .strip_prefix(workspace_root)
        .map_err(|err| format!("Failed to build relative path: {err}"))?;

    Ok(relative.to_string_lossy().replace('\\', "/"))
}

fn collect_markdown_files(
    workspace_root: &Path,
    directory: &Path,
    out: &mut Vec<WorkspaceDocumentSummary>,
) -> Result<(), String> {
    let entries = fs::read_dir(directory)
        .map_err(|err| format!("Failed to read workspace directory: {err}"))?;

    for entry in entries {
        let entry = entry.map_err(|err| format!("Failed to read directory entry: {err}"))?;
        let path = entry.path();

        if path.is_dir() {
            if path
                .file_name()
                .and_then(|name| name.to_str())
                .map(|name| name == ".note-agent")
                .unwrap_or(false)
            {
                continue;
            }

            collect_markdown_files(workspace_root, &path, out)?;
            continue;
        }

        if !is_markdown_file(&path) {
            continue;
        }

        let metadata = fs::metadata(&path)
            .map_err(|err| format!("Failed to read document metadata: {err}"))?;

        let updated_at = metadata
            .modified()
            .map(system_time_to_millis)
            .unwrap_or_else(|_| now_millis());

        let relative_path = relative_path_string(workspace_root, &path)?;
        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .map(std::borrow::ToOwned::to_owned)
            .unwrap_or_else(|| "Untitled.md".to_string());

        out.push(WorkspaceDocumentSummary {
            name,
            relative_path,
            updated_at,
            size_bytes: metadata.len(),
        });
    }

    Ok(())
}

fn is_markdown_file(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext == "md" || ext == "markdown")
        .unwrap_or(false)
}

fn resolve_workspace_file_path(workspace_root: &Path, relative_path: &str) -> Result<PathBuf, String> {
    let relative = Path::new(relative_path);

    if relative.is_absolute() {
        return Err("Invalid document path. Absolute paths are not allowed.".to_string());
    }

    for component in relative.components() {
        match component {
            Component::Normal(_) | Component::CurDir => {}
            _ => return Err("Invalid document path.".to_string()),
        }
    }

    let full_path = workspace_root.join(relative);

    if !full_path.starts_with(workspace_root) {
        return Err("Invalid document path.".to_string());
    }

    Ok(full_path)
}

#[tauri::command]
fn list_workspaces(app: AppHandle) -> Result<Vec<WorkspaceSummary>, String> {
    let mut workspaces = load_registry(&app)?
        .workspaces
        .iter()
        .map(to_summary)
        .collect::<Vec<_>>();

    workspaces.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(workspaces)
}

#[tauri::command]
fn create_workspace(app: AppHandle, folder_path: String) -> Result<CreateWorkspaceResult, String> {
    let folder_path_buf = PathBuf::from(&folder_path);

    if !folder_path_buf.exists() || !folder_path_buf.is_dir() {
        return Err("Selected folder does not exist or is not a directory.".to_string());
    }

    let mut registry = load_registry(&app)?;

    if let Some(existing) = registry
        .workspaces
        .iter()
        .find(|ws| PathBuf::from(&ws.folder_path) == folder_path_buf)
    {
        let summary = to_summary(existing);
        return Ok(CreateWorkspaceResult {
            workspace: summary,
            created: false,
        });
    }

    let now = now_millis();
    let workspace_id = format!("ws_{}", now);
    let workspace_name = folder_path_buf
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("Untitled Workspace")
        .to_string();

    let record = WorkspaceRecord {
        id: workspace_id.clone(),
        name: workspace_name.clone(),
        folder_path: folder_path.clone(),
        created_at: now,
        updated_at: now,
    };

    let summary = to_summary(&record);

    let workspace_json = WorkspaceJson {
        id: workspace_id.clone(),
        name: workspace_name.clone(),
        root_path: folder_path.clone(),
        created_at: now,
        updated_at: now,
        editor: EditorState {
            current_file: None,
            open_files: vec![],
            recent_files: vec![],
        },
        session: SessionState {
            current_session_id: None,
        },
        current_agent: None,
    };

    let workspace_root = workspace_folder(&record);
    save_workspace_json(&workspace_root, &workspace_json)?;

    registry.workspaces.push(record);
    save_registry(&app, &registry)?;

    Ok(CreateWorkspaceResult {
        workspace: summary,
        created: true,
    })
}

#[tauri::command]
fn delete_workspace(app: AppHandle, workspace_id: String) -> Result<DeleteWorkspaceResult, String> {
    let mut registry = load_registry(&app)?;

    let workspace_index = registry
        .workspaces
        .iter()
        .position(|ws| ws.id == workspace_id)
        .ok_or_else(|| "Workspace not found.".to_string())?;

    let workspace = registry.workspaces.remove(workspace_index);
    save_registry(&app, &registry)?;

    let workspace_root = workspace_folder(&workspace);
    let json_path = workspace_json_path(&workspace_root);

    let removed_metadata = if json_path.exists() {
        fs::remove_file(&json_path).is_ok()
    } else {
        false
    };

    Ok(DeleteWorkspaceResult {
        workspace_id,
        removed_metadata,
    })
}

#[tauri::command]
fn list_workspace_documents(
    app: AppHandle,
    workspace_id: String,
) -> Result<Vec<WorkspaceDocumentSummary>, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let mut documents = vec![];
    collect_markdown_files(&workspace_root, &workspace_root, &mut documents)?;
    documents.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(documents)
}

#[tauri::command]
fn read_workspace_document(
    app: AppHandle,
    workspace_id: String,
    relative_path: String,
) -> Result<WorkspaceDocumentData, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let file_path = resolve_workspace_file_path(&workspace_root, &relative_path)?;

    if !file_path.exists() || !file_path.is_file() {
        return Err("Document not found.".to_string());
    }

    let content = fs::read_to_string(&file_path)
        .or_else(|_| {
            // If UTF-8 fails, try reading as bytes and convert from common encodings
            let bytes = fs::read(&file_path)
                .map_err(|err| format!("Failed to read document: {err}"))?;
            
            // Try to detect if it's UTF-16 LE (common on Windows with BOM)
            if bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] == 0xFE {
                let (cow, _, had_errors) = encoding_rs::UTF_16LE.decode(&bytes[2..]);
                if had_errors {
                    Err("Failed to read document: invalid UTF-16 LE encoding".to_string())
                } else {
                    Ok(cow.into_owned())
                }
            }
            // Try to detect if it's UTF-16 BE (with BOM)
            else if bytes.len() >= 2 && bytes[0] == 0xFE && bytes[1] == 0xFF {
                let (cow, _, had_errors) = encoding_rs::UTF_16BE.decode(&bytes[2..]);
                if had_errors {
                    Err("Failed to read document: invalid UTF-16 BE encoding".to_string())
                } else {
                    Ok(cow.into_owned())
                }
            }
            // Try UTF-8 with BOM
            else if bytes.len() >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF {
                String::from_utf8(bytes[3..].to_vec())
                    .map_err(|_| "Failed to read document: invalid UTF-8 with BOM".to_string())
            }
            // Try Windows-1252 (common Western European encoding)
            else {
                let (cow, _, _) = encoding_rs::WINDOWS_1252.decode(&bytes);
                Ok(cow.into_owned())
            }
        })
        .map_err(|err| format!("Failed to read document: {err}"))?;

    let metadata = fs::metadata(&file_path)
        .map_err(|err| format!("Failed to read document metadata: {err}"))?;

    let updated_at = metadata
        .modified()
        .map(system_time_to_millis)
        .unwrap_or_else(|_| now_millis());

    Ok(WorkspaceDocumentData {
        relative_path,
        content,
        updated_at,
    })
}

#[tauri::command]
fn save_workspace_document(
    app: AppHandle,
    workspace_id: String,
    relative_path: String,
    content: String,
) -> Result<SaveWorkspaceDocumentResult, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let file_path = resolve_workspace_file_path(&workspace_root, &relative_path)?;

    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Failed to create parent directory: {err}"))?;
    }

    fs::write(&file_path, content)
        .map_err(|err| format!("Failed to write document: {err}"))?;

    let updated_at = now_millis();

    touch_workspace_updated(&app, &workspace_id, updated_at)?;

    let mut workspace_json = load_workspace_json(&workspace_root)?;
    workspace_json.updated_at = updated_at;
    save_workspace_json(&workspace_root, &workspace_json)?;

    Ok(SaveWorkspaceDocumentResult { updated_at })
}

#[tauri::command]
fn create_workspace_document(
    app: AppHandle,
    workspace_id: String,
    file_name: String,
) -> Result<WorkspaceDocumentSummary, String> {
    let trimmed = file_name.trim();
    if trimmed.is_empty() {
        return Err("Document name is required.".to_string());
    }

    if trimmed.contains('/') || trimmed.contains('\\') {
        return Err("Document name cannot include path separators.".to_string());
    }

    let base = if trimmed.ends_with(".md") || trimmed.ends_with(".markdown") {
        trimmed.to_string()
    } else {
        format!("{trimmed}.md")
    };

    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;

    let mut candidate = base.clone();
    let mut attempt = 1;

    loop {
        let candidate_path = resolve_workspace_file_path(&workspace_root, &candidate)?;
        if !candidate_path.exists() {
            fs::write(&candidate_path, "")
                .map_err(|err| format!("Failed to create document: {err}"))?;

            let metadata = fs::metadata(&candidate_path)
                .map_err(|err| format!("Failed to read document metadata: {err}"))?;
            let updated_at = metadata
                .modified()
                .map(system_time_to_millis)
                .unwrap_or_else(|_| now_millis());

            touch_workspace_updated(&app, &workspace_id, updated_at)?;

            let mut workspace_json = load_workspace_json(&workspace_root)?;
            workspace_json.updated_at = updated_at;
            workspace_json.editor.current_file = Some(candidate.clone());
            if !workspace_json.editor.open_files.contains(&candidate) {
                workspace_json.editor.open_files.push(candidate.clone());
            }
            workspace_json
                .editor
                .recent_files
                .retain(|item| item != &candidate);
            workspace_json.editor.recent_files.insert(0, candidate.clone());
            workspace_json.editor.recent_files.truncate(20);
            save_workspace_json(&workspace_root, &workspace_json)?;

            return Ok(WorkspaceDocumentSummary {
                name: candidate.clone(),
                relative_path: candidate,
                updated_at,
                size_bytes: metadata.len(),
            });
        }

        let stem = Path::new(&base)
            .file_stem()
            .and_then(|value| value.to_str())
            .unwrap_or("Untitled");
        let extension = Path::new(&base)
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("md");

        candidate = format!("{stem}-{attempt}.{extension}");
        attempt += 1;
    }
}

#[tauri::command]
fn create_workspace_folder(
    app: AppHandle,
    workspace_id: String,
    folder_path: String,
) -> Result<CreateWorkspaceFolderResult, String> {
    let trimmed = folder_path.trim();
    if trimmed.is_empty() {
        return Err("Folder name is required.".to_string());
    }

    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let full_path = resolve_workspace_file_path(&workspace_root, trimmed)?;

    if full_path.exists() {
        return Err("Folder already exists.".to_string());
    }

    fs::create_dir_all(&full_path)
        .map_err(|err| format!("Failed to create folder: {err}"))?;

    let updated_at = now_millis();
    touch_workspace_updated(&app, &workspace_id, updated_at)?;

    let mut workspace_json = load_workspace_json(&workspace_root)?;
    workspace_json.updated_at = updated_at;
    save_workspace_json(&workspace_root, &workspace_json)?;

    Ok(CreateWorkspaceFolderResult {
        relative_path: trimmed.to_string(),
        updated_at,
    })
}

#[tauri::command]
fn rename_workspace_item(
    app: AppHandle,
    workspace_id: String,
    old_path: String,
    new_name: String,
) -> Result<RenameWorkspaceItemResult, String> {
    let trimmed = new_name.trim();
    if trimmed.is_empty() {
        return Err("New name is required.".to_string());
    }

    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let old_full_path = resolve_workspace_file_path(&workspace_root, &old_path)?;

    if !old_full_path.exists() {
        return Err("Item not found.".to_string());
    }

    let parent = old_full_path.parent().ok_or("Invalid path.")?;
    let new_relative_path = if parent == workspace_root {
        trimmed.to_string()
    } else {
        let parent_rel = parent
            .strip_prefix(&workspace_root)
            .map_err(|_| "Failed to get parent path.")?;
        format!(
            "{}/{}",
            parent_rel.to_string_lossy().replace('\\', "/"),
            trimmed
        )
    };

    let new_full_path = resolve_workspace_file_path(&workspace_root, &new_relative_path)?;

    if new_full_path.exists() {
        return Err("An item with the new name already exists.".to_string());
    }

    fs::rename(&old_full_path, &new_full_path)
        .map_err(|err| format!("Failed to rename: {err}"))?;

    let updated_at = now_millis();
    touch_workspace_updated(&app, &workspace_id, updated_at)?;

    let mut workspace_json = load_workspace_json(&workspace_root)?;
    workspace_json.updated_at = updated_at;

    if let Some(ref mut current_file) = workspace_json.editor.current_file {
        if *current_file == old_path {
            *current_file = new_relative_path.clone();
        }
    }

    workspace_json.editor.open_files = workspace_json
        .editor
        .open_files
        .iter()
        .map(|p: &String| {
            if p == &old_path {
                new_relative_path.clone()
            } else {
                p.clone()
            }
        })
        .collect();

    workspace_json.editor.recent_files = workspace_json
        .editor
        .recent_files
        .iter()
        .map(|p: &String| {
            if p == &old_path {
                new_relative_path.clone()
            } else {
                p.clone()
            }
        })
        .collect();

    save_workspace_json(&workspace_root, &workspace_json)?;

    Ok(RenameWorkspaceItemResult {
        old_path,
        new_path: new_relative_path,
        updated_at,
    })
}

#[tauri::command]
fn delete_workspace_item(
    app: AppHandle,
    workspace_id: String,
    relative_path: String,
) -> Result<DeleteWorkspaceItemResult, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let full_path = resolve_workspace_file_path(&workspace_root, &relative_path)?;

    if !full_path.exists() {
        return Err("Item not found.".to_string());
    }

    if full_path.is_dir() {
        fs::remove_dir_all(&full_path)
            .map_err(|err| format!("Failed to delete folder: {err}"))?;
    } else {
        fs::remove_file(&full_path)
            .map_err(|err| format!("Failed to delete file: {err}"))?;
    }

    let updated_at = now_millis();
    touch_workspace_updated(&app, &workspace_id, updated_at)?;

    let mut workspace_json = load_workspace_json(&workspace_root)?;
    workspace_json.updated_at = updated_at;

    if let Some(ref current_file) = workspace_json.editor.current_file {
        if current_file == &relative_path {
            workspace_json.editor.current_file = None;
        }
    }

    workspace_json.editor.open_files.retain(|p| p != &relative_path);
    workspace_json.editor.recent_files.retain(|p| p != &relative_path);

    save_workspace_json(&workspace_root, &workspace_json)?;

    Ok(DeleteWorkspaceItemResult {
        relative_path,
        updated_at,
    })
}

#[tauri::command]
fn copy_workspace_item(
    app: AppHandle,
    workspace_id: String,
    source_path: String,
    dest_path: String,
) -> Result<CopyWorkspaceItemResult, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let source_full_path = resolve_workspace_file_path(&workspace_root, &source_path)?;
    let dest_full_path = resolve_workspace_file_path(&workspace_root, &dest_path)?;

    if !source_full_path.exists() {
        return Err("Source item not found.".to_string());
    }

    if dest_full_path.exists() {
        return Err("Destination already exists.".to_string());
    }

    if source_full_path.is_dir() {
        fs::create_dir_all(&dest_full_path)
            .map_err(|err| format!("Failed to create destination folder: {err}"))?;

        let entries = fs::read_dir(&source_full_path)
            .map_err(|err| format!("Failed to read source directory: {err}"))?;

        for entry in entries {
            let entry = entry.map_err(|err| format!("Failed to read directory entry: {err}"))?;
            let entry_path = entry.path();
            let file_name = entry_path
                .file_name()
                .and_then(|n| n.to_str())
                .ok_or("Invalid file name.")?;
            let dest_entry_path = dest_full_path.join(file_name);

            if entry_path.is_dir() {
                fs::create_dir_all(&dest_entry_path)
                    .map_err(|err| format!("Failed to create subdirectory: {err}"))?;
            } else {
                fs::copy(&entry_path, &dest_entry_path)
                    .map_err(|err| format!("Failed to copy file: {err}"))?;
            }
        }
    } else {
        if let Some(parent) = dest_full_path.parent() {
            if !parent.exists() {
                fs::create_dir_all(parent)
                    .map_err(|err| format!("Failed to create parent directory: {err}"))?;
            }
        }
        fs::copy(&source_full_path, &dest_full_path)
            .map_err(|err| format!("Failed to copy file: {err}"))?;
    }

    let updated_at = now_millis();
    touch_workspace_updated(&app, &workspace_id, updated_at)?;

    let mut workspace_json = load_workspace_json(&workspace_root)?;
    workspace_json.updated_at = updated_at;
    save_workspace_json(&workspace_root, &workspace_json)?;

    Ok(CopyWorkspaceItemResult {
        source_path,
        dest_path,
        updated_at,
    })
}

#[tauri::command]
fn reveal_in_explorer(
    app: AppHandle,
    workspace_id: String,
    relative_path: String,
) -> Result<(), String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let full_path = resolve_workspace_file_path(&workspace_root, &relative_path)?;

    if !full_path.exists() {
        return Err("Item not found.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg("/select,")
            .arg(full_path)
            .spawn()
            .map_err(|err| format!("Failed to open in explorer: {err}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(full_path)
            .spawn()
            .map_err(|err| format!("Failed to open in finder: {err}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(full_path.parent().unwrap_or(&full_path))
            .spawn()
            .map_err(|err| format!("Failed to open in file manager: {err}"))?;
    }

    Ok(())
}

#[tauri::command]
fn update_workspace_editor_state(
    app: AppHandle,
    workspace_id: String,
    current_file: Option<String>,
    open_files: Vec<String>,
    recent_files: Vec<String>,
) -> Result<UpdateEditorStateResult, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;

    let mut workspace_json = load_workspace_json(&workspace_root)?;
    let updated_at = now_millis();

    workspace_json.updated_at = updated_at;
    workspace_json.editor.current_file = current_file;
    workspace_json.editor.open_files = open_files;
    workspace_json.editor.recent_files = recent_files;

    save_workspace_json(&workspace_root, &workspace_json)?;
    touch_workspace_updated(&app, &workspace_id, updated_at)?;

    Ok(UpdateEditorStateResult { updated_at })
}

#[tauri::command]
fn update_workspace_session_state(
    app: AppHandle,
    workspace_id: String,
    current_agent: Option<String>,
    current_session_id: Option<String>,
) -> Result<UpdateSessionStateResult, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;

    let mut workspace_json = load_workspace_json(&workspace_root)?;
    let updated_at = now_millis();

    workspace_json.updated_at = updated_at;
    workspace_json.current_agent = current_agent;
    workspace_json.session.current_session_id = current_session_id;

    save_workspace_json(&workspace_root, &workspace_json)?;
    touch_workspace_updated(&app, &workspace_id, updated_at)?;

    Ok(UpdateSessionStateResult { updated_at })
}

#[tauri::command]
fn get_workspace_session_state(
    app: AppHandle,
    workspace_id: String,
) -> Result<WorkspaceSessionState, String> {
    let workspace_root = workspace_root_from_id(&app, &workspace_id)?;
    let workspace_json = load_workspace_json(&workspace_root)?;

    Ok(WorkspaceSessionState {
        current_agent: workspace_json.current_agent,
        current_session_id: workspace_json.session.current_session_id,
    })
}

#[tauri::command]
fn load_settings(app: AppHandle) -> Result<Settings, String> {
    load_settings_from_file(&app)
}

#[tauri::command]
fn save_settings(app: AppHandle, settings: Settings) -> Result<(), String> {
    save_settings_to_file(&app, &settings)
}

#[derive(Debug, Default)]
struct BackendState {
    process: Option<Child>,
    host: Option<String>,
    port: Option<u16>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct BackendStatus {
    running: bool,
    host: Option<String>,
    port: Option<u16>,
}

fn backend_config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data directory: {err}"))?;

    fs::create_dir_all(&app_data_dir)
        .map_err(|err| format!("Failed to create app data directory: {err}"))?;

    Ok(app_data_dir.join("backend-config.json"))
}

fn ensure_backend_config(app: &AppHandle, settings: &Settings) -> Result<PathBuf, String> {
    let config_path = backend_config_path(app)?;

    let config = serde_json::json!({
        "openrouter_api_key": settings.openrouter_api_key,
        "openrouter_model": settings.openrouter_model,
        "agent_prompt": settings.agent_prompt,
    });

    let content = serde_json::to_string_pretty(&config)
        .map_err(|err| format!("Failed to serialize backend config: {err}"))?;

    fs::write(&config_path, content)
        .map_err(|err| format!("Failed to write backend config file: {err}"))?;

    Ok(config_path)
}

fn backend_exe_path(app: &AppHandle) -> Result<PathBuf, String> {
    let app_dir = app
        .path()
        .app_local_data_dir()
        .map_err(|err| format!("Failed to resolve app local data directory: {err}"))?;

    fs::create_dir_all(&app_dir)
        .map_err(|err| format!("Failed to create app local data directory: {err}"))?;

    let exe_path = app_dir.join("note-assistant-backend.exe");
    let resource_exe = app
        .path()
        .resource_dir()
        .map_err(|err| format!("Failed to resolve resource directory: {err}"))?
        .join("note-assistant-backend.exe");

    let resource_internal = app
        .path()
        .resource_dir()
        .map_err(|err| format!("Failed to resolve resource directory: {err}"))?
        .join("_internal");

    let target_internal = app_dir.join("_internal");

    if !exe_path.exists() && resource_exe.exists() {
        fs::copy(&resource_exe, &exe_path)
            .map_err(|err| format!("Failed to copy backend executable: {err}"))?;
    }

    if !target_internal.exists() && resource_internal.exists() {
        copy_dir_all(&resource_internal, &target_internal)
            .map_err(|err| format!("Failed to copy backend dependencies: {err}"))?;
    }

    Ok(exe_path)
}

fn copy_dir_all(src: &Path, dst: &Path) -> std::io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        let dest_path = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_all(&entry.path(), &dest_path)?;
        } else {
            fs::copy(entry.path(), &dest_path)?;
        }
    }
    Ok(())
}

#[tauri::command]
async fn start_backend(
    app: AppHandle,
    backend_state: State<'_, Mutex<BackendState>>,
    settings: Settings,
    host: String,
    port: u16,
    workspace: String,
) -> Result<BackendStatus, String> {
    {
        let state = backend_state
            .lock()
            .map_err(|err| format!("Lock error: {err}"))?;
        if state.process.is_some() {
            return Ok(BackendStatus {
                running: true,
                host: state.host.clone(),
                port: state.port,
            });
        }
    }

    let config_path = ensure_backend_config(&app, &settings)?;
    let exe_path = backend_exe_path(&app)?;

    let mut cmd = std::process::Command::new(&exe_path);
    cmd.arg("--config")
        .arg(&config_path)
        .arg("--host")
        .arg(&host)
        .arg("--port")
        .arg(port.to_string())
        .arg("--workspace")
        .arg(&workspace);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let child = cmd
        .spawn()
        .map_err(|err| format!("Failed to start backend: {err}"))?;

    {
        let mut state = backend_state
            .lock()
            .map_err(|err| format!("Lock error: {err}"))?;
        state.process = Some(child);
        state.host = Some(host.clone());
        state.port = Some(port);
    }

    Ok(BackendStatus {
        running: true,
        host: Some(host),
        port: Some(port),
    })
}

#[tauri::command]
async fn stop_backend(
    backend_state: State<'_, Mutex<BackendState>>,
) -> Result<BackendStatus, String> {
    let mut state = backend_state.lock().map_err(|err| format!("Lock error: {err}"))?;

    if let Some(mut child) = state.process.take() {
        let _ = child.kill();
        let _ = child.wait();
    }

    state.host = None;
    state.port = None;

    Ok(BackendStatus {
        running: false,
        host: None,
        port: None,
    })
}

#[tauri::command]
async fn get_backend_status(
    backend_state: State<'_, Mutex<BackendState>>,
) -> Result<BackendStatus, String> {
    let (host, port) = {
        let state = backend_state
            .lock()
            .map_err(|err| format!("Lock error: {err}"))?;
        (state.host.clone(), state.port)
    };

    let running = match (&host, port) {
        (Some(host), Some(port)) => {
            let url = format!("http://{}:{}/health", host, port);
            let client = reqwest::Client::new();
            match client.get(&url).send().await {
                Ok(resp) => resp.status().is_success(),
                Err(_) => false,
            }
        }
        _ => false,
    };

    if running {
        Ok(BackendStatus {
            running: true,
            host,
            port,
        })
    } else {
        Ok(BackendStatus {
            running: false,
            host: None,
            port: None,
        })
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Mutex::new(BackendState::default()))
        .invoke_handler(tauri::generate_handler![
            list_workspaces,
            create_workspace,
            delete_workspace,
            list_workspace_documents,
            read_workspace_document,
            save_workspace_document,
            create_workspace_document,
            create_workspace_folder,
            rename_workspace_item,
            delete_workspace_item,
            copy_workspace_item,
            reveal_in_explorer,
            update_workspace_editor_state,
            update_workspace_session_state,
            get_workspace_session_state,
            load_settings,
            save_settings,
            start_backend,
            stop_backend,
            get_backend_status
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                let backend_state = window.state::<Mutex<BackendState>>();
                if let Ok(mut state) = backend_state.lock() {
                    if let Some(mut child) = state.process.take() {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                    state.host = None;
                    state.port = None;
                };
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
