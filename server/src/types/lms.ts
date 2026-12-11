export type UserRole = 'student' | 'instructor' | 'admin';

export type CourseLevel = 'Básico' | 'Intermedio' | 'Avanzado';

export type LessonType = 'reading' | 'video' | 'resource' | 'quiz';

export interface User {
  id: string;
  name: string;
  cedula: string;
  email: string | null;
  passwordHash: string;
  role: UserRole;
  department: string;
  avatarColor: string;
  createdAt: string;
}

export type PublicUser = Omit<User, 'passwordHash'>;

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonQuiz {
  passingScore: number;
  maxAttempts?: number;
  questions: QuizQuestion[];
}

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  type: LessonType;
  durationMinutes: number;
  orderIndex: number;
  content: string;
  videoUrl?: string | null;
  resourceUrl?: string | null;
  resourceLabel?: string | null;
  quiz?: LessonQuiz | null;
}

export interface Module {
  id: string;
  courseId: string;
  title: string;
  description: string;
  orderIndex: number;
}

export interface Course {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  level: CourseLevel;
  durationMinutes: number;
  coverGradient: string;
  instructorId: string;
  instructorName: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Enrollment {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
  lastLessonId?: string | null;
  completedAt?: string | null;
}

export interface LessonProgress {
  id: string;
  userId: string;
  courseId: string;
  lessonId: string;
  completed: boolean;
  quizScore?: number | null;
  quizAnswers?: number[] | null;
  attemptsUsed?: number;
  extraAttemptsGranted?: number;
  completedAt?: string | null;
}

export interface Certificate {
  id: string;
  code: string;
  userId: string;
  userName: string;
  courseId: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: string;
}

export interface Department {
  id: string;
  name: string;
  createdAt: string;
}

export interface StoreData {
  users: User[];
  courses: Course[];
  modules: Module[];
  lessons: Lesson[];
  enrollments: Enrollment[];
  lessonProgress: LessonProgress[];
  certificates: Certificate[];
  departments?: Department[];
}
