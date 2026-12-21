const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const ROOMS_FILE = path.join(DATA_DIR, 'rooms.json');
const FILES_FILE = path.join(DATA_DIR, 'files.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const RESERVED_SLUGS = new Set([
  'api',
  'f',
  'manage',
  'login',
  'assets',
  'health',
  'favicon.ico',
  'favicon.svg',
]);

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  } catch (err) {
    console.error(`Failed to read ${filePath}:`, err.message);
    return fallback;
  }
}

function atomicWriteJson(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

const rooms = new Map(Object.entries(safeReadJson(ROOMS_FILE, {})));
const files = new Map(Object.entries(safeReadJson(FILES_FILE, {})));

let roomsSaveTimer = null;
let filesSaveTimer = null;

function scheduleRoomsSave(immediate = false) {
  if (roomsSaveTimer) clearTimeout(roomsSaveTimer);
  const save = () => {
    try {
      atomicWriteJson(ROOMS_FILE, Object.fromEntries(rooms));
    } catch (err) {
      console.error('Failed saving rooms:', err.message);
    }
  };
  if (immediate) {
    save();
  } else {
    roomsSaveTimer = setTimeout(save, 350);
  }
}

function scheduleFilesSave(immediate = false) {
  if (filesSaveTimer) clearTimeout(filesSaveTimer);
  const save = () => {
    try {
      atomicWriteJson(FILES_FILE, Object.fromEntries(files));
    } catch (err) {
      console.error('Failed saving files:', err.message);
    }
  };
  if (immediate) {
    save();
  } else {
    filesSaveTimer = setTimeout(save, 200);
  }
}

function sanitizeSlug(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 64);
  if (!cleaned || RESERVED_SLUGS.has(cleaned)) return '';
  return cleaned;
}

function getRoomIfExists(rawSlug) {
  const slug = sanitizeSlug(rawSlug);
  if (!slug || !rooms.has(slug)) return null;
  const room = rooms.get(slug);
  return {
    ...room,
    showOnHome: Boolean(room.showOnHome),
    allowPublicEdit: Boolean(room.allowPublicEdit),
    files: getRoomFiles(slug),
  };
}

function getOrCreateRoom(rawSlug, options = {}) {
  const slug = sanitizeSlug(rawSlug);
  if (!slug) return null;

  if (!rooms.has(slug)) {
    const now = Date.now();
    rooms.set(slug, {
      slug,
      code: '',
      language: 'javascript',
      showOnHome: Boolean(options.showOnHome),
      allowPublicEdit: Boolean(options.allowPublicEdit),
      createdAt: now,
      updatedAt: now,
      files: [],
    });
    scheduleRoomsSave(true);
  } else if (
    typeof options.showOnHome === 'boolean' ||
    typeof options.allowPublicEdit === 'boolean'
  ) {
    const existing = rooms.get(slug);
    if (typeof options.showOnHome === 'boolean') existing.showOnHome = options.showOnHome;
    if (typeof options.allowPublicEdit === 'boolean') {
      existing.allowPublicEdit = options.allowPublicEdit;
    }
    existing.updatedAt = Date.now();
    rooms.set(slug, existing);
    scheduleRoomsSave(true);
  }

  const room = rooms.get(slug);
  return {
    ...room,
    showOnHome: Boolean(room.showOnHome),
    allowPublicEdit: Boolean(room.allowPublicEdit),
    files: getRoomFiles(slug),
  };
}

function setRoomPermissions(rawSlug, updates = {}) {
  const slug = sanitizeSlug(rawSlug);
  if (!slug || !rooms.has(slug)) return null;
  const room = rooms.get(slug);
  if (typeof updates.showOnHome === 'boolean') {
    room.showOnHome = updates.showOnHome;
  }
  if (typeof updates.allowPublicEdit === 'boolean') {
    room.allowPublicEdit = updates.allowPublicEdit;
  }
  rooms.set(slug, room);
  scheduleRoomsSave(true);
  return {
    ...room,
    showOnHome: Boolean(room.showOnHome),
    allowPublicEdit: Boolean(room.allowPublicEdit),
    files: getRoomFiles(slug),
  };
}

function setFileVisibility(id, showOnHome) {
  const file = files.get(id);
  if (!file) return null;
  file.showOnHome = Boolean(showOnHome);
  files.set(id, file);
  scheduleFilesSave(true);
  return file;
}

function updateRoomCode(rawSlug, code, language) {
  const slug = sanitizeSlug(rawSlug);
  if (!slug) return null;
  const room = rooms.get(slug) || {
    slug,
    code: '',
    language: 'javascript',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    files: [],
  };

  if (typeof code === 'string') room.code = code;
  if (typeof language === 'string' && language.trim()) room.language = language.trim();
  room.updatedAt = Date.now();
  rooms.set(slug, room);
  scheduleRoomsSave(false);
  return room;
}

function getRoomFiles(rawSlug) {
  const slug = sanitizeSlug(rawSlug);
  if (!slug || !rooms.has(slug)) return [];
  const room = rooms.get(slug);
  return (room.files || [])
    .map((id) => files.get(id))
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt);
}

function addFileRecord(record) {
  files.set(record.id, record);
  if (record.roomSlug) {
    const slug = sanitizeSlug(record.roomSlug);
    if (slug) {
      if (!rooms.has(slug)) getOrCreateRoom(slug);
      const room = rooms.get(slug);
      room.files = Array.from(new Set([record.id, ...(room.files || [])]));
      room.updatedAt = Date.now();
      rooms.set(slug, room);
      scheduleRoomsSave(true);
    }
  }
  scheduleFilesSave(true);
  return record;
}

function getFileRecord(id) {
  return files.get(id) || null;
}

function incrementFileDownloads(id) {
  const file = files.get(id);
  if (!file) return null;
  file.downloads = (file.downloads || 0) + 1;
  files.set(id, file);
  scheduleFilesSave(false);
  return file;
}

function deleteFileRecord(id) {
  const file = files.get(id);
  if (!file) return null;

  files.delete(id);
  if (file.roomSlug && rooms.has(file.roomSlug)) {
    const room = rooms.get(file.roomSlug);
    room.files = (room.files || []).filter((fid) => fid !== id);
    room.updatedAt = Date.now();
    rooms.set(file.roomSlug, room);
    scheduleRoomsSave(true);
  }
  scheduleFilesSave(true);

  const fullPath = path.join(UPLOADS_DIR, file.storedName);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch (err) {
      console.error('Failed to unlink file:', err.message);
    }
  }
  return file;
}

function getDirBytes(dirPath) {
  let total = 0;
  try {
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (entry.isFile()) {
        total += fs.statSync(path.join(dirPath, entry.name)).size;
      }
    }
  } catch {
    // ignore
  }
  return total;
}

function getStats() {
  const uploadsBytes = getDirBytes(UPLOADS_DIR);
  const dataBytes = getDirBytes(DATA_DIR);
  const totalBytes = uploadsBytes + dataBytes;

  let diskTotalBytes = null;
  let diskFreeBytes = null;
  try {
    const stat = fs.statfsSync(ROOT_DIR);
    diskTotalBytes = stat.blocks * stat.bsize;
    diskFreeBytes = stat.bavail * stat.bsize;
  } catch {
    // fallback if statfsSync is unavailable
  }

  return {
    roomsCount: rooms.size,
    filesCount: files.size,
    uploadsBytes,
    dataBytes,
    totalBytes,
    diskTotalBytes,
    diskFreeBytes,
  };
}

function listAllRooms() {
  return Array.from(rooms.values())
    .map((room) => ({
      slug: room.slug,
      language: room.language || 'javascript',
      showOnHome: Boolean(room.showOnHome),
      allowPublicEdit: Boolean(room.allowPublicEdit),
      codeLength: (room.code || '').length,
      preview: (room.code || '').trim().slice(0, 140),
      filesCount: (room.files || []).filter((id) => files.has(id)).length,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function listAllFiles() {
  return Array.from(files.values())
    .map((f) => ({ ...f, showOnHome: Boolean(f.showOnHome) }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function listPublicFeed() {
  const publicRooms = listAllRooms().filter((r) => r.showOnHome);
  const publicFiles = listAllFiles().filter((f) => f.showOnHome);
  return { rooms: publicRooms, files: publicFiles };
}

function deleteRoom(rawSlug) {
  const slug = sanitizeSlug(rawSlug);
  if (!slug || !rooms.has(slug)) return null;

  const room = rooms.get(slug);
  const attachedIds = [...(room.files || [])];
  for (const fileId of attachedIds) {
    deleteFileRecord(fileId);
  }

  rooms.delete(slug);
  scheduleRoomsSave(true);
  return { slug, deletedFilesCount: attachedIds.length };
}

module.exports = {
  UPLOADS_DIR,
  sanitizeSlug,
  getRoomIfExists,
  getOrCreateRoom,
  setRoomPermissions,
  setFileVisibility,
  updateRoomCode,
  getRoomFiles,
  addFileRecord,
  getFileRecord,
  incrementFileDownloads,
  deleteFileRecord,
  getStats,
  listAllRooms,
  listAllFiles,
  listPublicFeed,
  deleteRoom,
};
