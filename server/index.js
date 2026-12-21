const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { WebSocketServer } = require('ws');
const { customAlphabet } = require('nanoid');
const auth = require('./auth');
const storage = require('./storage');

const nanoid = customAlphabet('abcdefghjkmnpqrstuvwxyz23456789', 7);
const PORT = Number(process.env.PORT) || 3001;
const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB) || 500;

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Configure Multer for streaming disk uploads of any file type
const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, storage.UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const id = nanoid();
    const safeOriginal = path
      .basename(file.originalname || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${id}__${safeOriginal}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: MAX_FILE_SIZE_MB * 1024 * 1024,
  },
});

// Track live WebSocket rooms: Map<slug, Set<WebSocket>>
const wsRooms = new Map();

function broadcastToRoom(slug, payload, excludeWs = null) {
  const clients = wsRooms.get(slug);
  if (!clients) return;
  const message = JSON.stringify(payload);
  for (const client of clients) {
    if (client !== excludeWs && client.readyState === 1) {
      client.send(message);
    }
  }
}

function getRoomPeerCount(slug) {
  const clients = wsRooms.get(slug);
  return clients ? clients.size : 0;
}

// ---------- Auth Endpoints ----------

app.get('/api/auth/me', (req, res) => {
  const isOwner = auth.isAuthenticatedRequest(req);
  res.json({
    isOwner,
    configured: auth.isPasswordConfigured(),
    stats: isOwner ? storage.getStats() : null,
  });
});

app.post('/api/auth/login', (req, res) => {
  if (!auth.isPasswordConfigured()) {
    return res.status(503).json({
      error: 'Owner password is not configured on the server yet. Run: npm run set-password',
    });
  }

  const limit = auth.checkRateLimit(req);
  if (!limit.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} min.`,
    });
  }

  const password = req.body?.password;
  if (!auth.verifyPassword(password)) {
    auth.recordFailedLogin(req);
    return res.status(401).json({ error: 'Invalid password.' });
  }

  auth.clearLoginAttempts(req);
  auth.setSessionCookie(req, res);
  res.json({ ok: true, isOwner: true });
});

app.post('/api/auth/logout', (_req, res) => {
  auth.clearSessionCookie(res);
  res.json({ ok: true, isOwner: false });
});

// ---------- Public Read Endpoints ----------

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    maxFileSizeMb: MAX_FILE_SIZE_MB,
    configured: auth.isPasswordConfigured(),
    ...storage.getStats(),
  });
});

// Public Home feed: ONLY items marked showOnHome === true
app.get('/api/public/feed', (_req, res) => {
  res.json(storage.listPublicFeed());
});

// Fetch a room: creates ONLY if owner, otherwise 404 if room doesn't exist
app.get('/api/rooms/:slug', (req, res) => {
  const slug = storage.sanitizeSlug(req.params.slug);
  if (!slug) {
    return res.status(400).json({ error: 'Invalid or reserved room URL.' });
  }

  const isOwner = auth.isAuthenticatedRequest(req);
  const room = isOwner ? storage.getOrCreateRoom(slug) : storage.getRoomIfExists(slug);

  if (!room) {
    return res.status(404).json({ error: 'Room not found.' });
  }

  res.json({
    room,
    isOwner,
    activeUsers: getRoomPeerCount(slug),
  });
});

// Get file metadata for /f/:id share page
app.get('/api/files/:id', (req, res) => {
  const file = storage.getFileRecord(req.params.id);
  if (!file) {
    return res.status(404).json({ error: 'File not found.' });
  }
  const fullPath = path.join(storage.UPLOADS_DIR, file.storedName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'File missing from disk.' });
  }
  res.json({
    file,
    isOwner: auth.isAuthenticatedRequest(req),
  });
});

// Direct download endpoint (accessible to anyone who has the link)
app.get('/api/files/:id/download', (req, res) => {
  const file = storage.getFileRecord(req.params.id);
  if (!file) {
    return res.status(404).json({ error: 'File not found.' });
  }
  const fullPath = path.join(storage.UPLOADS_DIR, file.storedName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'File missing from disk.' });
  }

  storage.incrementFileDownloads(file.id);
  res.download(fullPath, file.originalName);
});

// Inline media endpoint (for rendering uploaded images inside Markdown & Vault thumbnails)
app.get('/api/files/:id/raw', (req, res) => {
  const file = storage.getFileRecord(req.params.id);
  if (!file) {
    return res.status(404).json({ error: 'File not found.' });
  }
  const fullPath = path.join(storage.UPLOADS_DIR, file.storedName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'File missing from disk.' });
  }

  if (file.mimeType) {
    res.setHeader('Content-Type', file.mimeType);
  }
  res.sendFile(fullPath);
});

// ---------- Owner-Only Creation & Mutation Endpoints ----------

// Create/open a custom room with optional showOnHome / allowPublicEdit (both default false)
app.post('/api/rooms', auth.requireOwner, (req, res) => {
  const slug = storage.sanitizeSlug(req.body?.slug || '');
  if (!slug) {
    return res.status(400).json({ error: 'Invalid or reserved room URL.' });
  }
  const showOnHome = typeof req.body?.showOnHome === 'boolean' ? req.body.showOnHome : undefined;
  const allowPublicEdit =
    typeof req.body?.allowPublicEdit === 'boolean' ? req.body.allowPublicEdit : undefined;
  const room = storage.getOrCreateRoom(slug, { showOnHome, allowPublicEdit });
  res.status(201).json({ room });
});

// Generate a fresh random room slug (owner only)
app.post('/api/rooms/random', auth.requireOwner, (req, res) => {
  const slug = nanoid();
  const showOnHome = Boolean(req.body?.showOnHome);
  const allowPublicEdit = Boolean(req.body?.allowPublicEdit);
  const room = storage.getOrCreateRoom(slug, { showOnHome, allowPublicEdit });
  res.json({ room });
});

// Upload a file (owner anywhere, OR public visitor inside an allowPublicEdit room)
app.post('/api/files/upload', upload.single('file'), (req, res) => {
  const isOwner = auth.isAuthenticatedRequest(req);
  const rawRoomSlug = req.body.roomSlug || '';
  const roomSlug = rawRoomSlug ? storage.sanitizeSlug(rawRoomSlug) : null;

  if (!isOwner) {
    if (!roomSlug) {
      if (req.file) {
        try {
          fs.unlinkSync(req.file.path);
        } catch {}
      }
      return res.status(401).json({ error: 'Owner authentication required.' });
    }
    const targetRoom = storage.getRoomIfExists(roomSlug);
    if (!targetRoom || !targetRoom.allowPublicEdit) {
      if (req.file) {
        try {
          fs.unlinkSync(req.file.path);
        } catch {}
      }
      return res.status(403).json({ error: 'This room is read-only.' });
    }
  }

  if (!req.file) {
    return res.status(400).json({ error: 'No file provided.' });
  }

  if (rawRoomSlug && !roomSlug) {
    try {
      fs.unlinkSync(req.file.path);
    } catch {}
    return res.status(400).json({ error: 'Invalid room slug.' });
  }

  const showOnHome = isOwner && (req.body.showOnHome === 'true' || req.body.showOnHome === true);
  const [id] = req.file.filename.split('__');
  const record = storage.addFileRecord({
    id,
    originalName: req.file.originalname || 'file',
    storedName: req.file.filename,
    size: req.file.size,
    mimeType: req.file.mimetype || 'application/octet-stream',
    roomSlug,
    showOnHome,
    createdAt: Date.now(),
    downloads: 0,
  });

  if (roomSlug) {
    broadcastToRoom(roomSlug, {
      type: 'file_added',
      file: record,
    });
  }

  res.status(201).json({ file: record });
});

// Delete a file (owner, OR public visitor if file belongs to an allowPublicEdit room)
app.delete('/api/files/:id', (req, res) => {
  const isOwner = auth.isAuthenticatedRequest(req);
  const existing = storage.getFileRecord(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'File not found.' });
  }

  if (!isOwner) {
    const room = existing.roomSlug ? storage.getRoomIfExists(existing.roomSlug) : null;
    if (!room || !room.allowPublicEdit) {
      return res.status(403).json({ error: 'This room is read-only.' });
    }
  }

  const deleted = storage.deleteFileRecord(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'File not found.' });
  }
  if (deleted.roomSlug) {
    broadcastToRoom(deleted.roomSlug, {
      type: 'file_deleted',
      fileId: deleted.id,
    });
  }
  res.json({ ok: true, id: deleted.id });
});

// ---------- Owner-Only Vault Management Endpoints ----------

app.get('/api/manage/overview', auth.requireOwner, (_req, res) => {
  res.json({
    stats: storage.getStats(),
    rooms: storage.listAllRooms(),
    files: storage.listAllFiles(),
  });
});

app.patch('/api/manage/rooms/:slug', auth.requireOwner, (req, res) => {
  const updates = {};
  if (typeof req.body?.showOnHome === 'boolean') updates.showOnHome = req.body.showOnHome;
  if (typeof req.body?.allowPublicEdit === 'boolean') {
    updates.allowPublicEdit = req.body.allowPublicEdit;
  }
  const updated = storage.setRoomPermissions(req.params.slug, updates);
  if (!updated) {
    return res.status(404).json({ error: 'Room not found.' });
  }
  broadcastToRoom(updated.slug, {
    type: 'visibility_change',
    showOnHome: updated.showOnHome,
    allowPublicEdit: updated.allowPublicEdit,
  });
  res.json({ room: updated });
});

app.patch('/api/manage/files/:id', auth.requireOwner, (req, res) => {
  const updated = storage.setFileVisibility(req.params.id, req.body?.showOnHome);
  if (!updated) {
    return res.status(404).json({ error: 'File not found.' });
  }
  res.json({ file: updated });
});

app.delete('/api/manage/rooms/:slug', auth.requireOwner, (req, res) => {
  const result = storage.deleteRoom(req.params.slug);
  if (!result) {
    return res.status(404).json({ error: 'Room not found.' });
  }
  broadcastToRoom(result.slug, { type: 'room_deleted' });
  res.json({ ok: true, ...result });
});

app.delete('/api/manage/files/:id', auth.requireOwner, (req, res) => {
  const deleted = storage.deleteFileRecord(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'File not found.' });
  }
  if (deleted.roomSlug) {
    broadcastToRoom(deleted.roomSlug, {
      type: 'file_deleted',
      fileId: deleted.id,
    });
  }
  res.json({ ok: true, id: deleted.id });
});

app.post('/api/manage/bulk-delete', auth.requireOwner, (req, res) => {
  const { roomSlugs = [], fileIds = [] } = req.body || {};
  let deletedRooms = 0;
  let deletedFiles = 0;

  for (const slug of roomSlugs) {
    const result = storage.deleteRoom(slug);
    if (result) {
      deletedRooms += 1;
      broadcastToRoom(result.slug, { type: 'room_deleted' });
    }
  }

  for (const id of fileIds) {
    const deleted = storage.deleteFileRecord(id);
    if (deleted) {
      deletedFiles += 1;
      if (deleted.roomSlug) {
        broadcastToRoom(deleted.roomSlug, {
          type: 'file_deleted',
          fileId: deleted.id,
        });
      }
    }
  }

  res.json({ ok: true, deletedRooms, deletedFiles });
});

// Multer error handler
app.use((err, _req, res, _next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: `File too large. Max allowed size is ${MAX_FILE_SIZE_MB} MB.`,
    });
  }
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// Serve built React frontend in production (disable caching on index.html)
const CLIENT_DIST = path.resolve(__dirname, '..', 'client', 'dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(
    express.static(CLIENT_DIST, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  let currentSlug = null;
  const isOwner = auth.isAuthenticatedRequest(req);

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'join') {
      const slug = storage.sanitizeSlug(msg.slug);
      if (!slug) return;

      const room = isOwner ? storage.getOrCreateRoom(slug) : storage.getRoomIfExists(slug);
      if (!room) {
        ws.send(JSON.stringify({ type: 'not_found' }));
        return;
      }

      if (currentSlug && wsRooms.has(currentSlug)) {
        wsRooms.get(currentSlug).delete(ws);
        broadcastToRoom(currentSlug, {
          type: 'presence',
          activeUsers: getRoomPeerCount(currentSlug),
        });
      }

      currentSlug = slug;
      if (!wsRooms.has(slug)) wsRooms.set(slug, new Set());
      wsRooms.get(slug).add(ws);

      ws.send(
        JSON.stringify({
          type: 'init',
          room,
          isOwner,
          activeUsers: getRoomPeerCount(slug),
        })
      );

      broadcastToRoom(
        slug,
        {
          type: 'presence',
          activeUsers: getRoomPeerCount(slug),
        },
        ws
      );
      return;
    }

    if (!currentSlug) return;

    // Allow edits only if owner OR this room explicitly allows public read & write
    const activeRoom = storage.getRoomIfExists(currentSlug);
    if (!isOwner && (!activeRoom || !activeRoom.allowPublicEdit)) return;

    if (msg.type === 'code_change') {
      storage.updateRoomCode(currentSlug, msg.code, msg.language);
      broadcastToRoom(
        currentSlug,
        {
          type: 'code_change',
          code: msg.code,
          language: msg.language,
          senderId: msg.senderId,
        },
        ws
      );
    } else if (msg.type === 'lang_change') {
      storage.updateRoomCode(currentSlug, undefined, msg.language);
      broadcastToRoom(
        currentSlug,
        {
          type: 'lang_change',
          language: msg.language,
          senderId: msg.senderId,
        },
        ws
      );
    }
  });

  ws.on('close', () => {
    if (currentSlug && wsRooms.has(currentSlug)) {
      const set = wsRooms.get(currentSlug);
      set.delete(ws);
      if (set.size === 0) {
        wsRooms.delete(currentSlug);
      } else {
        broadcastToRoom(currentSlug, {
          type: 'presence',
          activeUsers: set.size,
        });
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`codrop server listening on http://localhost:${PORT}`);
  if (!auth.isPasswordConfigured()) {
    console.warn('WARNING: No OWNER_PASSWORD_HASH configured. Run: npm run set-password');
  }
});
