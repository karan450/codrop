import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Download, Copy, Check, Eye, EyeOff } from 'lucide-react';
import { formatBytes, timeAgo } from '../utils/format';
import Brand from '../components/Brand';

export default function FileShare({ notify }) {
  const { id } = useParams();
  const [file, setFile] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/files/${id}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'File not found');
        if (active) {
          setFile(data.file);
          setIsOwner(Boolean(data.isOwner));
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    notify('Link copied');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleToggleHome = async () => {
    if (!file || !isOwner) return;
    try {
      const res = await fetch(`/api/manage/files/${file.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showOnHome: !file.showOnHome }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setFile(data.file);
      notify(data.file.showOnHome ? 'Shown on public home' : 'Hidden from public home');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="bg-obsidian-pure relative flex min-h-screen flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <Link to="/" className="transition hover:opacity-85">
          <Brand />
        </Link>
        {isOwner && file && (
          <button
            onClick={handleToggleHome}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] transition ${
              file.showOnHome
                ? 'border-saffron-500/50 bg-saffron-500/10 text-saffron-400'
                : 'border-white/10 bg-[#0B0B0E] text-zinc-400 hover:text-white'
            }`}
          >
            {file.showOnHome ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            <span>{file.showOnHome ? 'Home: Public' : 'Home: Hidden'}</span>
          </button>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-md flex-col items-center pb-14">
        {loading ? (
          <p className="font-mono text-xs text-zinc-400">Loading...</p>
        ) : error ? (
          <div className="w-full rounded-2xl border border-white/15 bg-[#0B0B0E] p-8 text-center">
            <h1 className="font-display text-xl font-bold text-white">File unavailable</h1>
            <p className="mt-2 text-sm text-zinc-400">{error}</p>
            <Link
              to="/"
              className="mt-6 inline-block rounded-xl bg-saffron-500 px-5 py-2.5 text-xs font-bold text-black"
            >
              Back home
            </Link>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="w-full rounded-2xl border border-white/10 bg-[#0B0B0E] p-8 shadow-2xl"
          >
            {file.mimeType?.startsWith('image/') && (
              <img
                src={`/api/files/${file.id}/raw`}
                alt={file.originalName}
                className="mb-5 max-h-56 w-full rounded-xl border border-white/10 bg-[#050506] object-contain"
              />
            )}
            <p className="font-mono text-xs text-saffron-400">{formatBytes(file.size)}</p>
            <h1 className="mt-2 break-all font-display text-2xl font-bold text-white">
              {file.originalName}
            </h1>
            <p className="mt-1.5 font-mono text-xs text-zinc-400">
              {timeAgo(file.createdAt)} • {file.downloads || 0} downloads
            </p>

            <div className="mt-7 flex flex-col gap-2.5">
              <motion.a
                whileTap={{ scale: 0.98 }}
                href={`/api/files/${file.id}/download`}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-saffron-500 py-3.5 text-sm font-bold text-black transition hover:bg-saffron-400"
              >
                <Download className="h-4 w-4" />
                <span>Download</span>
              </motion.a>

              <button
                onClick={handleCopy}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 py-3 text-xs font-semibold text-zinc-300 transition hover:border-white/20 hover:text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-saffron-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy link'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </main>

      <div />
    </div>
  );
}
