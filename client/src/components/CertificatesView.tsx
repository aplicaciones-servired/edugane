import { useEffect, useState } from 'react';
import { fetchDashboard, getApiErrorMessage } from '../lib/api';
import type { Certificate } from '../types/lms';
import { CertificateModal } from './CertificateModal';
import { AwardIcon, BookOpenIcon, PrinterIcon } from './Icons';

interface CertificatesViewProps {
  onGoCourses: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function CertificatesView({ onGoCourses, onNotify }: CertificatesViewProps) {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Certificate | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchDashboard()
      .then((res) => setCertificates(res.certificates))
      .catch((err) => onNotify(getApiErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Mis Certificados
        </h1>
        <p className="text-slate-600 text-sm sm:text-base mt-1">
          Cada vez que completes un curso al 100%, tu certificado aparecerá aquí listo para
          descargar o imprimir.
        </p>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
        </div>
      ) : certificates.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mx-auto mb-3">
            <AwardIcon className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-lg text-slate-900">
            Aún no tienes certificados emitidos
          </h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Completa las lecciones y evaluaciones de tus cursos para desbloquear tu primer
            certificado oficial.
          </p>
          <button
            type="button"
            onClick={onGoCourses}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-5 py-2.5 cursor-pointer"
          >
            <BookOpenIcon className="w-4 h-4" />
            <span>Ir a mis cursos</span>
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs flex flex-col justify-between hover:border-indigo-200 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                    <AwardIcon className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    {cert.code}
                  </span>
                </div>
                <h2 className="font-display font-bold text-lg text-slate-900 mt-4">
                  {cert.courseTitle}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Instructor: {cert.instructorName} · Emitido el{' '}
                  {new Date(cert.issuedAt).toLocaleDateString('es-CO')}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelected(cert)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold py-2.5 px-4 transition cursor-pointer"
                >
                  <PrinterIcon className="w-4 h-4" />
                  <span>Ver e imprimir certificado</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && <CertificateModal certificate={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
