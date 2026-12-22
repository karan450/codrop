import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import CodeMirror from '@uiw/react-codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { vscodeDark } from '@uiw/codemirror-theme-vscode';
import {
  Copy,
  Check,
  Download,
  X,
  Trash2,
  Link2,
  Image as ImageIcon,
  Eye,
  EyeOff,
  Lock,
  Unlock,
} from 'lucide-react';
import { LANGUAGES, getLanguageConfig } from '../utils/languages';
import { formatBytes, timeAgo, uploadFileWithProgress } from '../utils/format';
import MarkdownPreview from '../components/MarkdownPreview';
import Brand from '../components/Brand';

export default function Room({ notify }) {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('plaintext');
  const [showOnHome, setShowOnHome] = useState(false);
  const [allowPublicEdit, setAllowPublicEdit] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  const canEdit = isOwner || allowPublicEdit;

  const [mdView, setMdView] = useState('split'); // 'edit' | 'split' | 'preview'
  const [files, setFiles] = useState([]);
  const [activeUsers, setActiveUsers] = useState(1);
  const [connected, setConnected] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [draggingOverPage, setDraggingOverPage] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const wsRef = useRef(null);
  const clientIdRef = useRef(Math.random().toString(36).slice(2, 10));
  const suppressNextEmitRef = useRef(false);
  const debounceEmitRef = useRef(null);
  const fileInputRef = useRef(null);
  const codeRef = useRef(code);
  const languageRef = useRef(language);
  const canEditRef = useRef(canEdit);

  codeRef.current = code;
  languageRef.current = language;
  canEditRef.current = canEdit;

  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer = null;
    setLoading(true);
    setNotFound(false);

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(JSON.stringify({ type: 'join', slug }));
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'not_found') {
          setNotFound(true);
          setLoading(false);
          return;
        }

        if (msg.type === 'init') {
          suppressNextEmitRef.current = true;
          const ownerFlag = Boolean(msg.isOwner);
          const publicEditFlag = Boolean(msg.room.allowPublicEdit);
          setIsOwner(ownerFlag);
          setAllowPublicEdit(publicEditFlag);
          setCode(msg.room.code || '');
          setLanguage(msg.room.language || 'plaintext');
          setShowOnHome(Boolean(msg.room.showOnHome));
          setFiles(msg.room.files || []);
          setActiveUsers(msg.activeUsers || 1);
          if (!ownerFlag && !publicEditFlag && msg.room.language === 'markdown') {
            setMdView('preview');
          }
          setLoading(false);
          setTimeout(() => {
            suppressNextEmitRef.current = false;
          }, 0);
        } else if (msg.type === 'code_change') {
          if (msg.senderId === clientIdRef.current) return;
          suppressNextEmitRef.current = true;
          setCode(msg.code ?? '');
          if (msg.language) setLanguage(msg.language);
          setTimeout(() => {
            suppressNextEmitRef.current = false;
          }, 0);
        } else if (msg.type === 'lang_change') {
          if (msg.senderId === clientIdRef.current) return;
          setLanguage(msg.language);
        } else if (msg.type === 'visibility_change') {
          if (typeof msg.showOnHome === 'boolean') setShowOnHome(msg.showOnHome);
          if (typeof msg.allowPublicEdit === 'boolean') {
            setAllowPublicEdit(msg.allowPublicEdit);
          }
        } else if (msg.type === 'presence') {
          setActiveUsers(msg.activeUsers || 1);
        } else if (msg.type === 'file_added') {
          setFiles((prev) => {
            if (prev.some((f) => f.id === msg.file.id)) return prev;
            return [msg.file, ...prev];
          });
        } else if (msg.type === 'file_deleted') {
          setFiles((prev) => prev.filter((f) => f.id !== msg.fileId));
        } else if (msg.type === 'room_deleted') {
          notify('This room was deleted', 'error');
          navigate('/');
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 1500);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (debounceEmitRef.current) clearTimeout(debounceEmitRef.current);
      wsRef.current?.close();
    };
  }, [slug]);

  const emitCode = (nextCode, nextLang = languageRef.current) => {
    if (!canEditRef.current) return;
    if (debounceEmitRef.current) clearTimeout(debounceEmitRef.current);
    debounceEmitRef.current = setTimeout(() => {
      if (wsRef.current?.readyState === 1) {
        wsRef.current.send(
          JSON.stringify({
            type: 'code_change',
            code: nextCode,
            language: nextLang,
            senderId: clientIdRef.current,
          })
        );
      }
    }, 60);
  };

  const handleCodeChange = (val) => {
    if (!canEditRef.current || suppressNextEmitRef.current) return;
    setCode(val);
    emitCode(val);
  };

  const handleLanguageChange = (newLang) => {
    if (!canEdit) return;
    setLanguage(newLang);
    if (wsRef.current?.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          type: 'lang_change',
          language: newLang,
          senderId: clientIdRef.current,
        })
      );
    }
  };

  const handleToggleHome = async () => {
    if (!isOwner) return;
    try {
      const res = await fetch(`/api/manage/rooms/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showOnHome: !showOnHome }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      const next = Boolean(data.room.showOnHome);
      setShowOnHome(next);
      notify(next ? 'Shown on public home' : 'Hidden from public home');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleTogglePublicEdit = async () => {
    if (!isOwner) return;
    try {
      const res = await fetch(`/api/manage/rooms/${slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowPublicEdit: !allowPublicEdit }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      const next = Boolean(data.room.allowPublicEdit);
      setAllowPublicEdit(next);
      notify(next ? 'Public access: Read & Write' : 'Public access: Read-Only');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleCopyRoomUrl = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopiedUrl(true);
    notify('URL copied');
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(true);
    notify('Copied');
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadCode = () => {
    const cfg = getLanguageConfig(language);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.${cfg.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (file, insertIntoMarkdown = false) => {
    if (!file || !canEdit) return;
    try {
      setUploading(true);
      setUploadProgress(0);
      if (!insertIntoMarkdown) setDrawerOpen(true);
      const record = await uploadFileWithProgress(file, slug, setUploadProgress, false);
      notify(`Shared ${file.name}`);

      if (insertIntoMarkdown && record?.id) {
        const snippet = `\n![${record.originalName}](/api/files/${record.id}/raw)\n`;
        const next = `${codeRef.current}${snippet}`;
        setCode(next);
        emitCode(next);
      }
    } catch (err) {
      notify(err.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e) => {
    if (!canEditRef.current || languageRef.current !== 'markdown') return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          const ext = item.type.split('/')[1] || 'png';
          const namedFile = new File([blob], `pasted-${Date.now()}.${ext}`, { type: item.type });
          handleFileUpload(namedFile, true);
          return;
        }
      }
    }
  };

  const handleDeleteFile = async (id) => {
    if (!canEdit) return;
    try {
      const res = await fetch(`/api/files/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete file');
      notify('Removed');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleCopyFileLink = async (id) => {
    const url = `${window.location.origin}/f/${id}`;
    await navigator.clipboard.writeText(url);
    notify('File link copied');
  };

  const handleCopyMarkdownImage = async (file) => {
    const md = `![${file.originalName}](/api/files/${file.id}/raw)`;
    await navigator.clipboard.writeText(md);
    if (canEdit && language === 'markdown') {
      const next = `${code}${code.endsWith('\n') || !code ? '' : '\n'}${md}\n`;
      setCode(next);
      emitCode(next);
      notify('Inserted into Markdown');
    } else {
      notify('Markdown image tag copied');
    }
  };

  const isMarkdown = language === 'markdown';

  const extensions = useMemo(() => {
    const cfg = getLanguageConfig(language);
    const ext = cfg.extension();
    const list = Array.isArray(ext) ? [...ext] : [ext];
    list.push(EditorView.lineWrapping);
    list.push(
      Prec.highest(
        keymap.of([
          {
            key: 'Tab',
            run: (view) => {
              view.dispatch(view.state.replaceSelection('    '));
              return true;
            },
          },
        ])
      )
    );
    return list;
  }, [language]);

  if (notFound) {
    return (
      <div className="bg-obsidian-pure flex min-h-screen flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
        <header className="mx-auto w-full max-w-5xl">
          <Link to="/" className="transition hover:opacity-85">
            <Brand />
          </Link>
        </header>
        <main className="mx-auto w-full max-w-md pb-14">
          <div className="rounded-2xl border border-white/10 bg-[#0B0B0E] p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-white">Room not found</h1>
            <p className="mt-2 font-mono text-xs text-zinc-300">
              /{slug} hasn&apos;t been created yet.
            </p>
            <Link
              to="/"
              className="mt-6 inline-block rounded-xl bg-saffron-500 px-5 py-2.5 text-xs font-bold text-black"
            >
              Back home
            </Link>
          </div>
        </main>
        <div />
      </div>
    );
  }

  return (
    <div
      onPaste={handlePaste}
      onDragOver={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        setDraggingOverPage(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingOverPage(false);
      }}
      onDrop={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        setDraggingOverPage(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
          const autoEmbed = isMarkdown && file.type.startsWith('image/');
          handleFileUpload(file, autoEmbed);
        }
      }}
      className="relative flex h-screen h-dvh flex-col overflow-hidden bg-[#050506]"
    >
      {/* Full-screen Drag & Drop Overlay (Editable rooms only) */}
      <AnimatePresence>
        {draggingOverPage && canEdit && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onDragLeave={() => setDraggingOverPage(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              className="rounded-3xl border border-dashed border-saffron-500/70 bg-saffron-500/[0.06] px-14 py-12 text-center"
            >
              <p className="font-display text-2xl font-bold text-white">
                Drop into <span className="text-saffron-500">/{slug}</span>
              </p>
              <p className="mt-1.5 text-sm text-zinc-400">
                {isMarkdown
                  ? 'Images auto-embed into Markdown • Any file shared live'
                  : 'Everyone here gets it instantly'}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Bar */}
      <header className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#070709] px-3 py-2.5 sm:gap-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
          <Link to="/" className="shrink-0 transition hover:opacity-80">
            <Brand compact />
          </Link>

          <button
            onClick={handleCopyRoomUrl}
            className="flex min-w-0 max-w-[140px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.02] px-2 py-1 font-mono text-xs text-zinc-200 transition hover:border-saffron-500/50 sm:max-w-[240px] sm:gap-2 sm:px-2.5"
            title="Click to copy room URL"
          >
            <span className="text-zinc-300">/</span>
            <span className="truncate">{slug}</span>
            {copiedUrl ? (
              <Check className="h-3 w-3 shrink-0 text-saffron-500" />
            ) : (
              <Copy className="h-3 w-3 shrink-0 text-zinc-300" />
            )}
          </button>

          <div className="hidden items-center gap-1.5 font-mono text-[11px] text-zinc-300 md:flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connected ? 'animate-pulse bg-saffron-500' : 'bg-zinc-600'
              }`}
            />
            <span>{activeUsers} live</span>
            {!loading && !isOwner && (
              <span className={allowPublicEdit ? 'text-saffron-400' : 'text-zinc-400'}>
                • {allowPublicEdit ? 'read & write' : 'read-only'}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Owner Controls: Home Visibility & Public Access Mode */}
          {isOwner && (
            <>
              <button
                onClick={handleTogglePublicEdit}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono text-[11px] transition sm:px-2.5 ${
                  allowPublicEdit
                    ? 'border-saffron-500/50 bg-saffron-500/10 text-saffron-400'
                    : 'border-white/15 text-zinc-300 hover:text-zinc-200'
                }`}
                title="Toggle whether public visitors can edit & upload in this room"
              >
                {allowPublicEdit ? (
                  <Unlock className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {allowPublicEdit ? 'Public: R/W' : 'Public: Read'}
                </span>
              </button>

              <button
                onClick={handleToggleHome}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono text-[11px] transition sm:px-2.5 ${
                  showOnHome
                    ? 'border-saffron-500/50 bg-saffron-500/10 text-saffron-400'
                    : 'border-white/15 text-zinc-300 hover:text-zinc-200'
                }`}
                title="Toggle visibility on public home page"
              >
                {showOnHome ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{showOnHome ? 'Home: Public' : 'Home: Hidden'}</span>
              </button>
            </>
          )}

          {/* Markdown View Toggle */}
          {isMarkdown && (
            <div className="inline-flex rounded-lg border border-white/15 bg-[#0B0B0E] p-0.5">
              {(canEdit ? ['edit', 'split', 'preview'] : ['edit', 'preview']).map((v) => (
                <button
                  key={v}
                  onClick={() => setMdView(v)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                    mdView === v
                      ? 'bg-saffron-500 text-black'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {!canEdit && v === 'edit' ? 'source' : v}
                </button>
              ))}
            </div>
          )}

          {canEdit ? (
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#0B0B0E] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 focus:border-saffron-500 focus:outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id} className="bg-[#0B0B0E] text-zinc-200">
                  {l.label}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 font-mono text-[11px] text-saffron-400">
              {language}
            </span>
          )}

          <button
            onClick={handleCopyCode}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:text-white"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5 text-saffron-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Copy</span>
          </button>

          <button
            onClick={handleDownloadCode}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:text-white"
            title="Download file"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          {(canEdit || files.length > 0) && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setDrawerOpen((v) => !v)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                drawerOpen
                  ? 'bg-saffron-500 text-black'
                  : 'border border-saffron-500/40 bg-saffron-500/10 text-saffron-400 hover:bg-saffron-500/20'
              }`}
            >
              <span>Files</span>
              {files.length > 0 && (
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] ${
                    drawerOpen ? 'bg-black/20 text-black' : 'bg-saffron-500 text-black'
                  }`}
                >
                  {files.length}
                </span>
              )}
            </motion.button>
          )}
        </div>
      </header>

      {/* Main Editor / Viewer */}
      <div
        className={`relative flex min-h-0 flex-1 overflow-hidden ${
          isMarkdown && mdView === 'split' ? 'flex-col md:flex-row' : 'flex-row'
        }`}
      >
        {(!isMarkdown || mdView !== 'preview') && (
          <div
            className={`min-h-0 overflow-hidden ${
              isMarkdown && mdView === 'split'
                ? 'h-1/2 w-full border-b border-white/[0.07] md:h-full md:w-1/2 md:border-b-0 md:border-r'
                : 'h-full flex-1'
            }`}
          >
            <CodeMirror
              value={code}
              height="100%"
              style={{ height: '100%' }}
              theme={vscodeDark}
              extensions={extensions}
              indentWithTab={false}
              editable={canEdit}
              readOnly={!canEdit}
              onChange={handleCodeChange}
              placeholder={
                canEdit
                  ? isMarkdown
                    ? '# Write GitHub Markdown, $E=mc^2$ math, or paste/drop images...'
                    : 'Type or paste anything here. Drag any file onto the screen to share it.'
                  : 'Nothing written here yet.'
              }
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: canEdit,
                highlightActiveLine: canEdit,
                foldGutter: true,
                autocompletion: canEdit && language !== 'plaintext',
                bracketMatching: language !== 'plaintext',
                closeBrackets: language !== 'plaintext',
                indentOnInput: language !== 'plaintext',
              }}
            />
          </div>
        )}

        {isMarkdown && mdView !== 'edit' && (
          <div
            className={
              mdView === 'split'
                ? 'h-1/2 min-h-0 w-full overflow-hidden md:h-full md:w-1/2'
                : 'h-full min-h-0 flex-1 overflow-hidden'
            }
          >
            <MarkdownPreview content={code} />
          </div>
        )}

        <AnimatePresence>
          {drawerOpen && (
            <motion.aside
              initial={{ x: 340, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 340, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="fixed inset-y-0 right-0 z-30 flex w-full max-w-[320px] flex-col border-l border-white/15 bg-[#08080A] shadow-2xl sm:static sm:z-20 sm:w-[320px]"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <span className="font-display text-sm font-bold text-white">Room Files</span>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-md p-1 text-zinc-300 transition hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {canEdit && (
                <div className="p-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload(file, false);
                      e.target.value = '';
                    }}
                  />
                  <button
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    disabled={uploading}
                    className="w-full rounded-xl border border-dashed border-saffron-500/40 bg-saffron-500/[0.04] py-4 text-xs font-semibold text-zinc-200 transition hover:border-saffron-500 hover:bg-saffron-500/10"
                  >
                    {uploading ? `Uploading... ${uploadProgress}%` : '+ Upload or Drop File'}
                  </button>

                  {uploading && (
                    <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${uploadProgress}%` }}
                        className="h-full bg-saffron-500"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex-1 space-y-2 overflow-y-auto px-4 pb-6 pt-3">
                {files.length === 0 ? (
                  <p className="py-10 text-center text-xs text-zinc-400">No files yet</p>
                ) : (
                  <AnimatePresence>
                    {files.map((f) => (
                      <motion.div
                        key={f.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        className="rounded-xl border border-white/15 bg-[#0D0D10] p-3"
                      >
                        <p className="truncate text-xs font-semibold text-white">
                          {f.originalName}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-zinc-300">
                          {formatBytes(f.size)} • {timeAgo(f.createdAt)}
                        </p>

                        <div className="mt-2.5 flex items-center gap-1.5">
                          <a
                            href={`/api/files/${f.id}/download`}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-saffron-500 py-1.5 text-[11px] font-bold text-black transition hover:bg-saffron-400"
                          >
                            <Download className="h-3 w-3" />
                            <span>Download</span>
                          </a>
                          {canEdit && f.mimeType?.startsWith('image/') && (
                            <button
                              onClick={() => handleCopyMarkdownImage(f)}
                              className="rounded-lg border border-white/10 p-1.5 text-zinc-400 transition hover:text-saffron-400"
                              title="Embed/copy as Markdown image"
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleCopyFileLink(f.id)}
                            className="rounded-lg border border-white/10 p-1.5 text-zinc-400 transition hover:text-saffron-400"
                            title="Copy direct link"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              onClick={() => handleDeleteFile(f.id)}
                              className="rounded-lg border border-white/10 p-1.5 text-zinc-300 transition hover:text-red-400"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
