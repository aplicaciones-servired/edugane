-- ============================================================================
-- EduGane LMS - Script de creación de base de datos (MySQL / MariaDB)
-- Nota:
--   * Los videos subidos a MinIO guardan únicamente su URL en edg_lessons.videoUrl
--     (por ejemplo: http://10.98.98.116:9000/edugane/videos/...).
--   * También se admiten enlaces de YouTube / Vimeo en el mismo campo videoUrl.
--   * Al iniciar el backend (bun run dev) con MySQL conectado, si edg_users está
--     vacía se crea automáticamente la cuenta inicial de Administrador definida
--     en server/.env (ADMIN_CEDULA / ADMIN_PASSWORD).
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `edugane`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `edugane`;

CREATE TABLE IF NOT EXISTS `edg_users` (
  `id` VARCHAR(80) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `cedula` VARCHAR(40) NOT NULL,
  `email` VARCHAR(180) NULL,
  `passwordHash` VARCHAR(255) NOT NULL,
  `role` ENUM('student', 'instructor', 'admin') NOT NULL DEFAULT 'student',
  `department` VARCHAR(150) NOT NULL DEFAULT 'General',
  `avatarColor` VARCHAR(100) NOT NULL,
  `createdAtStr` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_edg_users_cedula` (`cedula`),
  UNIQUE KEY `uq_edg_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `edg_courses` (
  `id` VARCHAR(80) NOT NULL,
  `slug` VARCHAR(160) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `subtitle` VARCHAR(300) NOT NULL,
  `description` TEXT NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `level` ENUM('Básico', 'Intermedio', 'Avanzado') NOT NULL DEFAULT 'Básico',
  `durationMinutes` INT NOT NULL DEFAULT 30,
  `coverGradient` VARCHAR(120) NOT NULL,
  `instructorId` VARCHAR(80) NOT NULL,
  `instructorName` VARCHAR(150) NOT NULL,
  `published` TINYINT(1) NOT NULL DEFAULT 1,
  `createdAtStr` VARCHAR(50) NOT NULL,
  `updatedAtStr` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_edg_courses_slug` (`slug`),
  KEY `idx_edg_courses_category` (`category`),
  KEY `idx_edg_courses_published` (`published`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `edg_modules` (
  `id` VARCHAR(80) NOT NULL,
  `courseId` VARCHAR(80) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NOT NULL,
  `orderIndex` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_edg_modules_course_order` (`courseId`, `orderIndex`),
  CONSTRAINT `fk_edg_modules_course`
    FOREIGN KEY (`courseId`) REFERENCES `edg_courses` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `edg_lessons` (
  `id` VARCHAR(80) NOT NULL,
  `moduleId` VARCHAR(80) NOT NULL,
  `title` VARCHAR(220) NOT NULL,
  `type` ENUM('reading', 'video', 'resource', 'quiz') NOT NULL DEFAULT 'reading',
  `durationMinutes` INT NOT NULL DEFAULT 5,
  `orderIndex` INT NOT NULL DEFAULT 1,
  `content` LONGTEXT NOT NULL,
  `videoUrl` VARCHAR(500) NULL,
  `resourceUrl` VARCHAR(500) NULL,
  `resourceLabel` VARCHAR(200) NULL,
  `quiz` LONGTEXT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_edg_lessons_module_order` (`moduleId`, `orderIndex`),
  CONSTRAINT `fk_edg_lessons_module`
    FOREIGN KEY (`moduleId`) REFERENCES `edg_modules` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `edg_enrollments` (
  `id` VARCHAR(80) NOT NULL,
  `userId` VARCHAR(80) NOT NULL,
  `courseId` VARCHAR(80) NOT NULL,
  `enrolledAt` VARCHAR(50) NOT NULL,
  `lastLessonId` VARCHAR(80) NULL,
  `completedAt` VARCHAR(50) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_edg_enrollments_user_course` (`userId`, `courseId`),
  KEY `idx_edg_enrollments_course` (`courseId`),
  CONSTRAINT `fk_edg_enrollments_user`
    FOREIGN KEY (`userId`) REFERENCES `edg_users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_edg_enrollments_course`
    FOREIGN KEY (`courseId`) REFERENCES `edg_courses` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `edg_lesson_progress` (
  `id` VARCHAR(80) NOT NULL,
  `userId` VARCHAR(80) NOT NULL,
  `courseId` VARCHAR(80) NOT NULL,
  `lessonId` VARCHAR(80) NOT NULL,
  `completed` TINYINT(1) NOT NULL DEFAULT 0,
  `quizScore` INT NULL,
  `quizAnswers` LONGTEXT NULL,
  `attemptsUsed` INT NOT NULL DEFAULT 0,
  `extraAttemptsGranted` INT NOT NULL DEFAULT 0,
  `completedAt` VARCHAR(50) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_edg_progress_user_lesson` (`userId`, `lessonId`),
  KEY `idx_edg_progress_user_course` (`userId`, `courseId`),
  CONSTRAINT `fk_edg_progress_user`
    FOREIGN KEY (`userId`) REFERENCES `edg_users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_edg_progress_course`
    FOREIGN KEY (`courseId`) REFERENCES `edg_courses` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_edg_progress_lesson`
    FOREIGN KEY (`lessonId`) REFERENCES `edg_lessons` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `edg_certificates` (
  `id` VARCHAR(80) NOT NULL,
  `code` VARCHAR(80) NOT NULL,
  `userId` VARCHAR(80) NOT NULL,
  `userName` VARCHAR(150) NOT NULL,
  `courseId` VARCHAR(80) NOT NULL,
  `courseTitle` VARCHAR(200) NOT NULL,
  `instructorName` VARCHAR(150) NOT NULL,
  `issuedAt` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_edg_certificates_code` (`code`),
  KEY `idx_edg_certificates_user` (`userId`),
  CONSTRAINT `fk_edg_certificates_user`
    FOREIGN KEY (`userId`) REFERENCES `edg_users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_edg_certificates_course`
    FOREIGN KEY (`courseId`) REFERENCES `edg_courses` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `edg_departments` (
  `id` VARCHAR(80) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `createdAtStr` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_edg_departments_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
