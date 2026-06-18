window.addEventListener("DOMContentLoaded", async () => {
  const textarea = document.getElementById("note");
  const boldBtn = document.getElementById("bold-btn");
  const italicBtn = document.getElementById("italic-btn");
  const underlineBtn = document.getElementById("underline-btn");
  const titleInput = document.getElementById("note-title");
  const saveBtn = document.getElementById("save");
  const saveAsBtn = document.getElementById("save-as");
  const openFileBtn = document.getElementById("open-file");
  const newNoteBtn = document.getElementById("new-note");
  const noteList = document.getElementById("note-list");
  const statusEl = document.getElementById("save_status");
  const deleteAllBtn = document.getElementById("deleteBtn");

  textarea.contentEditable = "true";
  textarea.tabIndex = 0;
  textarea.style.cursor = "text";
  textarea.addEventListener("mousedown", () => textarea.focus());
  textarea.addEventListener("click", () => textarea.focus());
  textarea.addEventListener("focus", () => {
    statusEl.textContent = "Editing note...";
  });

  const categoryInput = document.getElementById("note-category");
  const categoryFilterEl = document.getElementById("category-filter");
  const recentToggleBtn = document.getElementById("recent-toggle");
  const recentDropdown = document.getElementById("recent-dropdown");
  const recentEmptyMsg = document.getElementById("recent-empty");
  const trashBtn = document.getElementById("trash-btn");
  const trashPanel = document.getElementById("trash-panel");
  const trashList = document.getElementById("trash-list");
  const trashEmptyMsg = document.getElementById("trash-empty-msg");
  const trashCountBadge = document.getElementById("trash-count");
  const emptyTrashBtn = document.getElementById("empty-trash-btn");
  const closeTrashBtn = document.getElementById("close-trash-btn");
  let notes = [];
  let currentNoteId = null;
  let lastSavedContent = "";
  let debounceTimer = null;

  function getCategoryColor(category) {
    if (!category) return "#888888";
    let hash = 0;
    for (let i = 0; i < category.length; i++) {
      hash = category.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 60%, 40%)`;
  }

  function updateWordCount() {
    const text = textarea.innerText;
    const characters = text.length;
    const words = text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
    const wordCountEl = document.getElementById("word-count");
    if (wordCountEl) {
      wordCountEl.textContent = `Words: ${words} | Characters: ${characters}`;
    }
  }

  // FONT SIZE LOGIC
  const fontIncreaseBtn = document.getElementById("font-increase");
  const fontDecreaseBtn = document.getElementById("font-decrease");
  let currentFontSize = 16;

  function applyFontSize(size) {
    currentFontSize = Math.min(32, Math.max(10, size));
    textarea.style.fontSize = `${currentFontSize}px`;
  }

  fontIncreaseBtn.addEventListener("click", async () => {
    applyFontSize(currentFontSize + 2);
    await window.electronAPI.saveSettings({ fontSize: currentFontSize });
  });

  fontDecreaseBtn.addEventListener("click", async () => {
    applyFontSize(currentFontSize - 2);
    await window.electronAPI.saveSettings({ fontSize: currentFontSize });
  });

  // Export note as PDF
  const exportPdfBtn = document.getElementById("export-pdf");

  exportPdfBtn.addEventListener("click", async () => {
    const result = await window.electronAPI.exportPdf(
      titleInput.value,
      textarea.innerHTML,
    );
    if (result.success) {
      statusEl.textContent = `PDF exported: ${result.filePath}`;
    } else {
      statusEl.textContent = "PDF export cancelled.";
    }
  });

  // DARK MODE LOGIC
  const darkModeBtn = document.getElementById("dark-note-toggle");
  let isDarkMode = false;

  function applyDarkMode(enabled) {
    isDarkMode = enabled;
    if (enabled) {
      document.body.classList.add("dark-mode");
      darkModeBtn.textContent = "☀️ Light Mode";
    } else {
      document.body.classList.remove("dark-mode");
      darkModeBtn.textContent = "🌙 Dark Mode";
    }
  }

  darkModeBtn.addEventListener("click", async () => {
    applyDarkMode(!isDarkMode);
    await window.electronAPI.saveSettings({ darkMode: isDarkMode });
  });

  // Helper functions to save/restore text selection
  let savedSelection;

  function saveSelection() {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      savedSelection = selection.getRangeAt(0);
      return true;
    }
    return false;
  }

  function restoreSelection() {
    if (savedSelection) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(savedSelection);
    }
  }

  // Format buttons with selection preservation
  boldBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    saveSelection();
  });
  boldBtn.addEventListener("click", () => {
    restoreSelection();
    document.execCommand("bold", false, null);
    textarea.focus();
  });

  italicBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    saveSelection();
  });
  italicBtn.addEventListener("click", () => {
    restoreSelection();
    document.execCommand("italic", false, null);
    textarea.focus();
  });

  underlineBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    saveSelection();
  });
  underlineBtn.addEventListener("click", () => {
    restoreSelection();
    document.execCommand("underline", false, null);
    textarea.focus();
  });

  const searchInput = document.getElementById("search");

  searchInput.addEventListener("input", () => {
    renderNoteList(searchInput.value);
  });

  // ARCHIVE TOGGLE
  const archiveBtn = document.getElementById("archive-view");
  let isArchiveView = false;

  archiveBtn.addEventListener("click", () => {
    isArchiveView = !isArchiveView;
    archiveBtn.textContent = isArchiveView ? "Back To Notes" : "Show Archived";
    renderNoteList(searchInput.value);
  });

  // APPLICATION MENU LISTENERS
  window.electronAPI.onMenuAction("menu-new-note", () => {
    newNoteBtn.click();
  });
  window.electronAPI.onMenuAction("menu-open-file", () => {
    openFileBtn.click();
  });
  window.electronAPI.onMenuAction("menu-save", () => {
    saveBtn.click();
  });
  window.electronAPI.onMenuAction("menu-save-as", () => {
    saveAsBtn.click();
  });

  // Handle "Open Recent" menu click
  window.electronAPI.onOpenRecentFile(async (filePath) => {
    if (textarea.innerHTML !== lastSavedContent) {
      const result = await window.electronAPI.newNote();
      if (!result.confirmed) return;
    }
    const result = await window.electronAPI.openFileByPath(filePath);
    if (result.success) {
      titleInput.value = result.title || "";
      categoryInput.value = result.category || "";
      textarea.innerHTML = result.content || "";
      lastSavedContent = result.content || "";
      statusEl.textContent = `Opened recent file: ${filePath}`;
      updateWordCount();
    } else {
      statusEl.textContent = `Could not open file: ${filePath}`;
    }
  });

  // Recent Files toolbar dropdown logic
  async function renderRecentDropdown() {
    const files = await window.electronAPI.getRecentFiles();
    recentDropdown
      .querySelectorAll(".recent-item")
      .forEach((el) => el.remove());

    if (files.length === 0) {
      recentEmptyMsg.style.display = "block";
      return;
    }
    recentEmptyMsg.style.display = "none";

    files.forEach((filePath) => {
      const fileName = filePath.split(/[\\/]/).pop();
      const item = document.createElement("button");
      item.className = "recent-item";
      item.textContent = fileName;
      item.title = filePath;
      item.style.cssText = `
        display: block;
        width: 100%;
        text-align: left;
        background: transparent;
        color: var(--text-sidebar);
        border: none;
        border-bottom: 1px solid var(--border-color);
        padding: 9px 14px;
        font-size: 12px;
        cursor: pointer;
        border-radius: 0;
        margin: 0;
      `;
      item.addEventListener("mouseenter", () => {
        item.style.background = "var(--bg-note-item-hover)";
      });
      item.addEventListener("mouseleave", () => {
        item.style.background = "transparent";
      });
      item.addEventListener("click", async () => {
        recentDropdown.style.display = "none";
        if (textarea.innerHTML !== lastSavedContent) {
          const result = await window.electronAPI.newNote();
          if (!result.confirmed) return;
        }
        const result = await window.electronAPI.openFileByPath(filePath);
        if (result.success) {
          titleInput.value = result.title || "";
          categoryInput.value = result.category || "";
          textarea.innerHTML = result.content || "";
          lastSavedContent = result.content || "";
          statusEl.textContent = `Opened: ${fileName}`;
          updateWordCount();
        } else {
          statusEl.textContent = `File not found: ${fileName}`;
        }
      });
      recentDropdown.appendChild(item);
    });
  }

  recentToggleBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const isVisible = recentDropdown.style.display === "block";
    if (!isVisible) {
      await renderRecentDropdown();
      recentDropdown.style.display = "block";
    } else {
      recentDropdown.style.display = "none";
    }
  });

  document.addEventListener("click", () => {
    recentDropdown.style.display = "none";
  });

  function renderNoteList(filter = "") {
    noteList.innerHTML = "";

    const categoryFilter = categoryFilterEl.value;

    let filtered = notes.filter((note) => {
      const matchesSearch =
        filter.trim() === "" ||
        (note.title || "").toLowerCase().includes(filter.toLowerCase()) ||
        (note.content || "").toLowerCase().includes(filter.toLowerCase());

      const matchesCategory =
        categoryFilter === "" || (note.category || "") === categoryFilter;

      const matchesArchive = isArchiveView ? note.archived : !note.archived;

      return matchesSearch && matchesCategory && matchesArchive;
    });

    filtered.sort((a, b) => {
      if (a.favorite && !b.favorite) return -1;
      if (!a.favorite && b.favorite) return 1;
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    filtered.forEach((note) => {
      const categoryColor = getCategoryColor(note.category);
      const badgeHtml = note.category
        ? `<span class="category-badge" style="background:${categoryColor}">${note.category}</span>`
        : "";

      const item = document.createElement("div");
      item.className =
        "note-item" + (note.id === currentNoteId ? " active" : "");

      //       item.innerHTML = `
      //     <button class="note-item-delete" data-id="${note.id}">🗑️</button>
      //     <button class="note-item-favorite" data-id="${note.id}">
      //         ${note.favorite ? "⭐" : "☆"}
      //     </button>
      //     <button class="note-item-pin" data-id="${note.id}">
      //         ${note.pinned ? "📌" : "📍"}
      //     </button>
      //     <div class="note-item-title">
      //         ${note.favorite ? "⭐ " : ""}
      //         ${note.pinned ? "📌 " : ""}
      //         ${note.title || "Untitled"}
      //     </div>
      //     ${badgeHtml}
      //     <div class="note-item-date">
      //         ${new Date(note.updatedAt).toLocaleDateString()}
      //     </div>
      // `;
      item.innerHTML = `
    <div class="note-item-actions">
      <button class="note-item-delete" data-id="${note.id}" title="Move to trash">🗑️</button>
      <button class="note-item-favorite" data-id="${note.id}" title="Favourite">${note.favorite ? "⭐" : "☆"}</button>
      <button class="note-item-pin" data-id="${note.id}" title="Pin">${note.pinned ? "📌" : "📍"}</button>
    </div>
    <div class="note-item-title">${note.title || "Untitled"}</div>
    ${badgeHtml}
    <div class="note-item-date">${new Date(note.updatedAt).toLocaleDateString()}</div>
`;

      item.addEventListener("click", async (e) => {
        if (
          e.target.classList.contains("note-item-delete") ||
          e.target.classList.contains("note-item-pin") ||
          e.target.classList.contains("note-item-favorite")
        )
          return;
        await switchNote(note.id);
      });

      // Move to trash on delete button click
      item
        .querySelector(".note-item-delete")
        .addEventListener("click", async (e) => {
          e.stopPropagation();
          if (isArchiveView) {
            await restoreArchivedNote(note.id);
          } else {
            await window.electronAPI.moveToTrash(note.id);
            notes = notes.filter((n) => n.id !== note.id);
            if (currentNoteId === note.id) {
              currentNoteId = null;
              titleInput.value = "";
              textarea.innerHTML = "";
              categoryInput.value = "";
              lastSavedContent = "";
            }
            await updateTrashCount();
          }
          renderNoteList(searchInput.value);
        });

      item
        .querySelector(".note-item-pin")
        .addEventListener("click", async (e) => {
          e.stopPropagation();
          const result = await window.electronAPI.togglePin(note.id);
          if (result.success) {
            const index = notes.findIndex((n) => n.id === note.id);
            if (index !== -1) {
              notes[index].pinned = result.pinned;
              renderNoteList(searchInput.value);
            }
          }
        });

      item
        .querySelector(".note-item-favorite")
        .addEventListener("click", async (e) => {
          e.stopPropagation();
          const index = notes.findIndex((n) => n.id === note.id);
          if (index !== -1) {
            notes[index].favorite = !notes[index].favorite;
            await window.electronAPI.saveNoteJson(notes[index]);
            renderNoteList(searchInput.value);
          }
        });
      if (isArchiveView) {
        const restoreBtn = document.createElement("button");
        restoreBtn.className = "note-item-restore";
        restoreBtn.textContent = "↩️";
        restoreBtn.title = "Restore from archive";
        restoreBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await restoreArchivedNote(note.id);
          renderNoteList(searchInput.value);
        });
        item.querySelector(".note-item-actions").appendChild(restoreBtn);
      }
      noteList.appendChild(item);
    });

    updateCategoryFilter();
  }

  // SWITCH NOTE FUNCTION
  async function switchNote(id) {
    if (textarea.innerHTML !== lastSavedContent) {
      const result = await window.electronAPI.newNote();
      if (!result.confirmed) return;
    }
    const note = notes.find((n) => n.id === id);
    if (!note) return;

    currentNoteId = note.id;
    titleInput.value = note.title || "";
    textarea.innerHTML = note.content || "";
    categoryInput.value = note.category || "";
    lastSavedContent = note.content || "";
    statusEl.textContent = "";
    updateWordCount();
    textarea.focus();
    renderNoteList(searchInput.value);
  }

  async function saveCurrentNote() {
    if (!currentNoteId) return;
    const note = {
      id: currentNoteId,
      title: titleInput.value || "Untitled",
      content: textarea.innerHTML,
      category: categoryInput.value.trim() || "",
      pinned: notes.find((n) => n.id === currentNoteId)?.pinned || false,
      favorite: notes.find((n) => n.id === currentNoteId)?.favorite || false,
    };
    await window.electronAPI.saveNoteJson(note);
    lastSavedContent = textarea.innerHTML;

    const index = notes.findIndex((n) => n.id === currentNoteId);
    if (index !== -1) {
      notes[index] = {
        ...notes[index],
        ...note,
        updatedAt: new Date().toISOString(),
      };
    }

    renderNoteList(searchInput.value);
    statusEl.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
  }

  async function archiveNote(id) {
    await window.electronAPI.archiveNote(id);
    const note = notes.find((n) => n.id === id);
    if (note) note.archived = true;
    renderNoteList(searchInput.value);
  }

  async function restoreArchivedNote(id) {
    await window.electronAPI.restoreArchive(id);
    const note = notes.find((n) => n.id === id);
    if (note) note.archived = false;
    renderNoteList(searchInput.value);
  }

  // NEW NOTE BUTTON ACTION
  newNoteBtn.addEventListener("click", async () => {
    if (textarea.innerHTML !== lastSavedContent) {
      const result = await window.electronAPI.newNote();
      if (!result.confirmed) return;
    }
    const newNote = {
      id: Date.now().toString(),
      title: "Untitled",
      content: "",
      pinned: false,
      favorite: false,
      category: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await window.electronAPI.saveNoteJson(newNote);
    notes.unshift(newNote);
    currentNoteId = newNote.id;
    titleInput.value = "";
    textarea.innerHTML = "";
    categoryInput.value = "";
    lastSavedContent = "";
    renderNoteList(searchInput.value);
    textarea.focus();
    statusEl.textContent = "New note created.";
  });

  // MANUAL SAVE WITH NATIVE NOTIFICATION
  saveBtn.addEventListener("click", async () => {
    await saveCurrentNote();
    new Notification("Note Saved", {
      body: `"${titleInput.value || "Untitled"}" has been saved.`,
    });
  });

  // AUTO-SAVE DEBOUNCE LISTENERS
  textarea.addEventListener("input", () => {
    updateWordCount();
    statusEl.textContent = "Unsaved changes...";
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(saveCurrentNote, 5000);
  });

  titleInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(saveCurrentNote, 5000);
  });

  categoryInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(saveCurrentNote, 5000);
  });

  function updateCategoryFilter() {
    const currentValue = categoryFilterEl.value;
    const categories = [
      ...new Set(notes.map((n) => n.category).filter(Boolean)),
    ];
    categoryFilterEl.innerHTML = '<option value="">All Categories</option>';
    categories.forEach((cat) => {
      const option = document.createElement("option");
      option.value = cat;
      option.textContent = cat;
      if (cat === currentValue) option.selected = true;
      categoryFilterEl.appendChild(option);
    });
  }

  categoryFilterEl.addEventListener("change", () => {
    renderNoteList(searchInput.value);
  });

  // LOAD NOTES ON STARTUP
  notes = await window.electronAPI.getNotes();

  const settings = await window.electronAPI.getSettings();
  applyFontSize(settings.fontSize || 16);
  applyDarkMode(settings.darkMode || false);

  if (notes.length > 0) {
    const mostRecent = notes.reduce((a, b) =>
      new Date(a.updatedAt) > new Date(b.updatedAt) ? a : b,
    );
    await switchNote(mostRecent.id);
  } else {
    newNoteBtn.click();
  }

  renderNoteList(searchInput.value);

  // BACKUP FLAT FILE HOOKS
  saveAsBtn.addEventListener("click", async () => {
    const result = await window.electronAPI.saveAs({
      title: titleInput.value || "Untitled",
      category: categoryInput.value.trim() || "",
      content: textarea.innerHTML,
    });
    if (result.success) {
      statusEl.textContent = `Exported backup to: ${result.filePath}`;
    }
  });

  // ── TRASH BIN LOGIC ─────────────────────────────────────────────────────────
  async function updateTrashCount() {
    const items = await window.electronAPI.getTrash();
    trashCountBadge.textContent = items.length;
    trashCountBadge.style.display = items.length === 0 ? "none" : "inline";
  }

  async function renderTrashPanel() {
    const items = await window.electronAPI.getTrash();
    trashList.querySelectorAll(".trash-item").forEach((el) => el.remove());
    if (items.length === 0) {
      trashEmptyMsg.style.display = "block";
      return;
    }
    trashEmptyMsg.style.display = "none";
    items.forEach((note) => {
      const item = document.createElement("div");
      item.className = "trash-item";
      item.style.cssText = `background:var(--bg-note-item);border-radius:6px;padding:8px;font-size:12px;`;
      const title = document.createElement("div");
      title.textContent = note.title || "Untitled";
      title.style.cssText =
        "font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
      const date = document.createElement("div");
      date.textContent = `Deleted: ${new Date(note.deletedAt).toLocaleDateString()}`;
      date.style.cssText =
        "font-size:10px;color:var(--text-muted);margin-top:3px;";
      const restoreBtn = document.createElement("button");
      restoreBtn.textContent = "↩ Restore";
      restoreBtn.style.cssText =
        "font-size:11px;padding:3px 8px;margin-top:5px;background:#316357;";
      restoreBtn.addEventListener("click", async () => {
        await window.electronAPI.restoreFromTrash(note.id);
        await renderTrashPanel();
        await updateTrashCount();
        notes = await window.electronAPI.getNotes();
        renderNoteList(searchInput.value);
      });
      item.appendChild(title);
      item.appendChild(date);
      item.appendChild(restoreBtn);
      trashList.appendChild(item);
    });
  }

  trashBtn.addEventListener("click", async () => {
    await renderTrashPanel();
    trashPanel.style.display = "flex";
  });

  closeTrashBtn.addEventListener("click", () => {
    trashPanel.style.display = "none";
  });

  emptyTrashBtn.addEventListener("click", async () => {
    if (
      !confirm("Permanently delete all trashed notes? This cannot be undone.")
    )
      return;
    await window.electronAPI.emptyTrash();
    await renderTrashPanel();
    await updateTrashCount();
  });

  // Load trash count on startup
  await updateTrashCount();
  // ─────────────────────────────────────────────────────────────────────────────

  // DELETE ALL → moves everything to trash
  deleteAllBtn.addEventListener("click", async () => {
    if (!confirm("Move ALL notes to trash?")) return;
    for (const note of notes) {
      await window.electronAPI.moveToTrash(note.id);
    }
    notes = [];
    await updateTrashCount();
    renderNoteList(searchInput.value);
    titleInput.value = "";
    textarea.innerHTML = "";
    categoryInput.value = "";
    statusEl.textContent = "All notes moved to trash.";
  });

  openFileBtn.addEventListener("click", async () => {
    const result = await window.electronAPI.openFile();
    if (result.success) {
      textarea.innerHTML = result.content;
      statusEl.textContent = `Imported baseline text: ${result.filePath}`;
      textarea.focus();
    }
  });
});
