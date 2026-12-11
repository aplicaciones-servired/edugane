import { useMemo, useState } from 'react';
import { runViewTransition } from '../lib/viewTransition';
import type { PublicUser } from '../types/lms';
import {
  AwardIcon,
  BookOpenIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CircleIcon,
  DownloadIcon,
  EditIcon,
  FileTextIcon,
  HelpCircleIcon,
  LinkIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  UploadIcon,
  UsersIcon,
  VideoIcon
} from './Icons';

interface GuideViewProps {
  user: PublicUser;
  onGoAdmin: () => void;
  onGoDashboard: () => void;
}

interface ManagerStepMeta {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  summary: string;
  accent: string;
  keywords: string;
}

const MANAGER_STEPS: ManagerStepMeta[] = [
  {
    id: 'paso-1',
    number: '01',
    title: 'Crear un curso desde cero',
    shortTitle: 'Crear curso',
    summary: 'Define título, categoría, nivel, portada y controla si inicia en Borrador o Publicado.',
    accent: 'from-indigo-500 to-blue-600',
    keywords: 'crear curso borrador publicado titulo categoria nivel portada duracion'
  },
  {
    id: 'paso-2',
    number: '02',
    title: 'Agregar módulos, videos, lecturas y exámenes',
    shortTitle: 'Contenido y videos',
    summary: 'Organiza el temario en módulos y añade lecciones de lectura, video, recurso o evaluación.',
    accent: 'from-violet-500 to-purple-600',
    keywords: 'modulo leccion video minio mp4 youtube vimeo recurso pdf lectura examen quiz intentos porcentaje aprobar'
  },
  {
    id: 'paso-3',
    number: '03',
    title: 'Crear usuarios y entender los roles',
    shortTitle: 'Usuarios y roles',
    summary: 'Registra colaboradores por su cédula y asigna el rol correcto: Administrador, Docente o Estudiante.',
    accent: 'from-emerald-500 to-teal-600',
    keywords: 'usuario crear cedula contraseña rol administrador docente instructor estudiante area departamento'
  },
  {
    id: 'paso-4',
    number: '04',
    title: 'Asignar cursos a los estudiantes',
    shortTitle: 'Asignar cursos',
    summary: 'Los estudiantes solo ven los cursos que les asignes. Hazlo desde el curso o desde el usuario.',
    accent: 'from-amber-500 to-orange-600',
    keywords: 'asignar curso estudiante visibilidad matricula filtrar area departamento boton'
  },
  {
    id: 'paso-5',
    number: '05',
    title: 'Revisar evaluaciones y autorizar intentos',
    shortTitle: 'Notas y desbloqueos',
    summary: 'Consulta quién aprobó o reprobó, autoriza intentos adicionales y revisa los certificados.',
    accent: 'from-rose-500 to-pink-600',
    keywords: 'evaluacion nota aprobado reprobado bloqueado autorizar intento extra progreso certificado'
  }
];

const LAUNCH_CHECKLIST = [
  {
    id: 'chk-info',
    label: 'Definí un título claro, categoría, nivel y duración estimada del curso.'
  },
  {
    id: 'chk-modules',
    label: 'Organicé el contenido en módulos ordenados de menor a mayor complejidad.'
  },
  {
    id: 'chk-videos',
    label: 'Subí los videos MP4/WebM o verifiqué los enlaces de YouTube y recursos descargables.'
  },
  {
    id: 'chk-quiz',
    label: 'Configuré la evaluación con el porcentaje mínimo de aprobación y máximo de intentos.'
  },
  {
    id: 'chk-publish',
    label: 'Cambié el estado del curso de Borrador a Publicado.'
  },
  {
    id: 'chk-assign',
    label: 'Asigné el curso a los estudiantes o áreas correspondientes.'
  }
];

const STUDENT_STEPS = [
  {
    number: '01',
    title: 'Ingresa con tu número de cédula',
    description:
      'En la pantalla de inicio escribe tu cédula (sin puntos ni espacios) y la contraseña entregada por tu docente o administrador.',
    tip: 'Si olvidaste tu clave, solicita al administrador o docente crear una nueva contraseña desde Usuarios y Asignaciones.'
  },
  {
    number: '02',
    title: 'Abre tus cursos asignados en Mi Aprendizaje',
    description:
      'Solo verás los cursos en los que fuiste matriculado. Haz clic en Continuar o Iniciar curso para abrir el reproductor de lecciones.',
    tip: 'Si no aparece un curso que esperabas, pídele a tu docente que verifique la asignación a tu usuario.'
  },
  {
    number: '03',
    title: 'Completa las lecciones y presenta los exámenes',
    description:
      'Mira los videos, lee los documentos y marca cada lección completada. En los cuestionarios verás el puntaje mínimo para aprobar y los intentos disponibles.',
    tip: 'Si agotas los intentos permitidos, el examen se bloqueará temporalmente hasta que tu docente autorice un nuevo intento.'
  },
  {
    number: '04',
    title: 'Descarga o imprime tu certificado',
    description:
      'Al completar el 100% de las lecciones del curso, el sistema genera automáticamente tu certificado oficial en la pestaña Certificados.',
    tip: 'Cada certificado incluye un código único de verificación y botón para imprimir o guardar en PDF.'
  }
];

const FAQS = [
  {
    id: 'faq-hidden-courses',
    question: '¿Por qué un estudiante inicia sesión y no ve ningún curso?',
    answer:
      'Por seguridad y orden, EduGane solo muestra a cada estudiante los cursos que tiene asignados y que además estén en estado Publicado. Verifica dos cosas en Gestión Docente: 1) que el curso no siga en Borrador, y 2) que el estudiante esté marcado en el botón Asignar del curso (o desde su fila en Usuarios y Asignaciones).',
    keywords: 'no ve cursos vacio estudiante asignacion borrador publicado'
  },
  {
    id: 'faq-blocked-quiz',
    question: '¿Qué hago cuando un estudiante se queda sin intentos en un examen?',
    answer:
      'Ve a Gestión Docente → pestaña Evaluaciones. Filtra por el estado "Bloqueado" o busca al estudiante por cédula o nombre. Haz clic en "+ Autorizar intento" junto al registro correspondiente; de inmediato el estudiante recuperará un intento adicional en ese examen.',
    keywords: 'bloqueado intentos examen quiz autorizar desbloquear docente'
  },
  {
    id: 'faq-video-storage',
    question: '¿Se ve la dirección interna del servidor de videos? ¿Qué formatos soporta?',
    answer:
      'No. Al subir un video desde tu computador en Editar contenido, EduGane lo almacena en el repositorio seguro y reproduce el streaming a través de una sesión autenticada sin exponer URLs internas en la interfaz ni al estudiante. Acepta MP4, WebM y MOV hasta 250 MB, o enlaces de YouTube/Vimeo si prefieres video externo.',
    keywords: 'video minio url seguridad mp4 webm mov 250 youtube'
  },
  {
    id: 'faq-roles',
    question: '¿Qué diferencia hay entre Administrador y Docente al crear usuarios?',
    answer:
      'Tanto el Administrador como el Docente pueden crear cursos, editar lecciones, revisar evaluaciones, autorizar intentos, crear usuarios Estudiantes o Docentes y asignar cursos. Sin embargo, solo el Administrador puede crear, modificar o eliminar otros usuarios con rol Administrador.',
    keywords: 'rol administrador docente instructor permisos crear usuarios'
  },
  {
    id: 'faq-certificate',
    question: '¿Cuándo recibe el certificado un estudiante?',
    answer:
      'El certificado se emite automáticamente en el instante en que el estudiante completa el 100% de las lecciones del curso (incluyendo aprobar los cuestionarios obligatorios). Puede consultarlo y guardarlo en PDF desde la sección Certificados.',
    keywords: 'certificado pdf completar curso porcentaje'
  },
  {
    id: 'faq-pdf',
    question: '¿Puedo descargar o compartir esta guía en PDF con mi equipo?',
    answer:
      'Sí. Haz clic en el botón "Imprimir / Guardar PDF" en la parte superior de esta página y selecciona "Guardar como PDF" como destino de impresión. La vista ocultará automáticamente botones y menús para entregarte un manual limpio.',
    keywords: 'pdf imprimir descargar manual compartir guia'
  }
];

export function GuideView({ user, onGoAdmin, onGoDashboard }: GuideViewProps) {
  const canManage = user.role === 'admin' || user.role === 'instructor';
  const [guideMode, setGuideMode] = useState<'manager' | 'student'>(
    canManage ? 'manager' : 'student'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [checkedItems, setCheckedItems] = useState<string[]>([]);
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQS[0].id);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleStepIds = useMemo(() => {
    if (!normalizedQuery) return new Set(MANAGER_STEPS.map((s) => s.id));
    const matches = MANAGER_STEPS.filter(
      (s) =>
        s.title.toLowerCase().includes(normalizedQuery) ||
        s.summary.toLowerCase().includes(normalizedQuery) ||
        s.keywords.toLowerCase().includes(normalizedQuery)
    ).map((s) => s.id);
    return new Set(matches);
  }, [normalizedQuery]);

  const filteredStudentSteps = useMemo(() => {
    if (!normalizedQuery) return STUDENT_STEPS;
    return STUDENT_STEPS.filter(
      (s) =>
        s.title.toLowerCase().includes(normalizedQuery) ||
        s.description.toLowerCase().includes(normalizedQuery) ||
        s.tip.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const filteredFaqs = useMemo(() => {
    if (!normalizedQuery) return FAQS;
    return FAQS.filter(
      (f) =>
        f.question.toLowerCase().includes(normalizedQuery) ||
        f.answer.toLowerCase().includes(normalizedQuery) ||
        f.keywords.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const toggleCheck = (id: string) => {
    setCheckedItems((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const checklistPercent = Math.round((checkedItems.length / LAUNCH_CHECKLIST.length) * 100);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white p-6 sm:p-10 shadow-xl">
        <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-amber-400/15 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-indigo-100">
              <SparklesIcon className="w-4 h-4 text-amber-300" />
              <span>Manual interactivo del Campus EduGane</span>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 p-2 flex items-center justify-center shrink-0">
                <img src="/image.png" alt="EduGane" className="w-full h-full object-contain" />
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                Guía paso a paso para crear cursos y gestionar tu equipo
              </h1>
            </div>

            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Aprende en minutos cómo estructurar cursos, subir videos de forma segura, configurar
              evaluaciones con límite de intentos, registrar usuarios por cédula y asignar cursos a
              cada estudiante.
            </p>
          </div>

          <div className="no-print flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
            {canManage ? (
              <button
                type="button"
                onClick={onGoAdmin}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm px-5 py-3 shadow-lg transition cursor-pointer"
              >
                <SettingsIcon className="w-4 h-4" />
                <span>Ir a Gestión Docente</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoDashboard}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm px-5 py-3 shadow-lg transition cursor-pointer"
              >
                <BookOpenIcon className="w-4 h-4" />
                <span>Ir a Mi Aprendizaje</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm px-5 py-3 transition cursor-pointer"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Imprimir / Guardar PDF</span>
            </button>
          </div>
        </div>

        {/* Controles: Selector de modo + Buscador */}
        <div className="no-print relative z-10 mt-7 pt-6 border-t border-white/10 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {canManage ? (
            <div className="inline-flex rounded-2xl bg-slate-900/70 border border-white/10 p-1 gap-1 self-start">
              <button
                type="button"
                onClick={() => runViewTransition(() => setGuideMode('manager'))}
                className={`relative z-0 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  guideMode === 'manager'
                    ? 'text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {guideMode === 'manager' && (
                  <span
                    aria-hidden="true"
                    className="guide-mode-pill absolute inset-0 -z-10 rounded-xl bg-white shadow-xs"
                  />
                )}
                <SettingsIcon className="w-4 h-4" />
                <span>Guía Docentes y Admin</span>
              </button>
              <button
                type="button"
                onClick={() => runViewTransition(() => setGuideMode('student'))}
                className={`relative z-0 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  guideMode === 'student'
                    ? 'text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {guideMode === 'student' && (
                  <span
                    aria-hidden="true"
                    className="guide-mode-pill absolute inset-0 -z-10 rounded-xl bg-white shadow-xs"
                  />
                )}
                <BookOpenIcon className="w-4 h-4" />
                <span>Guía para Estudiantes</span>
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-indigo-100">
              <BookOpenIcon className="w-4 h-4 text-amber-300" />
              <span>Guía rápida del Estudiante</span>
            </div>
          )}

          <div className="relative flex-1 max-w-md">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar en la guía (ej: video, intentos, cédula, asignar)..."
              className="w-full rounded-xl bg-white/10 border border-white/20 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:bg-white/15"
            />
          </div>
        </div>
      </section>

      {guideMode === 'manager' && canManage ? (
        <>
          {/* Mapa visual rápido en 5 pasos */}
          {!normalizedQuery && (
            <section className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {MANAGER_STEPS.map((step) => (
                <a
                  key={step.id}
                  href={`#${step.id}`}
                  className="group rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs hover:border-indigo-300 hover:shadow-md transition flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br ${step.accent} text-white text-xs font-extrabold shadow-xs`}
                    >
                      {step.number}
                    </span>
                    <span className="text-[11px] font-semibold text-indigo-600 opacity-0 group-hover:opacity-100 transition">
                      Ir al paso →
                    </span>
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-sm text-slate-900 group-hover:text-indigo-700">
                      {step.shortTitle}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{step.summary}</p>
                  </div>
                </a>
              ))}
            </section>
          )}

          {/* Layout de 2 columnas: Índice lateral + Contenido paso a paso */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Índice pegajoso */}
            <aside className="no-print lg:col-span-3 lg:sticky lg:top-24 space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Contenido de esta guía
                </p>
                <nav className="space-y-1">
                  {MANAGER_STEPS.map((step) => (
                    <a
                      key={step.id}
                      href={`#${step.id}`}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition"
                    >
                      <span className="text-xs font-bold text-indigo-600">{step.number}</span>
                      <span className="truncate">{step.shortTitle}</span>
                    </a>
                  ))}
                  <a
                    href="#checklist-lanzamiento"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 transition"
                  >
                    <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">Lista de verificación</span>
                  </a>
                  <a
                    href="#preguntas-frecuentes"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition"
                  >
                    <HelpCircleIcon className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="truncate">Preguntas frecuentes</span>
                  </a>
                </nav>
              </div>

              <div className="rounded-2xl bg-indigo-50 border border-indigo-100 p-4 space-y-2">
                <p className="text-xs font-bold text-indigo-900">Flujo recomendado</p>
                <p className="text-xs text-indigo-800 leading-relaxed">
                  1) Crea el curso en Borrador → 2) Carga módulos, videos y examen → 3) Publícalo →
                  4) Asígnalo a tus estudiantes.
                </p>
              </div>
            </aside>

            {/* Pasos detallados */}
            <div className="lg:col-span-9 space-y-6">
              {visibleStepIds.size === 0 && (
                <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
                  <p className="font-display font-bold text-slate-900">
                    No encontramos pasos que coincidan con “{searchQuery}”
                  </p>
                  <p className="text-sm text-slate-500">
                    Prueba con palabras como “curso”, “video”, “cédula”, “intentos” o limpia el
                    buscador.
                  </p>
                </div>
              )}

              {/* PASO 1 */}
              {visibleStepIds.has('paso-1') && (
                <article
                  id="paso-1"
                  className="print-card scroll-mt-24 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xs space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-display font-extrabold text-sm flex items-center justify-center shadow-sm">
                        01
                      </span>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                          Gestión Docente → Crear curso
                        </p>
                        <h2 className="font-display text-xl font-bold text-slate-900">
                          Crear un curso desde cero
                        </h2>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    Ingresa a <strong>Gestión Docente</strong> en el menú superior y presiona el
                    botón azul <strong>+ Crear curso</strong>. Completa la ficha principal del
                    curso:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-1">
                      <p className="font-bold text-slate-900">Título y subtítulo</p>
                      <p className="text-xs text-slate-600">
                        Usa un título concreto (ej: <em>Inducción Corporativa 2026</em>) y un
                        subtítulo corto explicando qué aprenderá el colaborador.
                      </p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-1">
                      <p className="font-bold text-slate-900">Categoría, nivel y portada</p>
                      <p className="text-xs text-slate-600">
                        Elige un área o categoría, nivel (Básico, Intermedio o Avanzado), duración
                        total en minutos y el degradado visual de la tarjeta.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                        Estado: Borrador
                      </p>
                      <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                        Ideal mientras construyes módulos, subes videos y pruebas el examen. Los
                        estudiantes aún no lo verán aunque ya esté asignado.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                        Estado: Publicado
                      </p>
                      <p className="text-xs text-emerald-900/90 mt-1 leading-relaxed">
                        Cuando termines, pulsa <strong>Publicar</strong> en la tarjeta del curso
                        para que los estudiantes asignados puedan tomarlo de inmediato.
                      </p>
                    </div>
                  </div>
                </article>
              )}

              {/* PASO 2 */}
              {visibleStepIds.has('paso-2') && (
                <article
                  id="paso-2"
                  className="print-card scroll-mt-24 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xs space-y-5"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white font-display font-extrabold text-sm flex items-center justify-center shadow-sm">
                      02
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-violet-600">
                        Cursos y Contenido → Editar contenido
                      </p>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        Agregar módulos, videos, lecturas y exámenes
                      </h2>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    En la pestaña <strong>Cursos y Contenido</strong>, haz clic en{' '}
                    <strong>Editar contenido</strong>. Primero agrega uno o más{' '}
                    <strong>Módulos</strong> (capítulos) y dentro de cada módulo crea las{' '}
                    <strong>Lecciones</strong> según el tipo que necesites:
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                      <div className="inline-flex items-center gap-2 text-indigo-700 font-bold text-sm">
                        <FileTextIcon className="w-4 h-4" />
                        <span>1. Lectura</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Texto formativo, normas o guías escritas con soporte para encabezados,
                        listas y notas destacadas.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                      <div className="inline-flex items-center gap-2 text-violet-700 font-bold text-sm">
                        <VideoIcon className="w-4 h-4" />
                        <span>2. Video (Archivo seguro o YouTube/Vimeo)</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                          <UploadIcon className="w-3.5 h-3.5 text-violet-600" /> Subir archivo:
                        </span>{' '}
                        MP4, WebM o MOV hasta <strong>250 MB</strong> (la plataforma protege la ruta
                        interna del almacenamiento). O{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                          <LinkIcon className="w-3.5 h-3.5 text-violet-600" /> pegar enlace
                        </span>{' '}
                        de YouTube/Vimeo.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                      <div className="inline-flex items-center gap-2 text-emerald-700 font-bold text-sm">
                        <DownloadIcon className="w-4 h-4" />
                        <span>3. Recurso descargable</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Enlaza manuales PDF, formatos o presentaciones externas con un botón claro de
                        descarga para el estudiante.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 space-y-2">
                      <div className="inline-flex items-center gap-2 text-rose-700 font-bold text-sm">
                        <HelpCircleIcon className="w-4 h-4" />
                        <span>4. Evaluación / Examen</span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        Configura el <strong>porcentaje mínimo para aprobar</strong> (ej. 70% u 80%)
                        y el <strong>máximo de intentos permitidos</strong> (ej. 2 intentos). Agrega
                        preguntas de opción múltiple marcando la respuesta correcta.
                      </p>
                    </div>
                  </div>
                </article>
              )}

              {/* PASO 3 */}
              {visibleStepIds.has('paso-3') && (
                <article
                  id="paso-3"
                  className="print-card scroll-mt-24 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xs space-y-5"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-display font-extrabold text-sm flex items-center justify-center shadow-sm">
                      03
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                        Usuarios y Asignaciones → Nuevo usuario
                      </p>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        Crear usuarios e ingreso por cédula
                      </h2>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    En EduGane no existe autoregistro abierto: solo el{' '}
                    <strong>Administrador</strong> o el <strong>Docente</strong> crean cuentas.
                    Cada persona inicia sesión usando su <strong>número de cédula</strong> (sin
                    puntos ni guiones) y la contraseña asignada.
                  </p>

                  <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-1">
                    <p className="text-xs font-bold text-emerald-900">
                      Nombres en MAYÚSCULAS, catálogo de Áreas y Excel (Admin)
                    </p>
                    <p className="text-xs text-emerald-900/85 leading-relaxed">
                      Para mantener la base ordenada, todos los <strong>nombres y áreas</strong> se
                      estandarizan en MAYÚSCULAS. Al crear manualmente solo podrás elegir entre las
                      áreas creadas en <strong>Gestionar áreas</strong> (evitando duplicados). Si
                      usas <strong>Importar Excel</strong>, su clave automática será{' '}
                      <strong>CV + los 3 últimos dígitos de su cédula</strong> (ej. 1001060235 →{' '}
                      <code>CV235</code>).
                    </p>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-bold">Rol</th>
                          <th className="py-3 px-4 font-bold">Qué puede hacer</th>
                          <th className="py-3 px-4 font-bold">Restricción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        <tr>
                          <td className="py-3 px-4 font-bold text-indigo-700">Administrador</td>
                          <td className="py-3 px-4">
                            Control total: cursos, videos, evaluaciones, asignaciones y creación de
                            todos los roles.
                          </td>
                          <td className="py-3 px-4 text-slate-500">Sin restricciones.</td>
                        </tr>
                        <tr>
                          <td className="py-3 px-4 font-bold text-emerald-700">Docente</td>
                          <td className="py-3 px-4">
                            Crea y edita cursos, crea usuarios (Estudiantes y Docentes), asigna
                            cursos y autoriza intentos de examen.
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            No puede crear ni eliminar cuentas Administrador.
                          </td>
                        </tr>
                        <tr>
                          <td className="py-3 px-4 font-bold text-slate-800">Estudiante</td>
                          <td className="py-3 px-4">
                            Accede solo a sus cursos asignados, ve lecciones, presenta evaluaciones
                            y descarga certificados.
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            No ve catálogo no asignado ni el panel docente.
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </article>
              )}

              {/* PASO 4 */}
              {visibleStepIds.has('paso-4') && (
                <article
                  id="paso-4"
                  className="print-card scroll-mt-24 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xs space-y-5"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-display font-extrabold text-sm flex items-center justify-center shadow-sm">
                      04
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
                        Visibilidad controlada
                      </p>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        Asignar cursos a estudiantes de forma rápida
                      </h2>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    Para mantener la capacitación ordenada, un estudiante{' '}
                    <strong>únicamente ve los cursos que tiene asignados</strong>. Puedes hacerlo de
                    dos maneras igual de rápidas:
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                        <UsersIcon className="w-4 h-4 text-amber-700" />
                        <span>Opción A: Desde el curso (recomendada para grupos)</span>
                      </div>
                      <ol className="text-xs text-slate-700 space-y-1.5 list-decimal list-inside leading-relaxed">
                        <li>
                          Ve a <strong>Cursos y Contenido</strong> y pulsa el botón{' '}
                          <strong>Asignar</strong> del curso.
                        </li>
                        <li>Filtra por departamento/área o busca por nombre o cédula.</li>
                        <li>
                          Marca los estudiantes (o usa <strong>Seleccionar visibles</strong>) y
                          guarda.
                        </li>
                      </ol>
                    </div>

                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                        <EditIcon className="w-4 h-4 text-indigo-600" />
                        <span>Opción B: Desde el usuario (al ingresar alguien nuevo)</span>
                      </div>
                      <ol className="text-xs text-slate-700 space-y-1.5 list-decimal list-inside leading-relaxed">
                        <li>
                          Al crear el usuario puedes marcar de una vez sus cursos iniciales en el
                          mismo formulario.
                        </li>
                        <li>
                          Si ya existe, entra a <strong>Usuarios y Asignaciones</strong> y pulsa{' '}
                          <strong>Asignar cursos</strong> en su fila.
                        </li>
                      </ol>
                    </div>
                  </div>
                </article>
              )}

              {/* PASO 5 */}
              {visibleStepIds.has('paso-5') && (
                <article
                  id="paso-5"
                  className="print-card scroll-mt-24 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xs space-y-5"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-white font-display font-extrabold text-sm flex items-center justify-center shadow-sm">
                      05
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
                        Evaluaciones y Avance de Estudiantes
                      </p>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        Ver aprobados, reprobados y autorizar nuevos intentos
                      </h2>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    En la pestaña <strong>Evaluaciones</strong> ves en tiempo real el rendimiento de
                    cada estudiante en cada cuestionario. El menú superior incluso te mostrará un
                    contador rojo cuando existan exámenes bloqueados esperando autorización.
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                      <span className="inline-block font-bold text-emerald-700">Aprobado</span>
                      <p className="text-emerald-900/80 mt-1">
                        Alcanzó o superó el porcentaje mínimo exigido.
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <span className="inline-block font-bold text-amber-800">Reprobado</span>
                      <p className="text-amber-900/80 mt-1">
                        No alcanzó la nota mínima, pero aún tiene intentos disponibles.
                      </p>
                    </div>
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                      <span className="inline-block font-bold text-rose-700">Bloqueado</span>
                      <p className="text-rose-900/80 mt-1">
                        Agotó todos sus intentos. Requiere autorización del docente.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <span className="inline-block font-bold text-slate-700">Pendiente</span>
                      <p className="text-slate-600 mt-1">
                        El estudiante asignado todavía no presenta la evaluación.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-indigo-950">
                        ¿Cómo habilitar otro intento a un estudiante bloqueado?
                      </p>
                      <p className="text-xs text-indigo-900/80">
                        En la fila con estado <strong>Bloqueado</strong> (o Reprobado) haz clic en el
                        botón{' '}
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 text-white px-2 py-0.5 font-semibold">
                          <PlusIcon className="w-3 h-3" /> Autorizar intento
                        </span>{' '}
                        para sumar +1 oportunidad al instante.
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-800 shrink-0">
                      <AwardIcon className="w-4 h-4 text-indigo-600" />
                      <span>Ver avances en “Avance de Estudiantes”</span>
                    </div>
                  </div>
                </article>
              )}

              {/* Checklist interactivo */}
              <section
                id="checklist-lanzamiento"
                className="print-card scroll-mt-24 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Checklist rápido antes de lanzar tu curso
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Marca cada paso conforme lo completes para asegurarte de que no falte nada.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-bold text-indigo-700">
                      {checkedItems.length}/{LAUNCH_CHECKLIST.length} listos ({checklistPercent}%)
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-600 to-emerald-500 transition-all duration-300"
                    style={{ width: `${checklistPercent}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {LAUNCH_CHECKLIST.map((item) => {
                    const checked = checkedItems.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleCheck(item.id)}
                        className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                          checked
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:border-indigo-200'
                        }`}
                      >
                        {checked ? (
                          <CheckCircleIcon className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <CircleIcon className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <span className={`text-xs sm:text-sm leading-snug ${checked ? 'line-through opacity-80' : ''}`}>
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </>
      ) : (
        /* Modo Estudiantes */
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredStudentSteps.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl bg-white border border-slate-200 p-8 text-center">
              <p className="font-display font-bold text-slate-900">
                No hay coincidencias para “{searchQuery}”
              </p>
            </div>
          ) : (
            filteredStudentSteps.map((step) => (
              <article
                key={step.number}
                className="print-card rounded-3xl bg-white border border-slate-200 p-6 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-600 text-white font-display font-extrabold text-xs">
                    {step.number}
                  </span>
                  <h2 className="font-display text-lg font-bold text-slate-900">{step.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{step.description}</p>
                </div>
                <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 px-4 py-3 text-xs text-indigo-900">
                  <strong>Consejo:</strong> {step.tip}
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* Preguntas Frecuentes */}
      <section
        id="preguntas-frecuentes"
        className="print-card scroll-mt-24 rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <HelpCircleIcon className="w-5 h-5 text-indigo-600" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            Preguntas frecuentes (solución rápida)
          </h2>
        </div>

        {filteredFaqs.length === 0 ? (
          <p className="text-sm text-slate-500">
            No se encontraron preguntas frecuentes para “{searchQuery}”.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id || Boolean(normalizedQuery);
              return (
                <div key={faq.id} className="bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen && !normalizedQuery ? null : faq.id)}
                    className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50 transition cursor-pointer"
                  >
                    <span className="font-semibold text-sm text-slate-900">{faq.question}</span>
                    <ChevronDownIcon
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-indigo-600' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50/60 border-t border-slate-100 pt-3">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
