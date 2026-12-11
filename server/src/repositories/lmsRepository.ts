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

export interface LmsRepository {
  // Users
  listUsers(): Promise<User[]>;
  findUserById(id: string): Promise<User | null>;
  findUserByCedula(cedula: string): Promise<User | null>;
  findUserByEmail(email: string): Promise<User | null>;
  createUser(user: User): Promise<User>;
  updateUserRole(id: string, role: UserRole): Promise<User | null>;
  deleteUser(id: string): Promise<boolean>;

  // Departments
  listDepartments(): Promise<Department[]>;
  createDepartment(dept: Department): Promise<Department>;
  deleteDepartment(id: string): Promise<boolean>;

  // Courses
  listCourses(): Promise<Course[]>;
  findCourseById(id: string): Promise<Course | null>;
  findCourseBySlug(slug: string): Promise<Course | null>;
  createCourse(course: Course): Promise<Course>;
  updateCourse(id: string, patch: Partial<Course>): Promise<Course | null>;
  deleteCourse(id: string): Promise<boolean>;

  // Modules
  listModulesByCourse(courseId: string): Promise<Module[]>;
  findModuleById(id: string): Promise<Module | null>;
  createModule(mod: Module): Promise<Module>;
  updateModule(id: string, patch: Partial<Module>): Promise<Module | null>;
  deleteModule(id: string): Promise<boolean>;

  // Lessons
  listLessonsByModule(moduleId: string): Promise<Lesson[]>;
  listLessonsByCourse(courseId: string): Promise<Lesson[]>;
  findLessonById(id: string): Promise<Lesson | null>;
  createLesson(lesson: Lesson): Promise<Lesson>;
  updateLesson(id: string, patch: Partial<Lesson>): Promise<Lesson | null>;
  deleteLesson(id: string): Promise<boolean>;

  // Enrollments
  listEnrollmentsByUser(userId: string): Promise<Enrollment[]>;
  listAllEnrollments(): Promise<Enrollment[]>;
  findEnrollment(userId: string, courseId: string): Promise<Enrollment | null>;
  upsertEnrollment(enrollment: Enrollment): Promise<Enrollment>;
  deleteEnrollment(userId: string, courseId: string): Promise<boolean>;

  // Lesson Progress
  listProgressByUser(userId: string): Promise<LessonProgress[]>;
  listProgressByUserAndCourse(userId: string, courseId: string): Promise<LessonProgress[]>;
  listAllProgress(): Promise<LessonProgress[]>;
  upsertLessonProgress(progress: LessonProgress): Promise<LessonProgress>;

  // Certificates
  listCertificatesByUser(userId: string): Promise<Certificate[]>;
  listAllCertificates(): Promise<Certificate[]>;
  findCertificateByCode(code: string): Promise<Certificate | null>;
  findCertificateByUserAndCourse(userId: string, courseId: string): Promise<Certificate | null>;
  createCertificate(certificate: Certificate): Promise<Certificate>;

  // Bulk helpers (for Moodle migration)
  seedIfEmpty(data: StoreData): Promise<void>;
}
