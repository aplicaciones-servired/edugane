import type { StoreData } from '../types/lms.js';
import { hashPassword, normalizeCedula } from '../utils/auth.js';

export function createSeedData(): StoreData {
  const adminName = (process.env.ADMIN_NAME || 'Administrador EduGane').trim();
  const adminCedula = normalizeCedula(process.env.ADMIN_CEDULA || '1000000000');
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@edugane.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'edugane123';

  return {
    users: [
      {
        id: 'usr-admin-1',
        name: adminName,
        cedula: adminCedula,
        email: adminEmail || null,
        passwordHash: hashPassword(adminPassword),
        role: 'admin',
        department: 'Administración',
        avatarColor: 'from-violet-500 to-purple-600',
        createdAt: new Date().toISOString()
      }
    ],
    courses: [],
    modules: [],
    lessons: [],
    enrollments: [],
    lessonProgress: [],
    certificates: []
  };
}
