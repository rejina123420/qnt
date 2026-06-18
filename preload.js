const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  saveNote: (text) => ipcRenderer.invoke("save-note", text),
  loadNote: () => ipcRenderer.invoke("load-note"),
  saveAs: (text) => ipcRenderer.invoke("save-as", text),
  newNote: () => ipcRenderer.invoke("new-note"),
  openFile: () => ipcRenderer.invoke("open-file"),
  smartSave: (text, filePath) =>
    ipcRenderer.invoke("smart-save", text, filePath),
  onMenuAction: (channel, callback) => ipcRenderer.on(channel, callback),

  getNotes: () => ipcRenderer.invoke("get-notes"),
  saveNoteJson: (note) => ipcRenderer.invoke("save-note-json", note),
  deleteNote: (id) => ipcRenderer.invoke("delete-note", id),

  getSettings: () => ipcRenderer.invoke("get-settings"),
  saveSettings: (settings) => ipcRenderer.invoke("save-settings", settings),
  togglePin: (id) => ipcRenderer.invoke("toggle-pin", id),
  exportPdf: (title, content) =>
    ipcRenderer.invoke("export-pdf", title, content),

  openFileByPath: (filePath) =>
    ipcRenderer.invoke("open-file-by-path", filePath),

  // ── MISSING: This was never added — causes dropdown to crash ──
  getRecentFiles: () => ipcRenderer.invoke("get-recent-files"),

  // Listener — fires when user clicks a recent file from the File menu
  onOpenRecentFile: (callback) =>
    ipcRenderer.on("menu-open-recent-file", (_event, filePath) =>
      callback(filePath),
    ),
  archiveNote: (id) => ipcRenderer.invoke("archive-note", id),

  restoreArchive: (id) => ipcRenderer.invoke("restore-archive", id),

  moveToTrash: (id) => ipcRenderer.invoke("move-to-trash", id),
  getTrash: () => ipcRenderer.invoke("get-trash"),
  restoreFromTrash: (id) => ipcRenderer.invoke("restore-from-trash", id),
  emptyTrash: () => ipcRenderer.invoke("empty-trash"),
});
