import { API_URL } from "../../_lib/api";

export { API_URL };

const TOKEN_KEY = "smart-attendance.student.token";
const USER_KEY = "smart-attendance.student.user";

export type StudentUser = {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: "STUDENT";
  groupId: number | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStudentUser(value: unknown): value is StudentUser {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    typeof value.email === "string" &&
    value.email.trim().length > 0 &&
    typeof value.firstName === "string" &&
    value.firstName.trim().length > 0 &&
    typeof value.lastName === "string" &&
    value.lastName.trim().length > 0 &&
    value.role === "STUDENT" &&
    (value.groupId === null ||
      (typeof value.groupId === "number" &&
        Number.isSafeInteger(value.groupId) &&
        value.groupId > 0))
  );
}

export function getStudentToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function getStudentUser(): StudentUser | null {
  const storedUser = sessionStorage.getItem(USER_KEY);

  if (!storedUser) return null;

  try {
    const user: unknown = JSON.parse(storedUser);
    return isStudentUser(user) ? user : null;
  } catch {
    return null;
  }
}

export function clearStudentToken() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}

export async function loginStudent(email: string, password: string) {
  clearStudentToken();

  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const data: unknown = await response.json().catch(() => null);

  if (response.status === 401) {
    throw new Error("Неверная почта или пароль.");
  }

  if (response.status === 400) {
    throw new Error("Введите почту и пароль.");
  }

  if (response.status >= 500) {
    throw new Error("Ошибка сервера при входе. Попробуйте позже.");
  }

  if (response.status !== 200 || !response.ok) {
    const message =
      isRecord(data) && typeof data.message === "string"
        ? data.message
        : null;
    throw new Error(message || "Не удалось войти. Попробуйте ещё раз.");
  }

  if (!isRecord(data)) {
    throw new Error("Сервер вернул некорректный ответ при входе.");
  }

  if (!isStudentUser(data.user)) {
    if (isRecord(data.user) && data.user.role !== "STUDENT") {
      throw new Error("Этот кабинет доступен только студентам.");
    }

    throw new Error("Сервер не вернул корректные данные студента.");
  }

  if (typeof data.token !== "string" || !data.token.trim()) {
    throw new Error("Сервер не вернул токен входа.");
  }

  sessionStorage.setItem(TOKEN_KEY, data.token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
}

export async function verifyStudent(signal: AbortSignal) {
  const token = getStudentToken();

  if (!token) return false;

  const response = await fetch(`${API_URL}/api/protected`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
    signal,
  });

  if (response.status === 401 || response.status === 403) {
    return false;
  }

  if (!response.ok) {
    throw new Error("Не удалось проверить вход.");
  }

  const data = await response.json();

  return data.user?.role === "STUDENT";
}
