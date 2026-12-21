import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Copy,
  ArrowUpRight,
  Eye,
  EyeOff,
  Download,
  Paperclip,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  sanitizeSlugClient,
  uploadFileWithProgress,
  formatBytes,
  timeAgo,
} from '../utils/format';
import Brand from '../components/Brand';

function getFileExt(name = '') {
  const parts = name.split('.');
  if (parts.length < 2) return 'FILE';
  return parts.pop().slice(0, 6).toUpperCase();
}

export default function Home({ notify }) {
  const navigate = useNavigate();
  const [authLoading, setAuthLoading] = useState(true);
  const [isOwner, setIsOwner] = useState(false);
  const [ownerStats, setOwnerStats] = useState(null);
  const [previewPublic, setPreviewPublic] = useState(false);

  // Public feed state
  const [feed, setFeed] = useState({ rooms: [], files: [] });
  const [feedLoading, setFeedLoading] = useState(true);

  // Owner creator state
  const [mode, setMode] = useState('code'); // 'code' | 'file'
  const [slugInput, setSlugInput] = useState('');
  const [showOnHome, setShowOnHome] = useState(false); // Default OFF
  const [allowPublicEdit, setAllowPublicEdit] = useState(false); // Default Read-Only
  const [creating, setCreating] = useState(false);

  const [isDraggingWindow, setIsDraggingWindow] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const fileInputRef = useRef(null);

  const loadFeed = async () => {
    try {
      setFeedLoading(true);
      const res = await fetch('/api/public/feed');
      const data = await res.json();
      setFeed({ rooms: data.rooms || [], files: data.files || [] });
    } catch {
      // ignore quietly on initial load
    } finally {
      setFeedLoading(false);
    }
  };

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((data) => {
        setIsOwner(Boolean(data.isOwner));
        setOwnerStats(data.stats || null);
      })
      .catch(() => setIsOwner(false))
      .finally(() => setAuthLoading(false));

    loadFeed();
  }, []);

  const handleSignOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setIsOwner(false);
    setPreviewPublic(false);
    notify('Signed out');
  };

  const handleOpenCustomRoom = async (e) => {
    e.preventDefault();
    const clean = sanitizeSlugClient(slugInput);
    if (!clean) {
      notify('Enter a room name (letters, numbers, - or _)', 'error');
      return;
    }
    try {
      setCreating(true);
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: clean, showOnHome, allowPublicEdit }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not create room', 'error');
        return;
      }
      navigate(`/${data.room.slug}`);
    } catch {
      notify('Could not create room', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleInstantRoom = async () => {
    try {
      setCreating(true);
      const res = await fetch('/api/rooms/random', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showOnHome, allowPublicEdit }),
      });
      const data = await res.json();
      if (data.room?.slug) {
        navigate(`/${data.room.slug}`);
      }
    } catch {
      notify('Could not create room', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleFileUpload = async (file) => {
    if (!file || !isOwner) return;
    setMode('file');
    try {
      setUploading(true);
      setProgress(0);
      setUploadedFile(null);
      const record = await uploadFileWithProgress(file, '', setProgress, showOnHome);
      setUploadedFile(record);
      if (showOnHome) loadFeed();
      notify('Link ready');
    } catch (err) {
      notify(err.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const shareUrl = uploadedFile ? `${window.location.origin}/f/${uploadedFile.id}` : '';

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    notify('Copied');
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const showCreator = isOwner && !previewPublic;
  const totalPublic = feed.rooms.length + feed.files.length;

  return (
    <div
      onDragOver={(e) => {
        if (!showCreator) return;
        e.preventDefault();
        setIsDraggingWindow(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingWindow(false);
      }}
      onDrop={(e) => {
        if (!showCreator) return;
        e.preventDefault();
        setIsDraggingWindow(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFileUpload(file);
      }}
      className="bg-obsidian-pure relative flex min-h-screen flex-col justify-between px-4 py-6 sm:px-6 sm:py-8"
    >
      {/* Full-window drag overlay (Owner only) */}
      <AnimatePresence>
        {isDraggingWindow && showCreator && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              className="rounded-3xl border border-dashed border-saffron-500/70 bg-saffron-500/[0.06] px-14 py-12 text-center"
            >
              <p className="font-display text-2xl font-bold text-white">Drop to share</p>
              <p className="mt-1.5 text-sm text-zinc-400">
                {showOnHome ? 'Will be shown on public home' : 'Link-only (hidden from home)'}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Header */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <Brand />

        {!authLoading && (
          <div className="flex flex-wrap items-center justify-end gap-3 font-mono text-[11px] sm:gap-5 sm:text-xs">
            {isOwner ? (
              <>
                <button
                  onClick={() => {
                    setPreviewPublic((v) => !v);
                    if (!previewPublic) loadFeed();
                  }}
                  className="text-zinc-500 transition-colors hover:text-saffron-400"
                >
                  {previewPublic ? 'back to create' : 'public view'}
                </button>
                <Link to="/manage" className="text-zinc-400 transition-colors hover:text-saffron-400">
                  manage
                  {ownerStats ? (
                    <span className="hidden sm:inline"> ({formatBytes(ownerStats.totalBytes)})</span>
                  ) : null}
                </Link>
                <button
                  onClick={handleSignOut}
                  className="text-zinc-600 transition-colors hover:text-zinc-300"
                >
                  sign out
                </button>
              </>
            ) : (
              <Link to="/login" className="text-zinc-600 transition-colors hover:text-saffron-400">
                owner
              </Link>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      {authLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <span className="font-mono text-xs text-zinc-600">Loading...</span>
        </div>
      ) : showCreator ? (
        /* ---------- OWNER LAUNCHPAD ---------- */
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center pb-14">
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="text-center font-display text-4xl font-bold tracking-tight text-white sm:text-5xl"
          >
            Share code or files<span className="text-saffron-500">.</span>
          </motion.h1>

          {/* Clean segmented pill switch */}
          <div className="mt-8 inline-flex rounded-full border border-white/[0.08] bg-[#0B0B0E] p-1">
            {[
              { id: 'code', label: 'Code Room' },
              { id: 'file', label: 'File Drop' },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setMode(tab.id)}
                  className={`relative rounded-full px-5 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'text-black' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="home-mode-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-saffron-500"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-7 w-full">
            <AnimatePresence mode="wait">
              {mode === 'code' ? (
                <motion.div
                  key="code-panel"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  className="flex flex-col items-center"
                >
                  <form onSubmit={handleOpenCustomRoom} className="w-full">
                    <div className="flex items-center rounded-2xl border border-white/10 bg-[#0B0B0E] p-1.5 shadow-2xl transition-all duration-200 focus-within:border-saffron-500/70 focus-within:shadow-saffron-sm">
                      <span className="select-none pl-3 font-mono text-sm text-zinc-500 sm:pl-4">/</span>
                      <input
                        type="text"
                        autoFocus
                        value={slugInput}
                        onChange={(e) => setSlugInput(e.target.value)}
                        placeholder="type-any-room-name"
                        className="min-w-0 w-full bg-transparent px-2 py-3 font-mono text-sm text-white placeholder-zinc-600 focus:outline-none"
                      />
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="submit"
                        disabled={creating}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-saffron-500 px-4 py-3 text-sm font-bold text-black transition-colors hover:bg-saffron-400 disabled:opacity-50 sm:px-5"
                      >
                        <span>Open</span>
                        <ArrowRight className="h-4 w-4" />
                      </motion.button>
                    </div>
                  </form>

                  <button
                    onClick={handleInstantRoom}
                    disabled={creating}
                    className="mt-5 text-xs font-medium text-zinc-500 transition-colors hover:text-saffron-400 disabled:opacity-50"
                  >
                    {creating ? 'Creating room...' : 'or generate a random room →'}
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="file-panel"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload(file);
                      e.target.value = '';
                    }}
                  />
                  <div
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    className="cursor-pointer rounded-2xl border border-dashed border-white/15 bg-[#0B0B0E] px-6 py-11 text-center transition-all hover:border-saffron-500/60 hover:bg-[#0E0E12]"
                  >
                    <p className="text-sm font-semibold text-zinc-200">
                      {uploading ? `Uploading... ${progress}%` : 'Drop any file or click to choose'}
                    </p>
                    <p className="mt-1.5 font-mono text-xs text-zinc-500">
                      Max 500 MB • Instant download link
                    </p>

                    {uploading && (
                      <div className="mx-auto mt-5 h-1 w-48 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${progress}%` }}
                          className="h-full bg-saffron-500"
                        />
                      </div>
                    )}
                  </div>

                  <AnimatePresence>
                    {uploadedFile && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-saffron-500/35 bg-saffron-500/[0.06] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-zinc-300">
                            {uploadedFile.originalName} ({formatBytes(uploadedFile.size)})
                          </p>
                          <p className="truncate font-mono text-xs text-saffron-400">{shareUrl}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            onClick={handleCopyShareUrl}
                            className="rounded-xl bg-saffron-500 px-3 py-2 text-xs font-bold text-black transition hover:bg-saffron-400"
                          >
                            {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            onClick={() => navigate(`/f/${uploadedFile.id}`)}
                            className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-200 transition hover:bg-white/10"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Visibility & Access Toggles (Both Default OFF / Read-Only) */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowOnHome((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] transition ${
                  showOnHome
                    ? 'border-saffron-500/50 bg-saffron-500/10 text-saffron-400'
                    : 'border-white/[0.08] bg-[#0B0B0E] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {showOnHome ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span>{showOnHome ? 'Shown on home' : 'Hidden from home'}</span>
              </button>

              {mode === 'code' && (
                <button
                  type="button"
                  onClick={() => setAllowPublicEdit((v) => !v)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] transition ${
                    allowPublicEdit
                      ? 'border-saffron-500/50 bg-saffron-500/10 text-saffron-400'
                      : 'border-white/[0.08] bg-[#0B0B0E] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {allowPublicEdit ? (
                    <Unlock className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  <span>{allowPublicEdit ? 'Public: Read & Write' : 'Public: Read-Only'}</span>
                </button>
              )}
            </div>
          </div>
        </main>
      ) : (
        /* ---------- PUBLIC / STUDENT FEED ---------- */
        <main className="mx-auto mt-10 w-full max-w-6xl flex-1 pb-20">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              Shared<span className="text-saffron-500">.</span>
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Browse available notes, code, and files.
            </p>
          </div>

          {feedLoading ? (
            <p className="py-20 text-center font-mono text-xs text-zinc-600">Loading...</p>
          ) : totalPublic === 0 ? (
            <div className="mt-10 rounded-2xl border border-white/[0.06] bg-[#09090C] py-20 text-center">
              <p className="font-mono text-xs text-zinc-500">Nothing published here yet.</p>
            </div>
          ) : (
            <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {feed.rooms.map((r) => (
                <motion.div
                  key={`room:${r.slug}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -2 }}
                  className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0B0F] p-4 shadow-lg transition hover:border-saffron-500/45"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/${r.slug}`}
                        className="truncate font-mono text-sm font-bold text-white transition group-hover:text-saffron-400"
                      >
                        /{r.slug}
                      </Link>
                      <span className="shrink-0 rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] font-medium text-saffron-400">
                        {r.language}
                      </span>
                    </div>

                    <Link
                      to={`/${r.slug}`}
                      className="mt-3 block rounded-xl border border-white/[0.05] bg-[#050507] p-3 transition group-hover:border-white/10"
                    >
                      <p className="line-clamp-3 min-h-[3.3rem] font-mono text-[11px] leading-relaxed text-zinc-400">
                        {r.preview || <span className="text-zinc-700">// open room</span>}
                      </p>
                    </Link>

                    {r.filesCount > 0 && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-saffron-500/25 bg-saffron-500/[0.08] px-2.5 py-1 font-mono text-[10px] font-semibold text-saffron-400">
                        <Paperclip className="h-3 w-3" />
                        <span>
                          {r.filesCount} file{r.filesCount > 1 ? 's' : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                    <span className="font-mono text-[11px] text-zinc-600">
                      {timeAgo(r.updatedAt)}
                    </span>
                    <Link
                      to={`/${r.slug}`}
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-zinc-300 transition group-hover:text-saffron-400"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </motion.div>
              ))}

              {feed.files.map((f) => {
                const isImage = f.mimeType?.startsWith('image/');
                const ext = getFileExt(f.originalName);
                return (
                  <motion.div
                    key={`file:${f.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -2 }}
                    className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0B0F] p-4 shadow-lg transition hover:border-saffron-500/45"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/f/${f.id}`}
                          className="truncate text-sm font-bold text-white transition group-hover:text-saffron-400"
                        >
                          {f.originalName}
                        </Link>
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-saffron-400">
                          {formatBytes(f.size)}
                        </span>
                      </div>

                      <Link
                        to={`/f/${f.id}`}
                        className="mt-3 flex h-24 items-center justify-center overflow-hidden rounded-xl border border-white/[0.06] bg-[#050507] transition group-hover:border-white/15"
                      >
                        {isImage ? (
                          <img
                            src={`/api/files/${f.id}/raw`}
                            alt={f.originalName}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="rounded-lg border border-saffron-500/35 bg-saffron-500/10 px-3 py-1 font-mono text-xs font-bold tracking-wider text-saffron-400">
                            .{ext}
                          </span>
                        )}
                      </Link>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                      <span className="font-mono text-[11px] text-zinc-600">
                        {timeAgo(f.createdAt)}
                      </span>
                      <a
                        href={`/api/files/${f.id}/download`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-saffron-500 px-3 py-1 text-[11px] font-bold text-black transition hover:bg-saffron-400"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </a>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </main>
      )}

      <footer className="mx-auto w-full max-w-6xl text-center">
        <p className="font-mono text-[11px] text-zinc-600">
          {showCreator
            ? 'drag & drop a file anywhere to share instantly'
            : 'read-only public view'}
        </p>
      </footer>
    </div>
  );
}
