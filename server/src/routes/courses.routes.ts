import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { type AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth.js';
import { isSafeHttpUrl } from '../middleware/security.js';
import type { LmsRepository } from '../repositories/lmsRepository.js';
import type { Certificate, Course, Lesson, Module } from '../types/lms.js';
import { slugify } from '../utils/auth.js';

const courseSchema = z.object({
  title: z.string().min(3, 'El título debe tener al menos 3 caracteres.').max(180),
  subtitle: z.string().min(5, 'El subtítulo debe tener al menos 5 caracteres.').max(280),
  description: z.string().min(10, 'La descripción es muy corta.').max(4000),
  category: z.string().min(2).max(80),
  level: z.enum(['Básico', 'Intermedio', 'Avanzado']),
  durationMinutes: z.coerce.number().int().min(5).max(2000).default(30),
  coverGradient: z.string().min(5).max(120).optional(),
  published: z.boolean().optional()
});

const moduleSchema = z.object({
  title: z.string().min(2, 'El título del módulo es obligatorio.').max(180),
  description: z.string().max(1000).default(''),
  orderIndex: z.coerce.number().int().min(1).optional()
});

const quizQuestionSchema = z.object({
  id: z.string().optional(),
  prompt: z.string().min(3, 'La pregunta no puede estar vacía.'),
  options: z.array(z.string().min(1)).min(2, 'Agrega al menos 2 opciones.'),
  correctIndex: z.coerce.number().int().min(0),
  explanation: z.string().default('')
});

const safeOptionalUrl = z
  .string()
  .refine((v) => !v || isSafeHttpUrl(v), 'Solo se permiten URLs válidas con http:// o https://.')
  .nullable()
  .optional();

const lessonSchema = z.object({
  title: z.string().min(2, 'El título de la lección es obligatorio.').max(200),
  type: z.enum(['reading', 'video', 'resource', 'quiz']),
  durationMinutes: z.coerce.number().int().min(1).max(600).default(10),
  orderIndex: z.coerce.number().int().min(1).optional(),
  content: z.string().default(''),
  videoUrl: safeOptionalUrl,
  resourceUrl: safeOptionalUrl,
  resourceLabel: z.string().nullable().optional(),
  quiz: z
    .object({
      passingScore: z.coerce.number().int().min(1).max(100).default(70),
      maxAttempts: z.coerce.number().int().min(1).max(20).default(2),
      questions: z.array(quizQuestionSchema).min(1)
    })
    .nullable()
    .optional()
});

const quizSubmissionSchema = z.object({
  answers: z.array(z.coerce.number().int().min(0))
});

function buildCertificateCode(courseTitle: string): string {
  const prefix = courseTitle
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, 'X');
  const random = randomUUID().slice(0, 4).toUpperCase();
  return `EDG-2026-${prefix}${random}`;
}

async function syncCompletionAndCertificate(
  repo: LmsRepository,
  userId: string,
  userName: string,
  course: Course,
  lastLessonId: string
): Promise<{
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  courseCompleted: boolean;
  certificate: Certificate | null;
}> {
  const allLessons = await repo.listLessonsByCourse(course.id);
  const progressRows = await repo.listProgressByUserAndCourse(userId, course.id);
  const completedIds = new Set(progressRows.filter((p) => p.completed).map((p) => p.lessonId));

  const totalCount = allLessons.length;
  const completedCount = allLessons.filter((l) => completedIds.has(l.id)).length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const courseCompleted = totalCount > 0 && completedCount === totalCount;

  const existingEnrollment = await repo.findEnrollment(userId, course.id);
  const now = new Date().toISOString();

  await repo.upsertEnrollment({
    id: existingEnrollment?.id ?? `enr-${randomUUID().slice(0, 8)}`,
    userId,
    courseId: course.id,
    enrolledAt: existingEnrollment?.enrolledAt ?? now,
    lastLessonId,
    completedAt: courseCompleted ? existingEnrollment?.completedAt ?? now : null
  });

  let certificate = await repo.findCertificateByUserAndCourse(userId, course.id);
  if (courseCompleted && !certificate) {
    certificate = await repo.createCertificate({
      id: `cert-${randomUUID().slice(0, 8)}`,
      code: buildCertificateCode(course.title),
      userId,
      userName,
      courseId: course.id,
      courseTitle: course.title,
      instructorName: course.instructorName,
      issuedAt: now
    });
  }

  return {
    completedCount,
    totalCount,
    progressPercent,
    courseCompleted,
    certificate
  };
}

export function createCoursesRouter(repo: LmsRepository): Router {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(repo);

  router.get('/courses', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const category = String(req.query.category || '').trim();
      const level = String(req.query.level || '').trim();
      const includeDrafts = req.query.includeDrafts === 'true';

      const canSeeDrafts =
        includeDrafts &&
        req.authUser &&
        (req.authUser.role === 'instructor' || req.authUser.role === 'admin');

      const allCourses = await repo.listCourses();
      const userEnrollments = req.authUser
        ? await repo.listEnrollmentsByUser(req.authUser.id)
        : [];
      const userProgress = req.authUser ? await repo.listProgressByUser(req.authUser.id) : [];

      const enrollmentMap = new Map(userEnrollments.map((e) => [e.courseId, e]));
      const completedByCourse = new Map<string, Set<string>>();
      for (const p of userProgress) {
        if (!p.completed) continue;
        const set = completedByCourse.get(p.courseId) ?? new Set<string>();
        set.add(p.lessonId);
        completedByCourse.set(p.courseId, set);
      }

      const categories = Array.from(
        new Set(allCourses.filter((c) => c.published || canSeeDrafts).map((c) => c.category))
      ).sort();

      const isStudent = req.authUser?.role === 'student';

      const filtered = allCourses.filter((c) => {
        if (isStudent && !enrollmentMap.has(c.id)) return false;
        if (!c.published && !canSeeDrafts) return false;
        if (category && category !== 'Todas' && c.category !== category) return false;
        if (level && level !== 'Todos' && c.level !== level) return false;
        if (search) {
          const haystack = `${c.title} ${c.subtitle} ${c.category} ${c.instructorName}`.toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      });

      const enriched = await Promise.all(
        filtered.map(async (course) => {
          const modules = await repo.listModulesByCourse(course.id);
          const lessons = await repo.listLessonsByCourse(course.id);
          const enrollment = enrollmentMap.get(course.id) ?? null;
          const completedSet = completedByCourse.get(course.id) ?? new Set<string>();
          const completedLessons = lessons.filter((l) => completedSet.has(l.id)).length;
          const totalLessons = lessons.length;
          const progressPercent =
            totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

          return {
            ...course,
            moduleCount: modules.length,
            lessonCount: totalLessons,
            enrolled: Boolean(enrollment),
            completedLessons,
            progressPercent,
            lastLessonId: enrollment?.lastLessonId ?? null,
            completedAt: enrollment?.completedAt ?? null
          };
        })
      );

      res.json({ courses: enriched, categories });
    } catch (error) {
      next(error);
    }
  });

  router.get('/courses/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const course = await repo.findCourseById(req.params.id);
      if (!course) {
        res.status(404).json({ error: 'Curso no encontrado.' });
        return;
      }

      const isEditor =
        req.authUser &&
        (req.authUser.role === 'instructor' || req.authUser.role === 'admin');

      if (!course.published && !isEditor) {
        res.status(404).json({ error: 'Este curso aún no está publicado.' });
        return;
      }

      const modules = await repo.listModulesByCourse(course.id);
      const userId = req.authUser?.id;
      const enrollment = userId ? await repo.findEnrollment(userId, course.id) : null;
      if (req.authUser?.role === 'student' && !enrollment) {
        res.status(403).json({ error: 'Este curso no está asignado a tu cuenta.' });
        return;
      }
      const progressRows = userId
        ? await repo.listProgressByUserAndCourse(userId, course.id)
        : [];
      const certificate = userId
        ? await repo.findCertificateByUserAndCourse(userId, course.id)
        : null;

      const progressMap = new Map(progressRows.map((p) => [p.lessonId, p]));

      let totalLessons = 0;
      let completedLessons = 0;

      const detailedModules = await Promise.all(
        modules.map(async (mod) => {
          const lessons = await repo.listLessonsByModule(mod.id);
          const detailedLessons = lessons.map((lesson) => {
            totalLessons += 1;
            const prog = progressMap.get(lesson.id);
            if (prog?.completed) completedLessons += 1;

            let safeQuiz = lesson.quiz ?? null;
            const maxAttempts = safeQuiz?.maxAttempts ?? 2;
            const attemptsUsed = prog?.attemptsUsed ?? 0;
            const extraAttemptsGranted = prog?.extraAttemptsGranted ?? 0;
            const totalAllowedAttempts = maxAttempts + extraAttemptsGranted;
            const remainingAttempts = Math.max(0, totalAllowedAttempts - attemptsUsed);
            const needsAuthorization =
              lesson.type === 'quiz' && !prog?.completed && remainingAttempts === 0;

            if (safeQuiz) {
              safeQuiz = {
                passingScore: safeQuiz.passingScore,
                maxAttempts,
                questions: isEditor
                  ? safeQuiz.questions
                  : safeQuiz.questions.map((q) => ({
                      id: q.id,
                      prompt: q.prompt,
                      options: q.options,
                      correctIndex: prog?.completed ? q.correctIndex : -1,
                      explanation: prog?.completed ? q.explanation : ''
                    }))
              };
            }

            return {
              ...lesson,
              quiz: safeQuiz,
              completed: Boolean(prog?.completed),
              quizScore: prog?.quizScore ?? null,
              quizAnswers: prog?.quizAnswers ?? null,
              attemptsUsed,
              extraAttemptsGranted,
              totalAllowedAttempts,
              remainingAttempts,
              needsAuthorization,
              completedAt: prog?.completedAt ?? null
            };
          });

          return {
            ...mod,
            lessons: detailedLessons
          };
        })
      );

      const progressPercent =
        totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

      res.json({
        course,
        modules: detailedModules,
        enrollment,
        certificate,
        stats: {
          totalLessons,
          completedLessons,
          progressPercent
        }
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/courses/:id/enroll',
    requireRole('instructor', 'admin'),
    async (req: AuthenticatedRequest, res, next) => {
    try {
      const course = await repo.findCourseById(req.params.id);
      if (!course || !course.published) {
        res.status(404).json({ error: 'Curso no disponible para inscripción.' });
        return;
      }

      const user = req.authUser!;
      const existing = await repo.findEnrollment(user.id, course.id);
      if (existing) {
        res.json({ enrollment: existing, alreadyEnrolled: true });
        return;
      }

      const lessons = await repo.listLessonsByCourse(course.id);
      const enrollment = await repo.upsertEnrollment({
        id: `enr-${randomUUID().slice(0, 8)}`,
        userId: user.id,
        courseId: course.id,
        enrolledAt: new Date().toISOString(),
        lastLessonId: lessons[0]?.id ?? null,
        completedAt: null
      });

      res.status(201).json({ enrollment, alreadyEnrolled: false });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/courses/:courseId/lessons/:lessonId/complete',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const course = await repo.findCourseById(req.params.courseId);
        const lesson = await repo.findLessonById(req.params.lessonId);
        if (!course || !lesson) {
          res.status(404).json({ error: 'Curso o lección no encontrada.' });
          return;
        }

        const mod = await repo.findModuleById(lesson.moduleId);
        if (!mod || mod.courseId !== course.id) {
          res.status(400).json({ error: 'La lección no pertenece a este curso.' });
          return;
        }

        const user = req.authUser!;
        if (user.role === 'student') {
          const enrollment = await repo.findEnrollment(user.id, course.id);
          if (!enrollment) {
            res.status(403).json({ error: 'Este curso no está asignado a tu cuenta.' });
            return;
          }
        }
        const now = new Date().toISOString();
        const existingProg = (await repo.listProgressByUserAndCourse(user.id, course.id)).find(
          (p) => p.lessonId === lesson.id
        );

        await repo.upsertLessonProgress({
          id: existingProg?.id ?? `prg-${randomUUID().slice(0, 8)}`,
          userId: user.id,
          courseId: course.id,
          lessonId: lesson.id,
          completed: true,
          quizScore: existingProg?.quizScore ?? null,
          quizAnswers: existingProg?.quizAnswers ?? null,
          completedAt: existingProg?.completedAt ?? now
        });

        const summary = await syncCompletionAndCertificate(
          repo,
          user.id,
          user.name,
          course,
          lesson.id
        );

        res.json(summary);
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/courses/:courseId/lessons/:lessonId/quiz',
    requireAuth,
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = quizSubmissionSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: 'Respuestas de evaluación inválidas.',
            issues: parsed.error.issues
          });
          return;
        }

        const course = await repo.findCourseById(req.params.courseId);
        const lesson = await repo.findLessonById(req.params.lessonId);
        if (!course || !lesson || lesson.type !== 'quiz' || !lesson.quiz) {
          res.status(404).json({ error: 'Evaluación no encontrada.' });
          return;
        }

        const mod = await repo.findModuleById(lesson.moduleId);
        if (!mod || mod.courseId !== course.id) {
          res.status(400).json({ error: 'La evaluación no pertenece a este curso.' });
          return;
        }

        if (req.authUser!.role === 'student') {
          const enrollment = await repo.findEnrollment(req.authUser!.id, course.id);
          if (!enrollment) {
            res.status(403).json({ error: 'Este curso no está asignado a tu cuenta.' });
            return;
          }
        }

        const user = req.authUser!;
        const existingProg = (await repo.listProgressByUserAndCourse(user.id, course.id)).find(
          (p) => p.lessonId === lesson.id
        );

        const maxAttempts = lesson.quiz.maxAttempts ?? 2;
        const attemptsUsed = existingProg?.attemptsUsed ?? 0;
        const extraAttemptsGranted = existingProg?.extraAttemptsGranted ?? 0;
        const totalAllowedAttempts = maxAttempts + extraAttemptsGranted;

        if (!existingProg?.completed && attemptsUsed >= totalAllowedAttempts) {
          res.status(403).json({
            error:
              'Has agotado los intentos permitidos para este examen. Solicita autorización a un docente o administrador para habilitar un nuevo intento.',
            attemptsExhausted: true,
            attemptsUsed,
            maxAttempts,
            extraAttemptsGranted,
            totalAllowedAttempts,
            remainingAttempts: 0
          });
          return;
        }

        const questions = lesson.quiz.questions;
        if (parsed.data.answers.length !== questions.length) {
          res.status(400).json({
            error: `Debes responder todas las ${questions.length} preguntas antes de enviar.`
          });
          return;
        }

        let correctCount = 0;
        const rawFeedback = questions.map((q, index) => {
          const selectedIndex = parsed.data.answers[index];
          const isCorrect = selectedIndex === q.correctIndex;
          if (isCorrect) correctCount += 1;
          return {
            questionId: q.id,
            selectedIndex,
            correctIndex: q.correctIndex,
            isCorrect,
            explanation: q.explanation
          };
        });

        const score =
          questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
        const passed = score >= lesson.quiz.passingScore;
        const nextAttemptsUsed = existingProg?.completed ? attemptsUsed : attemptsUsed + 1;
        const remainingAttempts = Math.max(0, totalAllowedAttempts - nextAttemptsUsed);
        const isCompletedNow = passed || Boolean(existingProg?.completed);
        const needsAuthorization = !isCompletedNow && remainingAttempts === 0;
        const revealSolutions = isCompletedNow || remainingAttempts === 0;
        const feedback = rawFeedback.map((item) =>
          revealSolutions ? item : { ...item, correctIndex: -1, explanation: '' }
        );
        const now = new Date().toISOString();

        await repo.upsertLessonProgress({
          id: existingProg?.id ?? `prg-${randomUUID().slice(0, 8)}`,
          userId: user.id,
          courseId: course.id,
          lessonId: lesson.id,
          completed: isCompletedNow,
          quizScore: existingProg?.completed ? Math.max(existingProg.quizScore ?? 0, score) : score,
          quizAnswers: parsed.data.answers,
          attemptsUsed: nextAttemptsUsed,
          extraAttemptsGranted,
          completedAt: passed ? existingProg?.completedAt ?? now : existingProg?.completedAt ?? null
        });

        const summary = await syncCompletionAndCertificate(
          repo,
          user.id,
          user.name,
          course,
          lesson.id
        );

        res.json({
          score,
          passingScore: lesson.quiz.passingScore,
          passed,
          correctCount,
          totalQuestions: questions.length,
          attemptsUsed: nextAttemptsUsed,
          maxAttempts,
          extraAttemptsGranted,
          totalAllowedAttempts,
          remainingAttempts,
          needsAuthorization,
          feedback,
          ...summary
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // Instructor / Admin CRUD
  router.post(
    '/courses',
    requireRole('instructor', 'admin'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const parsed = courseSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos de curso inválidos.',
            issues: parsed.error.issues
          });
          return;
        }

        const user = req.authUser!;
        const now = new Date().toISOString();
        const baseSlug = slugify(parsed.data.title) || `curso-${randomUUID().slice(0, 6)}`;
        const existingSlug = await repo.findCourseBySlug(baseSlug);
        const slug = existingSlug ? `${baseSlug}-${randomUUID().slice(0, 4)}` : baseSlug;

        const course: Course = {
          id: `crs-${randomUUID().slice(0, 8)}`,
          slug,
          title: parsed.data.title.trim(),
          subtitle: parsed.data.subtitle.trim(),
          description: parsed.data.description.trim(),
          category: parsed.data.category.trim(),
          level: parsed.data.level,
          durationMinutes: parsed.data.durationMinutes,
          coverGradient:
            parsed.data.coverGradient || 'from-indigo-600 via-blue-600 to-cyan-600',
          instructorId: user.id,
          instructorName: user.name,
          published: parsed.data.published ?? true,
          createdAt: now,
          updatedAt: now
        };

        await repo.createCourse(course);

        // Crea un primer módulo de bienvenida para facilitar la edición inmediata
        const starterModule: Module = {
          id: `mod-${randomUUID().slice(0, 8)}`,
          courseId: course.id,
          title: 'Módulo 1: Introducción',
          description: 'Bienvenida y objetivos principales del curso.',
          orderIndex: 1
        };
        await repo.createModule(starterModule);

        res.status(201).json({ course, starterModule });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/courses/:id',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const parsed = courseSchema.partial().safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos inválidos.',
            issues: parsed.error.issues
          });
          return;
        }

        const updated = await repo.updateCourse(req.params.id, {
          ...parsed.data,
          updatedAt: new Date().toISOString()
        });
        if (!updated) {
          res.status(404).json({ error: 'Curso no encontrado.' });
          return;
        }

        res.json({ course: updated });
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete(
    '/courses/:id',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const deleted = await repo.deleteCourse(req.params.id);
        if (!deleted) {
          res.status(404).json({ error: 'Curso no encontrado.' });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/courses/:courseId/modules',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const course = await repo.findCourseById(req.params.courseId);
        if (!course) {
          res.status(404).json({ error: 'Curso no encontrado.' });
          return;
        }

        const parsed = moduleSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos del módulo inválidos.',
            issues: parsed.error.issues
          });
          return;
        }

        const existingModules = await repo.listModulesByCourse(course.id);
        const mod = await repo.createModule({
          id: `mod-${randomUUID().slice(0, 8)}`,
          courseId: course.id,
          title: parsed.data.title.trim(),
          description: parsed.data.description.trim(),
          orderIndex: parsed.data.orderIndex ?? existingModules.length + 1
        });

        res.status(201).json({ module: mod });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/modules/:moduleId',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const parsed = moduleSchema.partial().safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos del módulo inválidos.',
            issues: parsed.error.issues
          });
          return;
        }

        const updated = await repo.updateModule(req.params.moduleId, parsed.data);
        if (!updated) {
          res.status(404).json({ error: 'Módulo no encontrado.' });
          return;
        }
        res.json({ module: updated });
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete(
    '/modules/:moduleId',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const deleted = await repo.deleteModule(req.params.moduleId);
        if (!deleted) {
          res.status(404).json({ error: 'Módulo no encontrado.' });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/modules/:moduleId/lessons',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const mod = await repo.findModuleById(req.params.moduleId);
        if (!mod) {
          res.status(404).json({ error: 'Módulo no encontrado.' });
          return;
        }

        const parsed = lessonSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos de la lección inválidos.',
            issues: parsed.error.issues
          });
          return;
        }

        const existingLessons = await repo.listLessonsByModule(mod.id);
        const normalizedQuiz =
          parsed.data.type === 'quiz' && parsed.data.quiz
            ? {
                passingScore: parsed.data.quiz.passingScore,
                maxAttempts: parsed.data.quiz.maxAttempts ?? 2,
                questions: parsed.data.quiz.questions.map((q) => ({
                  ...q,
                  id: q.id || `q-${randomUUID().slice(0, 6)}`
                }))
              }
            : null;

        const lesson: Lesson = {
          id: `les-${randomUUID().slice(0, 8)}`,
          moduleId: mod.id,
          title: parsed.data.title.trim(),
          type: parsed.data.type,
          durationMinutes: parsed.data.durationMinutes,
          orderIndex: parsed.data.orderIndex ?? existingLessons.length + 1,
          content: parsed.data.content,
          videoUrl: parsed.data.videoUrl ?? null,
          resourceUrl: parsed.data.resourceUrl ?? null,
          resourceLabel: parsed.data.resourceLabel ?? null,
          quiz: normalizedQuiz
        };

        await repo.createLesson(lesson);
        res.status(201).json({ lesson });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/lessons/:lessonId',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const parsed = lessonSchema.partial().safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Datos de la lección inválidos.',
            issues: parsed.error.issues
          });
          return;
        }

        const patch: Partial<Lesson> = {
          ...parsed.data,
          quiz:
            parsed.data.quiz === undefined
              ? undefined
              : parsed.data.quiz === null
                ? null
                : {
                    passingScore: parsed.data.quiz.passingScore,
                    maxAttempts: parsed.data.quiz.maxAttempts ?? 2,
                    questions: parsed.data.quiz.questions.map((q) => ({
                      ...q,
                      id: q.id || `q-${randomUUID().slice(0, 6)}`
                    }))
                  }
        };

        const updated = await repo.updateLesson(req.params.lessonId, patch);
        if (!updated) {
          res.status(404).json({ error: 'Lección no encontrada.' });
          return;
        }
        res.json({ lesson: updated });
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete(
    '/lessons/:lessonId',
    requireRole('instructor', 'admin'),
    async (req, res, next) => {
      try {
        const deleted = await repo.deleteLesson(req.params.lessonId);
        if (!deleted) {
          res.status(404).json({ error: 'Lección no encontrada.' });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}
