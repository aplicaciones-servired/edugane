import { useEffect, useState } from 'react';
import { getApiErrorMessage, submitQuiz } from '../lib/api';
import type { Lesson, QuizSubmitResponse } from '../types/lms';
import { AwardIcon, CheckCircleIcon, HelpCircleIcon } from './Icons';

interface QuizRunnerProps {
  courseId: string;
  lesson: Lesson;
  onSubmitted: (result: QuizSubmitResponse) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function QuizRunner({ courseId, lesson, onSubmitted, onNotify }: QuizRunnerProps) {
  const quiz = lesson.quiz;
  const [answers, setAnswers] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizSubmitResponse | null>(null);

  useEffect(() => {
    if (!quiz) return;
    if (lesson.quizAnswers && lesson.quizAnswers.length === quiz.questions.length) {
      setAnswers(lesson.quizAnswers);
    } else {
      setAnswers(quiz.questions.map(() => -1));
    }
    setResult(null);
  }, [lesson.id]);

  if (!quiz) {
    return (
      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-sm text-slate-600">
        Esta evaluación aún no tiene preguntas configuradas.
      </div>
    );
  }

  const maxAttempts = result?.maxAttempts ?? quiz.maxAttempts ?? 2;
  const attemptsUsed = result?.attemptsUsed ?? lesson.attemptsUsed ?? 0;
  const totalAllowedAttempts =
    result?.totalAllowedAttempts ??
    lesson.totalAllowedAttempts ??
    maxAttempts + (lesson.extraAttemptsGranted ?? 0);
  const remainingAttempts =
    result?.remainingAttempts ??
    lesson.remainingAttempts ??
    Math.max(0, totalAllowedAttempts - attemptsUsed);

  const isCompleted = Boolean(lesson.completed || result?.passed);
  const isBlocked = !isCompleted && (Boolean(result?.needsAuthorization) || remainingAttempts === 0);
  const allAnswered = answers.length === quiz.questions.length && answers.every((a) => a >= 0);

  const handleSubmit = async () => {
    if (isBlocked) {
      onNotify('Agotaste los intentos permitidos. Solicita autorización.', 'error');
      return;
    }
    if (!allAnswered) {
      onNotify('Responde todas las preguntas antes de enviar.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitQuiz(courseId, lesson.id, answers);
      setResult(res);
      onSubmitted(res);
      if (res.passed) {
        onNotify(`¡Evaluación aprobada con ${res.score}%!`, 'success');
      } else if (res.needsAuthorization) {
        onNotify(
          `Obtuviste ${res.score}% y agotaste los intentos. Solicita autorización al docente o admin.`,
          'error'
        );
      } else {
        onNotify(
          `Obtuviste ${res.score}%. Necesitas ${res.passingScore}% para aprobar (te quedan ${res.remainingAttempts} intentos).`,
          'error'
        );
      }
    } catch (err) {
      onNotify(getApiErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    if (isBlocked) return;
    setResult(null);
    setAnswers(quiz.questions.map(() => -1));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm text-indigo-900 font-medium">
          <HelpCircleIcon className="w-5 h-5 text-indigo-600 shrink-0" />
          <span>{lesson.content || 'Responde las preguntas para aprobar esta evaluación.'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-white text-indigo-700 border border-indigo-200">
            Nota mínima: {quiz.passingScore}%
          </span>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-white text-slate-700 border border-slate-200">
            Intentos: {attemptsUsed} / {totalAllowedAttempts}
          </span>
        </div>
      </div>

      {isCompleted && !result && lesson.quizScore !== null && lesson.quizScore !== undefined && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-emerald-800 text-sm font-semibold">
            <CheckCircleIcon className="w-5 h-5 text-emerald-600" />
            <span>Ya aprobaste esta evaluación con {lesson.quizScore}%.</span>
          </div>
          <span className="text-xs text-emerald-700">Examen aprobado</span>
        </div>
      )}

      {isBlocked && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900 space-y-1.5">
          <p className="font-display font-bold text-base">
            Has agotado los {totalAllowedAttempts} intentos permitidos para este examen
          </p>
          <p className="text-sm text-rose-800">
            {lesson.quizScore !== null && lesson.quizScore !== undefined
              ? `Tu última calificación fue ${lesson.quizScore}% (se requiere ${quiz.passingScore}%). `
              : ''}
            Solicita a tu docente o administrador que autorice un nuevo intento para volver a
            presentarlo.
          </p>
        </div>
      )}

      {result && (
        <div
          className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            result.passed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : result.needsAuthorization
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`p-2 rounded-xl ${
                result.passed
                  ? 'bg-emerald-100 text-emerald-700'
                  : result.needsAuthorization
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-amber-100 text-amber-700'
              }`}
            >
              <AwardIcon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg">
                {result.passed
                  ? `¡Aprobado con ${result.score}%!`
                  : `Resultado: ${result.score}% (Mínimo ${result.passingScore}%)`}
              </h3>
              <p className="text-sm mt-0.5">
                Acertaste {result.correctCount} de {result.totalQuestions} preguntas.{' '}
                {!result.passed &&
                  (result.remainingAttempts > 0
                    ? `Te quedan ${result.remainingAttempts} ${
                        result.remainingAttempts === 1 ? 'intento' : 'intentos'
                      }.`
                    : 'Sin intentos restantes.')}
              </p>
            </div>
          </div>

          {!result.passed && result.remainingAttempts > 0 && (
            <button
              type="button"
              onClick={handleRetry}
              className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-4 py-2.5 cursor-pointer shrink-0"
            >
              Intentar de nuevo
            </button>
          )}
        </div>
      )}

      <div className="space-y-5">
        {quiz.questions.map((question, qIndex) => {
          const fb = result?.feedback[qIndex];
          return (
            <div
              key={question.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-2xs"
            >
              <p className="font-semibold text-slate-900 text-base">
                <span className="text-indigo-600 mr-2">{qIndex + 1}.</span>
                {question.prompt}
              </p>

              <div className="space-y-2">
                {question.options.map((option, optIndex) => {
                  const selected = answers[qIndex] === optIndex;
                  let optionStyle =
                    'border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-slate-700';

                  if (fb) {
                    if (fb.correctIndex >= 0 && optIndex === fb.correctIndex) {
                      optionStyle =
                        'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                    } else if (selected && fb.isCorrect) {
                      optionStyle =
                        'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                    } else if (selected && !fb.isCorrect) {
                      optionStyle = 'border-rose-300 bg-rose-50 text-rose-900';
                    }
                  } else if (selected) {
                    optionStyle = 'border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold';
                  }

                  return (
                    <button
                      key={`${question.id}-${optIndex}`}
                      type="button"
                      disabled={Boolean(result) || isBlocked}
                      onClick={() =>
                        setAnswers((prev) => {
                          const next = [...prev];
                          next[qIndex] = optIndex;
                          return next;
                        })
                      }
                      className={`w-full text-left rounded-xl border px-4 py-3 text-sm transition flex items-center gap-3 cursor-pointer disabled:cursor-default ${optionStyle}`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs shrink-0 ${
                          selected
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-300 text-slate-500'
                        }`}
                      >
                        {String.fromCharCode(65 + optIndex)}
                      </span>
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>

              {fb && fb.explanation && (
                <p
                  className={`text-xs rounded-xl px-3.5 py-2.5 ${
                    fb.isCorrect ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <strong>Explicación:</strong> {fb.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {!result && !isBlocked && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={submitting || !allAnswered}
            onClick={handleSubmit}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold px-6 py-3 text-sm shadow-sm transition cursor-pointer"
          >
            {submitting ? 'Evaluando...' : 'Enviar evaluación'}
          </button>
        </div>
      )}
    </div>
  );
}
