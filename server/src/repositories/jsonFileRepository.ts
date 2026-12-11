import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeedData } from '../data/seedData.js';
import { normalizeCedula } from '../utils/auth.js';
import type {
  Certificate,
  Course,
  Department,
  Enrollment,
  Lesson,
  LessonProgress,
  Module,
  StoreData,
  User,
  UserRole
} from '../types/lms.js';
import type { LmsRepository } from './lmsRepository.js';

export class JsonFileRepository implements LmsRepository {
  private readonly filePath: string;
  private data: StoreData;

  constructor(filePath?: string) {
    const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
    this.filePath = filePath ?? resolve(serverRoot, 'data', 'edugane-store.json');
    this.data = this.loadOrInitialize();
  }

  private loadOrInitialize(): StoreData {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    if (!existsSync(this.filePath)) {
      const seed = createSeedData();
      this.writeStore(seed);
      return seed;
    }
    try {
      const raw = readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as StoreData;
      if (!Array.isArray(parsed.users) || !Array.isArray(parsed.courses)) {
        throw new Error('Formato inválido');
      }
      return parsed;
    } catch {
      const seed = createSeedData();
      this.writeStore(seed);
      return seed;
    }
  }

  private writeStore(store: StoreData): void {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const tempPath = `${this.filePath}.tmp`;
    writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
    renameSync(tempPath, this.filePath);
  }

  private persist(): void {
    this.writeStore(this.data);
  }

  async seedIfEmpty(seed: StoreData): Promise<void> {
    if (this.data.users.length === 0 && this.data.courses.length === 0) {
      this.data = seed;
      this.persist();
    }
  }

  // Users
  async listUsers(): Promise<User[]> {
    return [...this.data.users];
  }

  async findUserById(id: string): Promise<User | null> {
    return this.data.users.find((u) => u.id === id) ?? null;
  }

  async findUserByCedula(cedula: string): Promise<User | null> {
    const normalized = normalizeCedula(cedula);
    if (!normalized) return null;
    return this.data.users.find((u) => normalizeCedula(u.cedula) === normalized) ?? null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    return (
      this.data.users.find((u) => u.email && u.email.toLowerCase() === normalized) ?? null
    );
  }

  async createUser(user: User): Promise<User> {
    this.data.users.push(user);
    this.persist();
    return user;
  }

  async updateUserRole(id: string, role: UserRole): Promise<User | null> {
    const user = this.data.users.find((u) => u.id === id);
    if (!user) return null;
    user.role = role;
    this.persist();
    return user;
  }

  async deleteUser(id: string): Promise<boolean> {
    const exists = this.data.users.some((u) => u.id === id);
    if (!exists) return false;
    this.data.users = this.data.users.filter((u) => u.id !== id);
    this.data.enrollments = this.data.enrollments.filter((e) => e.userId !== id);
    this.data.lessonProgress = this.data.lessonProgress.filter((p) => p.userId !== id);
    this.data.certificates = this.data.certificates.filter((c) => c.userId !== id);
    this.persist();
    return true;
  }

  // Courses
  async listCourses(): Promise<Course[]> {
    return [...this.data.courses];
  }

  async findCourseById(id: string): Promise<Course | null> {
    return this.data.courses.find((c) => c.id === id) ?? null;
  }

  async findCourseBySlug(slug: string): Promise<Course | null> {
    return this.data.courses.find((c) => c.slug === slug) ?? null;
  }

  async createCourse(course: Course): Promise<Course> {
    this.data.courses.push(course);
    this.persist();
    return course;
  }

  async updateCourse(id: string, patch: Partial<Course>): Promise<Course | null> {
    const idx = this.data.courses.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    this.data.courses[idx] = { ...this.data.courses[idx], ...patch };
    this.persist();
    return this.data.courses[idx];
  }

  async deleteCourse(id: string): Promise<boolean> {
    const exists = this.data.courses.some((c) => c.id === id);
    if (!exists) return false;
    const moduleIds = new Set(
      this.data.modules.filter((m) => m.courseId === id).map((m) => m.id)
    );
    this.data.courses = this.data.courses.filter((c) => c.id !== id);
    this.data.modules = this.data.modules.filter((m) => m.courseId !== id);
    this.data.lessons = this.data.lessons.filter((l) => !moduleIds.has(l.moduleId));
    this.data.enrollments = this.data.enrollments.filter((e) => e.courseId !== id);
    this.data.lessonProgress = this.data.lessonProgress.filter((p) => p.courseId !== id);
    this.data.certificates = this.data.certificates.filter((c) => c.courseId !== id);
    this.persist();
    return true;
  }

  // Modules
  async listModulesByCourse(courseId: string): Promise<Module[]> {
    return this.data.modules
      .filter((m) => m.courseId === courseId)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }

  async findModuleById(id: string): Promise<Module | null> {
    return this.data.modules.find((m) => m.id === id) ?? null;
  }

  async createModule(mod: Module): Promise<Module> {
    this.data.modules.push(mod);
    this.persist();
    return mod;
  }

  async updateModule(id: string, patch: Partial<Module>): Promise<Module | null> {
    const idx = this.data.modules.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    this.data.modules[idx] = { ...this.data.modules[idx], ...patch };
    this.persist();
    return this.data.modules[idx];
  }

  async deleteModule(id: string): Promise<boolean> {
    const exists = this.data.modules.some((m) => m.id === id);
    if (!exists) return false;
    const lessonIds = new Set(
      this.data.lessons.filter((l) => l.moduleId === id).map((l) => l.id)
    );
    this.data.modules = this.data.modules.filter((m) => m.id !== id);
    this.data.lessons = this.data.lessons.filter((l) => l.moduleId !== id);
    this.data.lessonProgress = this.data.lessonProgress.filter((p) => !lessonIds.has(p.lessonId));
    this.persist();
    return true;
  }

  // Lessons
  async listLessonsByModule(moduleId: string): Promise<Lesson[]> {
    return this.data.lessons
      .filter((l) => l.moduleId === moduleId)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }

  async listLessonsByCourse(courseId: string): Promise<Lesson[]> {
    const modules = await this.listModulesByCourse(courseId);
    const modOrder = new Map(modules.map((m) => [m.id, m.orderIndex]));
    return this.data.lessons
      .filter((l) => modOrder.has(l.moduleId))
      .sort((a, b) => {
        const ma = modOrder.get(a.moduleId) ?? 0;
        const mb = modOrder.get(b.moduleId) ?? 0;
        return ma !== mb ? ma - mb : a.orderIndex - b.orderIndex;
      });
  }

  async findLessonById(id: string): Promise<Lesson | null> {
    return this.data.lessons.find((l) => l.id === id) ?? null;
  }

  async createLesson(lesson: Lesson): Promise<Lesson> {
    this.data.lessons.push(lesson);
    this.persist();
    return lesson;
  }

  async updateLesson(id: string, patch: Partial<Lesson>): Promise<Lesson | null> {
    const idx = this.data.lessons.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    this.data.lessons[idx] = { ...this.data.lessons[idx], ...patch };
    this.persist();
    return this.data.lessons[idx];
  }

  async deleteLesson(id: string): Promise<boolean> {
    const exists = this.data.lessons.some((l) => l.id === id);
    if (!exists) return false;
    this.data.lessons = this.data.lessons.filter((l) => l.id !== id);
    this.data.lessonProgress = this.data.lessonProgress.filter((p) => p.lessonId !== id);
    this.persist();
    return true;
  }

  // Enrollments
  async listEnrollmentsByUser(userId: string): Promise<Enrollment[]> {
    return this.data.enrollments.filter((e) => e.userId === userId);
  }

  async listAllEnrollments(): Promise<Enrollment[]> {
    return [...this.data.enrollments];
  }

  async findEnrollment(userId: string, courseId: string): Promise<Enrollment | null> {
    return (
      this.data.enrollments.find((e) => e.userId === userId && e.courseId === courseId) ?? null
    );
  }

  async upsertEnrollment(enrollment: Enrollment): Promise<Enrollment> {
    const idx = this.data.enrollments.findIndex(
      (e) => e.userId === enrollment.userId && e.courseId === enrollment.courseId
    );
    if (idx === -1) {
      this.data.enrollments.push(enrollment);
    } else {
      this.data.enrollments[idx] = enrollment;
    }
    this.persist();
    return enrollment;
  }

  async deleteEnrollment(userId: string, courseId: string): Promise<boolean> {
    const exists = this.data.enrollments.some(
      (e) => e.userId === userId && e.courseId === courseId
    );
    if (!exists) return false;
    this.data.enrollments = this.data.enrollments.filter(
      (e) => !(e.userId === userId && e.courseId === courseId)
    );
    this.data.lessonProgress = this.data.lessonProgress.filter(
      (p) => !(p.userId === userId && p.courseId === courseId)
    );
    this.persist();
    return true;
  }

  // Lesson Progress
  async listProgressByUser(userId: string): Promise<LessonProgress[]> {
    return this.data.lessonProgress.filter((p) => p.userId === userId);
  }

  async listProgressByUserAndCourse(userId: string, courseId: string): Promise<LessonProgress[]> {
    return this.data.lessonProgress.filter((p) => p.userId === userId && p.courseId === courseId);
  }

  async listAllProgress(): Promise<LessonProgress[]> {
    return [...this.data.lessonProgress];
  }

  async upsertLessonProgress(progress: LessonProgress): Promise<LessonProgress> {
    const idx = this.data.lessonProgress.findIndex(
      (p) => p.userId === progress.userId && p.lessonId === progress.lessonId
    );
    if (idx === -1) {
      this.data.lessonProgress.push(progress);
    } else {
      this.data.lessonProgress[idx] = progress;
    }
    this.persist();
    return progress;
  }

  // Certificates
  async listCertificatesByUser(userId: string): Promise<Certificate[]> {
    return this.data.certificates.filter((c) => c.userId === userId);
  }

  async listAllCertificates(): Promise<Certificate[]> {
    return [...this.data.certificates];
  }

  async findCertificateByCode(code: string): Promise<Certificate | null> {
    return (
      this.data.certificates.find((c) => c.code.toLowerCase() === code.trim().toLowerCase()) ?? null
    );
  }

  async findCertificateByUserAndCourse(
    userId: string,
    courseId: string
  ): Promise<Certificate | null> {
    return (
      this.data.certificates.find((c) => c.userId === userId && c.courseId === courseId) ?? null
    );
  }

  async createCertificate(certificate: Certificate): Promise<Certificate> {
    this.data.certificates.push(certificate);
    this.persist();
    return certificate;
  }

  // Departments
  async listDepartments(): Promise<Department[]> {
    this.data.departments ??= [];
    return [...this.data.departments].sort((a, b) => a.name.localeCompare(b.name));
  }

  async createDepartment(dept: Department): Promise<Department> {
    this.data.departments ??= [];
    this.data.departments.push(dept);
    this.persist();
    return dept;
  }

  async deleteDepartment(id: string): Promise<boolean> {
    this.data.departments ??= [];
    const idx = this.data.departments.findIndex((d) => d.id === id);
    if (idx === -1) return false;
    this.data.departments.splice(idx, 1);
    this.persist();
    return true;
  }
}
