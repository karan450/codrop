import { useState, useCallback, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Home from './pages/Home';
import Room from './pages/Room';
import FileShare from './pages/FileShare';
import Manage from './pages/Manage';
import Login from './pages/Login';
import { ToastContainer } from './components/Toast';

function SecretLoginListener() {
  const navigate = useNavigate();
  const location = useLocation();
  const bufferRef = useRef('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        target?.closest?.('.cm-editor')
      ) {
        return;
      }
      if (e.key.length !== 1) return;

      bufferRef.current = (bufferRef.current + e.key.toLowerCase()).slice(-4);
      if (bufferRef.current === 'boss') {
        bufferRef.current = '';
        if (location.pathname !== '/login') {
          navigate('/login', { state: { from: location.pathname } });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, location.pathname]);

  return null;
}

export default function App() {
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  return (
    <BrowserRouter>
      <SecretLoginListener />
      <Routes>
        <Route path="/" element={<Home notify={notify} />} />
        <Route path="/login" element={<Login notify={notify} />} />
        <Route path="/manage" element={<Manage notify={notify} />} />
        <Route path="/f/:id" element={<FileShare notify={notify} />} />
        <Route path="/:slug" element={<Room notify={notify} />} />
      </Routes>
      <ToastContainer toasts={toasts} />
    </BrowserRouter>
  );
}
