export type UserRole = 'student' | 'instructor' | 'admin';

export type CourseLevel = 'Básico' | 'Intermedio' | 'Avanzado';

export type LessonType = 'reading' | 'video' | 'resource' | 'quiz';

export interface PublicUser {
  id: string;
  name: string;
  cedula: string;
  email: string | null;
  role: UserRole;
  department: string;
  avatarColor: string;
  createdAt: string;
}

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
  completed?: boolean;
  quizScore?: number | null;
  quizAnswers?: number[] | null;
  attemptsUsed?: number;
  extraAttemptsGranted?: number;
  totalAllowedAttempts?: number;
  remainingAttempts?: number;
  needsAuthorization?: boolean;
  completedAt?: string | null;
}

export interface ModuleWithLessons {
  id: string;
  courseId: string;
  title: string;
  description: string;
  orderIndex: number;
  lessons: Lesson[];
}

export interface CourseSummary {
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
  moduleCount?: number;
  lessonCount?: number;
  enrolled?: boolean;
  completedLessons?: number;
  progressPercent?: number;
  lastLessonId?: string | null;
  completedAt?: string | null;
}

export interface Enrollment {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
  lastLessonId?: string | null;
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

export interface CourseDetailResponse {
  course: CourseSummary;
  modules: ModuleWithLessons[];
  enrollment: Enrollment | null;
  certificate: Certificate | null;
  stats: {
    totalLessons: number;
    completedLessons: number;
    progressPercent: number;
  };
}

export interface EnrolledDashboardCourse extends CourseSummary {
  enrolledAt: string;
  completedAt?: string | null;
  totalLessons: number;
  completedLessons: number;
  progressPercent: number;
  nextLesson: {
    id: string;
    title: string;
    type: LessonType;
  } | null;
}

export interface DashboardResponse {
  user: PublicUser;
  stats: {
    enrolledCount: number;
    completedCoursesCount: number;
    completedLessonsCount: number;
    certificatesCount: number;
  };
  continueCourse: EnrolledDashboardCourse | null;
  enrolledCourses: EnrolledDashboardCourse[];
  recommendedCourses: CourseSummary[];
  certificates: Certificate[];
}

export interface QuizFeedbackItem {
  questionId: string;
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizSubmitResponse {
  score: number;
  passingScore: number;
  passed: boolean;
  correctCount: number;
  totalQuestions: number;
  attemptsUsed: number;
  maxAttempts: number;
  extraAttemptsGranted: number;
  totalAllowedAttempts: number;
  remainingAttempts: number;
  needsAuthorization: boolean;
  feedback: QuizFeedbackItem[];
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  courseCompleted: boolean;
  certificate: Certificate | null;
}

export interface AdminQuizResultRow {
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
}

export interface AdminOverviewResponse {
  storageLabel: string;
  metrics: {
    totalUsers: number;
    totalCourses: number;
    publishedCourses: number;
    totalEnrollments: number;
    totalCertificates: number;
    quizzesPassed: number;
    quizzesFailed: number;
    quizzesBlocked: number;
  };
  studentProgress: Array<{
    enrollmentId: string;
    userId: string;
    userName: string;
    userCedula: string;
    userEmail: string | null;
    department: string;
    courseId: string;
    courseTitle: string;
    progressPercent: number;
    completedAt?: string | null;
    enrolledAt: string;
  }>;
  quizResults: AdminQuizResultRow[];
}

export interface AdminUserRow extends PublicUser {
  enrollmentsCount: number;
  certificatesCount: number;
  assignedCourseIds: string[];
}
