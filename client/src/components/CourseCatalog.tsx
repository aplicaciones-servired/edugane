import { useEffect, useMemo, useState } from 'react';
import { enrollInCourse, fetchCourses, getApiErrorMessage } from '../lib/api';
import type { CourseSummary } from '../types/lms';
import { BookOpenIcon, CheckCircleIcon, ClockIcon, SearchIcon } from './Icons';

interface CourseCatalogProps {
  onOpenCourse: (courseId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const LEVELS = ['Todos', 'Básico', 'Intermedio', 'Avanzado'];

export function CourseCatalog({ onOpenCourse, onNotify }: CourseCatalogProps) {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [selectedLevel, setSelectedLevel] = useState('Todos');
  const [loading, setLoading] = useState(true);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchCourses()
      .then((res) => {
        setCourses(res.courses);
        setCategories(res.categories);
      })
      .catch((err) => onNotify(getApiErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, []);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((course) => {
      if (selectedCategory !== 'Todas' && course.category !== selectedCategory) return false;
      if (selectedLevel !== 'Todos' && course.level !== selectedLevel) return false;
      if (q) {
        const hay = `${course.title} ${course.subtitle} ${course.category} ${course.instructorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [courses, search, selectedCategory, selectedLevel]);

  const handleAction = async (course: CourseSummary) => {
    if (course.enrolled) {
      onOpenCourse(course.id);
      return;
    }
    setEnrollingId(course.id);
    try {
      await enrollInCourse(course.id);
      onNotify(`Inscrito en "${course.title}"`, 'success');
      onOpenCourse(course.id);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Catálogo de Cursos
        </h1>
        <p className="text-slate-600 text-sm sm:text-base mt-1">
          Encuentra el curso que necesitas, inscríbete al instante y avanza a tu ritmo.
        </p>
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, tema o docente..."
              className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>

          <select
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white focus:border-indigo-500 focus:outline-none"
          >
            {LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                Nivel: {lvl}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {['Todas', ...categories].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center">
          <p className="font-display font-bold text-lg text-slate-800">
            No encontramos cursos con esos filtros
          </p>
          <p className="text-sm text-slate-500 mt-1">
            Prueba limpiando el texto de búsqueda o eligiendo otra categoría.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('Todas');
              setSelectedLevel('Todos');
            }}
            className="mt-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-4 py-2 cursor-pointer"
          >
            Restablecer filtros
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => {
            const isCompleted = course.enrolled && course.progressPercent === 100;
            return (
              <article
                key={course.id}
                className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-md hover:border-indigo-200 transition flex flex-col"
              >
                <div className={`h-28 bg-gradient-to-r ${course.coverGradient} p-5 flex flex-col justify-between`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/20 text-white backdrop-blur-sm">
                      {course.category}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-black/20 text-white">
                      {course.level}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h2 className="font-display font-bold text-lg text-slate-900 leading-snug">
                      {course.title}
                    </h2>
                    <p className="text-sm text-slate-600 mt-2 line-clamp-2">{course.subtitle}</p>
                    <p className="text-xs text-slate-400 mt-3">
                      Docente: <span className="text-slate-600 font-medium">{course.instructorName}</span>
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <BookOpenIcon className="w-3.5 h-3.5 text-indigo-500" />
                        {course.moduleCount ?? 0} módulos · {course.lessonCount ?? 0} lecciones
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5" />
                        {course.durationMinutes} min
                      </span>
                    </div>

                    {course.enrolled && (
                      <div>
                        <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                          <span>Tu avance</span>
                          <span>{course.progressPercent ?? 0}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCompleted ? 'bg-emerald-500' : 'bg-indigo-600'
                            }`}
                            style={{ width: `${course.progressPercent ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={enrollingId === course.id}
                      onClick={() => handleAction(course)}
                      className={`w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-sm font-semibold transition cursor-pointer disabled:opacity-60 ${
                        isCompleted
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : course.enrolled
                            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                            : 'bg-slate-900 text-white hover:bg-indigo-600'
                      }`}
                    >
                      {isCompleted && <CheckCircleIcon className="w-4 h-4" />}
                      <span>
                        {enrollingId === course.id
                          ? 'Inscribiendo...'
                          : isCompleted
                            ? 'Repasar curso'
                            : course.enrolled
                              ? 'Continuar curso'
                              : 'Inscribirme'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
