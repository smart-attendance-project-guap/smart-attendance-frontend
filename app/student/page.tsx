
"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";

import {
  API_URL,
  getStudentToken,
  getStudentUser,
  verifyStudent,
  clearStudentToken,
  type StudentUser,
} from "./_lib/auth";

type AttendanceStats = {
  totalLessons: number;
  attendedLessons: number;
  missedLessons: number;
  rejectedLessons: number;
  attendancePercentage: number;
};

type Group = {
  id: number;
  name: string;
};

type LessonSuggestion = {
  id: number;
  scheduleEntryId: number;
  canonicalScheduleId: number;
  discipline: string;
  teacherId: number;
  teacherName: string;
  classroom: string;
  startsAt: string;
  endsAt: string;
  groups: Group[];
};

// id in /schedule/current is ScheduleEntry.id, not Lesson.id.
type CurrentScheduleLesson = {
  id: number;
  discipline: string;
  classroom: string;
  teacherName: string;
  startsAt: string;
  endsAt: string;
};

type AvailableLesson = {
  id: number;
  discipline: string;
  startsAt: string;
  endsAt: string;
  classroom: {
    id: number;
    name: string;
    building?: { name: string } | null;
  } | null;
  groups: Group[];
};

function formatLessonDate(value: string) {
  return new Date(value).toLocaleDateString("ru-RU", {
    day: "2-digit", month: "long", timeZone: "Europe/Moscow",
  });
}

function formatLessonTime(value: string) {
  return new Date(value).toLocaleTimeString("ru-RU", {
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow",
  });
}

const DISMISSED_SUGGESTIONS_KEY = "smart-attendance.dismissed-suggestions";

function getDismissedSuggestions(): number[] {
  try {
    const stored = localStorage.getItem(DISMISSED_SUGGESTIONS_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);

    return Array.isArray(parsed)
      ? parsed.filter(
          (id): id is number =>
            typeof id === "number" && Number.isSafeInteger(id)
        )
      : [];
  } catch {
    return [];
  }
}

function Icon({
  type,
  size = 20,
}: {
  type:
    | "arrow"
    | "check"
    | "clock"
    | "history"
    | "graduation"
    | "qr"
    | "logout";
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (type) {
    case "arrow":
      return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
    case "check":
      return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
    case "clock":
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "history":
      return <svg {...common}><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>;
    case "graduation":
      return <svg {...common}><path d="m2 10 10-6 10 6-10 6-10-6Z" /><path d="M6 12.5V17c3.5 2.7 8.5 2.7 12 0v-4.5M22 10v6" /></svg>;
    case "qr":
      return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v2M14 20h2M20 19v2M18 20h3" /></svg>;
    case "logout":
      return <svg {...common}><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></svg>;
  }
}

function MetricCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: ReactNode;
}) {
  return (
    <div className="relative flex h-[132px] w-full flex-col justify-between rounded-xl border border-[#D8D2DD] bg-[#FCFBFD] p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#BFA5D3] hover:shadow-[0_5px_16px_rgba(40,30,50,0.06)] sm:h-[136px] sm:p-3.5">
      <p className="max-w-full break-words pr-9 text-[13px] font-semibold leading-[1.35] text-[#37323B] sm:text-[14px]">
        {label}
      </p>

      <span className="absolute right-3 top-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEE7F3] text-[#9668BD] sm:right-3.5 sm:top-3.5">
        {icon}
      </span>

      <p className="text-center text-[32px] font-bold leading-none tracking-tight text-[#171717] sm:text-[34px]">
        {value}
      </p>
    </div>
  );
}

function ActionCard({
  href,
  title,
  description,
  icon,
}: {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group relative flex min-h-[176px] items-center justify-between gap-5 overflow-hidden rounded-xl border border-[#343238] bg-[#343238] px-5 py-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#4B4550] hover:bg-[#29272D] hover:shadow-[0_10px_24px_rgba(30,25,35,0.13)] sm:min-h-[194px] sm:px-8 sm:py-7 lg:px-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-24 h-60 w-60 rounded-full border-[18px] border-white/[0.055] transition-transform duration-300 group-hover:scale-110"
      />

      <div className="relative z-10 flex min-w-0 items-center gap-4 sm:gap-6">
        <span className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-xl bg-[#E9DDF2] text-[#895BB2] sm:h-[82px] sm:w-[82px]">
          {icon}
        </span>

        <div className="min-w-0">
          <h3 className="text-[20px] font-bold leading-tight text-white sm:text-[25px]">
            {title}
          </h3>

          <p className="mt-2 text-[13px] leading-5 text-[#D0CBD4] sm:text-[15px]">
            {description}
          </p>
        </div>
      </div>

      <span className="relative z-10 shrink-0 text-[#D8B9F1] transition-transform duration-200 group-hover:translate-x-1">
        <Icon type="arrow" size={34} />
      </span>
    </Link>
  );
}


type TelegramLinkState =
  | "NOT_STARTED"
  | "WAITING_BOT"
  | "AWAITING_CONFIRMATION"
  | "LINKED";

function TelegramLinkCard() {
  const [status, setStatus] = useState<TelegramLinkState>("NOT_STARTED");
  const [statusLoading, setStatusLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [currentTime, setCurrentTime] = useState<number | null>(null);

  useEffect(() => {
    const updateTime = () => setCurrentTime(Date.now());

    updateTime();
    const timer = window.setInterval(updateTime, 30_000);

    return () => window.clearInterval(timer);
  }, []);

  async function readResponse(response: Response): Promise<Record<string, unknown>> {
    const data: unknown = await response.json().catch(() => null);
    if (typeof data === "object" && data !== null && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
    return {};
  }

  function getMessage(data: Record<string, unknown>, fallback: string) {
    return typeof data.message === "string" && data.message.trim()
      ? data.message
      : fallback;
  }

  async function loadStatus(signal?: AbortSignal, explainExpiry = false) {
    const token = getStudentToken();
    if (!token) {
      clearStudentToken();
      window.location.replace("/student/login");
      return;
    }

    const previousStatus = status;
    const response = await fetch(API_URL + "/api/telegram/link/status", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      signal,
    });

    if (response.status === 401 || response.status === 403) {
      clearStudentToken();
      window.location.replace("/student/login");
      return;
    }

    const data = await readResponse(response);
    if (!response.ok) {
      throw new Error(getMessage(data, "Не удалось проверить привязку Telegram."));
    }

    const nextStatus = data.status;
    if (
      nextStatus !== "NOT_STARTED" &&
      nextStatus !== "WAITING_BOT" &&
      nextStatus !== "AWAITING_CONFIRMATION" &&
      nextStatus !== "LINKED"
    ) {
      throw new Error("Сервер вернул неизвестный статус привязки Telegram.");
    }

    setStatus(nextStatus);
    setExpiresAt(typeof data.expiresAt === "string" ? data.expiresAt : null);
    if (nextStatus !== "WAITING_BOT") setLinkUrl("");

    if (explainExpiry && previousStatus === "WAITING_BOT" && nextStatus === "NOT_STARTED") {
      setNotice("Срок действия ссылки истёк. Получите новую ссылку для привязки.");
    } else if (nextStatus === "AWAITING_CONFIRMATION") {
      setNotice("Бот получил запрос. Подтвердите привязку на сайте.");
    } else {
      setNotice("");
    }
  }

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function initialize() {
      const token = getStudentToken();
      if (!token) {
        clearStudentToken();
        window.location.replace("/student/login");
        return;
      }

      try {
        const response = await fetch(API_URL + "/api/telegram/link/status", {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: controller.signal,
        });

        if (response.status === 401 || response.status === 403) {
          clearStudentToken();
          window.location.replace("/student/login");
          return;
        }

        const data = await readResponse(response);
        if (!response.ok) {
          throw new Error(getMessage(data, "Не удалось проверить привязку Telegram."));
        }

        if (
          data.status !== "NOT_STARTED" &&
          data.status !== "WAITING_BOT" &&
          data.status !== "AWAITING_CONFIRMATION" &&
          data.status !== "LINKED"
        ) {
          throw new Error("Сервер вернул неизвестный статус привязки Telegram.");
        }

        if (!active) return;
        setStatus(data.status);
        setExpiresAt(typeof data.expiresAt === "string" ? data.expiresAt : null);
      } catch (cause) {
        if (active && !(cause instanceof DOMException && cause.name === "AbortError")) {
          setError(cause instanceof Error ? cause.message : "Не удалось проверить Telegram.");
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    }

    void initialize();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  async function handleStart() {
    const token = getStudentToken();
    if (!token) {
      clearStudentToken();
      window.location.replace("/student/login");
      return;
    }

    setActionLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(API_URL + "/api/telegram/link/start", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      });

      if (response.status === 401 || response.status === 403) {
        clearStudentToken();
        window.location.replace("/student/login");
        return;
      }

      const data = await readResponse(response);
      if (!response.ok) {
        if (response.status === 409) {
          await loadStatus();
          return;
        }
        throw new Error(getMessage(data, "Не удалось создать ссылку Telegram."));
      }

      if (typeof data.linkUrl !== "string" || !/^https:\/\/t\.me\//.test(data.linkUrl)) {
        throw new Error("Сервер не вернул корректную ссылку Telegram.");
      }

      setLinkUrl(data.linkUrl);
      setExpiresAt(typeof data.expiresAt === "string" ? data.expiresAt : null);
      setStatus("WAITING_BOT");
      setNotice("Откройте бота по ссылке и нажмите Start.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось создать ссылку Telegram.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCheckStatus() {
    setActionLoading(true);
    setError("");
    try {
      await loadStatus(undefined, true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось проверить статус Telegram.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleConfirm() {
    const token = getStudentToken();
    if (!token) {
      clearStudentToken();
      window.location.replace("/student/login");
      return;
    }

    setActionLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(API_URL + "/api/telegram/link/confirm", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      });

      if (response.status === 401 || response.status === 403) {
        clearStudentToken();
        window.location.replace("/student/login");
        return;
      }

      const data = await readResponse(response);
      if (!response.ok) {
        if (response.status === 409) {
          await loadStatus(undefined, true);
          return;
        }
        throw new Error(getMessage(data, "Не удалось подтвердить привязку Telegram."));
      }

      if (data.status !== "LINKED") {
        throw new Error("Backend не подтвердил завершение привязки Telegram.");
      }

      setStatus("LINKED");
      setLinkUrl("");
      setExpiresAt(null);
      setNotice("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось подтвердить привязку Telegram.");
    } finally {
      setActionLoading(false);
    }
  }

  const expired =
    expiresAt !== null &&
    currentTime !== null &&
    Date.parse(expiresAt) <= currentTime;

  return (
    <section
      aria-label="Уведомления в Telegram"
      className="mb-4 rounded-xl border border-[#D8C5E8] bg-[#F8F4FA] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#8055A4]">
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m21 3-7.2 18-3.8-7-7-3.8L21 3Z" />
              <path d="M21 3 10 14" />
            </svg>
          </span>
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#8055A4]">УВЕДОМЛЕНИЯ</p>
            <h2 className="mt-1 text-[17px] font-bold text-[#37323B]">Уведомления в Telegram</h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-5 text-[#68636E]">
              Привяжите Telegram, чтобы получать уведомления от Smart Attendance.
            </p>
          </div>
        </div>

        {status === "LINKED" && (
          <span className="rounded-full bg-[#E8F4EC] px-3 py-1.5 text-[12px] font-bold text-[#287A45]">
            Telegram привязан
          </span>
        )}
      </div>

      {statusLoading ? (
        <p role="status" className="mt-4 text-sm text-[#68636E]">Проверяем статус привязки…</p>
      ) : (
        <div className="mt-4">
          {status === "LINKED" ? (
            <p className="text-sm font-medium text-[#287A45]">Telegram успешно привязан к вашему аккаунту.</p>
          ) : status === "AWAITING_CONFIRMATION" ? (
            <>
              <p className="text-sm text-[#68636E]">Бот найден. Подтвердите привязку, чтобы завершить подключение.</p>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={actionLoading}
                className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg bg-[#343238] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#29272D] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {actionLoading ? "Подтверждаем…" : "Подтвердить привязку"}
              </button>
              <button
                type="button"
                onClick={handleCheckStatus}
                disabled={actionLoading}
                className="ml-2 mt-3 inline-flex min-h-10 items-center justify-center rounded-lg border border-[#D8C5E8] bg-white px-4 py-2 text-[13px] font-semibold text-[#8055A4] disabled:opacity-60"
              >
                Проверить статус
              </button>
            </>
          ) : status === "WAITING_BOT" ? (
            <>
              <p className="text-sm text-[#68636E]">
                Откройте бота по ссылке и нажмите Start.
                {expiresAt && !expired ? " Ссылка действует до " + new Date(expiresAt).toLocaleString("ru-RU") + "." : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {linkUrl && !expired ? (
                  <a
                    href={linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#343238] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#29272D]"
                  >
                    Открыть Telegram
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleStart}
                    disabled={actionLoading}
                    className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#343238] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-60"
                  >
                    {actionLoading ? "Создаём ссылку…" : "Получить новую ссылку"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCheckStatus}
                  disabled={actionLoading}
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#D8C5E8] bg-white px-4 py-2 text-[13px] font-semibold text-[#8055A4] disabled:opacity-60"
                >
                  Проверить статус
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-[#68636E]">
                Telegram ещё не привязан. Начните привязку, затем откройте бота и нажмите Start.
              </p>
              <button
                type="button"
                onClick={handleStart}
                disabled={actionLoading}
                className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg bg-[#343238] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#29272D] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {actionLoading ? "Создаём ссылку…" : "Привязать Telegram"}
              </button>
            </>
          )}
        </div>
      )}

      {notice && <p role="status" className="mt-3 text-[12px] font-medium text-[#8055A4]">{notice}</p>}
      {error && <p role="alert" className="mt-3 rounded-lg border border-[#E8CACA] bg-white p-3 text-[12px] text-[#A54D4D]">{error}</p>}
    </section>
  );
}

export default function StudentPage() {
  const [stats, setStats] = useState<AttendanceStats | null>(null);
  const [user, setUser] = useState<StudentUser | null>(null);
  const [groupName, setGroupName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statsRefreshError, setStatsRefreshError] = useState("");
  const [suggestions, setSuggestions] = useState<LessonSuggestion[]>([]);
  const [suggestionsError, setSuggestionsError] = useState("");
  const [currentSchedule, setCurrentSchedule] = useState<CurrentScheduleLesson[]>([]);
  const [currentScheduleLoading, setCurrentScheduleLoading] = useState(true);
  const [currentScheduleError, setCurrentScheduleError] = useState("");
  const [dismissedSuggestions, setDismissedSuggestions] = useState<number[]>(
    () => getDismissedSuggestions()
  );
  const [availableLessons, setAvailableLessons] = useState<AvailableLesson[]>([]);
  const [availableLessonsOpen, setAvailableLessonsOpen] = useState(false);
  const [availableLessonsLoading, setAvailableLessonsLoading] = useState(false);
  const [availableLessonsError, setAvailableLessonsError] = useState("");

  useEffect(() => {
    let active = true;
    let authorized = false;
    let hasLoadedStats = false;
    let statsRequestInProgress = false;
    let statsController: AbortController | null = null;
    const authController = new AbortController();
    let refreshTimer: number | null = null;

    async function loadStats() {
      if (!active || !authorized || statsRequestInProgress) return;

      const token = getStudentToken();
      if (!token) {
        clearStudentToken();
        window.location.replace("/student/login");
        return;
      }

      statsRequestInProgress = true;
      const controller = new AbortController();
      statsController = controller;
      const timeout = window.setTimeout(() => controller.abort(), 15000);

      try {
        const response = await fetch(`${API_URL}/api/attendance/stats`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });

        if (response.status === 401 || response.status === 403) {
          clearStudentToken();
          window.location.replace("/student/login");
          return;
        }

        const data = await response.json();

        if (!response.ok) {
          if (data.message === "Student is not assigned to a group") {
            throw new Error("Ваш аккаунт пока не привязан к учебной группе.");
          }
          throw new Error(
            data.message || "Не удалось загрузить статистику. Попробуйте позже."
          );
        }

        if (!active || controller.signal.aborted) return;

        // The Backend stats endpoint is the source of truth for the official
        // attendance percentage. History statuses are displayed separately.
        if (!active || controller.signal.aborted) return;
        hasLoadedStats = true;
        setStats(data);
        setError("");
        setStatsRefreshError("");
      } catch (cause) {
        if (!active) return;
        const message = controller.signal.aborted
          ? "Не удалось обновить статистику вовремя. Показываем последние загруженные данные."
          : cause instanceof Error
            ? cause.message
            : "Не удалось обновить статистику.";
        if (!hasLoadedStats) {
          setError(message);
        } else {
          setStatsRefreshError(
            controller.signal.aborted
              ? message
              : "Не удалось обновить статистику. Показываем последние загруженные данные."
          );
        }
      } finally {
        window.clearTimeout(timeout);
        if (statsController === controller) statsController = null;
        statsRequestInProgress = false;
        if (active) setLoading(false);
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") void loadStats();
    }

    async function loadPage() {
      try {
        const isAuthorized = await verifyStudent(authController.signal);
        if (!active) return;

        if (!isAuthorized) {
          clearStudentToken();
          window.location.replace("/student/login");
          return;
        }

        authorized = true;
        const currentUser = getStudentUser();
        setUser(currentUser);

        if (currentUser?.groupId) {
          try {
            const groupsResponse = await fetch(
              `${API_URL}/api/registration/groups`,
              { cache: "no-store" }
            );

            if (groupsResponse.ok) {
              const groupsData = await groupsResponse.json();
              const groups: Group[] = groupsData.groups || [];
              const studentGroup = groups.find(
                (group) => group.id === currentUser.groupId
              );
              if (active) setGroupName(studentGroup?.name || "");
            }
          } catch {
            // Название группы не блокирует загрузку статистики.
          }
        }

        if (!active) return;
        await loadStats();

        refreshTimer = window.setInterval(() => {
          if (document.visibilityState === "visible") void loadStats();
        }, 15000);
        window.addEventListener("focus", loadStats);
        document.addEventListener("visibilitychange", onVisibilityChange);
      } catch (cause) {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Не удалось загрузить данные личного кабинета."
        );
        setLoading(false);
      }
    }

    void loadPage();

    return () => {
      active = false;
      authController.abort();
      statsController?.abort();
      if (refreshTimer !== null) window.clearInterval(refreshTimer);
      window.removeEventListener("focus", loadStats);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    async function loadCurrentSchedule() {
      const token = getStudentToken();
      if (!token) return;
      controller?.abort();
      controller = new AbortController();

      try {
        const response = await fetch(`${API_URL}/api/schedule/current`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401 || response.status === 403) {
          clearStudentToken();
          window.location.replace("/student/login");
          return;
        }
        const data: unknown = await response.json();
        if (!response.ok) {
          const message =
            typeof data === "object" && data !== null &&
            typeof (data as { message?: unknown }).message === "string"
              ? (data as { message: string }).message
              : "Не удалось загрузить текущее расписание.";
          throw new Error(message);
        }
        if (
          typeof data !== "object" || data === null ||
          !Array.isArray((data as { lessons?: unknown }).lessons)
        ) {
          throw new Error("Сервер вернул неверный формат текущего расписания.");
        }
        const lessons = (data as { lessons: CurrentScheduleLesson[] }).lessons;
        if (active) {
          setCurrentSchedule(lessons.filter((lesson) =>
            typeof lesson.id === "number" &&
            Number.isSafeInteger(lesson.id) &&
            typeof lesson.discipline === "string" &&
            typeof lesson.startsAt === "string" &&
            typeof lesson.endsAt === "string"
          ));
          setCurrentScheduleError("");
        }
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === "AbortError")) {
          setCurrentScheduleError(
            error instanceof Error ? error.message : "Ошибка загрузки текущего расписания."
          );
        }
      } finally {
        if (active) setCurrentScheduleLoading(false);
      }
    }

    void loadCurrentSchedule();
    const timer = window.setInterval(() => void loadCurrentSchedule(), 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void loadCurrentSchedule();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", loadCurrentSchedule);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", loadCurrentSchedule);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    async function loadSuggestions() {
      const token = getStudentToken();
      if (!token) return;
      controller?.abort();
      controller = new AbortController();

      try {
        const response = await fetch(`${API_URL}/api/schedule/suggestions`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401 || response.status === 403) {
          clearStudentToken();
          window.location.replace("/student/login");
          return;
        }
        if (!response.ok) throw new Error("Не удалось загрузить предложения расписания.");
        const data: unknown = await response.json();
        if (
          typeof data !== "object" || data === null ||
          !Array.isArray((data as { suggestions?: unknown }).suggestions)
        ) throw new Error("Сервер вернул неверный формат предложений.");

        const items = (data as { suggestions: LessonSuggestion[] }).suggestions;
        if (active) {
          setSuggestions(items.filter((item) => Date.parse(item.endsAt) > Date.now()));
          setSuggestionsError("");
        }
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === "AbortError")) {
          setSuggestionsError(error instanceof Error ? error.message : "Ошибка загрузки предложений.");
        }
      }
    }

    void loadSuggestions();
    const timer = window.setInterval(() => void loadSuggestions(), 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void loadSuggestions();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  function dismissSuggestion(id: number) {
    setDismissedSuggestions((current) => {
      const next = current.includes(id) ? current : [...current, id];
      try {
        localStorage.setItem(DISMISSED_SUGGESTIONS_KEY, JSON.stringify(next));
      } catch {
        // Скрытие остаётся активным до перезагрузки страницы.
      }
      return next;
    });
  }

  async function loadAvailableLessons() {
    const token = getStudentToken();
    if (!token) {
      clearStudentToken();
      window.location.replace("/student/login");
      return;
    }
    setAvailableLessonsLoading(true);
    setAvailableLessonsError("");
    try {
      const response = await fetch(`${API_URL}/api/schedule/available-lessons`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (response.status === 401 || response.status === 403) {
        clearStudentToken();
        window.location.replace("/student/login");
        return;
      }
      const data: unknown = await response.json();
      if (!response.ok) {
        const message = typeof data === "object" && data !== null &&
          typeof (data as { message?: unknown }).message === "string"
          ? (data as { message: string }).message
          : "Не удалось загрузить доступные занятия.";
        throw new Error(message);
      }
      if (
        typeof data !== "object" || data === null ||
        !Array.isArray((data as { lessons?: unknown }).lessons)
      ) throw new Error("Сервер вернул неверный формат доступных занятий.");
      setAvailableLessons((data as { lessons: AvailableLesson[] }).lessons);
    } catch (error) {
      setAvailableLessonsError(error instanceof Error ? error.message : "Ошибка загрузки занятий.");
    } finally {
      setAvailableLessonsLoading(false);
    }
  }

  function handleLogout() {
    clearStudentToken();
    window.location.replace("/student/login");
  }

  const fullName = user
    ? `${user.firstName} ${user.lastName}`
    : "Студент";

  // Both IDs are ScheduleEntry IDs; do not compare either with Lesson.id.
  const visibleSuggestions = suggestions.filter(
    (item) =>
      !dismissedSuggestions.includes(item.canonicalScheduleId) &&
      !currentSchedule.some((lesson) => lesson.id === item.scheduleEntryId)
  );

  return (
    <main className="min-h-screen bg-[#F7F5F8] px-3 py-2 text-[#171717] sm:px-5 sm:py-3">
      <div className="mx-auto w-full max-w-[1500px] rounded-2xl border border-[#D8D2DD] bg-white p-4 shadow-[0_2px_12px_rgba(30,25,35,0.025)] sm:p-5 lg:p-6">

        {/* Верхняя композиция: логотип слева, профиль справа */}
        <header className="mb-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          {/* Логотип */}
          <div className="relative flex min-h-[160px] flex-col justify-center overflow-hidden sm:min-h-[175px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-2 -top-12 h-[170px] w-[170px] rounded-full border-[14px] border-[#F0EDF2]"
            />

            <div className="relative z-10">
              <h1 className="text-[clamp(44px,5vw,68px)] font-black leading-[0.87] tracking-[-0.075em] text-[#171717]">
                SMART
                <br />
                ATTENDANCE
              </h1>

              <div className="mt-3 h-[3px] w-[54px] rounded-full bg-[#B58AD5]" />

              <p className="mt-2 text-[10px] font-bold tracking-[0.2em] text-[#68636E] sm:text-[11px]">
                STUDENT ATTENDANCE SYSTEM
              </p>
            </div>
          </div>

          {/* Карточка личного профиля */}
          <div className="relative flex min-h-[160px] items-center overflow-hidden rounded-xl border border-[#D8D2DD] bg-[#F3F0F4] px-5 py-5 sm:min-h-[175px] sm:px-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-36 h-[290px] w-[290px] rounded-full border-[17px] border-[#E9E5EC]"
            />

            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -bottom-48 h-[320px] w-[320px] rounded-full border-[17px] border-[#E7D9F0]"
            />

            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-[29%] top-[-35%] h-[180%] w-px rotate-[-38deg] bg-white"
            />

            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-[17%] top-[-35%] h-[180%] w-px rotate-[-38deg] bg-white"
            />

            <div className="relative z-10 min-w-0">
              <p className="text-[13px] font-bold tracking-[0.12em] text-[#68636E] sm:text-[14px]">
                ЛИЧНЫЙ ПРОФИЛЬ
              </p>

              <h2 className="mt-2 text-[23px] font-bold leading-tight tracking-tight text-[#171717] sm:text-[27px]">
                {fullName}
              </h2>

              <div className="mt-4 flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E8DDF0] bg-white text-[#9668BD]">
                  <Icon type="graduation" size={24} />
                </span>

                <div>
                  <p className="text-[10px] font-bold tracking-[0.13em] text-[#68636E] sm:text-[11px]">
                    УЧЕБНАЯ ГРУППА
                  </p>

                  <p className="mt-0.5 text-[17px] font-bold text-[#171717] sm:text-[18px]">
                    {groupName ||
                      (user?.groupId ? "Загрузка…" : "Не указана")}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="absolute right-3 top-3 z-20 inline-flex h-10 items-center gap-2 rounded-lg border border-[#D8D2DD] bg-white px-4 text-[13px] font-semibold text-[#37323B] shadow-sm transition hover:border-[#B58AD5] hover:text-[#895EB0] sm:right-5 sm:top-5 sm:h-11 sm:px-5 sm:text-[14px]"
            >
              Выйти
              <Icon type="logout" size={17} />
            </button>
          </div>
        </header>

        <div className="mb-4 h-px w-full bg-[#E5DFE9]" />

        <TelegramLinkCard />

        {suggestionsError && (
          <p role="status" className="mb-3 rounded-lg border border-[#E8CACA] bg-[#FBF1F1] p-3 text-sm text-[#A54D4D]">
            {suggestionsError}
          </p>
        )}

        {(currentScheduleLoading || currentSchedule.length > 0 || currentScheduleError) && (
          <section aria-label="Текущее расписание" className="mb-4 rounded-xl border border-[#D8D2DD] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold tracking-[0.14em] text-[#68636E]">ТЕКУЩЕЕ РАСПИСАНИЕ</p>
                <h2 className="mt-1 text-[17px] font-bold text-[#37323B]">Занятия по расписанию</h2>
              </div>
              <span className="rounded-full bg-[#F3F0F4] px-3 py-1 text-[11px] font-semibold text-[#68636E]">
                Обновление каждые 60 секунд
              </span>
            </div>
            {currentScheduleLoading ? (
              <p role="status" className="mt-3 text-sm text-[#68636E]">Загружаем текущее расписание…</p>
            ) : currentScheduleError ? (
              <p role="status" className="mt-3 text-sm text-[#A54D4D]">{currentScheduleError}</p>
            ) : currentSchedule.length === 0 ? (
              <p className="mt-3 text-sm text-[#68636E]">Сейчас нет занятий в ближайшем временном интервале.</p>
            ) : (
              <>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {currentSchedule.map((lesson) => (
                    <article key={lesson.id} className="rounded-lg border border-[#E5DFE9] bg-[#FCFBFD] p-3">
                      <h3 className="text-[15px] font-bold text-[#37323B]">{lesson.discipline}</h3>
                      <p className="mt-1 text-[12px] text-[#68636E]">Преподаватель: {lesson.teacherName || "Не указан"}</p>
                      <p className="mt-1 text-[12px] text-[#68636E]">Аудитория: {lesson.classroom || "Не указана"}</p>
                      <p className="mt-2 text-[12px] font-semibold text-[#8055A4]">
                        {formatLessonDate(lesson.startsAt)} · {formatLessonTime(lesson.startsAt)}–{formatLessonTime(lesson.endsAt)}
                      </p>
                      <p className="mt-2 text-[11px] leading-4 text-[#817987]">
                        Это запись расписания, а не ID активированного занятия. Для отметки нужен фактический Lesson.id.
                      </p>
                    </article>
                  ))}
                </div>
                <p className="mt-3 rounded-lg bg-[#F8F4FA] p-3 text-[12px] leading-5 text-[#68636E]">
                  Если преподаватель ещё не активировал пару, ожидаем начала занятия преподавателем. После планового начала фактическое занятие появится в списке доступных занятий, если оно активировано.
                </p>
              </>
            )}
          </section>
        )}

        {visibleSuggestions.length > 0 && (
          <section aria-label="Предложения занятий" className="mb-4 rounded-xl border border-[#D8C5E8] bg-[#F8F4FA] p-4 sm:p-5">
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#8055A4]">СКОРО НАЧНУТСЯ</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {visibleSuggestions.map((item) => (
                <article key={item.canonicalScheduleId} className="relative rounded-lg border border-[#E2D5EC] bg-white p-3 pr-11">
                  <button type="button" onClick={() => dismissSuggestion(item.canonicalScheduleId)}
                    aria-label={`Скрыть предложение: ${item.discipline}`}
                    className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-xl text-[#68636E] hover:bg-[#F3ECF8]">×</button>
                  <h3 className="text-[16px] font-bold text-[#37323B]">{item.discipline}</h3>
                  <p className="mt-1 text-[13px] text-[#68636E]">Преподаватель: {item.teacherName}</p>
                  <p className="mt-1 text-[13px] text-[#68636E]">Группы: {item.groups.map((group) => group.name).join(", ") || "—"}</p>
                  <p className="mt-1 text-[13px] text-[#68636E]">Аудитория: {item.classroom || "Не указана"}</p>
                  <p className="mt-2 text-[13px] font-semibold text-[#8055A4]">
                    {formatLessonDate(item.startsAt)} · {formatLessonTime(item.startsAt)}–{formatLessonTime(item.endsAt)}
                  </p>
                  <p className="mt-2 text-[11px] leading-4 text-[#817987]">
                    Предложение из расписания. Выбрать пару для отметки можно после фактического начала занятия.
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="mb-4 rounded-xl border border-[#D8D2DD] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-bold text-[#37323B]">Выбрать другую пару</h2>
              <p className="mt-1 text-[12px] text-[#68636E]">
                Доступные занятия, включая гостевые допуски. Показываются только пары, которые уже идут.
              </p>
            </div>
            <button type="button" onClick={() => {
              const open = !availableLessonsOpen;
              setAvailableLessonsOpen(open);
              if (open) void loadAvailableLessons();
            }} className="min-h-10 rounded-lg bg-[#343238] px-4 py-2 text-[13px] font-semibold text-white">
              {availableLessonsOpen ? "Скрыть занятия" : "Показать занятия"}
            </button>
          </div>
          {availableLessonsOpen && (
            <div className="mt-4 border-t border-[#E5DFE9] pt-4">
              {availableLessonsLoading ? (
                <p role="status" className="text-sm text-[#68636E]">Загружаем доступные занятия…</p>
              ) : availableLessonsError ? (
                <p role="alert" className="text-sm text-[#A54D4D]">{availableLessonsError}</p>
              ) : availableLessons.length === 0 ? (
                <p className="text-sm text-[#68636E]">Сейчас нет доступных занятий. Попробуй обновить список позже.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {availableLessons.map((lesson) => {
                    const room = lesson.classroom
                      ? `${lesson.classroom.name}${lesson.classroom.building?.name ? `, ${lesson.classroom.building.name}` : ""}`
                      : "Не указана";
                    return (
                      <article key={lesson.id} className="rounded-lg border border-[#E2D5EC] bg-[#FCFBFD] p-3">
                        <h3 className="text-[15px] font-bold text-[#37323B]">{lesson.discipline}</h3>
                        <p className="mt-1 text-[12px] text-[#68636E]">Группы: {lesson.groups.map((group) => group.name).join(", ") || "—"}</p>
                        <p className="mt-1 text-[12px] text-[#68636E]">Аудитория: {room}</p>
                        <p className="mt-1 text-[12px] font-semibold text-[#8055A4]">
                          {formatLessonDate(lesson.startsAt)} · {formatLessonTime(lesson.startsAt)}–{formatLessonTime(lesson.endsAt)}
                        </p>
                        <Link href={`/student/attendance?lessonId=${lesson.id}`}
                          className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-[#D8C5E8] bg-[#F3ECF8] px-4 text-[12px] font-bold text-[#8055A4]">
                          Выбрать эту пару
                        </Link>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Статистика посещаемости */}
        <section className="flex flex-col items-start">
          <div className="mb-3 w-full text-left">
            <h2 className="text-[22px] font-bold tracking-[-0.5px] text-[#171717] sm:text-[24px]">
              Посещаемость
            </h2>

            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-[#68636E] sm:text-[14px]">
                Ваша статистика за всё время
              </p>
              {statsRefreshError && (
                <p role="status" aria-live="polite" className="w-full text-[12px] text-[#98702D] sm:text-[13px]">
                  {statsRefreshError}
                </p>
              )}

              {stats && !loading && !error && (
                <p className="text-[12px] font-medium text-[#68636E] sm:text-[13px]">
                  Завершено занятий:{" "}
                  <span className="font-bold text-[#171717]">
                    {stats.totalLessons}
                  </span>
                </p>
              )}
            </div>
          </div>

          {loading ? (
            <div className="grid w-full grid-cols-2 justify-items-start gap-3 sm:flex sm:flex-wrap sm:justify-start sm:gap-3">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="h-[132px] w-full max-w-[176px] animate-pulse rounded-xl border border-[#D8D2DD] bg-[#FCFBFD] sm:h-[136px] sm:w-[176px]"
                />
              ))}
            </div>
          ) : error ? (
            <div
              role="alert"
              className="w-full rounded-xl border border-red-200 bg-white p-5 text-left text-sm text-red-700"
            >
              {error}
            </div>
          ) : stats ? (
            <div className="grid w-full grid-cols-2 justify-items-start gap-3 sm:flex sm:flex-wrap sm:justify-start sm:gap-3">
              <Link
                href="/student/history"
                aria-label="Открыть историю посещаемости"
                className="group relative flex h-[132px] w-full max-w-[176px] flex-col justify-between rounded-xl border border-[#D5C4E4] bg-[#F0E8F6] p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#BFA5D3] hover:bg-[#EAE0F2] sm:h-[136px] sm:w-[176px] sm:p-3.5"
              >
                <p className="whitespace-nowrap pr-9 text-[13px] font-bold leading-[1.35] text-[#37323B] sm:text-[14px]">
                  Посещаемость
                </p>

                <span className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#9668BD] transition-transform group-hover:translate-x-1 sm:right-3.5 sm:top-3.5">
                  <Icon type="arrow" size={21} />
                </span>

                <p className="text-center text-[32px] font-bold leading-none tracking-tight text-[#171717] sm:text-[34px]">
                  {stats.attendancePercentage}%
                </p>
              </Link>

              <div className="w-full max-w-[176px] sm:w-[176px]">
                <MetricCard
                  label="Отмечено занятий"
                  value={stats.attendedLessons}
                  icon={<Icon type="check" size={20} />}
                />
              </div>

              <div className="w-full max-w-[176px] sm:w-[176px]">
                <MetricCard
                  label="Пропущено занятий"
                  value={stats.missedLessons}
                  icon={<Icon type="clock" size={20} />}
                />
              </div>

              <div className="w-full max-w-[176px] sm:w-[176px]">
                <MetricCard
                  label="Отклонённые отметки"
                  value={stats.rejectedLessons}
                  icon={<Icon type="check" size={20} />}
                />
              </div>
            </div>
          ) : null}
        </section>

        {/* Быстрые действия */}
        {!loading && !error && stats && (
          <section className="mt-4 grid w-full grid-cols-1 gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4">
            <ActionCard
              href="/student/attendance"
              title="Отметить посещение"
              description="Сканирование QR-кода занятия"
              icon={<Icon type="qr" size={44} />}
            />

            <ActionCard
              href="/student/history"
              title="История посещаемости"
              description="Посещения, пропуски и отклонённые отметки"
              icon={<Icon type="history" size={44} />}
            />
          </section>
        )}
      </div>
    </main>
  );
}
