import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, ArrowRight } from 'lucide-react';
import Brand from '../components/Brand';

export default function Login({ notify }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = location.state?.from || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;
    try {
      setSubmitting(true);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Invalid password', 'error');
        return;
      }
      notify('Signed in as owner');
      navigate(from, { replace: true });
    } catch {
      notify('Network error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-obsidian-pure flex min-h-screen flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
      <header className="mx-auto w-full max-w-5xl">
        <Link to="/" className="transition hover:opacity-85">
          <Brand />
        </Link>
      </header>

      <main className="mx-auto w-full max-w-sm pb-16">
        <motion.form
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          onSubmit={handleSubmit}
          className="rounded-2xl border border-white/10 bg-[#0B0B0E] p-7 shadow-2xl"
        >
          <div className="flex items-center gap-2.5 text-saffron-500">
            <Lock className="h-4 w-4" />
            <span className="font-mono text-xs uppercase tracking-wider">Owner Access</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">Verify it&apos;s you.</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Only the owner can create rooms, edit code, or upload files.
          </p>

          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter owner password"
            className="mt-5 w-full rounded-xl border border-white/15 bg-[#050506] px-4 py-3 font-mono text-sm text-white placeholder-zinc-400 focus:border-saffron-500 focus:outline-none"
          />

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={submitting}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-saffron-500 py-3 text-sm font-bold text-black transition hover:bg-saffron-400 disabled:opacity-50"
          >
            <span>{submitting ? 'Verifying...' : 'Unlock'}</span>
            <ArrowRight className="h-4 w-4" />
          </motion.button>
        </motion.form>
      </main>

      <div />
    </div>
  );
}
