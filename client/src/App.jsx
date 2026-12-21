import { useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Room from './pages/Room';
import FileShare from './pages/FileShare';
import Manage from './pages/Manage';
import Login from './pages/Login';
import { ToastContainer } from './components/Toast';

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
