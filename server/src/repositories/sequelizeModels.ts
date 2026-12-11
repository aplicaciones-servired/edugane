import { DataTypes, Model, Sequelize } from 'sequelize';
import type {
  CourseLevel,
  LessonQuiz,
  LessonType,
  UserRole
} from '../types/lms.js';

export class UserModel extends Model {
  declare id: string;
  declare name: string;
  declare cedula: string;
  declare email: string | null;
  declare passwordHash: string;
  declare role: UserRole;
  declare department: string;
  declare avatarColor: string;
  declare createdAtStr: string;
}

export class CourseModel extends Model {
  declare id: string;
  declare slug: string;
  declare title: string;
  declare subtitle: string;
  declare description: string;
  declare category: string;
  declare level: CourseLevel;
  declare durationMinutes: number;
  declare coverGradient: string;
  declare instructorId: string;
  declare instructorName: string;
  declare published: boolean;
  declare createdAtStr: string;
  declare updatedAtStr: string;
}

export class ModuleModel extends Model {
  declare id: string;
  declare courseId: string;
  declare title: string;
  declare description: string;
  declare orderIndex: number;
}

export class LessonModel extends Model {
  declare id: string;
  declare moduleId: string;
  declare title: string;
  declare type: LessonType;
  declare durationMinutes: number;
  declare orderIndex: number;
  declare content: string;
  declare videoUrl: string | null;
  declare resourceUrl: string | null;
  declare resourceLabel: string | null;
  declare quiz: LessonQuiz | null;
}

export class EnrollmentModel extends Model {
  declare id: string;
  declare userId: string;
  declare courseId: string;
  declare enrolledAt: string;
  declare lastLessonId: string | null;
  declare completedAt: string | null;
}

export class LessonProgressModel extends Model {
  declare id: string;
  declare userId: string;
  declare courseId: string;
  declare lessonId: string;
  declare completed: boolean;
  declare quizScore: number | null;
  declare quizAnswers: number[] | null;
  declare attemptsUsed: number;
  declare extraAttemptsGranted: number;
  declare completedAt: string | null;
}

export class CertificateModel extends Model {
  declare id: string;
  declare code: string;
  declare userId: string;
  declare userName: string;
  declare courseId: string;
  declare courseTitle: string;
  declare instructorName: string;
  declare issuedAt: string;
}

export class DepartmentModel extends Model {
  declare id: string;
  declare name: string;
  declare createdAtStr: string;
}

export function initSequelizeModels(sequelize: Sequelize): void {
  UserModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      cedula: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      email: { type: DataTypes.STRING(180), allowNull: true, unique: true },
      passwordHash: { type: DataTypes.STRING(255), allowNull: false },
      role: { type: DataTypes.ENUM('student', 'instructor', 'admin'), allowNull: false },
      department: { type: DataTypes.STRING(150), allowNull: false, defaultValue: 'General' },
      avatarColor: { type: DataTypes.STRING(100), allowNull: false },
      createdAtStr: { type: DataTypes.STRING(50), allowNull: false }
    },
    { sequelize, tableName: 'edg_users', timestamps: false }
  );

  CourseModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      slug: { type: DataTypes.STRING(160), allowNull: false, unique: true },
      title: { type: DataTypes.STRING(200), allowNull: false },
      subtitle: { type: DataTypes.STRING(300), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: false },
      category: { type: DataTypes.STRING(100), allowNull: false },
      level: { type: DataTypes.ENUM('Básico', 'Intermedio', 'Avanzado'), allowNull: false },
      durationMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 30 },
      coverGradient: { type: DataTypes.STRING(120), allowNull: false },
      instructorId: { type: DataTypes.STRING(80), allowNull: false },
      instructorName: { type: DataTypes.STRING(150), allowNull: false },
      published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      createdAtStr: { type: DataTypes.STRING(50), allowNull: false },
      updatedAtStr: { type: DataTypes.STRING(50), allowNull: false }
    },
    { sequelize, tableName: 'edg_courses', timestamps: false }
  );

  ModuleModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      courseId: { type: DataTypes.STRING(80), allowNull: false },
      title: { type: DataTypes.STRING(200), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: false },
      orderIndex: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 }
    },
    { sequelize, tableName: 'edg_modules', timestamps: false }
  );

  LessonModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      moduleId: { type: DataTypes.STRING(80), allowNull: false },
      title: { type: DataTypes.STRING(220), allowNull: false },
      type: { type: DataTypes.ENUM('reading', 'video', 'resource', 'quiz'), allowNull: false },
      durationMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
      orderIndex: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      content: { type: DataTypes.TEXT('long'), allowNull: false },
      videoUrl: { type: DataTypes.STRING(500), allowNull: true },
      resourceUrl: { type: DataTypes.STRING(500), allowNull: true },
      resourceLabel: { type: DataTypes.STRING(200), allowNull: true },
      quiz: {
        type: DataTypes.TEXT('long'),
        allowNull: true,
        get() {
          const raw = this.getDataValue('quiz') as unknown;
          if (!raw) return null;
          if (typeof raw === 'string') {
            try {
              return JSON.parse(raw) as LessonQuiz;
            } catch {
              return null;
            }
          }
          return raw as LessonQuiz;
        },
        set(val: LessonQuiz | null) {
          this.setDataValue('quiz', val === null || val === undefined ? null : JSON.stringify(val));
        }
      }
    },
    { sequelize, tableName: 'edg_lessons', timestamps: false }
  );

  EnrollmentModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      userId: { type: DataTypes.STRING(80), allowNull: false },
      courseId: { type: DataTypes.STRING(80), allowNull: false },
      enrolledAt: { type: DataTypes.STRING(50), allowNull: false },
      lastLessonId: { type: DataTypes.STRING(80), allowNull: true },
      completedAt: { type: DataTypes.STRING(50), allowNull: true }
    },
    {
      sequelize,
      tableName: 'edg_enrollments',
      timestamps: false,
      indexes: [{ unique: true, fields: ['userId', 'courseId'] }]
    }
  );

  LessonProgressModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      userId: { type: DataTypes.STRING(80), allowNull: false },
      courseId: { type: DataTypes.STRING(80), allowNull: false },
      lessonId: { type: DataTypes.STRING(80), allowNull: false },
      completed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      quizScore: { type: DataTypes.INTEGER, allowNull: true },
      quizAnswers: {
        type: DataTypes.TEXT('long'),
        allowNull: true,
        get() {
          const raw = this.getDataValue('quizAnswers') as unknown;
          if (!raw) return null;
          if (typeof raw === 'string') {
            try {
              return JSON.parse(raw) as number[];
            } catch {
              return null;
            }
          }
          return raw as number[];
        },
        set(val: number[] | null) {
          this.setDataValue(
            'quizAnswers',
            val === null || val === undefined ? null : JSON.stringify(val)
          );
        }
      },
      attemptsUsed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      extraAttemptsGranted: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      completedAt: { type: DataTypes.STRING(50), allowNull: true }
    },
    {
      sequelize,
      tableName: 'edg_lesson_progress',
      timestamps: false,
      indexes: [{ unique: true, fields: ['userId', 'lessonId'] }]
    }
  );

  CertificateModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      userId: { type: DataTypes.STRING(80), allowNull: false },
      userName: { type: DataTypes.STRING(150), allowNull: false },
      courseId: { type: DataTypes.STRING(80), allowNull: false },
      courseTitle: { type: DataTypes.STRING(200), allowNull: false },
      instructorName: { type: DataTypes.STRING(150), allowNull: false },
      issuedAt: { type: DataTypes.STRING(50), allowNull: false }
    },
    { sequelize, tableName: 'edg_certificates', timestamps: false }
  );

  DepartmentModel.init(
    {
      id: { type: DataTypes.STRING(80), primaryKey: true },
      name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
      createdAtStr: { type: DataTypes.STRING(50), allowNull: false }
    },
    { sequelize, tableName: 'edg_departments', timestamps: false }
  );

  CourseModel.hasMany(ModuleModel, { foreignKey: 'courseId', onDelete: 'CASCADE' });
  ModuleModel.belongsTo(CourseModel, { foreignKey: 'courseId' });

  ModuleModel.hasMany(LessonModel, { foreignKey: 'moduleId', onDelete: 'CASCADE' });
  LessonModel.belongsTo(ModuleModel, { foreignKey: 'moduleId' });
}
