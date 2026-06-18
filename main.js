const { app, BrowserWindow, ipcMain, dialog, Menu, Tray } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const PDFDocument = require("pdfkit");

const notesFilePath = path.join(app.getPath("userData"), "notes.json");
const settingsFilePath = path.join(app.getPath("userData"), "settings.json");

// ─── RECENT FILES ────────────────────────────────────────────────────────────
const recentFilesPath = path.join(app.getPath("userData"), "recentFiles.json");
const MAX_RECENT = 10;

function readRecentFiles() {
  if (!fs.existsSync(recentFilesPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(recentFilesPath, "utf-8"));
  } catch {
    return [];
  }
}

function writeRecentFiles(list) {
  fs.writeFileSync(recentFilesPath, JSON.stringify(list, null, 2), "utf-8");
}

function addRecentFile(filePath) {
  let list = readRecentFiles().filter((p) => p !== filePath); // remove duplicate
  list.unshift(filePath); // newest first
  if (list.length > MAX_RECENT) list = list.slice(0, MAX_RECENT);
  writeRecentFiles(list);
  rebuildMenu(); // update menu immediately
}
// ─────────────────────────────────────────────────────────────────────────────

// ─── MENU (function so it can be rebuilt dynamically) ────────────────────────
function buildMenu() {
  const recentFiles = readRecentFiles();

  let recentSubmenu;
  if (recentFiles.length === 0) {
    recentSubmenu = [{ label: "No Recent Files", enabled: false }];
  } else {
    recentSubmenu = recentFiles.map((filePath) => ({
      label: path.basename(filePath), // show filename only, e.g. "mynote.txt"
      click: () => {
        const win =
          BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
        if (!win) return;

        if (!fs.existsSync(filePath)) {
          dialog.showMessageBox(win, {
            type: "warning",
            title: "File Not Found",
            message: `The file no longer exists:\n${filePath}`,
          });
          writeRecentFiles(readRecentFiles().filter((p) => p !== filePath));
          rebuildMenu();
          return;
        }

        // Send path to renderer → renderer reads and loads it
        win.webContents.send("menu-open-recent-file", filePath);
      },
    }));

    recentSubmenu.push(
      { type: "separator" },
      {
        label: "Clear Recent Files",
        click: () => {
          writeRecentFiles([]);
          rebuildMenu();
        },
      },
    );
  }

  const template = [
    {
      label: "File",
      submenu: [
        {
          label: "New Note",
          accelerator: "CmdOrCtrl+N",
          click: () =>
            BrowserWindow.getFocusedWindow().webContents.send("menu-new-note"),
        },
        {
          label: "Open File",
          accelerator: "CmdOrCtrl+O",
          click: () =>
            BrowserWindow.getFocusedWindow().webContents.send("menu-open-file"),
        },
        // ── NEW: Open Recent submenu ──────────────────────────────
        {
          label: "Open Recent",
          submenu: recentSubmenu,
        },
        // ─────────────────────────────────────────────────────────
        {
          label: "Save",
          accelerator: "CmdOrCtrl+S",
          click: () =>
            BrowserWindow.getFocusedWindow().webContents.send("menu-save"),
        },
        {
          label: "Save As",
          accelerator: "CmdOrCtrl+Shift+S",
          click: () =>
            BrowserWindow.getFocusedWindow().webContents.send("menu-save-as"),
        },
        { type: "separator" },
        {
          label: "Quit",
          accelerator: "CmdOrCtrl+Q",
          click: () => app.quit(),
        },
      ],
    },
  ];

  return Menu.buildFromTemplate(template);
}

function rebuildMenu() {
  Menu.setApplicationMenu(buildMenu());
}
// ─────────────────────────────────────────────────────────────────────────────

app.disableHardwareAcceleration();

let tray = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile("index.html");
  win.on("close", (event) => {
    event.preventDefault();
    win.hide();
  });
}

app.whenReady().then(() => {
  createWindow();
  rebuildMenu(); // build initial menu (loads existing recent files from disk)

  tray = new Tray(path.join(__dirname, "icon.png"));
  const trayMenu = Menu.buildFromTemplate([
    { label: "Show App", click: () => BrowserWindow.getAllWindows()[0].show() },
    { label: "Quit", click: () => app.quit() },
  ]);
  tray.setToolTip("Quick Note Taker");
  tray.setContextMenu(trayMenu);
  tray.on("double-click", () => {
    const win = BrowserWindow.getAllWindows()[0];
    win.isVisible() ? win.hide() : win.show();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function readNotes() {
  if (!fs.existsSync(notesFilePath)) return [];
  return JSON.parse(fs.readFileSync(notesFilePath, "utf-8"));
}
function writeNotes(notes) {
  fs.writeFileSync(notesFilePath, JSON.stringify(notes, null, 2), "utf-8");
}
function readSettings() {
  if (!fs.existsSync(settingsFilePath)) return { fontSize: 16 };
  return JSON.parse(fs.readFileSync(settingsFilePath, "utf-8"));
}
function writeSettings(settings) {
  fs.writeFileSync(
    settingsFilePath,
    JSON.stringify(settings, null, 2),
    "utf-8",
  );
}

// ─── IPC HANDLERS ────────────────────────────────────────────────────────────
ipcMain.handle("get-notes", async () => readNotes());

ipcMain.handle("delete-note", async (event, id) => {
  const filtered = readNotes().filter((n) => n.id !== id);
  writeNotes(filtered);
  return { success: true };
});
// ── TRASH BIN IPC handlers ────────────────────────────────────────────────

ipcMain.handle("move-to-trash", async (event, id) => {
  // Remove from notes.json and add to trash.json
  const notes = readNotes();
  const note = notes.find((n) => n.id === id);
  if (!note) return { success: false };

  // Save to trash
  const trashPath = path.join(app.getPath("userData"), "trash.json");
  let trash = [];
  if (fs.existsSync(trashPath)) {
    try {
      trash = JSON.parse(fs.readFileSync(trashPath, "utf-8"));
    } catch {
      trash = [];
    }
  }
  note.deletedAt = new Date().toISOString();
  trash.push(note);
  fs.writeFileSync(trashPath, JSON.stringify(trash, null, 2), "utf-8");

  // Remove from notes
  writeNotes(notes.filter((n) => n.id !== id));
  return { success: true };
});

ipcMain.handle("get-trash", async () => {
  const trashPath = path.join(app.getPath("userData"), "trash.json");
  if (!fs.existsSync(trashPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(trashPath, "utf-8"));
  } catch {
    return [];
  }
});

ipcMain.handle("restore-from-trash", async (event, id) => {
  const trashPath = path.join(app.getPath("userData"), "trash.json");
  let trash = [];
  if (fs.existsSync(trashPath)) {
    try {
      trash = JSON.parse(fs.readFileSync(trashPath, "utf-8"));
    } catch {
      trash = [];
    }
  }
  const note = trash.find((n) => n.id === id);
  if (!note) return { success: false };

  // Remove deletedAt field and restore to notes
  delete note.deletedAt;
  const notes = readNotes();
  notes.push(note);
  writeNotes(notes);

  // Remove from trash
  fs.writeFileSync(
    trashPath,
    JSON.stringify(
      trash.filter((n) => n.id !== id),
      null,
      2,
    ),
    "utf-8",
  );
  return { success: true };
});

ipcMain.handle("empty-trash", async () => {
  const trashPath = path.join(app.getPath("userData"), "trash.json");
  fs.writeFileSync(trashPath, "[]", "utf-8");
  return { success: true };
});
// UPDATED: now calls addRecentFile after saving
ipcMain.handle("smart-save", async (event, text, filePath) => {
  const targetPath =
    filePath || path.join(app.getPath("documents"), "quicknote.txt");
  fs.writeFileSync(targetPath, text, "utf-8");
  addRecentFile(targetPath); // ← track in recent files
  return { success: true, filePath: targetPath };
});

ipcMain.handle("load-note", async () => {
  const filePath = path.join(app.getPath("documents"), "quicknote.txt");
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : "";
});

// UPDATED: now calls addRecentFile after Save As
ipcMain.handle("save-as", async (event, noteData) => {
  const result = await dialog.showSaveDialog({
    defaultPath: (noteData.title || "mynote") + ".txt",
    filters: [{ name: "Text Files", extensions: ["txt"] }],
  });
  if (result.canceled) return { success: false };

  // Save as JSON so title + category + content are all preserved
  const payload = JSON.stringify(
    {
      title: noteData.title || "Untitled",
      category: noteData.category || "",
      content: noteData.content || "",
    },
    null,
    2,
  );

  fs.writeFileSync(result.filePath, payload, "utf-8");
  addRecentFile(result.filePath);
  return { success: true, filePath: result.filePath };
});

ipcMain.handle("new-note", async () => {
  const result = await dialog.showMessageBox({
    type: "warning",
    buttons: ["Discard Changes", "Cancel"],
    defaultId: 1,
    title: "Unsaved Changes",
    message: "You have unsaved changes. Start a new note anyway?",
  });
  return { confirmed: result.response === 0 };
});

// UPDATED: now calls addRecentFile after opening
ipcMain.handle("open-file", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    filters: [{ name: "Text Files", extensions: ["txt"] }],
  });
  if (result.canceled) return { success: false };
  const filePath = result.filePaths[0];
  const content = fs.readFileSync(filePath, "utf-8");
  addRecentFile(filePath); // ← track in recent files
  return { success: true, content, filePath };
});

// NEW: open a specific file by path (used by renderer when user clicks recent file)
ipcMain.handle("open-file-by-path", async (event, filePath) => {
  if (!fs.existsSync(filePath)) return { success: false };
  const raw = fs.readFileSync(filePath, "utf-8");

  // Try to parse as JSON (files saved by this app), fallback to plain text
  try {
    const parsed = JSON.parse(raw);
    return {
      success: true,
      title: parsed.title || "",
      category: parsed.category || "",
      content: parsed.content || "",
      filePath,
    };
  } catch {
    // Plain .txt file opened from outside the app — put it all in content
    return { success: true, title: "", category: "", content: raw, filePath };
  }
});

ipcMain.handle("save-note-json", async (event, note) => {
  const notes = readNotes();
  const index = notes.findIndex((n) => n.id === note.id);
  const now = new Date().toISOString();
  if (index === -1) {
    notes.push({ ...note, createdAt: now, updatedAt: now });
  } else {
    notes[index] = { ...notes[index], ...note, updatedAt: now };
  }
  writeNotes(notes);
  return { success: true };
});

ipcMain.handle("get-settings", async () => readSettings());

ipcMain.handle("save-settings", async (event, settings) => {
  writeSettings({ ...readSettings(), ...settings });
  return { success: true };
});

ipcMain.handle("toggle-pin", async (event, id) => {
  try {
    const notes = readNotes();
    const i = notes.findIndex((n) => n.id === id);
    if (i === -1) return { success: false, error: "Note not found" };
    notes[i].pinned = !notes[i].pinned;
    notes[i].updatedAt = new Date().toISOString();
    writeNotes(notes);
    return { success: true, pinned: notes[i].pinned };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
ipcMain.handle("get-recent-files", async () => {
  return readRecentFiles();
});
// Archive Note
ipcMain.handle("archive-note", async (event, id) => {
  const notes = readNotes();

  const note = notes.find((n) => n.id === id);

  if (note) {
    note.archived = true;
  }

  writeNotes(notes);

  return { success: true };
});

// Restore Archived Note
ipcMain.handle("restore-archive", async (event, id) => {
  const notes = readNotes();

  const note = notes.find((n) => n.id === id);

  if (note) {
    note.archived = false;
  }

  writeNotes(notes);

  return { success: true };
});
// NEW: Export as PDF handler
ipcMain.handle("export-pdf", async (event, title, content) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: "Export PDF",
    defaultPath: `${title || "note"}.pdf`,
    filters: [{ name: "PDF Files", extensions: ["pdf"] }],
  });

  if (canceled) return { success: false };

  const doc = new PDFDocument();
  const stream = fs.createWriteStream(filePath);

  doc.pipe(stream);

  doc.fontSize(20).text(title || "Untitled Note");
  doc.moveDown();
  doc.fontSize(12).text(content);

  doc.end();

  return { success: true, filePath };
});
