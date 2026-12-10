import { useEffect, useState } from 'react';
import { fetchDashboard, getApiErrorMessage } from '../lib/api';
import type { DashboardResponse } from '../types/lms';
import {
  AwardIcon,
  BookOpenIcon,
  CheckCircleIcon,
  ClockIcon,
  PlayIcon
} from './Icons';

interface StudentDashboardProps {
  onOpenCourse: (courseId: string, lessonId?: string) => void;
  onGoCertificates: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function StudentDashboard({
  onOpenCourse,
  onGoCertificates,
  onNotify
}: StudentDashboardProps) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchDashboard();
      setData(res);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="h-28 rounded-3xl bg-slate-200/70 animate-pulse" />
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  const firstName = data.user.name.split(' ')[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Bienvenida + KPIs */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            {data.user.department}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Hola, {firstName}
          </h1>
          <p className="text-slate-600 text-sm sm:text-base mt-1">
            Aquí tienes únicamente los cursos asignados a tu ruta de formación.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <BookOpenIcon className="w-4 h-4 text-indigo-600" />
              <span>Cursos</span>
            </div>
            <p className="font-display text-2xl font-bold text-slate-900 mt-1">
              {data.stats.enrolledCount}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <CheckCircleIcon className="w-4 h-4 text-emerald-600" />
              <span>Lecciones</span>
            </div>
            <p className="font-display text-2xl font-bold text-slate-900 mt-1">
              {data.stats.completedLessonsCount}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoCertificates}
            className="text-left bg-white hover:border-indigo-300 rounded-2xl border border-slate-200/80 px-4 py-3.5 shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <AwardIcon className="w-4 h-4 text-amber-500" />
              <span>Certificados</span>
            </div>
            <p className="font-display text-2xl font-bold text-slate-900 mt-1">
              {data.stats.certificatesCount}
            </p>
          </button>
        </div>
      </div>

      {/* Tarjeta principal: Continuar donde quedaste */}
      {data.continueCourse ? (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-800 text-white p-6 sm:p-8 shadow-lg shadow-indigo-200/70">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full">
                <PlayIcon className="w-3.5 h-3.5" />
                <span>Continuar donde quedaste</span>
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold mt-3">
                {data.continueCourse.title}
              </h2>
              <p className="text-indigo-100 text-sm sm:text-base mt-2">
                {data.continueCourse.progressPercent === 100
                  ? '¡Ya completaste este curso! Puedes repasarlo o ver tu certificado.'
                  : data.continueCourse.nextLesson
                    ? `Siguiente lección: ${data.continueCourse.nextLesson.title}`
                    : data.continueCourse.subtitle}
              </p>

              <div className="mt-5 max-w-md">
                <div className="flex items-center justify-between text-xs font-semibold text-indigo-100 mb-1.5">
                  <span>
                    {data.continueCourse.completedLessons} de {data.continueCourse.totalLessons}{' '}
                    lecciones completadas
                  </span>
                  <span>{data.continueCourse.progressPercent}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                    style={{ width: `${data.continueCourse.progressPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={() =>
                  onOpenCourse(
                    data.continueCourse!.id,
                    data.continueCourse!.nextLesson?.id
                  )
                }
                className="inline-flex items-center gap-2.5 rounded-2xl bg-white text-indigo-700 hover:bg-indigo-50 font-bold px-6 py-3.5 text-sm shadow-md transition cursor-pointer"
              >
                <PlayIcon className="w-4 h-4" />
                <span>
                  {data.continueCourse.progressPercent === 100
                    ? 'Repasar curso'
                    : 'Continuar lección'}
                </span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl bg-white border border-slate-200 p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
            <BookOpenIcon className="w-6 h-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Aún no tienes cursos asignados
          </h2>
          <p className="text-slate-600 text-sm mt-2 max-w-md mx-auto">
            Cuando tu docente o administrador te asigne un curso, aparecerá automáticamente en esta
            pantalla.
          </p>
        </section>
      )}

      {/* Mis cursos asignados */}
      {data.enrolledCourses.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Mis cursos asignados
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {data.enrolledCourses.length}{' '}
              {data.enrolledCourses.length === 1 ? 'curso' : 'cursos'}
            </span>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.enrolledCourses.map((course) => {
              const isDone = course.progressPercent === 100;
              return (
                <article
                  key={course.id}
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-md hover:border-indigo-200 transition flex flex-col"
                >
                  <div
                    className={`h-24 bg-gradient-to-r ${course.coverGradient} p-4 flex items-end justify-between`}
                  >
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/20 text-white backdrop-blur-sm">
                      {course.category}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                        isDone ? 'bg-emerald-500 text-white' : 'bg-white text-slate-800'
                      }`}
                    >
                      {isDone ? 'Completado' : `${course.progressPercent}%`}
                    </span>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-display font-bold text-lg text-slate-900 leading-snug">
                        {course.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                        {course.subtitle}
                      </p>
                    </div>

                    <div className="mt-5 space-y-3">
                      <div>
                        <div className="flex justify-between text-xs text-slate-500 mb-1">
                          <span>
                            {course.completedLessons}/{course.totalLessons} lecciones
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ClockIcon className="w-3.5 h-3.5" />
                            {course.durationMinutes} min
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isDone ? 'bg-emerald-500' : 'bg-indigo-600'
                            }`}
                            style={{ width: `${course.progressPercent}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenCourse(course.id, course.nextLesson?.id)}
                        className={`w-full rounded-xl py-2.5 px-4 text-sm font-semibold transition cursor-pointer ${
                          isDone
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700'
                        }`}
                      >
                        {isDone ? 'Repasar o ver certificado' : 'Continuar curso'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
