import type { Certificate } from '../types/lms';
import { AwardIcon, PrinterIcon, XIcon } from './Icons';

interface CertificateModalProps {
  certificate: Certificate;
  onClose: () => void;
}

export function CertificateModal({ certificate, onClose }: CertificateModalProps) {
  const formattedDate = new Date(certificate.issuedAt).toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl space-y-4 my-6">
        <div className="no-print flex items-center justify-between text-white">
          <span className="text-sm font-semibold">Vista previa de certificado</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow cursor-pointer"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Imprimir / Guardar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              aria-label="Cerrar"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="print-certificate bg-white rounded-3xl p-8 sm:p-12 shadow-2xl border-4 border-indigo-100 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-500" />

          <div className="flex items-center justify-between border-b border-slate-200 pb-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 p-1.5 flex items-center justify-center">
                <img src="/image.png" alt="EduGane" className="w-full h-full object-contain" />
              </div>
              <div>
                <p className="font-display font-bold text-xl text-slate-900">EduGane</p>
                <p className="text-xs text-slate-500">Plataforma de Formación Corporativa</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Código de verificación
              </p>
              <p className="font-mono text-xs font-bold text-indigo-700 mt-0.5">
                {certificate.code}
              </p>
            </div>
          </div>

          <div className="py-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center mx-auto">
              <AwardIcon className="w-8 h-8" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">
              Certificado de Finalización
            </p>
            <p className="text-sm text-slate-500">Se otorga el presente reconocimiento a</p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900">
              {certificate.userName}
            </h2>
            <p className="text-sm text-slate-600 max-w-xl mx-auto">
              Por haber completado satisfactoriamente el 100% de las lecciones y evaluaciones del
              curso:
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold text-indigo-700 pt-1">
              {certificate.courseTitle}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-6 pt-6 border-t border-slate-200 text-sm">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
                Instructor / Facilitador
              </p>
              <p className="font-semibold text-slate-800 mt-1">{certificate.instructorName}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
                Fecha de emisión
              </p>
              <p className="font-semibold text-slate-800 mt-1">{formattedDate}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
