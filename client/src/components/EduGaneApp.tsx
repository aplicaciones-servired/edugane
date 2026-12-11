import { useCallback, useEffect, useState } from 'react';
import { fetchCurrentUser, logout } from '../lib/api';
import { runViewTransition } from '../lib/viewTransition';
import type { PublicUser } from '../types/lms';
import { AdminPanel } from './AdminPanel';
import { AuthView } from './AuthView';
import { CertificatesView } from './CertificatesView';
import { CourseCatalog } from './CourseCatalog';
import { CoursePlayer } from './CoursePlayer';
import { GuideView } from './GuideView';
import { type AppView, Navbar } from './Navbar';
import { StudentDashboard } from './StudentDashboard';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

function readUrlState(): { view: AppView; courseId?: string; lessonId?: string } {
  if (typeof window === 'undefined') return { view: 'dashboard' };
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view');
  const view: AppView =
    rawView === 'catalog' ||
    rawView === 'course' ||
    rawView === 'certificates' ||
    rawView === 'admin' ||
    rawView === 'guide'
      ? rawView
      : 'dashboard';
  return {
    view,
    courseId: params.get('id') || undefined,
    lessonId: params.get('lesson') || undefined
  };
}

export function EduGaneApp() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [view, setView] = useState<AppView>('dashboard');
  const [activeCourseId, setActiveCourseId] = useState<string | undefined>(undefined);
  const [activeLessonId, setActiveLessonId] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const syncUrl = useCallback((nextView: AppView, courseId?: string, lessonId?: string) => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    params.set('view', nextView);
    if (nextView === 'course' && courseId) {
      params.set('id', courseId);
      if (lessonId) params.set('lesson', lessonId);
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.pushState({ view: nextView, courseId, lessonId }, '', nextUrl);
  }, []);

  useEffect(() => {
    const initial = readUrlState();
    setView(initial.view);
    setActiveCourseId(initial.courseId);
    setActiveLessonId(initial.lessonId);

    const onPopState = () => {
      const state = readUrlState();
      setView(state.view);
      setActiveCourseId(state.courseId);
      setActiveLessonId(state.lessonId);
    };
    window.addEventListener('popstate', onPopState);

    fetchCurrentUser()
      .then((u) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setBooting(false));

    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleAuthSuccess = (loggedUser: PublicUser) => {
    runViewTransition(() => {
      setUser(loggedUser);
      setView('dashboard');
    });
    syncUrl('dashboard');
    notify(`Bienvenido/a, ${loggedUser.name}`, 'success');
  };

  const handleLogout = async () => {
    await logout().catch(() => undefined);
    runViewTransition(() => {
      setUser(null);
      setView('dashboard');
      setActiveCourseId(undefined);
    });
    syncUrl('dashboard');
  };

  const handleNavigate = (nextView: AppView) => {
    runViewTransition(() => {
      setView(nextView);
      if (nextView !== 'course') {
        setActiveCourseId(undefined);
        setActiveLessonId(undefined);
      }
    });
    syncUrl(nextView);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const handleOpenCourse = (courseId: string, lessonId?: string) => {
    runViewTransition(() => {
      setActiveCourseId(courseId);
      setActiveLessonId(lessonId);
      setView('course');
    });
    syncUrl('course', courseId, lessonId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Cargando EduGane...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView onSuccess={handleAuthSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar
        user={user}
        activeView={view}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      <main className="flex-1 edugane-main">
        <div key={`${view}-${activeCourseId ?? ''}`} className="view-enter">
          {view === 'dashboard' && (
          <StudentDashboard
            onOpenCourse={handleOpenCourse}
            onGoCertificates={() => handleNavigate('certificates')}
            onNotify={notify}
          />
        )}

        {view === 'catalog' &&
          (user.role === 'instructor' || user.role === 'admin' ? (
            <CourseCatalog onOpenCourse={handleOpenCourse} onNotify={notify} />
          ) : (
            <StudentDashboard
              onOpenCourse={handleOpenCourse}
              onGoCertificates={() => handleNavigate('certificates')}
              onNotify={notify}
            />
          ))}

        {view === 'course' && activeCourseId && (
          <CoursePlayer
            courseId={activeCourseId}
            initialLessonId={activeLessonId}
            onBack={() => handleNavigate('dashboard')}
            onNotify={notify}
          />
        )}

        {view === 'certificates' && (
          <CertificatesView
            onGoCourses={() => handleNavigate('dashboard')}
            onNotify={notify}
          />
        )}

        {view === 'admin' &&
          (user.role === 'instructor' || user.role === 'admin' ? (
            <AdminPanel
              currentUser={user}
              onNotify={notify}
              onOpenGuide={() => handleNavigate('guide')}
            />
          ) : (
            <StudentDashboard
              onOpenCourse={handleOpenCourse}
              onGoCertificates={() => handleNavigate('certificates')}
              onNotify={notify}
            />
          ))}

        {view === 'guide' && (
          <GuideView
            user={user}
            onGoAdmin={() => handleNavigate('admin')}
            onGoDashboard={() => handleNavigate('dashboard')}
          />
        )}
        </div>
      </main>

      {toast && (
        <div
          className={`no-print fixed bottom-5 right-5 z-50 rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg border transition ${
            toast.tone === 'error'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
