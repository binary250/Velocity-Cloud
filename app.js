// script.js (module)
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js";
import { 
  getStorage, 
  ref, 
  uploadBytesResumable, 
  getDownloadURL, 
  listAll, 
  deleteObject, 
  getMetadata,
  uploadBytes
} from "https://www.gstatic.com/firebasejs/12.3.0/firebase-storage.js";

/* ----------------
   Firebase Config
   ---------------- */
const firebaseConfig = {
  apiKey: "AIzaSyBim7dnZd4iTH_zkxrwLbIcLZLNDzmIkw0",
  authDomain: "cloud-file-storage-42db4.firebaseapp.com",
  projectId: "cloud-file-storage-42db4",
  storageBucket: "cloud-file-storage-42db4.firebasestorage.app",
  messagingSenderId: "191005290693",
  appId: "1:191005290693:web:58118d75963f61622ac0ac",
  measurementId: "G-3JVXKJBVML"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const storage = getStorage(app);

/* ----------------
   DOM elements
   ---------------- */
const userName = document.getElementById("userName");
const userEmail = document.getElementById("userEmail");
const userPhoto = document.getElementById("userPhoto");
const logoutBtn = document.getElementById("logoutBtn");
const fileInput = document.getElementById("fileInput");
const uploadBtn = document.getElementById("uploadBtn");
const filesList = document.getElementById("fileList");
const uploadBox = document.getElementById("uploadBox");
const previewModal = document.getElementById("previewModal");
const previewBody = document.getElementById("previewBody");
const previewFileName = document.getElementById("previewFileName");
const closeModal = document.getElementById("closeModal");
const toastContainer = document.getElementById("toastContainer");
const storageBarFill = document.getElementById("storageBarFill");
const storageText = document.getElementById("storageText");
const storagePercent = document.getElementById("storagePercent");
const statFiles = document.getElementById("statFiles");
const statFolders = document.getElementById("statFolders");
const statStorage = document.getElementById("statStorage");
const statFree = document.getElementById("statFree");
const searchInput = document.getElementById("searchInput");
const filterButtons = document.querySelectorAll(".filter-pill");
const shareModal = document.getElementById("shareModal");
const shareLink = document.getElementById("shareLink");
const shareFileName = document.getElementById("shareFileName");
const shareFileIcon = document.getElementById("shareFileIcon");
const copyLinkBtn = document.getElementById("copyLinkBtn");
const copyBtnText = document.getElementById("copyBtnText");
const closeShareModal = document.getElementById("closeShareModal");
const breadcrumb = document.getElementById("breadcrumb");
const createFolderBtn = document.getElementById("createFolderBtn");
const createFolderModal = document.getElementById("createFolderModal");
const closeFolderModal = document.getElementById("closeFolderModal");
const folderNameInput = document.getElementById("folderNameInput");
const createFolderConfirmBtn = document.getElementById("createFolderConfirmBtn");
const cancelFolderBtn = document.getElementById("cancelFolderBtn");
const moveFileModal = document.getElementById("moveFileModal");
const closeMoveModal = document.getElementById("closeMoveModal");
const folderListEl = document.getElementById("folderList");
const moveFileConfirmBtn = document.getElementById("moveFileConfirmBtn");
const cancelMoveBtn = document.getElementById("cancelMoveBtn");
const folderCountEl = document.getElementById("folderCount");

let currentUser = null;
const STORAGE_LIMIT = 15 * 1024 * 1024 * 1024; // 15 GB in bytes
const activeUploads = new Map(); // Track active upload tasks
let allFiles = []; // Store all files for filtering
let allFolders = []; // Store all folders
let currentFilter = 'all'; // Current filter state
let currentPath = ''; // Current folder path
let fileToMove = null; // File being moved
let selectedDestination = ''; // Selected destination folder

/* ----------------
   Auth state
   ---------------- */
onAuthStateChanged(auth, (user) => {
  if (!user) return window.location.href = "index.html";
  currentUser = user;
  userName.textContent = user.displayName || "User";
  userEmail.textContent = user.email || "";
  if (user.photoURL) userPhoto.src = user.photoURL;
  loadFiles();
  calculateStorageUsage();
});

logoutBtn.addEventListener("click", () => signOut(auth).then(() => window.location.href = "index.html"));


/* ----------------
   Search & filter
   ---------------- */
if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    const searchTerm = e.target.value.toLowerCase();
    filterAndDisplayFiles(searchTerm, currentFilter);
  });
}

filterButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    filterButtons.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.getAttribute("data-filter");
    // Sync sidebar nav
    document.querySelectorAll('.sidebar-nav .nav-item[data-filter]').forEach(i => {
      i.classList.toggle('active', i.getAttribute('data-filter') === currentFilter);
    });
    filterAndDisplayFiles(searchInput ? searchInput.value.toLowerCase() : '', currentFilter);
  });
});

/* ----------------
   Share modal
   ---------------- */
if (closeShareModal) {
  closeShareModal.addEventListener("click", () => {
    shareModal.classList.remove("active");
  });
}
if (shareModal) {
  shareModal.addEventListener("click", (e) => {
    if (e.target === shareModal) shareModal.classList.remove("active");
  });
}
if (copyLinkBtn) {
  copyLinkBtn.addEventListener("click", () => {
    shareLink.select();
    navigator.clipboard.writeText(shareLink.value).then(() => {
      copyBtnText.textContent = "Copied!";
      copyLinkBtn.classList.add("copied");
      setTimeout(() => {
        copyBtnText.textContent = "Copy link";
        copyLinkBtn.classList.remove("copied");
      }, 2000);
      showToast("success", "Link Copied", "Share link copied to clipboard");
    });
  });
}

/* ----------------
   Create Folder modal controls
   ---------------- */
if (createFolderBtn) {
  createFolderBtn.addEventListener("click", () => {
    createFolderModal.classList.add("active");
    folderNameInput.value = "";
    folderNameInput.focus();
  });
}
if (closeFolderModal) closeFolderModal.addEventListener("click", () => createFolderModal.classList.remove("active"));
if (cancelFolderBtn) cancelFolderBtn.addEventListener("click", () => createFolderModal.classList.remove("active"));
if (createFolderModal) {
  createFolderModal.addEventListener("click", (e) => { if (e.target === createFolderModal) createFolderModal.classList.remove("active"); });
}
if (folderNameInput) {
  folderNameInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter" && createFolderConfirmBtn) createFolderConfirmBtn.click();
  });
}
if (createFolderConfirmBtn) {
  createFolderConfirmBtn.addEventListener("click", async () => {
    const folderName = folderNameInput.value.trim();
    if (!folderName) { showToast("error", "Invalid Name", "Please enter a folder name"); return; }
    if (folderName.includes('/') || folderName.includes('\\')) { showToast("error", "Invalid Characters", "Folder name cannot contain / or \\"); return; }

    try {
      const folderPath = currentPath ? `${currentPath}/${folderName}` : folderName;
      const placeholderRef = ref(storage, `users/${currentUser.uid}/${folderPath}/.folder`);
      const emptyBlob = new Blob([''], { type: 'text/plain' });
      await uploadBytes(placeholderRef, emptyBlob);
      createFolderModal.classList.remove("active");
      showToast("success", "Folder Created", `${folderName} has been created`);
      loadFiles();
    } catch (error) {
      console.error("Error creating folder:", error);
      showToast("error", "Creation Failed", "Could not create folder");
    }
  });
}

/* ----------------
   Move file modal controls
   ---------------- */
if (closeMoveModal) closeMoveModal.addEventListener("click", () => moveFileModal.classList.remove("active"));
if (cancelMoveBtn) cancelMoveBtn.addEventListener("click", () => moveFileModal.classList.remove("active"));
if (moveFileModal) {
  moveFileModal.addEventListener("click", (e) => { if (e.target === moveFileModal) moveFileModal.classList.remove("active"); });
}
if (moveFileConfirmBtn) {
  moveFileConfirmBtn.addEventListener("click", async () => {
    if (!fileToMove) return;
    try {
      const oldRef = ref(storage, fileToMove.path);
      const fileName = fileToMove.name;
      const url = await getDownloadURL(oldRef);
      const response = await fetch(url);
      const blob = await response.blob();

      const newPath = selectedDestination
        ? `users/${currentUser.uid}/${selectedDestination}/${fileName}`
        : `users/${currentUser.uid}/${fileName}`;
      const newRef = ref(storage, newPath);
      await uploadBytes(newRef, blob);
      await deleteObject(oldRef);

      moveFileModal.classList.remove("active");
      showToast("success", "File Moved", `${fileName} has been moved`);
      loadFiles();
      calculateStorageUsage();
    } catch (error) {
      console.error("Error moving file:", error);
      showToast("error", "Move Failed", "Could not move the file");
    }
  });
}

/* ----------------
   Toast system
   ---------------- */
function showToast(type, title, message) {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;

  const icons = { success: "✓", error: "✕", info: "ℹ" };

  toast.innerHTML = `
    <div class="toast-icon">${icons[type]}</div>
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      <div class="toast-message">${message}</div>
    </div>
    <button class="toast-close">✕</button>
  `;
  toastContainer.appendChild(toast);
  toast.querySelector(".toast-close").addEventListener("click", () => removeToast(toast));
  setTimeout(() => removeToast(toast), 4000);
}
function removeToast(toast) { toast.classList.add("hiding"); setTimeout(() => { if (toast.parentElement) toast.remove(); }, 300); }

/* ----------------
   Storage usage
   ---------------- */
async function calculateStorageUsage() {
  if (!currentUser) return;
  const userFilesRef = ref(storage, `users/${currentUser.uid}`);
  try {
    let totalSize = 0;
    const breakdown = { images: 0, documents: 0, videos: 0, audio: 0, other: 0 };

    async function accumulateSizes(folderRef) {
      const res = await listAll(folderRef);
      for (const item of res.items) {
        if (item.name === '.folder') continue;
        try {
          const meta = await getMetadata(item);
          const size = meta.size || 0;
          totalSize += size;
          const cat = getFileCategory(item.name);
          if (breakdown[cat] !== undefined) breakdown[cat] += size;
          else breakdown.other += size;
        } catch (err) { /* skip */ }
      }
      for (const prefix of res.prefixes) await accumulateSizes(prefix);
    }
    await accumulateSizes(userFilesRef);

    const usedGB = (totalSize / (1024 * 1024 * 1024)).toFixed(2);
    const freeGB = ((STORAGE_LIMIT - totalSize) / (1024 * 1024 * 1024)).toFixed(2);
    const percentage = Math.min((totalSize / STORAGE_LIMIT) * 100, 100);

    // Sidebar bar
    if (storageBarFill) storageBarFill.style.width = `${percentage}%`;
    if (storageText) storageText.textContent = `${usedGB} GB / 15 GB`;
    if (storagePercent) storagePercent.textContent = `${percentage.toFixed(1)}%`;

    // Stat cards
    if (statFiles) statFiles.textContent = allFiles.length;
    if (statFolders) statFolders.textContent = allFolders.length;
    if (statStorage) statStorage.textContent = `${usedGB} GB`;
    if (statFree) statFree.textContent = `${freeGB} GB`;

    // Breakdown labels
    ['images','documents','videos','audio','other'].forEach(cat => {
      const el = document.getElementById(`sb-${cat}`);
      if (el) el.textContent = breakdown[cat] > 0 ? formatFileSize(breakdown[cat]) : '–';
    });

    if (percentage > 80 && storageBarFill) storageBarFill.style.background = "linear-gradient(90deg, #fb7185, #ef4444)";
  } catch (err) {
    console.error("Error calculating storage:", err);
  }
}

/* ----------------
   Preview modal controls
   ---------------- */
closeModal.addEventListener("click", () => { previewModal.classList.remove("active"); previewBody.innerHTML = ""; });
previewModal.addEventListener("click", (e) => { if (e.target === previewModal) { previewModal.classList.remove("active"); previewBody.innerHTML = ""; } });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && previewModal.classList.contains("active")) { previewModal.classList.remove("active"); previewBody.innerHTML = ""; } });

function getFileExtension(fileName) { return fileName.split('.').pop().toLowerCase(); }

function previewFile(url, fileName) {
  const ext = getFileExtension(fileName);
  previewFileName.textContent = fileName;
  previewBody.innerHTML = "";

  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) {
    previewBody.innerHTML = `<img src="${url}" alt="${fileName}" />`;
    previewModal.classList.add("active");
  } else if (ext === 'pdf') {
    previewBody.innerHTML = `<iframe src="${url}"></iframe>`;
    previewModal.classList.add("active");
  } else if (['txt', 'md', 'json', 'js', 'css', 'html', 'xml', 'csv'].includes(ext)) {
    fetch(url).then(r => r.text()).then(text => {
      previewBody.innerHTML = `<pre>${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>`;
      previewModal.classList.add("active");
    }).catch(err => { console.error("Error loading text file:", err); showUnsupportedPreview(url, fileName); });
  } else if (['mp4', 'webm', 'ogg'].includes(ext)) {
    previewBody.innerHTML = `<video controls style="max-width: 100%; max-height: 70vh; border-radius: 8px;"><source src="${url}" type="video/${ext}">Your browser does not support video playback.</video>`;
    previewModal.classList.add("active");
  } else if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) {
    previewBody.innerHTML = `<audio controls style="width: 100%;"><source src="${url}" type="audio/${ext}">Your browser does not support audio playback.</audio>`;
    previewModal.classList.add("active");
  } else {
    showUnsupportedPreview(url, fileName);
  }
}

function showUnsupportedPreview(url, fileName) {
  previewBody.innerHTML = `
    <div class="preview-unsupported">
      <div class="preview-unsupported-icon">📄</div>
      <p style="margin-bottom: 8px; font-weight: 500;">Preview not available</p>
      <p style="font-size: 14px; color: #666;">This file type cannot be previewed</p>
      <a href="${url}" download="${fileName}" class="download-btn" style="display: inline-block; text-decoration: none;">Download File</a>
    </div>
  `;
  previewModal.classList.add("active");
}

/* ----------------
   helper icons + cats
   ---------------- */
function getFileIcon(fileName) {
  const ext = fileName.split('.').pop().toLowerCase();
  const icons = {
    pdf: '📄', doc: '📝', docx: '📝', txt: '📝',
    jpg: '🖼️', jpeg: '🖼️', png: '🖼️', gif: '🖼️', svg: '🖼️', webp: '🖼️',
    mp4: '🎥', mov: '🎥', avi: '🎥', webm: '🎥',
    mp3: '🎵', wav: '🎵', ogg: '🎵', m4a: '🎵',
    zip: '📦', rar: '📦', '7z': '📦',
    js: '💻', css: '🎨', html: '🌐', json: '📋',
    default: '📄'
  };
  return icons[ext] || icons.default;
}

function getFileCategory(fileName) {
  const ext = fileName.split('.').pop().toLowerCase();
  const categories = {
    images: ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'bmp'],
    documents: ['pdf', 'doc', 'docx', 'txt', 'md', 'csv', 'xlsx', 'pptx'],
    videos: ['mp4', 'mov', 'avi', 'webm', 'mkv'],
    audio: ['mp3', 'wav', 'ogg', 'm4a', 'flac']
  };
  for (const [category, extensions] of Object.entries(categories)) {
    if (extensions.includes(ext)) return category;
  }
  return 'other';
}

function formatFileSize(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

/* ----------------
   Display & filter
   ---------------- */
function filterAndDisplayFiles(searchTerm = '', filter = 'all') {
  let filteredFiles = allFiles;

  if (filter !== 'all') filteredFiles = filteredFiles.filter(file => file.category === filter);

  if (searchTerm) filteredFiles = filteredFiles.filter(file => file.name.toLowerCase().includes(searchTerm));

  // Expose for sidebar nav
  window._filterFiles = filterAndDisplayFiles;
  // filter files to only show those in currentPath
  if (currentPath) {
    filteredFiles = filteredFiles.filter(file => {
      const fileDir = file.relativePath.includes('/') ? file.relativePath.substring(0, file.relativePath.lastIndexOf('/')) : '';
      return fileDir === currentPath;
    });
  } else {
    filteredFiles = filteredFiles.filter(file => !file.relativePath.includes('/'));
  }

  displayFiles(filteredFiles);
}

function displayFiles(files) {
  filesList.innerHTML = "";

  // folders first (direct children)
  const currentFolders = allFolders.filter(folder => {
    if (!currentPath) return !folder.path.includes('/');
    return folder.path.startsWith(currentPath + '/') && folder.path.slice(currentPath.length + 1).indexOf('/') === -1;
  });

  currentFolders.forEach(folder => {
    const folderElement = document.createElement("div");
    folderElement.className = "folder-card";

    const fileCount = allFiles.filter(f => {
      const dir = f.relativePath.includes('/') ? f.relativePath.substring(0, f.relativePath.lastIndexOf('/')) : '';
      return dir === folder.path;
    }).length;

    folderElement.innerHTML = `
      <div class="folder-info">
        <div class="folder-icon">📁</div>
        <div class="folder-details">
          <div class="folder-name">${folder.name}</div>
          <div class="folder-count">${fileCount} item${fileCount !== 1 ? 's' : ''}</div>
        </div>
      </div>
      <div class="folder-actions">
        <button class="delete-folder-btn" data-path="${folder.path}" title="Delete Folder" onclick="event.stopPropagation()">🗑️</button>
      </div>
    `;

    folderElement.addEventListener("click", (e) => {
      if (!e.target.closest('.folder-actions')) {
        currentPath = folder.path;
        loadFiles();
      }
    });

    filesList.appendChild(folderElement);
  });

  // delete folder handlers
  document.querySelectorAll(".delete-folder-btn").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const folderPath = e.target.getAttribute("data-path");
      const folderName = folderPath.split('/').pop();
      if (!confirm(`Delete folder "${folderName}" and all its contents?`)) return;

      try {
        const folderRef = ref(storage, `users/${currentUser.uid}/${folderPath}`);
        const items = await listAll(folderRef);
        for (const it of items.items) await deleteObject(it);
        for (const prefix of items.prefixes) await deleteFolderRecursive(prefix);
        showToast("success", "Folder Deleted", `${folderName} and its contents have been deleted`);
        loadFiles();
        calculateStorageUsage();
      } catch (err) {
        console.error("Error deleting folder:", err);
        showToast("error", "Delete Failed", "Could not delete the folder");
      }
    });
  });

  if (files.length === 0 && currentFolders.length === 0) {
    filesList.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📁</div>
        <h3>${(searchInput && searchInput.value) ? 'No results found' : (currentPath ? 'This folder is empty' : 'Your vault is empty')}</h3>
        <p>${(currentFilter !== 'all') ? 'No matching files in this category' : 'Upload your first file to get started'}</p>
      </div>
    `;
    return;
  }

  files.forEach(file => {
    const fileElement = document.createElement("div");
    fileElement.className = "file-card";
    fileElement.innerHTML = `
      <div class="file-info">
        <div class="file-icon">${file.icon}</div>
        <a href="#" class="preview-link" data-url="${file.url}" data-name="${file.name}">
          <span class="file-name">${file.name}</span>
          <span class="file-size">${file.size}</span>
        </a>
      </div>
      <div class="file-actions">
        <button class="file-btn move-btn" data-file='${JSON.stringify(file)}' title="Move">📂</button>
        <button class="file-btn share share-btn" data-url="${file.url}" data-name="${file.name}" data-icon="${file.icon}" title="Share">🔗</button>
        <button class="file-btn" title="Download"><a href="${file.url}" download="${file.name}">⬇</a></button>
        <button class="file-btn delete deleteBtn" data-path="${file.path}" title="Delete">🗑</button>
      </div>
    `;
    filesList.appendChild(fileElement);
  });

  // preview link handlers
  document.querySelectorAll(".preview-link").forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const anchor = e.target.closest('.preview-link');
      const url = anchor.getAttribute("data-url");
      const name = anchor.getAttribute("data-name");
      previewFile(url, name);
    });
  });

  // move handlers
  document.querySelectorAll(".move-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const fileData = JSON.parse(e.target.getAttribute("data-file"));
      openMoveModal(fileData);
    });
  });

  // share handlers
  document.querySelectorAll(".share-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const url = e.target.getAttribute("data-url");
      const name = e.target.getAttribute("data-name");
      const icon = e.target.getAttribute("data-icon");
      openShareModal(url, name, icon);
    });
  });

  // delete file handlers
  document.querySelectorAll(".deleteBtn").forEach(btn => {
    btn.addEventListener("click", async e => {
      if (!confirm("Delete this file?")) return;
      const filePath = e.target.getAttribute("data-path");
      const fileName = e.target.closest(".file-card").querySelector(".preview-link").getAttribute("data-name");
      try {
        await deleteObject(ref(storage, filePath));
        showToast("success", "File Deleted", `${fileName} has been deleted`);
        loadFiles();
        calculateStorageUsage();
      } catch (error) {
        showToast("error", "Delete Failed", "Could not delete the file");
        console.error("Delete error:", error);
      }
    });
  });

  // update folder count badge
  folderCountEl.textContent = `${allFolders.length} folders`;
}

/* ----------------
   delete folder recursively
   ---------------- */
async function deleteFolderRecursive(folderRef) {
  const items = await listAll(folderRef);
  for (const item of items.items) await deleteObject(item);
  for (const prefix of items.prefixes) await deleteFolderRecursive(prefix);
}

/* ----------------
   share & move modal helpers
   ---------------- */
function openShareModal(url, fileName, icon) {
  shareLink.value = url;
  shareFileName.textContent = fileName;
  shareFileIcon.textContent = icon;
  shareModal.classList.add("active");
}

function openMoveModal(file) {
  if (!moveFileModal || !folderListEl) return;
  fileToMove = file;
  selectedDestination = '';

  folderListEl.innerHTML = '';

  // root option
  const rootOption = document.createElement("div");
  rootOption.className = "folder-option";
  rootOption.innerHTML = `<span>📁</span><span>Home (Root)</span>`;
  rootOption.addEventListener("click", () => {
    document.querySelectorAll(".folder-option").forEach(el => el.classList.remove("selected"));
    rootOption.classList.add("selected");
    selectedDestination = '';
  });
  folderListEl.appendChild(rootOption);

  allFolders.forEach(folder => {
    if (currentPath && folder.path.startsWith(currentPath)) return;
    const folderOption = document.createElement("div");
    folderOption.className = "folder-option";
    folderOption.innerHTML = `<span>📁</span><span>${folder.path}</span>`;
    folderOption.addEventListener("click", () => {
      document.querySelectorAll(".folder-option").forEach(el => el.classList.remove("selected"));
      folderOption.classList.add("selected");
      selectedDestination = folder.path;
    });
    folderListEl.appendChild(folderOption);
  });

  moveFileModal.classList.add("active");
}

/* ----------------
   breadcrumb
   ---------------- */
function updateBreadcrumb() {
  if (!breadcrumb) return;
  breadcrumb.innerHTML = '';
  const homeItem = document.createElement("span");
  homeItem.className = "breadcrumb-item";
  homeItem.textContent = "📁 Home";
  homeItem.setAttribute("data-path", "");
  if (!currentPath) homeItem.classList.add("active");
  homeItem.addEventListener("click", () => { currentPath = ''; loadFiles(); });
  breadcrumb.appendChild(homeItem);

  if (currentPath) {
    const parts = currentPath.split('/');
    let buildPath = '';
    parts.forEach((part, index) => {
      const separator = document.createElement("span");
      separator.className = "breadcrumb-separator";
      separator.textContent = "›";
      breadcrumb.appendChild(separator);

      buildPath += (buildPath ? '/' : '') + part;
      const pathCopy = buildPath;

      const item = document.createElement("span");
      item.className = "breadcrumb-item";
      item.textContent = part;
      item.setAttribute("data-path", pathCopy);
      if (index === parts.length - 1) item.classList.add("active");
      item.addEventListener("click", () => { currentPath = pathCopy; loadFiles(); });
      breadcrumb.appendChild(item);
    });
  }
}

/* ----------------
   Uploads (with pause/cancel)
   ---------------- */
function uploadFiles(files) {
  if (!currentUser) { showToast("error", "Authentication Error", "Please wait while we authenticate you."); return; }

  Array.from(files).forEach(file => {
    const uploadId = `upload-${Date.now()}-${Math.random()}`;
    const tempCard = document.createElement("div");
    tempCard.className = "file-card upload-progress-card";
    tempCard.setAttribute("data-upload-id", uploadId);
    tempCard.innerHTML = `
      <div class="file-info">
        <div class="file-icon">${getFileIcon(file.name)}</div>
        <div class="file-meta">
          <span class="file-name">${file.name}</span>
          <div class="progress-bar-container">
            <div class="progress-bar"></div>
          </div>
          <span class="progress-text">0%</span>
        </div>
      </div>
      <div class="upload-controls">
        <button class="pause-btn" title="Pause" data-upload-id="${uploadId}">⏸</button>
        <button class="cancel-btn" title="Cancel" data-upload-id="${uploadId}">✕</button>
      </div>
    `;
    filesList.prepend(tempCard);

    const progressBar = tempCard.querySelector(".progress-bar");
    const progressText = tempCard.querySelector(".progress-text");
    const pauseBtn = tempCard.querySelector(".pause-btn");
    const cancelBtn = tempCard.querySelector(".cancel-btn");

    const uploadPath = currentPath ? `users/${currentUser.uid}/${currentPath}/${file.name}` : `users/${currentUser.uid}/${file.name}`;
    const storageRef = ref(storage, uploadPath);
    const uploadTask = uploadBytesResumable(storageRef, file);

    activeUploads.set(uploadId, { task: uploadTask, isPaused: false, fileName: file.name });

    pauseBtn.addEventListener("click", () => {
      const upload = activeUploads.get(uploadId);
      if (!upload) return;
      if (upload.isPaused) {
        upload.task.resume();
        pauseBtn.textContent = "⏸";
        pauseBtn.title = "Pause";
        upload.isPaused = false;
        showToast("info", "Upload Resumed", `${file.name} is uploading again`);
      } else {
        upload.task.pause();
        pauseBtn.textContent = "▶";
        pauseBtn.title = "Resume";
        upload.isPaused = true;
        showToast("info", "Upload Paused", `${file.name} upload paused`);
      }
    });

    cancelBtn.addEventListener("click", () => {
      if (confirm(`Cancel upload of ${file.name}?`)) {
        uploadTask.cancel();
        activeUploads.delete(uploadId);
        tempCard.remove();
        showToast("info", "Upload Cancelled", `${file.name} upload cancelled`);
      }
    });

    uploadTask.on("state_changed",
      snapshot => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        const progressPercent = progress.toFixed(0);
        progressBar.style.width = `${progressPercent}%`;
        progressText.textContent = `${progressPercent}%`;

        if (snapshot.state === 'paused') {
          pauseBtn.textContent = "▶";
          pauseBtn.title = "Resume";
        } else if (snapshot.state === 'running') {
          pauseBtn.textContent = "⏸";
          pauseBtn.title = "Pause";
        }
      },
      error => {
        console.error("Upload failed:", error);
        activeUploads.delete(uploadId);
        if (error.code === 'storage/canceled') return;
        showToast("error", "Upload Failed", `Could not upload ${file.name}`);
        tempCard.remove();
      },
      () => {
        getDownloadURL(uploadTask.snapshot.ref).then(() => {
          activeUploads.delete(uploadId);
          showToast("success", "Upload Complete", `${file.name} uploaded successfully`);
          loadFiles();
          calculateStorageUsage();
          tempCard.remove();
        });
      }
    );
  });
}

/* ----------------
   upload UI wiring
   ---------------- */
uploadBtn.addEventListener("click", (e) => { e.stopPropagation(); fileInput.click(); });
fileInput.addEventListener("change", () => { if (fileInput.files.length > 0) { uploadFiles(fileInput.files); fileInput.value = ''; } });

uploadBox.addEventListener("dragover", e => { e.preventDefault(); uploadBox.classList.add("dragover"); });
uploadBox.addEventListener("dragleave", e => { e.preventDefault(); uploadBox.classList.remove("dragover"); });
uploadBox.addEventListener("drop", e => { e.preventDefault(); uploadBox.classList.remove("dragover"); uploadFiles(e.dataTransfer.files); });

/* ----------------
   load files & folders
   ---------------- */
async function loadFiles() {
  if (!currentUser) return;

  const userFilesRef = ref(storage, `users/${currentUser.uid}`);
  try {
    allFiles = [];
    allFolders = [];

    // recursively gather folders
    async function getAllFolders(folderRef) {
      const res = await listAll(folderRef);
      for (const prefix of res.prefixes) {
        const folderPath = prefix.fullPath.replace(`users/${currentUser.uid}/`, '');
        allFolders.push({ name: prefix.name, path: folderPath });
        await getAllFolders(prefix);
      }
    }
    await getAllFolders(userFilesRef);

    // recursively gather files
    async function getAllFiles(folderRef) {
      const res = await listAll(folderRef);
      for (const itemRef of res.items) {
        if (itemRef.name === '.folder') continue;
        try {
          const url = await getDownloadURL(itemRef);
          const metadata = await getMetadata(itemRef);
          const fileName = itemRef.name;
          const filePath = itemRef.fullPath.replace(`users/${currentUser.uid}/`, '');
          allFiles.push({
            name: fileName,
            url,
            path: itemRef.fullPath,
            relativePath: filePath,
            icon: getFileIcon(fileName),
            category: getFileCategory(fileName),
            size: formatFileSize(metadata.size || 0),
            sizeBytes: metadata.size || 0
          });
        } catch (err) {
          console.error("file load error:", err);
        }
      }
      for (const prefix of res.prefixes) {
        await getAllFiles(prefix);
      }
    }
    await getAllFiles(userFilesRef);

    // sort
    allFiles.sort((a,b) => a.name.localeCompare(b.name));
    allFolders.sort((a,b) => a.path.localeCompare(b.path));

    updateBreadcrumb();
    filterAndDisplayFiles(searchInput ? searchInput.value.toLowerCase() : '', currentFilter);
    calculateStorageUsage();
  } catch (err) {
    console.error("Error loading files:", err);
    filesList.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">⚠️</div>
        <p>Error loading files. Check console.</p>
      </div>
    `;
    showToast("error", "Error Loading Files", "Could not load your files");
  }
}