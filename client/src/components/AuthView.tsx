import { useState, type FormEvent } from 'react';
import { getApiErrorMessage, login } from '../lib/api';
import type { PublicUser } from '../types/lms';

interface AuthViewProps {
  onSuccess: (user: PublicUser) => void;
}

export function AuthView({ onSuccess }: AuthViewProps) {
  const [cedula, setCedula] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await login(cedula, password);
      onSuccess(result.user);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      {/* Fondo estilizado con halos y patrón geométrico sutil */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px)',
          backgroundSize: '28px 28px'
        }}
      />
      <div className="pointer-events-none absolute -top-40 -left-32 h-96 w-96 rounded-full bg-indigo-600/35 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 -right-32 h-96 w-96 rounded-full bg-cyan-500/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 left-1/3 h-96 w-96 rounded-full bg-blue-600/30 blur-3xl" />

      {/* Tarjeta central de acceso */}
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-xl p-8 sm:p-10 shadow-2xl shadow-black/40 border border-white/25">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200/80 p-2 flex items-center justify-center shadow-lg shadow-indigo-500/20 mb-4">
            <img src="/image.png" alt="EduGane" className="w-full h-full object-contain" />
          </div>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">
            EduGane LMS
          </span>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Iniciar sesión
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Ingresa con tu número de cédula y contraseña
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Número de cédula
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="username"
              required
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
              placeholder="Ej. 1000000000"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Contraseña
            </label>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-60 text-white font-semibold py-3 px-4 text-sm shadow-lg shadow-indigo-500/25 transition cursor-pointer mt-2"
          >
            {loading ? 'Ingresando...' : 'Entrar a EduGane'}
          </button>
        </form>

        <p className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 text-center">
          ¿No tienes acceso? Solicita tu usuario al administrador.
        </p>
      </div>
    </div>
  );
}
