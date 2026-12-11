import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { type AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth.js';
import type { LmsRepository } from '../repositories/lmsRepository.js';
import {
  areaDedupeKey,
  hashPassword,
  normalizeCedula,
  normalizeUpperText,
  toPublicUser
} from '../utils/auth.js';
import {
  buildUsersTemplateXlsx,
  generateDefaultPasswordFromCedula,
  MAX_EXCEL_BYTES,
  parseUsersSpreadsheet
} from '../utils/excelParser.js';

const updateRoleSchema = z.object({
  role: z.enum(['student', 'instructor', 'admin'])
});

const createUserSchema = z.object({
  name: z.string().min(2, 'Ingresa el nombre completo.').max(120),
  cedula: z.string().min(4, 'Ingresa un número de cédula válido.').max(40),
  email: z.string().email('Correo electrónico inválido.').optional().or(z.literal('')),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres.').max(100),
  role: z.enum(['student', 'instructor', 'admin']).default('student'),
  department: z.string().min(2, 'Selecciona un área válida.').max(100),
  courseIds: z.array(z.string()).optional()
});

const createDepartmentSchema = z.object({
  name: z.string().min(2, 'Ingresa el nombre del área (mínimo 2 caracteres).').max(100)
});

const assignCourseUsersSchema = z.object({
  userIds: z.array(z.string())
});

const assignUserCoursesSchema = z.object({
  courseIds: z.array(z.string())
});

const authorizeQuizAttemptSchema = z.object({
  userId: z.string().min(1),
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  extraAttempts: z.coerce.number().int().min(1).max(10).default(1)
});

const bulkImportUsersSchema = z.object({
  users: z
    .array(
      z.object({
        name: z.string().max(120),
        cedula: z.string().max(40),
        department: z.string().max(100).optional(),
        email: z.string().max(160).optional(),
        role: z.enum(['student', 'instructor', 'admin']).default('student')
      })
    )
    .min(1, 'Debes incluir al menos un usuario para importar.')
    .max(2000),
  courseIds: z.array(z.string()).default([]),
  assignToExisting: z.boolean().default(true)
});

const AVATAR_COLORS = [
  'from-indigo-500 to-blue-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-violet-500 to-purple-600',
  'from-rose-500 to-pink-600'
];

interface DepartmentWithCount {
  id: string;
  name: string;
  createdAt: string;
  usersCount: number;
}

async function syncAndListDepartments(repo: LmsRepository): Promise<DepartmentWithCount[]> {
  const [storedDepts, users] = await Promise.all([repo.listDepartments(), repo.listUsers()]);

  const byKey = new Map<string, { id: string; name: string; createdAt: string }>();
  for (const dept of storedDepts) {
    const cleanName = normalizeUpperText(dept.name);
    const key = areaDedupeKey(cleanName);
    if (key && !byKey.has(key)) {
      byKey.set(key, { id: dept.id, name: cleanName, createdAt: dept.createdAt });
    }
  }

  for (const user of users) {
    const upperDept = normalizeUpperText(user.department || 'GENERAL');
    const key = areaDedupeKey(upperDept);
    if (key && !byKey.has(key)) {
      const created = await repo.createDepartment({
        id: `dep-${randomUUID().slice(0, 8)}`,
        name: upperDept,
        createdAt: new Date().toISOString()
      });
      byKey.set(key, created);
    }
  }

  if (byKey.size === 0) {
    const fallback = await repo.createDepartment({
      id: `dep-${randomUUID().slice(0, 8)}`,
      name: 'GENERAL',
      createdAt: new Date().toISOString()
    });
    byKey.set(areaDedupeKey('GENERAL'), fallback);
  }

  const counts = new Map<string, number>();
  for (const user of users) {
    const key = areaDedupeKey(user.department || 'GENERAL');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from(byKey.entries())
    .map(([key, dept]) => ({
      ...dept,
      usersCount: counts.get(key) ?? 0
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function createDashboardRouter(repo: LmsRepository, storageLabel: string): Router {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(repo);

  router.get('/me/dashboard', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.authUser!;
      const [courses, enrollments, progressRows, certificates] = await Promise.all([
        repo.listCourses(),
        repo.listEnrollmentsByUser(user.id),
        repo.listProgressByUser(user.id),
        repo.listCertificatesByUser(user.id)
      ]);

      const courseMap = new Map(courses.map((c) => [c.id, c]));
      const completedLessonIds = new Set(
        progressRows.filter((p) => p.completed).map((p) => p.lessonId)
      );

      const enrolledCourses = (
        await Promise.all(
          enrollments.map(async (enrollment) => {
            const course = courseMap.get(enrollment.courseId);
            if (!course || !course.published) return null;
            const lessons = await repo.listLessonsByCourse(course.id);
            const completedLessons = lessons.filter((l) => completedLessonIds.has(l.id)).length;
            const totalLessons = lessons.length;
            const progressPercent =
              totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

            const nextLesson =
              lessons.find((l) => !completedLessonIds.has(l.id)) ??
              lessons.find((l) => l.id === enrollment.lastLessonId) ??
              lessons[0] ??
              null;

            return {
              ...course,
              enrolledAt: enrollment.enrolledAt,
              completedAt: enrollment.completedAt,
              totalLessons,
              completedLessons,
              progressPercent,
              nextLesson: nextLesson
                ? { id: nextLesson.id, title: nextLesson.title, type: nextLesson.type }
                : null
            };
          })
        )
      ).filter((item): item is NonNullable<typeof item> => item !== null);

      const continueCourse =
        enrolledCourses.find((c) => c.progressPercent < 100) ?? enrolledCourses[0] ?? null;

      const enrolledIds = new Set(enrollments.map((e) => e.courseId));
      const recommendedCourses =
        user.role === 'student'
          ? []
          : courses.filter((c) => c.published && !enrolledIds.has(c.id)).slice(0, 3);

      res.json({
        user,
        stats: {
          enrolledCount: enrolledCourses.length,
          completedCoursesCount: enrolledCourses.filter((c) => c.progressPercent === 100).length,
          completedLessonsCount: completedLessonIds.size,
          certificatesCount: certificates.length
        },
        continueCourse,
        enrolledCourses,
        recommendedCourses,
        certificates
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/certificates/:code', async (req, res, next) => {
    try {
      const cert = await repo.findCertificateByCode(req.params.code);
      if (!cert) {
        res.status(404).json({ error: 'Certificado no encontrado.' });
        return;
      }
      res.json({ certificate: cert });
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/admin/overview',
    requireRole('instructor', 'admin'),
    async (_req, res, next) => {
      try {
        const [users, courses, enrollments, certificates] = await Promise.all([
          repo.listUsers(),
          repo.listCourses(),
          repo.listAllEnrollments(),
          repo.listAllCertificates()
        ]);

        const allProgress = await repo.listAllProgress();
        const completedProgressByUserCourse = new Map<string, number>();
        for (const p of allProgress) {
          if (!p.completed) continue;
          const key = `${p.userId}:${p.courseId}`;
          completedProgressByUserCourse.set(
            key,
            (completedProgressByUserCourse.get(key) ?? 0) + 1
          );
        }

        const lessonsByCourse = new Map<string, Awaited<ReturnType<typeof repo.listLessonsByCourse>>>();
        await Promise.all(
          courses.map(async (c) => {
            const lessons = await repo.listLessonsByCourse(c.id);
            lessonsByCourse.set(c.id, lessons);
          })
        );

        const progressByUserLesson = new Map<string, (typeof allProgress)[number]>();
        for (const p of allProgress) {
          progressByUserLesson.set(`${p.userId}:${p.lessonId}`, p);
        }

        const userMap = new Map(users.map((u) => [u.id, u]));
        const courseMap = new Map(courses.map((c) => [c.id, c]));

        const studentProgress = enrollments
          .map((e) => {
            const u = userMap.get(e.userId);
            const c = courseMap.get(e.courseId);
            if (!u || !c) return null;
            const totalLessons = lessonsByCourse.get(c.id)?.length ?? 0;
            const completedLessons =
              completedProgressByUserCourse.get(`${u.id}:${c.id}`) ?? 0;
            const progressPercent =
              totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
            return {
              enrollmentId: e.id,
              userId: u.id,
              userName: u.name,
              userCedula: u.cedula,
              userEmail: u.email,
              department: u.department,
              courseId: c.id,
              courseTitle: c.title,
              progressPercent,
              completedAt: e.completedAt,
              enrolledAt: e.enrolledAt
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null);

        const quizResults: Array<{
          userId: string;
          userName: string;
          userCedula: string;
          department: string;
          courseId: string;
          courseTitle: string;
          lessonId: string;
          lessonTitle: string;
          passingScore: number;
          maxAttempts: number;
          attemptsUsed: number;
          extraAttemptsGranted: number;
          totalAllowedAttempts: number;
          remainingAttempts: number;
          quizScore: number | null;
          completed: boolean;
          status: 'passed' | 'blocked' | 'failed' | 'pending';
        }> = [];

        for (const e of enrollments) {
          const u = userMap.get(e.userId);
          const c = courseMap.get(e.courseId);
          if (!u || !c) continue;
          const lessons = lessonsByCourse.get(c.id) ?? [];
          for (const lesson of lessons) {
            if (lesson.type !== 'quiz' || !lesson.quiz) continue;
            const prog = progressByUserLesson.get(`${u.id}:${lesson.id}`);
            const passingScore = lesson.quiz.passingScore;
            const maxAttempts = lesson.quiz.maxAttempts ?? 2;
            const attemptsUsed = prog?.attemptsUsed ?? 0;
            const extraAttemptsGranted = prog?.extraAttemptsGranted ?? 0;
            const totalAllowedAttempts = maxAttempts + extraAttemptsGranted;
            const remainingAttempts = Math.max(0, totalAllowedAttempts - attemptsUsed);
            const completed = Boolean(prog?.completed);
            const quizScore = prog?.quizScore ?? null;

            let status: 'passed' | 'blocked' | 'failed' | 'pending' = 'pending';
            if (completed) {
              status = 'passed';
            } else if (attemptsUsed > 0 && remainingAttempts === 0) {
              status = 'blocked';
            } else if (attemptsUsed > 0) {
              status = 'failed';
            }

            quizResults.push({
              userId: u.id,
              userName: u.name,
              userCedula: u.cedula,
              department: u.department,
              courseId: c.id,
              courseTitle: c.title,
              lessonId: lesson.id,
              lessonTitle: lesson.title,
              passingScore,
              maxAttempts,
              attemptsUsed,
              extraAttemptsGranted,
              totalAllowedAttempts,
              remainingAttempts,
              quizScore,
              completed,
              status
            });
          }
        }

        res.json({
          storageLabel,
          metrics: {
            totalUsers: users.length,
            totalCourses: courses.length,
            publishedCourses: courses.filter((c) => c.published).length,
            totalEnrollments: enrollments.length,
            totalCertificates: certificates.length,
            quizzesPassed: quizResults.filter((r) => r.status === 'passed').length,
            quizzesFailed: quizResults.filter((r) => r.status === 'failed' || r.status === 'blocked').length,
            quizzesBlocked: quizResults.filter((r) => r.status === 'blocked').length
          },
          studentProgress,
          quizResults
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/admin/departments', requireRole('instructor', 'admin'), async (_req, res, next) => {
    try {
      const departments = await syncAndListDepartments(repo);
      res.json({ departments });
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/departments', requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = createDepartmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Nombre de área inválido.',
          issues: parsed.error.issues
        });
        return;
      }

      const upperName = normalizeUpperText(parsed.data.name);
      const dedupeKey = areaDedupeKey(upperName);
      if (upperName.length < 2) {
        res.status(400).json({ error: 'El nombre del área debe tener al menos 2 caracteres.' });
        return;
      }

      const existing = await syncAndListDepartments(repo);
      if (existing.some((d) => areaDedupeKey(d.name) === dedupeKey)) {
        res.status(409).json({ error: `El área "${upperName}" ya existe.` });
        return;
      }

      const created = await repo.createDepartment({
        id: `dep-${randomUUID().slice(0, 8)}`,
        name: upperName,
        createdAt: new Date().toISOString()
      });

      res.status(201).json({ department: { ...created, usersCount: 0 } });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/admin/departments/:id', requireRole('admin'), async (req, res, next) => {
    try {
      const departments = await syncAndListDepartments(repo);
      const target = departments.find((d) => d.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Área no encontrada.' });
        return;
      }
      if (target.usersCount > 0) {
        res.status(409).json({
          error: `No puedes eliminar "${target.name}" porque tiene ${target.usersCount} usuario(s) asignado(s).`
        });
        return;
      }
      if (departments.length <= 1) {
        res.status(409).json({ error: 'Debe existir al menos un área disponible.' });
        return;
      }

      await repo.deleteDepartment(target.id);
      res.json({ deleted: true });
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/users', requireRole('instructor', 'admin'), async (_req, res, next) => {
    try {
      const [users, enrollments, certificates] = await Promise.all([
        repo.listUsers(),
        repo.listAllEnrollments(),
        repo.listAllCertificates()
      ]);

      const enrollmentCounts = new Map<string, number>();
      const assignedByUser = new Map<string, string[]>();
      for (const e of enrollments) {
        enrollmentCounts.set(e.userId, (enrollmentCounts.get(e.userId) ?? 0) + 1);
        const list = assignedByUser.get(e.userId) ?? [];
        list.push(e.courseId);
        assignedByUser.set(e.userId, list);
      }
      const certCounts = new Map<string, number>();
      for (const c of certificates) {
        certCounts.set(c.userId, (certCounts.get(c.userId) ?? 0) + 1);
      }

      res.json({
        users: users.map((u) => ({
          ...toPublicUser(u),
          enrollmentsCount: enrollmentCounts.get(u.id) ?? 0,
          certificatesCount: certCounts.get(u.id) ?? 0,
          assignedCourseIds: assignedByUser.get(u.id) ?? []
        }))
      });
    } catch (error) {
      next(error);
    }
  });

  // Importación masiva de usuarios desde Excel (solo Admin)
  router.get('/admin/users/import/template', requireRole('admin'), (_req, res) => {
    const buffer = buildUsersTemplateXlsx();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="plantilla_usuarios_edugane.xlsx"'
    );
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  });

  router.post(
    '/admin/users/import/preview',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const rawHeaderName =
          typeof req.headers['x-file-name'] === 'string'
            ? req.headers['x-file-name']
            : 'usuarios.xlsx';

        let fileName = 'usuarios.xlsx';
        try {
          fileName = decodeURIComponent(rawHeaderName).trim() || 'usuarios.xlsx';
        } catch {
          fileName = rawHeaderName.trim() || 'usuarios.xlsx';
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        for await (const chunk of req) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buf.byteLength;
          if (totalBytes > MAX_EXCEL_BYTES) {
            res.status(413).json({
              error: 'El archivo Excel supera el tamaño máximo permitido (5 MB).'
            });
            return;
          }
          chunks.push(buf);
        }

        if (totalBytes === 0) {
          res.status(400).json({ error: 'No se recibió ningún archivo Excel o CSV.' });
          return;
        }

        const buffer = Buffer.concat(chunks, totalBytes);
        let parsedRows;
        try {
          parsedRows = parseUsersSpreadsheet(buffer, fileName);
        } catch (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'No se pudo leer el archivo Excel.'
          });
          return;
        }

        const existingUsers = await repo.listUsers();
        const departments = await syncAndListDepartments(repo);
        const deptNameByKey = new Map(departments.map((d) => [areaDedupeKey(d.name), d.name]));
        const existingByCedula = new Map(existingUsers.map((u) => [u.cedula, u]));
        const existingByEmail = new Map(
          existingUsers.filter((u) => u.email).map((u) => [u.email!.toLowerCase(), u])
        );

        const seenCedulas = new Set<string>();
        const seenEmails = new Set<string>();

        const previewRows = parsedRows.map((row) => {
          const upperName = normalizeUpperText(row.name);
          const upperDept = normalizeUpperText(row.department || 'GENERAL');
          const canonicalDept = deptNameByKey.get(areaDedupeKey(upperDept)) ?? upperDept;

          let status: 'new' | 'existing' | 'invalid' = 'new';
          let reason: string | null = null;
          let existingUserId: string | null = null;

          if (upperName.length < 2) {
            status = 'invalid';
            reason = 'Nombre inválido o vacío.';
          } else if (row.cedula.length < 4) {
            status = 'invalid';
            reason = 'La cédula debe tener al menos 4 caracteres.';
          } else if (!/^\d{3,}$/.test(row.cedula.replace(/\D/g, ''))) {
            status = 'invalid';
            reason = 'La cédula debe tener al menos 3 dígitos para generar la clave CV.';
          } else if (seenCedulas.has(row.cedula)) {
            status = 'invalid';
            reason = 'Cédula duplicada dentro del archivo.';
          } else if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
            status = 'invalid';
            reason = 'Formato de correo inválido.';
          } else if (row.email && seenEmails.has(row.email)) {
            status = 'invalid';
            reason = 'Correo duplicado dentro del archivo.';
          } else {
            const existingCed = existingByCedula.get(row.cedula);
            if (existingCed) {
              status = 'existing';
              existingUserId = existingCed.id;
              reason = 'Ya registrado (solo se asignarán los cursos seleccionados).';
            } else if (row.email && existingByEmail.has(row.email)) {
              status = 'invalid';
              reason = 'El correo ya pertenece a otro usuario registrado.';
            }
          }

          if (row.cedula) seenCedulas.add(row.cedula);
          if (row.email) seenEmails.add(row.email);

          return {
            ...row,
            name: upperName,
            department: canonicalDept,
            status,
            reason,
            existingUserId
          };
        });

        res.json({
          fileName,
          totalRows: previewRows.length,
          validCount: previewRows.filter((r) => r.status === 'new').length,
          existingCount: previewRows.filter((r) => r.status === 'existing').length,
          invalidCount: previewRows.filter((r) => r.status === 'invalid').length,
          rows: previewRows
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/admin/users/import',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = bulkImportUsersSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos inválidos para importación masiva.',
            issues: parsed.error.issues
          });
          return;
        }

        const uniqueCourseIds = Array.from(new Set(parsed.data.courseIds));
        const validCourses: Array<{ id: string; firstLessonId: string | null }> = [];
        for (const courseId of uniqueCourseIds) {
          const course = await repo.findCourseById(courseId);
          if (!course) continue;
          const lessons = await repo.listLessonsByCourse(course.id);
          validCourses.push({ id: course.id, firstLessonId: lessons[0]?.id ?? null });
        }

        const existingUsers = await repo.listUsers();
        const departments = await syncAndListDepartments(repo);
        const deptNameByKey = new Map(departments.map((d) => [areaDedupeKey(d.name), d.name]));
        const existingByCedula = new Map(existingUsers.map((u) => [u.cedula, u]));
        const existingByEmail = new Map(
          existingUsers.filter((u) => u.email).map((u) => [u.email!.toLowerCase(), u])
        );
        const allEnrollments = await repo.listAllEnrollments();
        const enrolledSet = new Set(allEnrollments.map((e) => `${e.userId}:${e.courseId}`));

        let createdCount = 0;
        let existingAssignedCount = 0;
        let coursesAssignedCount = 0;
        const createdUsers: Array<{
          id: string;
          name: string;
          cedula: string;
          department: string;
          role: 'student' | 'instructor' | 'admin';
          initialPassword: string;
        }> = [];
        const skippedRows: Array<{ cedula: string; name: string; reason: string }> = [];

        for (const item of parsed.data.users) {
          const cleanName = normalizeUpperText(item.name);
          const cleanCedula = normalizeCedula(item.cedula);
          const cleanEmail = item.email?.trim().toLowerCase() || null;
          const rawUpperDept = normalizeUpperText(item.department || 'GENERAL');
          const deptKey = areaDedupeKey(rawUpperDept);
          let cleanDepartment = deptNameByKey.get(deptKey);
          if (!cleanDepartment) {
            const createdDept = await repo.createDepartment({
              id: `dep-${randomUUID().slice(0, 8)}`,
              name: rawUpperDept,
              createdAt: new Date().toISOString()
            });
            cleanDepartment = createdDept.name;
            deptNameByKey.set(deptKey, cleanDepartment);
          }

          if (cleanName.length < 2 || cleanCedula.length < 4) {
            skippedRows.push({
              cedula: cleanCedula || item.cedula,
              name: cleanName || 'Sin nombre',
              reason: 'Nombre o cédula inválida.'
            });
            continue;
          }

          const digitCount = cleanCedula.replace(/\D/g, '').length;
          if (digitCount < 3) {
            skippedRows.push({
              cedula: cleanCedula,
              name: cleanName,
              reason: 'La cédula necesita al menos 3 dígitos.'
            });
            continue;
          }

          const existingUser = existingByCedula.get(cleanCedula);
          if (existingUser) {
            if (parsed.data.assignToExisting && validCourses.length > 0) {
              let addedForUser = 0;
              const now = new Date().toISOString();
              for (const course of validCourses) {
                const key = `${existingUser.id}:${course.id}`;
                if (enrolledSet.has(key)) continue;
                await repo.upsertEnrollment({
                  id: `enr-${randomUUID().slice(0, 8)}`,
                  userId: existingUser.id,
                  courseId: course.id,
                  enrolledAt: now,
                  lastLessonId: course.firstLessonId,
                  completedAt: null
                });
                enrolledSet.add(key);
                addedForUser++;
                coursesAssignedCount++;
              }
              if (addedForUser > 0) {
                existingAssignedCount++;
              } else {
                skippedRows.push({
                  cedula: cleanCedula,
                  name: cleanName,
                  reason: 'Ya existía y ya tenía asignados los cursos seleccionados.'
                });
              }
            } else {
              skippedRows.push({
                cedula: cleanCedula,
                name: cleanName,
                reason: 'Ya existe un usuario con esta cédula.'
              });
            }
            continue;
          }

          if (cleanEmail) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
              skippedRows.push({
                cedula: cleanCedula,
                name: cleanName,
                reason: 'Correo electrónico inválido.'
              });
              continue;
            }
            if (existingByEmail.has(cleanEmail)) {
              skippedRows.push({
                cedula: cleanCedula,
                name: cleanName,
                reason: 'El correo ya está registrado.'
              });
              continue;
            }
          }

          const initialPassword = generateDefaultPasswordFromCedula(cleanCedula);
          const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
          const now = new Date().toISOString();
          const created = await repo.createUser({
            id: `usr-${randomUUID().slice(0, 8)}`,
            name: cleanName,
            cedula: cleanCedula,
            email: cleanEmail,
            passwordHash: hashPassword(initialPassword),
            role: item.role,
            department: cleanDepartment,
            avatarColor: color,
            createdAt: now
          });

          existingByCedula.set(created.cedula, created);
          if (created.email) {
            existingByEmail.set(created.email.toLowerCase(), created);
          }

          for (const course of validCourses) {
            await repo.upsertEnrollment({
              id: `enr-${randomUUID().slice(0, 8)}`,
              userId: created.id,
              courseId: course.id,
              enrolledAt: now,
              lastLessonId: course.firstLessonId,
              completedAt: null
            });
            enrolledSet.add(`${created.id}:${course.id}`);
            coursesAssignedCount++;
          }

          createdCount++;
          createdUsers.push({
            id: created.id,
            name: created.name,
            cedula: created.cedula,
            department: created.department,
            role: created.role,
            initialPassword
          });
        }

        res.status(201).json({
          createdCount,
          existingAssignedCount,
          skippedCount: skippedRows.length,
          coursesAssignedCount,
          createdUsers,
          skippedRows
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/admin/users',
    requireRole('instructor', 'admin'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = createUserSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos de usuario inválidos.',
            issues: parsed.error.issues
          });
          return;
        }

        if (req.authUser?.role === 'instructor' && parsed.data.role === 'admin') {
          res.status(403).json({
            error: 'Solo un administrador puede crear otros administradores.'
          });
          return;
        }

        const normalizedCedula = normalizeCedula(parsed.data.cedula);
        if (normalizedCedula.length < 4) {
          res.status(400).json({ error: 'Ingresa un número de cédula válido.' });
          return;
        }

        const existingByCedula = await repo.findUserByCedula(normalizedCedula);
        if (existingByCedula) {
          res.status(409).json({ error: 'Ya existe un usuario registrado con esa cédula.' });
          return;
        }

        const normalizedEmail = parsed.data.email?.trim().toLowerCase() || null;
        if (normalizedEmail) {
          const existingByEmail = await repo.findUserByEmail(normalizedEmail);
          if (existingByEmail) {
            res.status(409).json({ error: 'Ya existe un usuario registrado con ese correo.' });
            return;
          }
        }

        const departments = await syncAndListDepartments(repo);
        const matchedDepartment = departments.find(
          (d) => areaDedupeKey(d.name) === areaDedupeKey(parsed.data.department)
        );
        if (!matchedDepartment) {
          res.status(400).json({
            error: 'Selecciona un área válida de la lista de áreas creadas.'
          });
          return;
        }

        const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
        const created = await repo.createUser({
          id: `usr-${randomUUID().slice(0, 8)}`,
          name: normalizeUpperText(parsed.data.name),
          cedula: normalizedCedula,
          email: normalizedEmail,
          passwordHash: hashPassword(parsed.data.password),
          role: parsed.data.role,
          department: matchedDepartment.name,
          avatarColor: color,
          createdAt: new Date().toISOString()
        });

        const uniqueCourseIds = Array.from(new Set(parsed.data.courseIds ?? []));
        for (const courseId of uniqueCourseIds) {
          const course = await repo.findCourseById(courseId);
          if (!course) continue;
          const lessons = await repo.listLessonsByCourse(course.id);
          await repo.upsertEnrollment({
            id: `enr-${randomUUID().slice(0, 8)}`,
            userId: created.id,
            courseId: course.id,
            enrolledAt: new Date().toISOString(),
            lastLessonId: lessons[0]?.id ?? null,
            completedAt: null
          });
        }

        res.status(201).json({ user: toPublicUser(created) });
      } catch (error) {
        next(error);
      }
    }
  );

  router.patch('/admin/users/:id/role', requireRole('admin'), async (req, res, next) => {
    try {
      const parsed = updateRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Rol inválido.', issues: parsed.error.issues });
        return;
      }

      const updated = await repo.updateUserRole(req.params.id, parsed.data.role);
      if (!updated) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }

      res.json({ user: toPublicUser(updated) });
    } catch (error) {
      next(error);
    }
  });

  router.delete(
    '/admin/users/:id',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        if (req.authUser?.id === req.params.id) {
          res.status(400).json({ error: 'No puedes eliminar tu propio usuario administrador.' });
          return;
        }

        const deleted = await repo.deleteUser(req.params.id);
        if (!deleted) {
          res.status(404).json({ error: 'Usuario no encontrado.' });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    }
  );

  // Asignación fácil de cursos (Docente y Admin)
  router.get(
    '/admin/courses/:courseId/assignments',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const course = await repo.findCourseById(req.params.courseId);
        if (!course) {
          res.status(404).json({ error: 'Curso no encontrado.' });
          return;
        }
        const enrollments = await repo.listAllEnrollments();
        const assignedUserIds = enrollments
          .filter((e) => e.courseId === course.id)
          .map((e) => e.userId);
        res.json({ courseId: course.id, assignedUserIds });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/admin/courses/:courseId/assignments',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const course = await repo.findCourseById(req.params.courseId);
        if (!course) {
          res.status(404).json({ error: 'Curso no encontrado.' });
          return;
        }

        const parsed = assignCourseUsersSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Lista de usuarios inválida.', issues: parsed.error.issues });
          return;
        }

        const targetSet = new Set(parsed.data.userIds);
        const allEnrollments = await repo.listAllEnrollments();
        const currentSet = new Set(
          allEnrollments.filter((e) => e.courseId === course.id).map((e) => e.userId)
        );

        const lessons = await repo.listLessonsByCourse(course.id);
        const firstLessonId = lessons[0]?.id ?? null;
        const now = new Date().toISOString();

        for (const userId of targetSet) {
          if (currentSet.has(userId)) continue;
          const user = await repo.findUserById(userId);
          if (!user) continue;
          await repo.upsertEnrollment({
            id: `enr-${randomUUID().slice(0, 8)}`,
            userId,
            courseId: course.id,
            enrolledAt: now,
            lastLessonId: firstLessonId,
            completedAt: null
          });
        }

        for (const existingUserId of currentSet) {
          if (!targetSet.has(existingUserId)) {
            await repo.deleteEnrollment(existingUserId, course.id);
          }
        }

        const refreshed = (await repo.listAllEnrollments())
          .filter((e) => e.courseId === course.id)
          .map((e) => e.userId);
        res.json({ courseId: course.id, assignedUserIds: refreshed });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/admin/users/:userId/assignments',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const user = await repo.findUserById(req.params.userId);
        if (!user) {
          res.status(404).json({ error: 'Usuario no encontrado.' });
          return;
        }
        const enrollments = await repo.listEnrollmentsByUser(user.id);
        res.json({
          userId: user.id,
          assignedCourseIds: enrollments.map((e) => e.courseId)
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/admin/users/:userId/assignments',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const user = await repo.findUserById(req.params.userId);
        if (!user) {
          res.status(404).json({ error: 'Usuario no encontrado.' });
          return;
        }

        const parsed = assignUserCoursesSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Lista de cursos inválida.', issues: parsed.error.issues });
          return;
        }

        const targetSet = new Set(parsed.data.courseIds);
        const currentEnrollments = await repo.listEnrollmentsByUser(user.id);
        const currentSet = new Set(currentEnrollments.map((e) => e.courseId));
        const now = new Date().toISOString();

        for (const courseId of targetSet) {
          if (currentSet.has(courseId)) continue;
          const course = await repo.findCourseById(courseId);
          if (!course) continue;
          const lessons = await repo.listLessonsByCourse(course.id);
          await repo.upsertEnrollment({
            id: `enr-${randomUUID().slice(0, 8)}`,
            userId: user.id,
            courseId: course.id,
            enrolledAt: now,
            lastLessonId: lessons[0]?.id ?? null,
            completedAt: null
          });
        }

        for (const existingCourseId of currentSet) {
          if (!targetSet.has(existingCourseId)) {
            await repo.deleteEnrollment(user.id, existingCourseId);
          }
        }

        const refreshed = (await repo.listEnrollmentsByUser(user.id)).map((e) => e.courseId);
        res.json({ userId: user.id, assignedCourseIds: refreshed });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/admin/quiz-attempts/authorize',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const parsed = authorizeQuizAttemptSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Datos inválidos para autorizar intento.',
            issues: parsed.error.issues
          });
          return;
        }

        const { userId, courseId, lessonId, extraAttempts } = parsed.data;
        const [user, course, lesson] = await Promise.all([
          repo.findUserById(userId),
          repo.findCourseById(courseId),
          repo.findLessonById(lessonId)
        ]);

        if (!user || !course || !lesson || lesson.type !== 'quiz' || !lesson.quiz) {
          res.status(404).json({ error: 'Usuario, curso o evaluación no encontrada.' });
          return;
        }

        const existingProg = (await repo.listProgressByUserAndCourse(user.id, course.id)).find(
          (p) => p.lessonId === lesson.id
        );

        const nextExtra = (existingProg?.extraAttemptsGranted ?? 0) + extraAttempts;
        const attemptsUsed = existingProg?.attemptsUsed ?? 0;
        const maxAttempts = lesson.quiz.maxAttempts ?? 2;
        const totalAllowedAttempts = maxAttempts + nextExtra;

        await repo.upsertLessonProgress({
          id: existingProg?.id ?? `prg-${randomUUID().slice(0, 8)}`,
          userId: user.id,
          courseId: course.id,
          lessonId: lesson.id,
          completed: Boolean(existingProg?.completed),
          quizScore: existingProg?.quizScore ?? null,
          quizAnswers: existingProg?.quizAnswers ?? null,
          attemptsUsed,
          extraAttemptsGranted: nextExtra,
          completedAt: existingProg?.completedAt ?? null
        });

        res.json({
          userId: user.id,
          courseId: course.id,
          lessonId: lesson.id,
          attemptsUsed,
          maxAttempts,
          extraAttemptsGranted: nextExtra,
          totalAllowedAttempts,
          remainingAttempts: Math.max(0, totalAllowedAttempts - attemptsUsed)
        });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
