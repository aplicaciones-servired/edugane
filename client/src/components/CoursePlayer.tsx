import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  completeLesson,
  enrollInCourse,
  fetchCourseDetail,
  getApiErrorMessage,
  getVideoStreamProxyUrl
} from '../lib/api';
import { runViewTransition } from '../lib/viewTransition';
import type {
  CourseDetailResponse,
  Lesson,
  LessonType,
  QuizSubmitResponse
} from '../types/lms';
import { CertificateModal } from './CertificateModal';
import {
  AwardIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleIcon,
  ClockIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  HelpCircleIcon,
  SidebarIcon,
  VideoIcon
} from './Icons';
import { QuizRunner } from './QuizRunner';

interface CoursePlayerProps {
  courseId: string;
  initialLessonId?: string;
  onBack: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const LESSON_TYPE_LABEL: Record<LessonType, string> = {
  reading: 'Lectura',
  video: 'Video',
  resource: 'Recurso',
  quiz: 'Evaluación'
};

function LessonTypeIcon({ type, className = 'w-4 h-4' }: { type: LessonType; className?: string }) {
  switch (type) {
    case 'video':
      return <VideoIcon className={className} />;
    case 'resource':
      return <DownloadIcon className={className} />;
    case 'quiz':
      return <HelpCircleIcon className={className} />;
    default:
      return <FileTextIcon className={className} />;
  }
}

function getVideoEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.pathname.startsWith('/embed/')) return url;
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.split('/')[2];
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
      const id = parsed.searchParams.get('v');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace('/', '');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (parsed.hostname.includes('vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean).pop();
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

function renderFormattedText(content: string): ReactNode {
  const lines = content.split('\n');
  const elements: ReactNode[] = [];
  let listBuffer: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listBuffer.length === 0) return;
    elements.push(
      <ul key={`${keyPrefix}-ul`}>
        {listBuffer.map((item, idx) => (
          <li key={idx}>{renderInlineBoldAndCode(item)}</li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }
    if (line.startsWith('## ')) {
      flushList(`h2-${idx}`);
      elements.push(<h2 key={`h2-${idx}`}>{line.slice(3)}</h2>);
      return;
    }
    if (line.startsWith('### ')) {
      flushList(`h3-${idx}`);
      elements.push(<h3 key={`h3-${idx}`}>{line.slice(4)}</h3>);
      return;
    }
    if (line.startsWith('> ')) {
      flushList(`bq-${idx}`);
      elements.push(<blockquote key={`bq-${idx}`}>{renderInlineBoldAndCode(line.slice(2))}</blockquote>);
      return;
    }
    if (line.startsWith('- ')) {
      listBuffer.push(line.slice(2));
      return;
    }
    flushList(`p-${idx}`);
    elements.push(<p key={`p-${idx}`}>{renderInlineBoldAndCode(line)}</p>);
  });

  flushList('end');
  return <div className="lesson-prose">{elements}</div>;
}

function renderInlineBoldAndCode(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export function CoursePlayer({
  courseId,
  initialLessonId,
  onBack,
  onNotify
}: CoursePlayerProps) {
  const [detail, setDetail] = useState<CourseDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(initialLessonId ?? null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});
  const [completing, setCompleting] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);
  const [useStreamProxy, setUseStreamProxy] = useState(false);
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);

  useEffect(() => {
    setUseStreamProxy(false);
    setVideoLoadFailed(false);
  }, [activeLessonId]);

  const loadCourse = async (preferredLessonId?: string) => {
    setLoading(true);
    try {
      const res = await fetchCourseDetail(courseId);
      setDetail(res);

      const flat = res.modules.flatMap((m) => m.lessons);
      const target =
        (preferredLessonId && flat.find((l) => l.id === preferredLessonId)?.id) ||
        (res.enrollment?.lastLessonId &&
          flat.find((l) => l.id === res.enrollment?.lastLessonId)?.id) ||
        flat.find((l) => !l.completed)?.id ||
        flat[0]?.id ||
        null;

      setActiveLessonId(target);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCourse(initialLessonId);
  }, [courseId]);

  const flatLessons = useMemo<Lesson[]>(() => {
    if (!detail) return [];
    return detail.modules.flatMap((m) => m.lessons);
  }, [detail]);

  const activeIndex = flatLessons.findIndex((l) => l.id === activeLessonId);
  const activeLesson = activeIndex >= 0 ? flatLessons[activeIndex] : flatLessons[0] ?? null;
  const prevLesson = activeIndex > 0 ? flatLessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < flatLessons.length - 1 ? flatLessons[activeIndex + 1] : null;

  const ensureEnrolledIfNeeded = async () => {
    if (!detail?.enrollment) {
      await enrollInCourse(courseId);
    }
  };

  const handleCompleteAndContinue = async () => {
    if (!activeLesson) return;
    setCompleting(true);
    try {
      await ensureEnrolledIfNeeded();
      const summary = await completeLesson(courseId, activeLesson.id);
      const refreshed = await fetchCourseDetail(courseId);
      setDetail(refreshed);

      if (summary.courseCompleted && summary.certificate) {
        onNotify('¡Felicitaciones! Completaste el curso al 100%.', 'success');
        setShowCertificate(true);
      } else if (nextLesson) {
        runViewTransition(() => setActiveLessonId(nextLesson.id));
        onNotify('Lección completada.', 'success');
      } else {
        onNotify('Progreso guardado.', 'success');
      }
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setCompleting(false);
    }
  };

  const handleQuizSubmitted = async (res: QuizSubmitResponse) => {
    const refreshed = await fetchCourseDetail(courseId);
    setDetail(refreshed);
    if (res.courseCompleted && res.certificate) {
      setShowCertificate(true);
    }
  };

  if (loading || !detail) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-4">
        <div className="h-12 w-64 bg-slate-200 rounded-xl animate-pulse" />
        <div className="h-[520px] bg-slate-200/70 rounded-3xl animate-pulse" />
      </div>
    );
  }

  const embedUrl = activeLesson?.type === 'video' ? getVideoEmbedUrl(activeLesson.videoUrl) : null;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Cabecera compacta del curso */}
      <div className="no-print bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
            >
              <ChevronLeftIcon className="w-4 h-4" />
              <span>Volver</span>
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">
                {detail.course.category}
              </p>
              <h1 className="font-display font-bold text-base sm:text-lg text-slate-900 truncate">
                {detail.course.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-3 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-1.5">
              <div className="w-28 h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    detail.stats.progressPercent === 100 ? 'bg-emerald-500' : 'bg-indigo-600'
                  }`}
                  style={{ width: `${detail.stats.progressPercent}%` }}
                />
              </div>
              <span className="text-xs font-bold text-slate-700">
                {detail.stats.completedLessons}/{detail.stats.totalLessons} ({detail.stats.progressPercent}
                %)
              </span>
            </div>

            {detail.certificate && (
              <button
                type="button"
                onClick={() => setShowCertificate(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <AwardIcon className="w-4 h-4 text-amber-600" />
                <span>Certificado</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <SidebarIcon className="w-4 h-4" />
              <span className="hidden sm:inline">
                {sidebarOpen ? 'Ocultar temario' : 'Mostrar temario'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Área principal de aprendizaje */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 grid lg:grid-cols-12 gap-6 items-start">
        {sidebarOpen && (
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-sm text-slate-900">
                  Contenido del curso
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detail.stats.completedLessons} de {detail.stats.totalLessons} lecciones listas
                </p>
              </div>
              <span className="text-xs font-bold text-indigo-600">
                {detail.stats.progressPercent}%
              </span>
            </div>

            <div className="divide-y divide-slate-100 max-h-[70vh] overflow-y-auto">
              {detail.modules.map((mod) => {
                const isCollapsed = Boolean(collapsedModules[mod.id]);
                const modCompleted = mod.lessons.filter((l) => l.completed).length;
                return (
                  <div key={mod.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))
                      }
                      className="w-full px-4 py-3.5 bg-slate-50/70 hover:bg-slate-100/70 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{mod.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {modCompleted}/{mod.lessons.length} completadas
                        </p>
                      </div>
                      <ChevronDownIcon
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          isCollapsed ? '-rotate-90' : ''
                        }`}
                      />
                    </button>

                    {!isCollapsed && (
                      <div className="p-2 space-y-1">
                        {mod.lessons.map((lesson) => {
                          const isActive = activeLesson?.id === lesson.id;
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => runViewTransition(() => setActiveLessonId(lesson.id))}
                              className={`w-full text-left rounded-xl px-3 py-2.5 flex items-start gap-2.5 transition cursor-pointer ${
                                isActive
                                  ? 'bg-indigo-50 text-indigo-900 ring-1 ring-indigo-200'
                                  : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              {lesson.completed ? (
                                <CheckCircleIcon className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                              ) : (
                                <CircleIcon
                                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                                    isActive ? 'text-indigo-600' : 'text-slate-300'
                                  }`}
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold leading-snug">{lesson.title}</p>
                                <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                                  <span className="inline-flex items-center gap-1">
                                    <LessonTypeIcon type={lesson.type} className="w-3 h-3" />
                                    {LESSON_TYPE_LABEL[lesson.type]}
                                  </span>
                                  <span>·</span>
                                  <span>{lesson.durationMinutes} min</span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        <main className={sidebarOpen ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {!activeLesson ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center">
              <p className="font-display font-bold text-lg text-slate-900">
                Este curso aún no tiene lecciones cargadas
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Un docente puede agregar módulos y lecciones desde Gestión Docente.
              </p>
            </div>
          ) : (
            <div
              key={activeLesson.id}
              className="lesson-enter bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden"
            >
              <div className="p-6 sm:p-8 space-y-6 max-w-3xl mx-auto">
                {/* Encabezado de lección */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700">
                      <LessonTypeIcon type={activeLesson.type} className="w-3.5 h-3.5" />
                      {LESSON_TYPE_LABEL[activeLesson.type]}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <ClockIcon className="w-3.5 h-3.5" />
                      {activeLesson.durationMinutes} min
                    </span>
                  </div>

                  {activeLesson.completed && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                      <CheckCircleIcon className="w-3.5 h-3.5" />
                      Completada
                    </span>
                  )}
                </div>

                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
                  {activeLesson.title}
                </h2>

                {/* Contenido según tipo */}
                {activeLesson.type === 'video' && (
                  <div className="space-y-4">
                    {embedUrl ? (
                      <div className="space-y-2">
                        <div className="aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
                          <iframe
                            src={embedUrl}
                            title={activeLesson.title}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                        <p className="text-[11px] font-medium text-slate-400">
                          Fuente: Reproductor externo (YouTube / Vimeo)
                        </p>
                      </div>
                    ) : activeLesson.videoUrl ? (
                      !videoLoadFailed ? (
                        <div className="space-y-2">
                          <div className="aspect-video rounded-2xl overflow-hidden bg-black border border-slate-200 shadow-xs">
                            <video
                              key={`${activeLesson.id}-${useStreamProxy ? 'proxy' : 'direct'}`}
                              src={
                                useStreamProxy
                                  ? getVideoStreamProxyUrl(activeLesson.videoUrl)
                                  : activeLesson.videoUrl
                              }
                              controls
                              playsInline
                              preload="metadata"
                              onError={() => {
                                if (!useStreamProxy) {
                                  setUseStreamProxy(true);
                                } else {
                                  setVideoLoadFailed(true);
                                }
                              }}
                              className="w-full h-full"
                            />
                          </div>
                          <p className="text-[11px] font-medium text-slate-400">
                            Video de la clase
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-6 text-center space-y-2">
                          <p className="font-semibold text-sm text-slate-800">
                            No se pudo reproducir el video en este navegador
                          </p>
                          <p className="text-xs text-slate-500">
                            Verifica tu conexión o solicita soporte a tu docente.
                          </p>
                        </div>
                      )
                    ) : null}

                    {activeLesson.content && renderFormattedText(activeLesson.content)}
                  </div>
                )}

                {activeLesson.type === 'resource' && (
                  <div className="space-y-5">
                    {activeLesson.resourceUrl && (
                      <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="p-2.5 rounded-xl bg-white text-indigo-600 shadow-2xs">
                            <DownloadIcon className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-sm text-slate-900">
                              {activeLesson.resourceLabel || 'Material de apoyo'}
                            </p>
                            <p className="text-xs text-slate-500">
                              Abre o descarga el recurso complementario de esta lección.
                            </p>
                          </div>
                        </div>
                        <a
                          href={activeLesson.resourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2.5 shrink-0"
                        >
                          <ExternalLinkIcon className="w-4 h-4" />
                          <span>Abrir recurso</span>
                        </a>
                      </div>
                    )}
                    {activeLesson.content && renderFormattedText(activeLesson.content)}
                  </div>
                )}

                {activeLesson.type === 'reading' && renderFormattedText(activeLesson.content)}

                {activeLesson.type === 'quiz' && (
                  <QuizRunner
                    courseId={courseId}
                    lesson={activeLesson}
                    onSubmitted={handleQuizSubmitted}
                    onNotify={onNotify}
                  />
                )}
              </div>

              {/* Barra inferior de navegación de lección */}
              <div className="bg-slate-50 border-t border-slate-200/80 px-6 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={!prevLesson}
                  onClick={() =>
                    prevLesson && runViewTransition(() => setActiveLessonId(prevLesson.id))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 px-4 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer disabled:cursor-default"
                >
                  <ChevronLeftIcon className="w-4 h-4" />
                  <span>Anterior</span>
                </button>

                <div className="flex items-center gap-2.5">
                  {activeLesson.type !== 'quiz' && (
                    <button
                      type="button"
                      disabled={completing}
                      onClick={handleCompleteAndContinue}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
                    >
                      <CheckCircleIcon className="w-4 h-4" />
                      <span>
                        {completing
                          ? 'Guardando...'
                          : activeLesson.completed
                            ? nextLesson
                              ? 'Siguiente lección'
                              : detail.certificate
                                ? 'Ver mi certificado'
                                : 'Lección completada'
                            : nextLesson
                              ? 'Completar y continuar'
                              : 'Finalizar curso'}
                      </span>
                    </button>
                  )}

                  {activeLesson.type === 'quiz' && nextLesson && (
                    <button
                      type="button"
                      onClick={() => runViewTransition(() => setActiveLessonId(nextLesson.id))}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white px-4 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      <span>Siguiente lección</span>
                      <ChevronRightIcon className="w-4 h-4" />
                    </button>
                  )}

                  {detail.stats.progressPercent === 100 && detail.certificate && (
                    <button
                      type="button"
                      onClick={() => setShowCertificate(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      <AwardIcon className="w-4 h-4" />
                      <span>Ver certificado</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {showCertificate && detail.certificate && (
        <CertificateModal
          certificate={detail.certificate}
          onClose={() => setShowCertificate(false)}
        />
      )}
    </div>
  );
}
