import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  authorizeQuizAttempt,
  createAdminDepartment,
  createAdminUser,
  createCourse,
  deleteAdminDepartment,
  deleteAdminUser,
  deleteCourse,
  executeUsersExcelImport,
  fetchAdminDepartments,
  fetchAdminOverview,
  fetchAdminUsers,
  fetchCourseAssignments,
  fetchCourses,
  fetchUserAssignments,
  getApiErrorMessage,
  getUsersImportTemplateUrl,
  previewUsersExcelImport,
  saveCourseAssignments,
  saveUserAssignments,
  updateCourse,
  updateUserRole,
  type BulkImportExecuteResponse,
  type BulkImportPreviewResponse,
  type DepartmentItem
} from '../lib/api';
import { runViewTransition } from '../lib/viewTransition';
import type {
  AdminOverviewResponse,
  AdminQuizResultRow,
  AdminUserRow,
  CourseLevel,
  CourseSummary,
  PublicUser,
  UserRole
} from '../types/lms';
import { CourseEditor } from './CourseEditor';
import {
  AwardIcon,
  BookOpenIcon,
  CheckCircleIcon,
  DatabaseIcon,
  DownloadIcon,
  EditIcon,
  HelpCircleIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
  UsersIcon,
  XIcon
} from './Icons';

interface AdminPanelProps {
  currentUser: PublicUser;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onOpenGuide?: () => void;
}

const GRADIENTS = [
  { label: 'Azul Índigo', value: 'from-blue-600 via-indigo-600 to-violet-600' },
  { label: 'Esmeralda', value: 'from-emerald-600 via-teal-600 to-cyan-600' },
  { label: 'Ámbar Coral', value: 'from-amber-500 via-orange-600 to-rose-600' },
  { label: 'Violeta', value: 'from-violet-600 via-purple-600 to-fuchsia-600' }
];

export function AdminPanel({ currentUser, onNotify, onOpenGuide }: AdminPanelProps) {
  const [tab, setTab] = useState<'overview' | 'quizzes' | 'courses' | 'users'>('courses');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [quizSearch, setQuizSearch] = useState('');
  const [quizStatusFilter, setQuizStatusFilter] = useState<'all' | AdminQuizResultRow['status']>('all');
  const [quizCourseFilter, setQuizCourseFilter] = useState('all');
  const [authorizingKey, setAuthorizingKey] = useState<string | null>(null);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);

  // Modal nuevo curso
  const [showNewModal, setShowNewModal] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Formación');
  const [level, setLevel] = useState<CourseLevel>('Básico');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [coverGradient, setCoverGradient] = useState(GRADIENTS[0].value);
  const [creating, setCreating] = useState(false);

  // Modal nuevo usuario (Admin y Docente)
  const [showNewUserModal, setShowNewUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserCedula, setNewUserCedula] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserDepartment, setNewUserDepartment] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('student');
  const [newUserCourseIds, setNewUserCourseIds] = useState<string[]>([]);
  const [creatingUser, setCreatingUser] = useState(false);

  // Modal asignar estudiantes a un curso
  const [assignCourseTarget, setAssignCourseTarget] = useState<CourseSummary | null>(null);
  const [assignCourseUserIds, setAssignCourseUserIds] = useState<string[]>([]);
  const [assignUserSearch, setAssignUserSearch] = useState('');
  const [assignDeptFilter, setAssignDeptFilter] = useState('Todas');
  const [loadingAssignCourse, setLoadingAssignCourse] = useState(false);
  const [savingAssignCourse, setSavingAssignCourse] = useState(false);

  // Modal asignar cursos a un usuario
  const [assignUserTarget, setAssignUserTarget] = useState<AdminUserRow | null>(null);
  const [assignUserCourseIds, setAssignUserCourseIds] = useState<string[]>([]);
  const [assignCourseSearch, setAssignCourseSearch] = useState('');
  const [loadingAssignUser, setLoadingAssignUser] = useState(false);
  const [savingAssignUser, setSavingAssignUser] = useState(false);

  // Modal importar usuarios desde Excel (solo Admin)
  const [showImportModal, setShowImportModal] = useState(false);
  const [importPreview, setImportPreview] = useState<BulkImportPreviewResponse | null>(null);
  const [importCourseIds, setImportCourseIds] = useState<string[]>([]);
  const [importCourseSearch, setImportCourseSearch] = useState('');
  const [assignToExistingUsers, setAssignToExistingUsers] = useState(true);
  const [loadingImportPreview, setLoadingImportPreview] = useState(false);
  const [executingImport, setExecutingImport] = useState(false);
  const [importResult, setImportResult] = useState<BulkImportExecuteResponse | null>(null);

  // Catálogo administrado de Áreas (MAYÚSCULAS, sin duplicados)
  const [departmentsCatalog, setDepartmentsCatalog] = useState<DepartmentItem[]>([]);
  const [showDepartmentsModal, setShowDepartmentsModal] = useState(false);
  const [newDepartmentName, setNewDepartmentName] = useState('');
  const [creatingDepartment, setCreatingDepartment] = useState(false);
  const [deletingDeptId, setDeletingDeptId] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, crs, usrs, depts] = await Promise.all([
        fetchAdminOverview(),
        fetchCourses({ includeDrafts: true }),
        fetchAdminUsers(),
        fetchAdminDepartments()
      ]);
      setOverview(ov);
      setCourses(crs.courses);
      setUsers(usrs);
      setDepartmentsCatalog(depts);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const departments = useMemo(() => {
    const names = departmentsCatalog.map((d) => d.name);
    if (names.length > 0) return names;
    return Array.from(
      new Set(users.map((u) => u.department.trim().toUpperCase()).filter(Boolean))
    ).sort();
  }, [departmentsCatalog, users]);

  const filteredAssignUsers = useMemo(() => {
    const q = assignUserSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (
        assignDeptFilter !== 'Todas' &&
        u.department.trim().toUpperCase() !== assignDeptFilter.trim().toUpperCase()
      ) {
        return false;
      }
      if (q) {
        const hay = `${u.name} ${u.cedula} ${u.department} ${u.email ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, assignUserSearch, assignDeptFilter]);

  const filteredAssignCourses = useMemo(() => {
    const q = assignCourseSearch.trim().toLowerCase();
    return courses.filter((c) => {
      if (!q) return true;
      return `${c.title} ${c.category} ${c.level}`.toLowerCase().includes(q);
    });
  }, [courses, assignCourseSearch]);

  const filteredImportCourses = useMemo(() => {
    const q = importCourseSearch.trim().toLowerCase();
    return courses.filter((c) => {
      if (!q) return true;
      return `${c.title} ${c.category} ${c.level}`.toLowerCase().includes(q);
    });
  }, [courses, importCourseSearch]);

  const filteredQuizResults = useMemo(() => {
    const list = overview?.quizResults ?? [];
    const q = quizSearch.trim().toLowerCase();
    return list.filter((row) => {
      if (quizStatusFilter !== 'all' && row.status !== quizStatusFilter) return false;
      if (quizCourseFilter !== 'all' && row.courseId !== quizCourseFilter) return false;
      if (q) {
        const hay = `${row.userName} ${row.userCedula} ${row.courseTitle} ${row.lessonTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [overview, quizSearch, quizStatusFilter, quizCourseFilter]);

  const handleAuthorizeAttempt = async (row: AdminQuizResultRow) => {
    const key = `${row.userId}:${row.lessonId}`;
    setAuthorizingKey(key);
    try {
      await authorizeQuizAttempt({
        userId: row.userId,
        courseId: row.courseId,
        lessonId: row.lessonId,
        extraAttempts: 1
      });
      onNotify(`Se autorizó +1 intento para ${row.userName}.`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setAuthorizingKey(null);
    }
  };

  const handleCreateCourse = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await createCourse({
        title,
        subtitle,
        description,
        category,
        level,
        durationMinutes: Number(durationMinutes),
        coverGradient,
        published: true
      });
      setShowNewModal(false);
      setTitle('');
      setSubtitle('');
      setDescription('');
      onNotify('Curso creado. Ahora puedes agregar módulos y lecciones.', 'success');
      setEditingCourseId(res.course.id);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePublished = async (course: CourseSummary) => {
    try {
      await updateCourse(course.id, { published: !course.published });
      onNotify(
        course.published ? 'Curso movido a borrador.' : 'Curso publicado en el catálogo.',
        'success'
      );
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    }
  };

  const handleDeleteCourse = async (course: CourseSummary) => {
    if (!window.confirm(`¿Eliminar definitivamente el curso "${course.title}"?`)) return;
    try {
      await deleteCourse(course.id);
      onNotify('Curso eliminado.', 'success');
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    try {
      await updateUserRole(userId, role);
      onNotify('Rol actualizado.', 'success');
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    }
  };

  const openNewUserModal = () => {
    setNewUserDepartment(departmentsCatalog[0]?.name ?? departments[0] ?? 'GENERAL');
    setShowNewUserModal(true);
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUserDepartment) {
      onNotify('Selecciona un área de la lista.', 'error');
      return;
    }
    setCreatingUser(true);
    try {
      await createAdminUser({
        name: newUserName.trim().toUpperCase(),
        cedula: newUserCedula,
        password: newUserPassword,
        role: newUserRole,
        department: newUserDepartment,
        email: newUserEmail.trim() || undefined,
        courseIds: newUserCourseIds
      });
      setShowNewUserModal(false);
      setNewUserName('');
      setNewUserCedula('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserDepartment(departmentsCatalog[0]?.name ?? 'GENERAL');
      setNewUserRole('student');
      setNewUserCourseIds([]);
      onNotify('Usuario creado correctamente.', 'success');
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newDepartmentName.trim().toUpperCase();
    if (clean.length < 2) {
      onNotify('Ingresa un nombre de área válido (mínimo 2 caracteres).', 'error');
      return;
    }
    setCreatingDepartment(true);
    try {
      const created = await createAdminDepartment(clean);
      setNewDepartmentName('');
      onNotify(`Área "${created.name}" creada correctamente.`, 'success');
      const updated = await fetchAdminDepartments();
      setDepartmentsCatalog(updated);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setCreatingDepartment(false);
    }
  };

  const handleDeleteDepartment = async (dept: DepartmentItem) => {
    setDeletingDeptId(dept.id);
    try {
      await deleteAdminDepartment(dept.id);
      onNotify(`Área "${dept.name}" eliminada.`, 'success');
      const updated = await fetchAdminDepartments();
      setDepartmentsCatalog(updated);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setDeletingDeptId(null);
    }
  };

  const handleDeleteUser = async (user: AdminUserRow) => {
    if (!window.confirm(`¿Eliminar al usuario "${user.name}" (C.C. ${user.cedula})?`)) return;
    try {
      await deleteAdminUser(user.id);
      onNotify('Usuario eliminado.', 'success');
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    }
  };

  const openCourseAssignModal = async (course: CourseSummary) => {
    setAssignCourseTarget(course);
    setAssignUserSearch('');
    setAssignDeptFilter('Todas');
    setLoadingAssignCourse(true);
    try {
      const assignedIds = await fetchCourseAssignments(course.id);
      setAssignCourseUserIds(assignedIds);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
      setAssignCourseTarget(null);
    } finally {
      setLoadingAssignCourse(false);
    }
  };

  const handleSaveCourseAssign = async () => {
    if (!assignCourseTarget) return;
    setSavingAssignCourse(true);
    try {
      await saveCourseAssignments(assignCourseTarget.id, assignCourseUserIds);
      onNotify(`Asignaciones actualizadas para "${assignCourseTarget.title}".`, 'success');
      setAssignCourseTarget(null);
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setSavingAssignCourse(false);
    }
  };

  const openUserAssignModal = async (user: AdminUserRow) => {
    setAssignUserTarget(user);
    setAssignCourseSearch('');
    setLoadingAssignUser(true);
    try {
      const assignedIds = await fetchUserAssignments(user.id);
      setAssignUserCourseIds(assignedIds);
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
      setAssignUserTarget(null);
    } finally {
      setLoadingAssignUser(false);
    }
  };

  const handleSaveUserAssign = async () => {
    if (!assignUserTarget) return;
    setSavingAssignUser(true);
    try {
      await saveUserAssignments(assignUserTarget.id, assignUserCourseIds);
      onNotify(`Cursos actualizados para ${assignUserTarget.name}.`, 'success');
      setAssignUserTarget(null);
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setSavingAssignUser(false);
    }
  };

  const openImportModal = () => {
    setShowImportModal(true);
    setImportPreview(null);
    setImportCourseIds([]);
    setImportCourseSearch('');
    setAssignToExistingUsers(true);
    setImportResult(null);
  };

  const handleImportFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLoadingImportPreview(true);
    setImportResult(null);
    try {
      const preview = await previewUsersExcelImport(file);
      setImportPreview(preview);
      onNotify(
        `Archivo leído: ${preview.validCount} usuarios nuevos detectados.`,
        'success'
      );
    } catch (err) {
      setImportPreview(null);
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setLoadingImportPreview(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!importPreview) return;
    const rowsToSend = importPreview.rows.filter(
      (r) => r.status === 'new' || (assignToExistingUsers && r.status === 'existing')
    );
    if (rowsToSend.length === 0) {
      onNotify('No hay filas válidas para importar o asignar.', 'error');
      return;
    }

    setExecutingImport(true);
    try {
      const result = await executeUsersExcelImport({
        users: rowsToSend.map((r) => ({
          name: r.name,
          cedula: r.cedula,
          department: r.department,
          email: r.email || undefined,
          role: r.role
        })),
        courseIds: importCourseIds,
        assignToExisting: assignToExistingUsers
      });
      setImportResult(result);
      onNotify(
        `Importación lista: ${result.createdCount} creados y ${result.coursesAssignedCount} asignaciones de curso.`,
        'success'
      );
      await loadAll();
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setExecutingImport(false);
    }
  };

  const handleDownloadImportSummaryCsv = () => {
    if (!importResult) return;
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const lines = [
      ['Nombre', 'Cedula', 'Area', 'Rol', 'Contrasena inicial'].join(','),
      ...importResult.createdUsers.map((u) =>
        [u.name, u.cedula, u.department, u.role, u.initialPassword].map(escapeCsv).join(',')
      )
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'resumen_usuarios_creados_edugane.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (editingCourseId) {
    return (
      <div className="view-enter">
        <CourseEditor
          courseId={editingCourseId}
          onBack={() => {
            runViewTransition(() => setEditingCourseId(null));
            void loadAll();
          }}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Gestión Docente y Administración
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            Crea cursos, registra usuarios y asigna fácilmente los cursos a cada estudiante.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold px-4 py-2.5 shadow-2xs cursor-pointer"
            >
              <HelpCircleIcon className="w-4 h-4 text-indigo-600" />
              <span>Guía de uso</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 shadow-sm cursor-pointer"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Crear curso</span>
          </button>
        </div>
      </div>

      {/* Pestañas */}
      <div className="inline-flex flex-wrap rounded-2xl bg-white border border-slate-200 p-1 shadow-2xs gap-1">
        {[
          { id: 'courses' as const, label: 'Cursos y Contenido', icon: BookOpenIcon, badge: 0 },
          {
            id: 'quizzes' as const,
            label: 'Evaluaciones',
            icon: HelpCircleIcon,
            badge: overview?.metrics.quizzesBlocked ?? 0
          },
          { id: 'overview' as const, label: 'Avance de Estudiantes', icon: AwardIcon, badge: 0 },
          { id: 'users' as const, label: 'Usuarios y Asignaciones', icon: UsersIcon, badge: 0 }
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => runViewTransition(() => setTab(item.id))}
              className={`relative z-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="admin-tab-pill absolute inset-0 -z-10 rounded-xl bg-indigo-600 shadow-xs"
                />
              )}
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    active ? 'bg-white text-indigo-700' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="h-64 rounded-3xl bg-slate-200/70 animate-pulse" />
      ) : (
        <div key={tab} className="view-enter">
          {tab === 'courses' &&
            (courses.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center">
                <p className="font-display font-bold text-lg text-slate-900">
                  Aún no hay cursos creados
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  Crea el primer curso para comenzar a cargar módulos, videos y evaluaciones.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-5 py-2.5 cursor-pointer"
                >
                  <PlusIcon className="w-4 h-4" />
                  <span>Crear primer curso</span>
                </button>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                {courses.map((course) => (
                  <article
                    key={course.id}
                    className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                          {course.category}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTogglePublished(course)}
                          className={`text-xs font-bold px-2.5 py-1 rounded-full cursor-pointer ${
                            course.published
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {course.published ? 'Publicado' : 'Borrador'}
                        </button>
                      </div>

                      <h2 className="font-display font-bold text-base text-slate-900">
                        {course.title}
                      </h2>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{course.subtitle}</p>
                      <p className="text-xs text-slate-400 mt-3">
                        {course.moduleCount ?? 0} módulos · {course.lessonCount ?? 0} lecciones ·{' '}
                        {course.durationMinutes} min
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
                      <button
                        type="button"
                        onClick={() => void openCourseAssignModal(course)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold py-2 px-3 cursor-pointer"
                      >
                        <UsersIcon className="w-3.5 h-3.5" />
                        <span>Asignar estudiantes</span>
                      </button>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCourseId(course.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold py-2 px-3 cursor-pointer"
                        >
                          <EditIcon className="w-3.5 h-3.5" />
                          <span>Editar contenido</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(course)}
                          className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                          title="Eliminar curso"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ))}

          {tab === 'quizzes' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Exámenes aprobados</p>
                  <p className="font-display text-2xl font-bold text-emerald-600 mt-1">
                    {overview.metrics.quizzesPassed}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Reprobados</p>
                  <p className="font-display text-2xl font-bold text-rose-600 mt-1">
                    {overview.metrics.quizzesFailed}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Requieren autorización</p>
                  <p className="font-display text-2xl font-bold text-amber-600 mt-1">
                    {overview.metrics.quizzesBlocked}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Total evaluaciones</p>
                  <p className="font-display text-2xl font-bold text-slate-900 mt-1">
                    {overview.quizResults.length}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={quizSearch}
                    onChange={(e) => setQuizSearch(e.target.value)}
                    placeholder="Buscar por estudiante, cédula o examen..."
                    className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
                  />
                </div>
                <select
                  value={quizCourseFilter}
                  onChange={(e) => setQuizCourseFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="all">Curso: Todos</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <select
                  value={quizStatusFilter}
                  onChange={(e) =>
                    setQuizStatusFilter(e.target.value as 'all' | AdminQuizResultRow['status'])
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                >
                  <option value="all">Estado: Todos</option>
                  <option value="passed">Aprobados</option>
                  <option value="blocked">Requieren autorización</option>
                  <option value="failed">Reprobados (con intentos)</option>
                  <option value="pending">Sin presentar</option>
                </select>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Estudiante</th>
                      <th className="px-5 py-3 font-semibold">Curso y Examen</th>
                      <th className="px-5 py-3 font-semibold">Nota / Mínimo</th>
                      <th className="px-5 py-3 font-semibold">Intentos</th>
                      <th className="px-5 py-3 font-semibold">Estado</th>
                      <th className="px-5 py-3 font-semibold text-right">Autorización</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredQuizResults.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                          No hay resultados de evaluaciones con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      filteredQuizResults.map((row) => {
                        const rowKey = `${row.userId}:${row.lessonId}`;
                        const isAuthLoading = authorizingKey === rowKey;
                        return (
                          <tr key={rowKey}>
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-slate-900">{row.userName}</p>
                              <p className="text-xs text-slate-500">
                                C.C. {row.userCedula} · {row.department}
                              </p>
                            </td>
                            <td className="px-5 py-3.5">
                              <p className="text-sm font-medium text-slate-800">{row.lessonTitle}</p>
                              <p className="text-xs text-slate-500">{row.courseTitle}</p>
                            </td>
                            <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">
                              {row.quizScore !== null ? `${row.quizScore}%` : '—'} /{' '}
                              <span className="text-slate-400">{row.passingScore}%</span>
                            </td>
                            <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">
                              {row.attemptsUsed} / {row.totalAllowedAttempts}
                              {row.extraAttemptsGranted > 0 && (
                                <span className="ml-1.5 text-[10px] text-indigo-600">
                                  (+{row.extraAttemptsGranted} extra)
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              {row.status === 'passed' && (
                                <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                                  <CheckCircleIcon className="w-3.5 h-3.5" />
                                  Aprobado
                                </span>
                              )}
                              {row.status === 'blocked' && (
                                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                                  Requiere autorización
                                </span>
                              )}
                              {row.status === 'failed' && (
                                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
                                  Reprobado
                                </span>
                              )}
                              {row.status === 'pending' && (
                                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                                  Sin presentar
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              {!row.completed && row.attemptsUsed > 0 ? (
                                <button
                                  type="button"
                                  disabled={isAuthLoading}
                                  onClick={() => void handleAuthorizeAttempt(row)}
                                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${
                                    row.status === 'blocked'
                                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                                      : 'bg-slate-100 hover:bg-indigo-50 text-indigo-700'
                                  }`}
                                >
                                  {isAuthLoading ? 'Autorizando...' : '+ Autorizar intento'}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Cursos publicados</p>
                  <p className="font-display text-2xl font-bold text-slate-900 mt-1">
                    {overview.metrics.publishedCourses} / {overview.metrics.totalCourses}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Usuarios registrados</p>
                  <p className="font-display text-2xl font-bold text-slate-900 mt-1">
                    {overview.metrics.totalUsers}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Asignaciones activas</p>
                  <p className="font-display text-2xl font-bold text-slate-900 mt-1">
                    {overview.metrics.totalEnrollments}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Certificados emitidos</p>
                  <p className="font-display text-2xl font-bold text-slate-900 mt-1">
                    {overview.metrics.totalCertificates}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Estudiante</th>
                      <th className="px-5 py-3 font-semibold">Área</th>
                      <th className="px-5 py-3 font-semibold">Curso</th>
                      <th className="px-5 py-3 font-semibold">Progreso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.studentProgress.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-sm text-slate-500">
                          Aún no hay estudiantes con cursos asignados.
                        </td>
                      </tr>
                    ) : (
                      overview.studentProgress.map((row) => (
                        <tr key={row.enrollmentId}>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-900">{row.userName}</p>
                            <p className="text-xs text-slate-500">
                              C.C. {row.userCedula}
                              {row.userEmail ? ` · ${row.userEmail}` : ''}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-600">{row.department}</td>
                          <td className="px-5 py-3.5 text-sm font-medium text-slate-800">
                            {row.courseTitle}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    row.progressPercent === 100
                                      ? 'bg-emerald-500'
                                      : 'bg-indigo-600'
                                  }`}
                                  style={{ width: `${row.progressPercent}%` }}
                                />
                              </div>
                              <span className="text-xs font-bold text-slate-700">
                                {row.progressPercent}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-5 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Usuarios registrados ({users.length})
                  </p>
                  <p className="text-xs text-slate-500">
                    Crea usuarios y asígnales fácilmente sus cursos habilitados.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {currentUser.role === 'admin' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowDepartmentsModal(true)}
                        className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold px-3.5 py-2.5 shadow-2xs cursor-pointer"
                      >
                        <DatabaseIcon className="w-4 h-4 text-indigo-600" />
                        <span>Gestionar áreas ({departmentsCatalog.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={openImportModal}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 shadow-sm cursor-pointer"
                      >
                        <UploadIcon className="w-4 h-4" />
                        <span>Importar Excel</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={openNewUserModal}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2.5 shadow-sm cursor-pointer"
                  >
                    <PlusIcon className="w-4 h-4" />
                    <span>Crear usuario</span>
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Usuario</th>
                      <th className="px-5 py-3 font-semibold">Área</th>
                      <th className="px-5 py-3 font-semibold">Cursos asignados</th>
                      <th className="px-5 py-3 font-semibold">Certificados</th>
                      <th className="px-5 py-3 font-semibold">Rol</th>
                      {currentUser.role === 'admin' && (
                        <th className="px-5 py-3 font-semibold text-right">Acciones</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{u.name}</p>
                          <p className="text-xs text-slate-500">
                            C.C. {u.cedula}
                            {u.email ? ` · ${u.email}` : ''}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{u.department}</td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => void openUserAssignModal(u)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <BookOpenIcon className="w-3.5 h-3.5" />
                            <span>Asignar cursos ({u.enrollmentsCount})</span>
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">
                          {u.certificatesCount}
                        </td>
                        <td className="px-5 py-3.5">
                          {currentUser.role === 'admin' ? (
                            <select
                              value={u.role}
                              onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold bg-white"
                            >
                              <option value="student">Estudiante</option>
                              <option value="instructor">Docente</option>
                              <option value="admin">Administrador</option>
                            </select>
                          ) : (
                            <span className="text-xs font-semibold text-slate-700">
                              {u.role === 'admin'
                                ? 'Administrador'
                                : u.role === 'instructor'
                                  ? 'Docente'
                                  : 'Estudiante'}
                            </span>
                          )}
                        </td>
                        {currentUser.role === 'admin' && (
                          <td className="px-5 py-3.5 text-right">
                            {u.id !== currentUser.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Eliminar usuario"
                              >
                                <TrashIcon className="w-4 h-4" />
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-medium">
                                Sesión actual
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal importar usuarios desde Excel (solo Admin) */}
      {showImportModal && currentUser.role === 'admin' && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-4xl p-6 sm:p-7 shadow-2xl space-y-5 my-6 max-h-[92vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Importar usuarios desde Excel y asignar cursos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cada usuario nuevo recibirá contraseña automática{' '}
                  <strong className="text-slate-700">CV + los 3 últimos dígitos de su cédula</strong>{' '}
                  (ej. cédula 1001060235 → clave <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-indigo-700">CV235</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            {!importResult ? (
              <div className="flex-1 overflow-y-auto space-y-5 pr-1">
                {/* Paso 1: Descargar plantilla y subir Excel */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900">
                      1. Sube tu archivo Excel (.xlsx o .csv)
                    </p>
                    <p className="text-xs text-slate-600">
                      Columnas requeridas: <strong>Nombre completo</strong> y <strong>Cédula</strong>.
                      Opcionales: <em>Área</em>, <em>Correo</em> y <em>Rol</em> (Estudiante o Docente).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <a
                      href={getUsersImportTemplateUrl()}
                      download="plantilla_usuarios_edugane.xlsx"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold px-3.5 py-2.5 cursor-pointer"
                    >
                      <DownloadIcon className="w-4 h-4 text-indigo-600" />
                      <span>Descargar plantilla (.xlsx)</span>
                    </a>

                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 shadow-sm cursor-pointer">
                      <UploadIcon className="w-4 h-4" />
                      <span>
                        {loadingImportPreview
                          ? 'Leyendo archivo...'
                          : importPreview
                            ? 'Cambiar archivo'
                            : 'Seleccionar Excel'}
                      </span>
                      <input
                        type="file"
                        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                        onChange={handleImportFileSelected}
                        disabled={loadingImportPreview || executingImport}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {/* Paso 2: Vista previa de usuarios + Selección de cursos */}
                {importPreview && (
                  <>
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900">
                          2. Vista previa de usuarios ({importPreview.fileName})
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          <span className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-1">
                            Nuevos: {importPreview.validCount}
                          </span>
                          <span className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1">
                            Ya existen: {importPreview.existingCount}
                          </span>
                          {importPreview.invalidCount > 0 && (
                            <span className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-1">
                              Con error: {importPreview.invalidCount}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="border border-slate-200 rounded-2xl overflow-x-auto max-h-56 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase sticky top-0">
                            <tr>
                              <th className="px-3.5 py-2.5 font-semibold">Fila</th>
                              <th className="px-3.5 py-2.5 font-semibold">Nombre</th>
                              <th className="px-3.5 py-2.5 font-semibold">Cédula</th>
                              <th className="px-3.5 py-2.5 font-semibold">Área</th>
                              <th className="px-3.5 py-2.5 font-semibold">Rol</th>
                              <th className="px-3.5 py-2.5 font-semibold">Contraseña</th>
                              <th className="px-3.5 py-2.5 font-semibold">Estado</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {importPreview.rows.map((row) => (
                              <tr key={`${row.rowNumber}-${row.cedula}`} className="hover:bg-slate-50/70">
                                <td className="px-3.5 py-2 text-slate-400 font-medium">
                                  #{row.rowNumber}
                                </td>
                                <td className="px-3.5 py-2 font-semibold text-slate-900">
                                  {row.name || '—'}
                                  {row.email ? (
                                    <span className="block text-[11px] text-slate-400 font-normal">
                                      {row.email}
                                    </span>
                                  ) : null}
                                </td>
                                <td className="px-3.5 py-2 text-slate-700 font-mono">
                                  {row.cedula || '—'}
                                </td>
                                <td className="px-3.5 py-2 text-slate-600">{row.department}</td>
                                <td className="px-3.5 py-2 text-slate-600">
                                  {row.role === 'admin'
                                    ? 'Admin'
                                    : row.role === 'instructor'
                                      ? 'Docente'
                                      : 'Estudiante'}
                                </td>
                                <td className="px-3.5 py-2">
                                  {row.status === 'new' ? (
                                    <code className="rounded bg-indigo-50 text-indigo-700 px-2 py-0.5 font-bold">
                                      {row.generatedPassword}
                                    </code>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="px-3.5 py-2">
                                  {row.status === 'new' && (
                                    <span className="inline-flex rounded-md bg-emerald-50 text-emerald-700 px-2 py-0.5 font-semibold">
                                      Se creará
                                    </span>
                                  )}
                                  {row.status === 'existing' && (
                                    <span
                                      title={row.reason ?? undefined}
                                      className="inline-flex rounded-md bg-amber-50 text-amber-800 px-2 py-0.5 font-semibold"
                                    >
                                      Ya existe
                                    </span>
                                  )}
                                  {row.status === 'invalid' && (
                                    <span className="inline-flex rounded-md bg-rose-50 text-rose-700 px-2 py-0.5 font-semibold">
                                      {row.reason || 'Inválido'}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Paso 3: Asignación de cursos en bloque */}
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            3. ¿Qué cursos deseas asignar a todos estos usuarios?
                          </p>
                          <p className="text-xs text-slate-600">
                            Marca los cursos que quedarán habilitados apenas termines la carga (
                            {importCourseIds.length} seleccionados).
                          </p>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => setImportCourseIds(courses.map((c) => c.id))}
                            className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                          >
                            Seleccionar todos
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportCourseIds([])}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Limpiar
                          </button>
                        </div>
                      </div>

                      <div className="relative">
                        <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={importCourseSearch}
                          onChange={(e) => setImportCourseSearch(e.target.value)}
                          placeholder="Buscar curso por título o categoría..."
                          className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                        {filteredImportCourses.length === 0 ? (
                          <p className="text-xs text-slate-500 col-span-2 py-2 text-center">
                            No hay cursos que coincidan con la búsqueda.
                          </p>
                        ) : (
                          filteredImportCourses.map((course) => {
                            const checked = importCourseIds.includes(course.id);
                            return (
                              <label
                                key={course.id}
                                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition ${
                                  checked
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-200'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) =>
                                      setImportCourseIds((prev) =>
                                        e.target.checked
                                          ? [...prev, course.id]
                                          : prev.filter((id) => id !== course.id)
                                      )
                                    }
                                    className="rounded text-indigo-600"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold truncate">{course.title}</p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {course.category} · {course.level}
                                    </p>
                                  </div>
                                </div>
                                {!course.published && (
                                  <span className="text-[10px] font-semibold bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full shrink-0">
                                    Borrador
                                  </span>
                                )}
                              </label>
                            );
                          })
                        )}
                      </div>

                      {importPreview.existingCount > 0 && (
                        <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={assignToExistingUsers}
                            onChange={(e) => setAssignToExistingUsers(e.target.checked)}
                            className="rounded text-indigo-600"
                          />
                          <span>
                            Asignar también los cursos seleccionados a los{' '}
                            <strong>{importPreview.existingCount}</strong> usuarios del Excel que ya
                            existen en EduGane (sin cambiar su contraseña).
                          </span>
                        </label>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* Resultado final de la importación */
              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CheckCircleIcon className="w-6 h-6 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-emerald-950">
                        Importación completada correctamente
                      </p>
                      <p className="text-xs text-emerald-800">
                        Usuarios creados: <strong>{importResult.createdCount}</strong> · Existentes
                        actualizados: <strong>{importResult.existingAssignedCount}</strong> ·
                        Asignaciones de cursos: <strong>{importResult.coursesAssignedCount}</strong>
                      </p>
                    </div>
                  </div>
                  {importResult.createdUsers.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadImportSummaryCsv}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-semibold px-3.5 py-2 cursor-pointer"
                    >
                      <DownloadIcon className="w-4 h-4" />
                      <span>Descargar contraseñas (.csv)</span>
                    </button>
                  )}
                </div>

                {importResult.createdUsers.length > 0 && (
                  <div className="border border-slate-200 rounded-2xl overflow-x-auto max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Nombre</th>
                          <th className="px-4 py-2.5 font-semibold">Cédula</th>
                          <th className="px-4 py-2.5 font-semibold">Área</th>
                          <th className="px-4 py-2.5 font-semibold">Contraseña inicial</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importResult.createdUsers.map((u) => (
                          <tr key={u.id}>
                            <td className="px-4 py-2 font-semibold text-slate-900">{u.name}</td>
                            <td className="px-4 py-2 font-mono text-slate-700">{u.cedula}</td>
                            <td className="px-4 py-2 text-slate-600">{u.department}</td>
                            <td className="px-4 py-2">
                              <code className="rounded bg-indigo-50 text-indigo-700 px-2 py-0.5 font-bold">
                                {u.initialPassword}
                              </code>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {importResult.skippedRows.length > 0 && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-1.5">
                    <p className="text-xs font-bold text-amber-900">
                      Filas omitidas ({importResult.skippedRows.length})
                    </p>
                    <ul className="text-xs text-amber-800 space-y-1 max-h-28 overflow-y-auto">
                      {importResult.skippedRows.map((s, idx) => (
                        <li key={`${s.cedula}-${idx}`}>
                          <strong>{s.name}</strong> ({s.cedula}): {s.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {importResult ? (
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  Cerrar y ver usuarios
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowImportModal(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={
                      !importPreview ||
                      executingImport ||
                      (importPreview.validCount === 0 &&
                        (!assignToExistingUsers ||
                          importPreview.existingCount === 0 ||
                          importCourseIds.length === 0))
                    }
                    onClick={handleExecuteImport}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    {executingImport
                      ? 'Importando usuarios...'
                      : `Importar ${importPreview?.validCount ?? 0} nuevos${
                          importCourseIds.length > 0
                            ? ` y asignar ${importCourseIds.length} curso(s)`
                            : ''
                        }`}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal gestionar áreas (solo Admin) */}
      {showDepartmentsModal && currentUser.role === 'admin' && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg p-6 sm:p-7 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Gestionar áreas de la empresa
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Las áreas se guardan en <strong>MAYÚSCULAS</strong> y evitan duplicados. Solo
                  estas áreas aparecerán al crear un usuario manualmente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDepartmentsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDepartment} className="flex gap-2">
              <input
                type="text"
                required
                minLength={2}
                value={newDepartmentName}
                onChange={(e) => setNewDepartmentName(e.target.value.toUpperCase())}
                placeholder="NUEVA ÁREA (EJ. LOGÍSTICA)"
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm uppercase"
              />
              <button
                type="submit"
                disabled={creatingDepartment}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold cursor-pointer shrink-0"
              >
                <PlusIcon className="w-4 h-4" />
                <span>{creatingDepartment ? 'Guardando...' : 'Agregar'}</span>
              </button>
            </form>

            <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {departmentsCatalog.map((dept) => (
                <div
                  key={dept.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{dept.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {dept.usersCount} {dept.usersCount === 1 ? 'usuario' : 'usuarios'}
                    </p>
                  </div>
                  {dept.usersCount === 0 && departmentsCatalog.length > 1 ? (
                    <button
                      type="button"
                      disabled={deletingDeptId === dept.id}
                      onClick={() => handleDeleteDepartment(dept)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                      title="Eliminar área sin usuarios"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400 font-medium">
                      {dept.usersCount > 0 ? 'En uso' : 'Base'}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowDepartmentsModal(false)}
                className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal crear usuario (Admin y Docente) */}
      {showNewUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateUser}
            className="bg-white rounded-3xl w-full max-w-lg p-6 sm:p-7 shadow-2xl space-y-4 my-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Crear nuevo usuario</h2>
              <button
                type="button"
                onClick={() => setShowNewUserModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nombre completo <span className="text-slate-400 font-normal">(en MAYÚSCULAS)</span>
              </label>
              <input
                type="text"
                required
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value.toUpperCase())}
                placeholder="EJ. ANA MARÍA PÉREZ"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm uppercase"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Número de cédula
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={newUserCedula}
                  onChange={(e) => setNewUserCedula(e.target.value)}
                  placeholder="Ej. 1020304050"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Correo <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <input
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="usuario@empresa.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Contraseña inicial
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">Área</label>
                  {currentUser.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => setShowDepartmentsModal(true)}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                    >
                      + Nueva área
                    </button>
                  )}
                </div>
                <select
                  required
                  value={newUserDepartment}
                  onChange={(e) => setNewUserDepartment(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm bg-white uppercase"
                >
                  {departmentsCatalog.length === 0 ? (
                    <option value="">Sin áreas creadas</option>
                  ) : (
                    departmentsCatalog.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Rol</label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm bg-white"
                >
                  <option value="student">Estudiante</option>
                  <option value="instructor">Docente</option>
                  {currentUser.role === 'admin' && (
                    <option value="admin">Administrador</option>
                  )}
                </select>
              </div>
            </div>

            {courses.length > 0 && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Asignar cursos de inmediato ({newUserCourseIds.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewUserCourseIds(
                        newUserCourseIds.length === courses.length
                          ? []
                          : courses.map((c) => c.id)
                      )
                    }
                    className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    {newUserCourseIds.length === courses.length ? 'Quitar todos' : 'Marcar todos'}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {courses.map((c) => {
                    const checked = newUserCourseIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex items-center gap-2.5 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs cursor-pointer hover:border-indigo-300"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewUserCourseIds((prev) =>
                              checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                            )
                          }
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span className="font-medium text-slate-800 truncate">{c.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewUserModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creatingUser}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {creatingUser ? 'Creando...' : 'Crear usuario'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 1: Asignar estudiantes a un curso */}
      {assignCourseTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl p-6 sm:p-7 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  Asignar estudiantes al curso
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {assignCourseTarget.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAssignCourseTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={assignUserSearch}
                  onChange={(e) => setAssignUserSearch(e.target.value)}
                  placeholder="Buscar por nombre, cédula o área..."
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
                />
              </div>
              <select
                value={assignDeptFilter}
                onChange={(e) => setAssignDeptFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                <option value="Todas">Área: Todas</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{assignCourseUserIds.length} seleccionados</span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setAssignCourseUserIds((prev) =>
                      Array.from(new Set([...prev, ...filteredAssignUsers.map((u) => u.id)]))
                    )
                  }
                  className="font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Seleccionar visibles
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const visibleIds = new Set(filteredAssignUsers.map((u) => u.id));
                    setAssignCourseUserIds((prev) => prev.filter((id) => !visibleIds.has(id)));
                  }}
                  className="font-semibold text-slate-500 hover:underline cursor-pointer"
                >
                  Quitar visibles
                </button>
              </div>
            </div>

            {loadingAssignCourse ? (
              <div className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {filteredAssignUsers.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 py-8">
                    No hay usuarios que coincidan con el filtro.
                  </p>
                ) : (
                  filteredAssignUsers.map((u) => {
                    const checked = assignCourseUserIds.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer transition ${
                          checked
                            ? 'border-indigo-300 bg-indigo-50/60'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAssignCourseUserIds((prev) =>
                                checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                              )
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {u.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              C.C. {u.cedula} · {u.department}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                          {u.role === 'admin'
                            ? 'Admin'
                            : u.role === 'instructor'
                              ? 'Docente'
                              : 'Estudiante'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAssignCourseTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingAssignCourse || loadingAssignCourse}
                onClick={handleSaveCourseAssign}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingAssignCourse ? 'Guardando...' : 'Guardar asignaciones'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Asignar cursos a un usuario */}
      {assignUserTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl p-6 sm:p-7 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  Asignar cursos a usuario
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {assignUserTarget.name}
                </h2>
                <p className="text-xs text-slate-500">
                  C.C. {assignUserTarget.cedula} · {assignUserTarget.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignUserTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={assignCourseSearch}
                onChange={(e) => setAssignCourseSearch(e.target.value)}
                placeholder="Buscar curso por nombre o categoría..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{assignUserCourseIds.length} cursos asignados</span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setAssignUserCourseIds((prev) =>
                      Array.from(new Set([...prev, ...filteredAssignCourses.map((c) => c.id)]))
                    )
                  }
                  className="font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Marcar todos
                </button>
                <button
                  type="button"
                  onClick={() => setAssignUserCourseIds([])}
                  className="font-semibold text-slate-500 hover:underline cursor-pointer"
                >
                  Quitar todos
                </button>
              </div>
            </div>

            {loadingAssignUser ? (
              <div className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {filteredAssignCourses.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 py-8">
                    No hay cursos disponibles para asignar.
                  </p>
                ) : (
                  filteredAssignCourses.map((c) => {
                    const checked = assignUserCourseIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer transition ${
                          checked
                            ? 'border-indigo-300 bg-indigo-50/60'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAssignUserCourseIds((prev) =>
                                checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                              )
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {c.title}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {c.category} · {c.level} · {c.durationMinutes} min
                            </p>
                          </div>
                        </div>
                        {!c.published && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">
                            Borrador
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAssignUserTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingAssignUser || loadingAssignUser}
                onClick={handleSaveUserAssign}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingAssignUser ? 'Guardando...' : 'Guardar cursos'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal crear curso */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCourse}
            className="bg-white rounded-3xl w-full max-w-lg p-6 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Crear nuevo curso</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Título</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Inducción Corporativa 2026"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Subtítulo</label>
              <input
                type="text"
                required
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Resumen breve en una línea"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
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
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Duración (min)
                </label>
                <input
                  type="number"
                  min={5}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Color</label>
                <select
                  value={coverGradient}
                  onChange={(e) => setCoverGradient(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {GRADIENTS.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Descripción</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Qué aprenderá el estudiante en este curso..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {creating ? 'Creando...' : 'Crear y editar temario'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
