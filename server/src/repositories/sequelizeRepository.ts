import { Op } from 'sequelize';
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
import { normalizeCedula } from '../utils/auth.js';
import {
  CertificateModel,
  CourseModel,
  DepartmentModel,
  EnrollmentModel,
  LessonModel,
  LessonProgressModel,
  ModuleModel,
  UserModel
} from './sequelizeModels.js';

function mapUser(row: UserModel): User {
  return {
    id: row.id,
    name: row.name,
    cedula: row.cedula,
    email: row.email ?? null,
    passwordHash: row.passwordHash,
    role: row.role,
    department: row.department,
    avatarColor: row.avatarColor,
    createdAt: row.createdAtStr
  };
}

function mapCourse(row: CourseModel): Course {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    category: row.category,
    level: row.level,
    durationMinutes: row.durationMinutes,
    coverGradient: row.coverGradient,
    instructorId: row.instructorId,
    instructorName: row.instructorName,
    published: Boolean(row.published),
    createdAt: row.createdAtStr,
    updatedAt: row.updatedAtStr
  };
}

function mapModule(row: ModuleModel): Module {
  return {
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    description: row.description,
    orderIndex: row.orderIndex
  };
}

function mapLesson(row: LessonModel): Lesson {
  return {
    id: row.id,
    moduleId: row.moduleId,
    title: row.title,
    type: row.type,
    durationMinutes: row.durationMinutes,
    orderIndex: row.orderIndex,
    content: row.content,
    videoUrl: row.videoUrl,
    resourceUrl: row.resourceUrl,
    resourceLabel: row.resourceLabel,
    quiz: row.quiz
  };
}

function mapEnrollment(row: EnrollmentModel): Enrollment {
  return {
    id: row.id,
    userId: row.userId,
    courseId: row.courseId,
    enrolledAt: row.enrolledAt,
    lastLessonId: row.lastLessonId,
    completedAt: row.completedAt
  };
}

function mapProgress(row: LessonProgressModel): LessonProgress {
  return {
    id: row.id,
    userId: row.userId,
    courseId: row.courseId,
    lessonId: row.lessonId,
    completed: Boolean(row.completed),
    quizScore: row.quizScore,
    quizAnswers: row.quizAnswers,
    attemptsUsed: Number(row.attemptsUsed ?? 0),
    extraAttemptsGranted: Number(row.extraAttemptsGranted ?? 0),
    completedAt: row.completedAt
  };
}

function mapCertificate(row: CertificateModel): Certificate {
  return {
    id: row.id,
    code: row.code,
    userId: row.userId,
    userName: row.userName,
    courseId: row.courseId,
    courseTitle: row.courseTitle,
    instructorName: row.instructorName,
    issuedAt: row.issuedAt
  };
}

export class SequelizeRepository implements LmsRepository {
  async seedIfEmpty(seed: StoreData): Promise<void> {
    const userCount = await UserModel.count();
    if (userCount > 0) return;

    await UserModel.bulkCreate(
      seed.users.map((u) => ({
        id: u.id,
        name: u.name,
        cedula: u.cedula,
        email: u.email,
        passwordHash: u.passwordHash,
        role: u.role,
        department: u.department,
        avatarColor: u.avatarColor,
        createdAtStr: u.createdAt
      }))
    );

    await CourseModel.bulkCreate(
      seed.courses.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        subtitle: c.subtitle,
        description: c.description,
        category: c.category,
        level: c.level,
        durationMinutes: c.durationMinutes,
        coverGradient: c.coverGradient,
        instructorId: c.instructorId,
        instructorName: c.instructorName,
        published: c.published,
        createdAtStr: c.createdAt,
        updatedAtStr: c.updatedAt
      }))
    );

    await ModuleModel.bulkCreate(seed.modules.map((m) => ({ ...m })));
    await LessonModel.bulkCreate(seed.lessons.map((l) => ({ ...l })));
    await EnrollmentModel.bulkCreate(seed.enrollments.map((e) => ({ ...e })));
    await LessonProgressModel.bulkCreate(seed.lessonProgress.map((p) => ({ ...p })));
    await CertificateModel.bulkCreate(seed.certificates.map((c) => ({ ...c })));
  }

  // Users
  async listUsers(): Promise<User[]> {
    const rows = await UserModel.findAll();
    return rows.map(mapUser);
  }

  async findUserById(id: string): Promise<User | null> {
    const row = await UserModel.findByPk(id);
    return row ? mapUser(row) : null;
  }

  async findUserByCedula(cedula: string): Promise<User | null> {
    const normalized = normalizeCedula(cedula);
    if (!normalized) return null;
    const row = await UserModel.findOne({ where: { cedula: normalized } });
    return row ? mapUser(row) : null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    const row = await UserModel.findOne({ where: { email: normalized } });
    return row ? mapUser(row) : null;
  }

  async createUser(user: User): Promise<User> {
    const row = await UserModel.create({
      id: user.id,
      name: user.name,
      cedula: user.cedula,
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      department: user.department,
      avatarColor: user.avatarColor,
      createdAtStr: user.createdAt
    });
    return mapUser(row);
  }

  async updateUserRole(id: string, role: UserRole): Promise<User | null> {
    const row = await UserModel.findByPk(id);
    if (!row) return null;
    row.role = role;
    await row.save();
    return mapUser(row);
  }

  async deleteUser(id: string): Promise<boolean> {
    const row = await UserModel.findByPk(id);
    if (!row) return false;
    await LessonProgressModel.destroy({ where: { userId: id } });
    await EnrollmentModel.destroy({ where: { userId: id } });
    await CertificateModel.destroy({ where: { userId: id } });
    await row.destroy();
    return true;
  }

  // Courses
  async listCourses(): Promise<Course[]> {
    const rows = await CourseModel.findAll();
    return rows.map(mapCourse);
  }

  async findCourseById(id: string): Promise<Course | null> {
    const row = await CourseModel.findByPk(id);
    return row ? mapCourse(row) : null;
  }

  async findCourseBySlug(slug: string): Promise<Course | null> {
    const row = await CourseModel.findOne({ where: { slug } });
    return row ? mapCourse(row) : null;
  }

  async createCourse(course: Course): Promise<Course> {
    const row = await CourseModel.create({
      id: course.id,
      slug: course.slug,
      title: course.title,
      subtitle: course.subtitle,
      description: course.description,
      category: course.category,
      level: course.level,
      durationMinutes: course.durationMinutes,
      coverGradient: course.coverGradient,
      instructorId: course.instructorId,
      instructorName: course.instructorName,
      published: course.published,
      createdAtStr: course.createdAt,
      updatedAtStr: course.updatedAt
    });
    return mapCourse(row);
  }

  async updateCourse(id: string, patch: Partial<Course>): Promise<Course | null> {
    const row = await CourseModel.findByPk(id);
    if (!row) return null;
    const { createdAt, updatedAt, ...rest } = patch;
    Object.assign(row, rest);
    if (createdAt) row.createdAtStr = createdAt;
    if (updatedAt) row.updatedAtStr = updatedAt;
    await row.save();
    return mapCourse(row);
  }

  async deleteCourse(id: string): Promise<boolean> {
    const row = await CourseModel.findByPk(id);
    if (!row) return false;
    await LessonProgressModel.destroy({ where: { courseId: id } });
    await EnrollmentModel.destroy({ where: { courseId: id } });
    await CertificateModel.destroy({ where: { courseId: id } });
    await row.destroy();
    return true;
  }

  // Modules
  async listModulesByCourse(courseId: string): Promise<Module[]> {
    const rows = await ModuleModel.findAll({
      where: { courseId },
      order: [['orderIndex', 'ASC']]
    });
    return rows.map(mapModule);
  }

  async findModuleById(id: string): Promise<Module | null> {
    const row = await ModuleModel.findByPk(id);
    return row ? mapModule(row) : null;
  }

  async createModule(mod: Module): Promise<Module> {
    const row = await ModuleModel.create({ ...mod });
    return mapModule(row);
  }

  async updateModule(id: string, patch: Partial<Module>): Promise<Module | null> {
    const row = await ModuleModel.findByPk(id);
    if (!row) return null;
    Object.assign(row, patch);
    await row.save();
    return mapModule(row);
  }

  async deleteModule(id: string): Promise<boolean> {
    const row = await ModuleModel.findByPk(id);
    if (!row) return false;
    const lessons = await LessonModel.findAll({ where: { moduleId: id } });
    const lessonIds = lessons.map((l) => l.id);
    if (lessonIds.length > 0) {
      await LessonProgressModel.destroy({ where: { lessonId: { [Op.in]: lessonIds } } });
    }
    await row.destroy();
    return true;
  }

  // Lessons
  async listLessonsByModule(moduleId: string): Promise<Lesson[]> {
    const rows = await LessonModel.findAll({
      where: { moduleId },
      order: [['orderIndex', 'ASC']]
    });
    return rows.map(mapLesson);
  }

  async listLessonsByCourse(courseId: string): Promise<Lesson[]> {
    const modules = await this.listModulesByCourse(courseId);
    if (modules.length === 0) return [];
    const modOrder = new Map(modules.map((m) => [m.id, m.orderIndex]));
    const rows = await LessonModel.findAll({
      where: { moduleId: { [Op.in]: modules.map((m) => m.id) } }
    });
    return rows.map(mapLesson).sort((a, b) => {
      const ma = modOrder.get(a.moduleId) ?? 0;
      const mb = modOrder.get(b.moduleId) ?? 0;
      return ma !== mb ? ma - mb : a.orderIndex - b.orderIndex;
    });
  }

  async findLessonById(id: string): Promise<Lesson | null> {
    const row = await LessonModel.findByPk(id);
    return row ? mapLesson(row) : null;
  }

  async createLesson(lesson: Lesson): Promise<Lesson> {
    const row = await LessonModel.create({ ...lesson });
    return mapLesson(row);
  }

  async updateLesson(id: string, patch: Partial<Lesson>): Promise<Lesson | null> {
    const row = await LessonModel.findByPk(id);
    if (!row) return null;
    Object.assign(row, patch);
    await row.save();
    return mapLesson(row);
  }

  async deleteLesson(id: string): Promise<boolean> {
    const row = await LessonModel.findByPk(id);
    if (!row) return false;
    await LessonProgressModel.destroy({ where: { lessonId: id } });
    await row.destroy();
    return true;
  }

  // Enrollments
  async listEnrollmentsByUser(userId: string): Promise<Enrollment[]> {
    const rows = await EnrollmentModel.findAll({ where: { userId } });
    return rows.map(mapEnrollment);
  }

  async listAllEnrollments(): Promise<Enrollment[]> {
    const rows = await EnrollmentModel.findAll();
    return rows.map(mapEnrollment);
  }

  async findEnrollment(userId: string, courseId: string): Promise<Enrollment | null> {
    const row = await EnrollmentModel.findOne({ where: { userId, courseId } });
    return row ? mapEnrollment(row) : null;
  }

  async upsertEnrollment(enrollment: Enrollment): Promise<Enrollment> {
    const existing = await EnrollmentModel.findOne({
      where: { userId: enrollment.userId, courseId: enrollment.courseId }
    });
    if (!existing) {
      const created = await EnrollmentModel.create({ ...enrollment });
      return mapEnrollment(created);
    }
    existing.lastLessonId = enrollment.lastLessonId ?? null;
    existing.completedAt = enrollment.completedAt ?? null;
    await existing.save();
    return mapEnrollment(existing);
  }

  async deleteEnrollment(userId: string, courseId: string): Promise<boolean> {
    const existing = await EnrollmentModel.findOne({ where: { userId, courseId } });
    if (!existing) return false;
    await LessonProgressModel.destroy({ where: { userId, courseId } });
    await existing.destroy();
    return true;
  }

  // Lesson Progress
  async listProgressByUser(userId: string): Promise<LessonProgress[]> {
    const rows = await LessonProgressModel.findAll({ where: { userId } });
    return rows.map(mapProgress);
  }

  async listProgressByUserAndCourse(userId: string, courseId: string): Promise<LessonProgress[]> {
    const rows = await LessonProgressModel.findAll({ where: { userId, courseId } });
    return rows.map(mapProgress);
  }

  async listAllProgress(): Promise<LessonProgress[]> {
    const rows = await LessonProgressModel.findAll();
    return rows.map(mapProgress);
  }

  async upsertLessonProgress(progress: LessonProgress): Promise<LessonProgress> {
    const existing = await LessonProgressModel.findOne({
      where: { userId: progress.userId, lessonId: progress.lessonId }
    });
    if (!existing) {
      const created = await LessonProgressModel.create({
        id: progress.id,
        userId: progress.userId,
        courseId: progress.courseId,
        lessonId: progress.lessonId,
        completed: progress.completed,
        quizScore: progress.quizScore ?? null,
        quizAnswers: progress.quizAnswers ?? null,
        attemptsUsed: progress.attemptsUsed ?? 0,
        extraAttemptsGranted: progress.extraAttemptsGranted ?? 0,
        completedAt: progress.completedAt ?? null
      });
      return mapProgress(created);
    }
    existing.completed = progress.completed;
    existing.quizScore = progress.quizScore ?? null;
    existing.quizAnswers = progress.quizAnswers ?? null;
    existing.attemptsUsed = progress.attemptsUsed ?? existing.attemptsUsed ?? 0;
    existing.extraAttemptsGranted =
      progress.extraAttemptsGranted ?? existing.extraAttemptsGranted ?? 0;
    existing.completedAt = progress.completedAt ?? null;
    await existing.save();
    return mapProgress(existing);
  }

  // Certificates
  async listCertificatesByUser(userId: string): Promise<Certificate[]> {
    const rows = await CertificateModel.findAll({ where: { userId } });
    return rows.map(mapCertificate);
  }

  async listAllCertificates(): Promise<Certificate[]> {
    const rows = await CertificateModel.findAll();
    return rows.map(mapCertificate);
  }

  async findCertificateByCode(code: string): Promise<Certificate | null> {
    const row = await CertificateModel.findOne({ where: { code: code.trim() } });
    return row ? mapCertificate(row) : null;
  }

  async findCertificateByUserAndCourse(
    userId: string,
    courseId: string
  ): Promise<Certificate | null> {
    const row = await CertificateModel.findOne({ where: { userId, courseId } });
    return row ? mapCertificate(row) : null;
  }

  async createCertificate(certificate: Certificate): Promise<Certificate> {
    const row = await CertificateModel.create({ ...certificate });
    return mapCertificate(row);
  }

  // Departments
  async listDepartments(): Promise<Department[]> {
    const rows = await DepartmentModel.findAll({ order: [['name', 'ASC']] });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: row.createdAtStr
    }));
  }

  async createDepartment(dept: Department): Promise<Department> {
    await DepartmentModel.create({
      id: dept.id,
      name: dept.name,
      createdAtStr: dept.createdAt
    });
    return dept;
  }

  async deleteDepartment(id: string): Promise<boolean> {
    const count = await DepartmentModel.destroy({ where: { id } });
    return count > 0;
  }
}
