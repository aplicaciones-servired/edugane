import '../config/env.js';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { initializeStorage } from '../config/database.js';
import type { Course, Lesson, Module, User } from '../types/lms.js';
import { hashPassword, slugify } from '../utils/auth.js';

interface MoodleCategoryRow {
  id: number;
  name: string;
}

interface MoodleCourseRow {
  id: number;
  category: number;
  fullname: string;
  shortname: string;
  summary: string | null;
  visible: number;
}

interface MoodleSectionRow {
  id: number;
  course: number;
  section: number;
  name: string | null;
  summary: string | null;
}

interface MoodleModuleRow {
  cmid: number;
  course: number;
  section: number;
  instance: number;
  modname: string;
}

interface MoodleUserRow {
  id: number;
  firstname: string;
  lastname: string;
  email: string;
  department: string | null;
}

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function runImport(): Promise<void> {
  const host = process.env.MOODLE_DB_HOST || '172.20.1.114';
  const port = Number(process.env.MOODLE_DB_PORT || '3306');
  const database = process.env.MOODLE_DB_NAME || 'moodle';
  const user = process.env.MOODLE_DB_USER || 'moodleuser';
  const password = process.env.MOODLE_DB_PASS || '';
  const prefix = process.env.MOODLE_DB_PREFIX || 'mdl_';

  console.log(`[Moodle Import] Conectando a ${host}:${port}/${database} (prefijo ${prefix})...`);

  const conn = await mysql.createConnection({
    host,
    port,
    database,
    user,
    password,
    connectTimeout: 5000
  });

  try {
    const { repo, storageLabel } = await initializeStorage();
    console.log(`[Moodle Import] Destino EduGane: ${storageLabel}`);

    const [catRows] = await conn.query(
      `SELECT id, name FROM ${prefix}course_categories`
    );
    const categoryMap = new Map<number, string>(
      (catRows as MoodleCategoryRow[]).map((c) => [c.id, c.name])
    );

    const [userRows] = await conn.query(
      `SELECT id, firstname, lastname, email, department FROM ${prefix}user WHERE deleted = 0 AND suspended = 0 AND email <> '' LIMIT 500`
    );

    let usersCreated = 0;
    const defaultPassHash = hashPassword('edugane123');
    for (const row of userRows as MoodleUserRow[]) {
      const email = row.email.trim().toLowerCase();
      if (!email.includes('@')) continue;
      const existing = await repo.findUserByEmail(email);
      if (existing) continue;

      const newUser: User = {
        id: `usr-mdl-${row.id}`,
        name: `${row.firstname} ${row.lastname}`.trim() || email,
        cedula: String(row.id),
        email,
        passwordHash: defaultPassHash,
        role: 'student',
        department: row.department?.trim() || 'Importado de Moodle',
        avatarColor: 'from-indigo-500 to-blue-600',
        createdAt: new Date().toISOString()
      };
      await repo.createUser(newUser);
      usersCreated += 1;
    }

    const [courseRows] = await conn.query(
      `SELECT id, category, fullname, shortname, summary, visible FROM ${prefix}course WHERE id > 1 ORDER BY id ASC`
    );

    let coursesCreated = 0;
    let modulesCreated = 0;
    let lessonsCreated = 0;

    const currentUsers = await repo.listUsers();
    const defaultOwner =
      currentUsers.find((u) => u.role === 'admin' || u.role === 'instructor') ??
      currentUsers[0];
    const ownerId = defaultOwner?.id || 'usr-admin-1';
    const ownerName = defaultOwner?.name || 'Administrador EduGane';

    for (const c of courseRows as MoodleCourseRow[]) {
      const slug = slugify(c.shortname || c.fullname) || `moodle-${c.id}`;
      const existingCourse = await repo.findCourseBySlug(slug);
      if (existingCourse) continue;

      const now = new Date().toISOString();
      const summaryText = stripHtml(c.summary);
      const course: Course = {
        id: `crs-mdl-${c.id}`,
        slug,
        title: c.fullname.trim(),
        subtitle: summaryText.slice(0, 180) || `Curso importado (${c.shortname})`,
        description: summaryText || `Curso migrado desde Moodle (${c.fullname}).`,
        category: categoryMap.get(c.category) || 'General',
        level: 'Intermedio',
        durationMinutes: 45,
        coverGradient: 'from-indigo-600 via-blue-600 to-cyan-600',
        instructorId: ownerId,
        instructorName: ownerName,
        published: Boolean(c.visible),
        createdAt: now,
        updatedAt: now
      };
      await repo.createCourse(course);
      coursesCreated += 1;

      const [sectionRows] = await conn.query(
        `SELECT id, course, section, name, summary FROM ${prefix}course_sections WHERE course = ? ORDER BY section ASC`,
        [c.id]
      );

      const sectionMap = new Map<number, Module>();
      for (const sec of sectionRows as MoodleSectionRow[]) {
        const mod: Module = {
          id: `mod-mdl-${sec.id}`,
          courseId: course.id,
          title: sec.name?.trim() || (sec.section === 0 ? 'General' : `Tema ${sec.section}`),
          description: stripHtml(sec.summary),
          orderIndex: sec.section + 1
        };
        await repo.createModule(mod);
        sectionMap.set(sec.id, mod);
        modulesCreated += 1;
      }

      const [cmRows] = await conn.query(
        `SELECT cm.id as cmid, cm.course, cm.section, cm.instance, m.name as modname
         FROM ${prefix}course_modules cm
         JOIN ${prefix}modules m ON m.id = cm.module
         WHERE cm.course = ? AND cm.deletioninprogress = 0
         ORDER BY cm.id ASC`,
        [c.id]
      );

      const lessonCounters = new Map<string, number>();
      for (const cm of cmRows as MoodleModuleRow[]) {
        const mod = sectionMap.get(cm.section);
        if (!mod) continue;

        let title = `${cm.modname.toUpperCase()} #${cm.instance}`;
        let content = `Actividad migrada desde Moodle (${cm.modname}).`;
        let type: Lesson['type'] = 'reading';
        let resourceUrl: string | null = null;

        if (cm.modname === 'page') {
          const [rows] = await conn.query(
            `SELECT name, content FROM ${prefix}page WHERE id = ? LIMIT 1`,
            [cm.instance]
          );
          const item = (rows as Array<{ name: string; content: string }>)[0];
          if (item) {
            title = item.name;
            content = stripHtml(item.content) || content;
          }
        } else if (cm.modname === 'url') {
          const [rows] = await conn.query(
            `SELECT name, externalurl, intro FROM ${prefix}url WHERE id = ? LIMIT 1`,
            [cm.instance]
          );
          const item = (rows as Array<{ name: string; externalurl: string; intro: string }>)[0];
          if (item) {
            title = item.name;
            type = 'resource';
            resourceUrl = item.externalurl;
            content = stripHtml(item.intro) || content;
          }
        } else if (cm.modname === 'resource') {
          const [rows] = await conn.query(
            `SELECT name, intro FROM ${prefix}resource WHERE id = ? LIMIT 1`,
            [cm.instance]
          );
          const item = (rows as Array<{ name: string; intro: string }>)[0];
          if (item) {
            title = item.name;
            type = 'resource';
            content = stripHtml(item.intro) || content;
          }
        }

        const nextOrder = (lessonCounters.get(mod.id) ?? 0) + 1;
        lessonCounters.set(mod.id, nextOrder);

        await repo.createLesson({
          id: `les-mdl-${cm.cmid}-${randomUUID().slice(0, 4)}`,
          moduleId: mod.id,
          title,
          type,
          durationMinutes: 10,
          orderIndex: nextOrder,
          content,
          resourceUrl,
          resourceLabel: resourceUrl ? 'Abrir enlace migrado' : null
        });
        lessonsCreated += 1;
      }
    }

    console.log('[Moodle Import] Migración completada:');
    console.log(` - Usuarios nuevos: ${usersCreated}`);
    console.log(` - Cursos migrados: ${coursesCreated}`);
    console.log(` - Módulos migrados: ${modulesCreated}`);
    console.log(` - Lecciones migradas: ${lessonsCreated}`);
  } finally {
    await conn.end();
  }
}

runImport().catch((error) => {
  console.error('[Moodle Import] Error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
