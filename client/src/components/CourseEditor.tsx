import { useEffect, useState, type FormEvent } from 'react';
import {
  createLesson,
  createModule,
  deleteLesson,
  deleteModule,
  fetchCourseDetail,
  getApiErrorMessage,
  getVideoStreamProxyUrl,
  updateCourse,
  updateLesson,
  uploadLessonVideo
} from '../lib/api';
import type {
  CourseDetailResponse,
  CourseLevel,
  Lesson,
  LessonType,
  QuizQuestion
} from '../types/lms';
import {
  ChevronLeftIcon,
  EditIcon,
  LinkIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
  VideoIcon,
  XIcon
} from './Icons';

function detectVideoEmbed(url?: string | null): string | null {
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

interface CourseEditorProps {
  courseId: string;
  onBack: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const EMPTY_QUESTION = (): QuizQuestion => ({
  id: `q-${Math.random().toString(36).slice(2, 7)}`,
  prompt: '',
  options: ['', ''],
  correctIndex: 0,
  explanation: ''
});

export function CourseEditor({ courseId, onBack, onNotify }: CourseEditorProps) {
  const [detail, setDetail] = useState<CourseDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Datos del curso
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState<CourseLevel>('Básico');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [published, setPublished] = useState(true);
  const [savingCourse, setSavingCourse] = useState(false);

  // Nuevo módulo
  const [newModTitle, setNewModTitle] = useState('');
  const [newModDesc, setNewModDesc] = useState('');
  const [addingModule, setAddingModule] = useState(false);

  // Modal/Formulario de lección
  const [lessonFormTarget, setLessonFormTarget] = useState<{
    moduleId: string;
    editingLesson?: Lesson;
  } | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>('reading');
  const [lessonDuration, setLessonDuration] = useState(10);
  const [lessonContent, setLessonContent] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [videoSource, setVideoSource] = useState<'minio' | 'youtube'>('minio');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewUseProxy, setPreviewUseProxy] = useState(false);
  const [lessonResourceUrl, setLessonResourceUrl] = useState('');
  const [lessonResourceLabel, setLessonResourceLabel] = useState('');
  const [passingScore, setPassingScore] = useState(70);
  const [maxAttempts, setMaxAttempts] = useState(2);
  const [questions, setQuestions] = useState<QuizQuestion[]>([EMPTY_QUESTION()]);
  const [savingLesson, setSavingLesson] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchCourseDetail(courseId);
      setDetail(res);
      setTitle(res.course.title);
      setSubtitle(res.course.subtitle);
      setDescription(res.course.description);
      setCategory(res.course.category);
      setLevel(res.course.level);
      setDurationMinutes(res.course.durationMinutes);
      setPublished(res.course.published);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [courseId]);

  const handleSaveCourse = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    try {
      await updateCourse(courseId, {
        title,
        subtitle,
        description,
        category,
        level,
        durationMinutes: Number(durationMinutes),
        published
      });
      onNotify('Información del curso actualizada.', 'success');
      await load();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setSavingCourse(false);
    }
  };

  const handleAddModule = async (e: FormEvent) => {
    e.preventDefault();
    if (!newModTitle.trim()) return;
    setAddingModule(true);
    try {
      await createModule(courseId, { title: newModTitle, description: newModDesc });
      setNewModTitle('');
      setNewModDesc('');
      onNotify('Módulo agregado.', 'success');
      await load();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setAddingModule(false);
    }
  };

  const handleDeleteModule = async (moduleId: string, modTitle: string) => {
    if (!window.confirm(`¿Eliminar el módulo "${modTitle}" y todas sus lecciones?`)) return;
    try {
      await deleteModule(moduleId);
      onNotify('Módulo eliminado.', 'success');
      await load();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    }
  };

  const openLessonModal = (moduleId: string, editing?: Lesson) => {
    setLessonFormTarget({ moduleId, editingLesson: editing });
    if (editing) {
      setLessonTitle(editing.title);
      setLessonType(editing.type);
      setLessonDuration(editing.durationMinutes);
      setLessonContent(editing.content);
      setLessonVideoUrl(editing.videoUrl || '');
      setVideoSource(detectVideoEmbed(editing.videoUrl) ? 'youtube' : 'minio');
      setUploadProgress(0);
      setPreviewUseProxy(false);
      setLessonResourceUrl(editing.resourceUrl || '');
      setLessonResourceLabel(editing.resourceLabel || '');
      setPassingScore(editing.quiz?.passingScore ?? 70);
      setMaxAttempts(editing.quiz?.maxAttempts ?? 2);
      setQuestions(
        editing.quiz?.questions.length
          ? editing.quiz.questions.map((q) => ({ ...q, options: [...q.options] }))
          : [EMPTY_QUESTION()]
      );
    } else {
      setLessonTitle('');
      setLessonType('reading');
      setLessonDuration(10);
      setLessonContent('');
      setLessonVideoUrl('');
      setVideoSource('minio');
      setUploadProgress(0);
      setPreviewUseProxy(false);
      setLessonResourceUrl('');
      setLessonResourceLabel('');
      setPassingScore(70);
      setMaxAttempts(2);
      setQuestions([EMPTY_QUESTION()]);
    }
  };

  const handleSaveLesson = async (e: FormEvent) => {
    e.preventDefault();
    if (!lessonFormTarget) return;

    if (lessonType === 'quiz') {
      const invalidQ = questions.find(
        (q) => !q.prompt.trim() || q.options.some((opt) => !opt.trim())
      );
      if (invalidQ) {
        onNotify('Completa cada pregunta y todas sus opciones.', 'error');
        return;
      }
    }

    setSavingLesson(true);
    try {
      const payload = {
        title: lessonTitle,
        type: lessonType,
        durationMinutes: Number(lessonDuration),
        content: lessonContent,
        videoUrl: lessonType === 'video' ? lessonVideoUrl || null : null,
        resourceUrl: lessonType === 'resource' ? lessonResourceUrl || null : null,
        resourceLabel: lessonType === 'resource' ? lessonResourceLabel || null : null,
        quiz:
          lessonType === 'quiz'
            ? {
                passingScore: Number(passingScore),
                maxAttempts: Number(maxAttempts),
                questions
              }
            : null
      };

      if (lessonFormTarget.editingLesson) {
        await updateLesson(lessonFormTarget.editingLesson.id, payload);
        onNotify('Lección actualizada.', 'success');
      } else {
        await createLesson(lessonFormTarget.moduleId, payload);
        onNotify('Lección agregada.', 'success');
      }

      setLessonFormTarget(null);
      await load();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setSavingLesson(false);
    }
  };

  const handleVideoFileUpload = async (file?: File) => {
    if (!file) return;
    setUploadingVideo(true);
    setUploadProgress(5);
    setPreviewUseProxy(false);
    try {
      const result = await uploadLessonVideo(file, setUploadProgress);
      setLessonVideoUrl(result.url);
      setVideoSource('minio');
      onNotify('Video cargado correctamente en el curso.', 'success');
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!window.confirm('¿Eliminar esta lección?')) return;
    try {
      await deleteLesson(lessonId);
      onNotify('Lección eliminada.', 'success');
      await load();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    }
  };

  if (loading || !detail) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="h-64 rounded-3xl bg-slate-200/70 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          <span>Volver a Gestión Docente</span>
        </button>
        <span
          className={`text-xs font-bold px-3 py-1 rounded-full ${
            published ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {published ? 'Publicado' : 'Borrador'}
        </span>
      </div>

      {/* Información general del curso */}
      <form
        onSubmit={handleSaveCourse}
        className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4"
      >
        <h2 className="font-display text-lg font-bold text-slate-900">Datos del curso</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Título</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Subtítulo</label>
            <input
              type="text"
              required
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Categoría</label>
            <input
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nivel</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as CourseLevel)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="Básico">Básico</option>
                <option value="Intermedio">Intermedio</option>
                <option value="Avanzado">Avanzado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Duración (min)
              </label>
              <input
                type="number"
                min={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Descripción</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Curso visible para estudiantes en el catálogo</span>
          </label>
          <button
            type="submit"
            disabled={savingCourse}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-5 py-2.5 cursor-pointer disabled:opacity-60"
          >
            {savingCourse ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>

      {/* Módulos y lecciones */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Módulos y Lecciones ({detail.modules.length})
            </h2>
            <p className="text-xs text-slate-500">
              Organiza el temario de forma clara para tus estudiantes.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {detail.modules.map((mod) => (
            <div key={mod.id} className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">{mod.title}</h3>
                  {mod.description && <p className="text-xs text-slate-500">{mod.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openLessonModal(mod.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 cursor-pointer"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Agregar lección</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteModule(mod.id, mod.title)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Eliminar módulo"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {mod.lessons.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">
                    Este módulo aún no tiene lecciones. Haz clic en &quot;Agregar lección&quot;.
                  </p>
                ) : (
                  mod.lessons.map((lesson) => (
                    <div
                      key={lesson.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {lesson.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Tipo: {lesson.type} · {lesson.durationMinutes} min
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openLessonModal(mod.id, lesson)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 hover:bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <EditIcon className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLesson(lesson.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Eliminar lección"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Formulario agregar módulo */}
        <form
          onSubmit={handleAddModule}
          className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4 grid sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nuevo módulo
            </label>
            <input
              type="text"
              required
              value={newModTitle}
              onChange={(e) => setNewModTitle(e.target.value)}
              placeholder="Ej. Módulo 3: Casos Prácticos"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Descripción breve
            </label>
            <input
              type="text"
              value={newModDesc}
              onChange={(e) => setNewModDesc(e.target.value)}
              placeholder="Qué aprenderá el estudiante"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={addingModule}
              className="w-full rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold py-2.5 px-3 cursor-pointer"
            >
              + Añadir módulo
            </button>
          </div>
        </form>
      </div>

      {/* Modal crear/editar lección */}
      {lessonFormTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveLesson}
            className="bg-white rounded-3xl w-full max-w-2xl p-6 sm:p-7 shadow-2xl space-y-4 my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {lessonFormTarget.editingLesson ? 'Editar lección' : 'Nueva lección'}
              </h3>
              <button
                type="button"
                onClick={() => setLessonFormTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Título de la lección
                </label>
                <input
                  type="text"
                  required
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tipo</label>
                <select
                  value={lessonType}
                  onChange={(e) => setLessonType(e.target.value as LessonType)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="reading">Lectura</option>
                  <option value="video">Video</option>
                  <option value="resource">Recurso</option>
                  <option value="quiz">Evaluación</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Duración estimada (min)
                </label>
                <input
                  type="number"
                  min={1}
                  value={lessonDuration}
                  onChange={(e) => setLessonDuration(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              {lessonType === 'video' && (
                <div className="sm:col-span-2 rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Origen del video</span>
                    <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
                      <button
                        type="button"
                        onClick={() => setVideoSource('minio')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          videoSource === 'minio'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <UploadIcon className="w-3.5 h-3.5" />
                        <span>Subir video</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoSource('youtube')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          videoSource === 'youtube'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                        <span>Video de YouTube</span>
                      </button>
                    </div>
                  </div>

                  {videoSource === 'minio' ? (
                    <div className="space-y-3">
                      <label className="block rounded-xl border border-dashed border-indigo-300 bg-white hover:bg-indigo-50/40 p-4 text-center transition cursor-pointer">
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.m4v,.ogg,.mkv"
                          disabled={uploadingVideo}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            void handleVideoFileUpload(file);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                        <div className="flex flex-col items-center gap-1">
                          <VideoIcon className="w-6 h-6 text-indigo-600" />
                          <span className="text-xs font-semibold text-slate-800">
                            {uploadingVideo
                              ? `Subiendo video... ${uploadProgress}%`
                              : 'Haz clic para elegir un video (MP4, WebM, MOV)'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            El video se cargará directamente en esta lección sin exponer enlaces internos.
                          </span>
                        </div>
                      </label>

                      {uploadingVideo && (
                        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-indigo-600 transition-all"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      )}

                      {lessonVideoUrl && !detectVideoEmbed(lessonVideoUrl) && (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2">
                            <span className="text-xs font-semibold text-emerald-800">
                              ✓ Video cargado en esta lección
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setLessonVideoUrl('');
                                setPreviewUseProxy(false);
                              }}
                              className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                            >
                              Quitar video
                            </button>
                          </div>
                          <div className="rounded-xl overflow-hidden bg-black aspect-video max-h-48">
                            <video
                              key={`${lessonVideoUrl}-${previewUseProxy ? 'proxy' : 'direct'}`}
                              src={
                                previewUseProxy
                                  ? getVideoStreamProxyUrl(lessonVideoUrl)
                                  : lessonVideoUrl
                              }
                              controls
                              preload="metadata"
                              onError={() => {
                                if (!previewUseProxy) setPreviewUseProxy(true);
                              }}
                              className="w-full h-full"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Enlace de YouTube o Vimeo
                        </label>
                        <input
                          type="url"
                          value={lessonVideoUrl}
                          onChange={(e) => setLessonVideoUrl(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=... o https://youtu.be/..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      {detectVideoEmbed(lessonVideoUrl) && (
                        <div className="rounded-xl overflow-hidden bg-slate-900 aspect-video max-h-48">
                          <iframe
                            src={detectVideoEmbed(lessonVideoUrl)!}
                            title="Vista previa de YouTube"
                            className="w-full h-full"
                            allowFullScreen
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {lessonType === 'resource' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Texto del botón
                    </label>
                    <input
                      type="text"
                      value={lessonResourceLabel}
                      onChange={(e) => setLessonResourceLabel(e.target.value)}
                      placeholder="Descargar guía PDF"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      URL del recurso
                    </label>
                    <input
                      type="url"
                      value={lessonResourceUrl}
                      onChange={(e) => setLessonResourceUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {lessonType === 'quiz' ? 'Instrucciones de la evaluación' : 'Contenido de la lección'}
              </label>
              <textarea
                rows={5}
                value={lessonContent}
                onChange={(e) => setLessonContent(e.target.value)}
                placeholder="Puedes usar ## Subtítulos, - viñetas y **negritas**."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            {lessonType === 'quiz' && (
              <div className="space-y-4 rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="font-semibold text-sm text-slate-900">
                    Configuración y preguntas del examen
                  </h4>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs text-slate-600 font-medium">
                        Aprobar con (%)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={passingScore}
                        onChange={(e) => setPassingScore(Number(e.target.value))}
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-center"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs text-slate-600 font-medium">
                        Intentos máx.
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={maxAttempts}
                        onChange={(e) => setMaxAttempts(Number(e.target.value))}
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-center"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2">
                  Para aprobar, el estudiante debe acertar al menos{' '}
                  <strong>
                    {Math.max(1, Math.ceil((questions.length * passingScore) / 100))} de{' '}
                    {questions.length}
                  </strong>{' '}
                  {questions.length === 1 ? 'pregunta' : 'preguntas'} ({passingScore}%). Si
                  supera <strong>{maxAttempts}</strong>{' '}
                  {maxAttempts === 1 ? 'intento' : 'intentos'}, un docente o administrador deberá
                  autorizar otro examen.
                </p>

                {questions.map((q, qIdx) => (
                  <div key={q.id} className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-600">
                        Pregunta {qIdx + 1}
                      </span>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                          }
                          className="text-xs text-rose-600 hover:underline cursor-pointer"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Escribe la pregunta..."
                      value={q.prompt}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx ? { ...item, prompt: e.target.value } : item
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                    />

                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={q.correctIndex === optIdx}
                            onChange={() =>
                              setQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx ? { ...item, correctIndex: optIdx } : item
                                )
                              )
                            }
                          />
                          <input
                            type="text"
                            placeholder={`Opción ${optIdx + 1}`}
                            value={opt}
                            onChange={(e) =>
                              setQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx
                                    ? {
                                        ...item,
                                        options: item.options.map((o, oIdx) =>
                                          oIdx === optIdx ? e.target.value : o
                                        )
                                      }
                                    : item
                                )
                              )
                            }
                            className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx
                                ? { ...item, options: [...item.options, ''] }
                                : item
                            )
                          )
                        }
                        className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                      >
                        + Añadir opción
                      </button>
                    </div>

                    <input
                      type="text"
                      placeholder="Explicación breve de la respuesta correcta (opcional)"
                      value={q.explanation}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx ? { ...item, explanation: e.target.value } : item
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => setQuestions((prev) => [...prev, EMPTY_QUESTION()])}
                  className="rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-semibold px-3.5 py-2 cursor-pointer"
                >
                  + Agregar otra pregunta
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLessonFormTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingLesson || uploadingVideo}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {uploadingVideo
                  ? 'Subiendo video...'
                  : savingLesson
                    ? 'Guardando...'
                    : 'Guardar lección'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
