
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { API_URL, getStudentToken } from "../_lib/auth";

type OptionsResponse = {
  requestId: string;
  options: Record<string, unknown>;
};

class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export type LocationVerificationStage = "locating" | "sending";

export class LocationVerificationError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean
  ) {
    super(message);
    this.name = "LocationVerificationError";
  }
}

export function isWebAuthnCancellation(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("name" in error)) return false;
  return error.name === "NotAllowedError" || error.name === "AbortError";
}

export function canRetryAttendanceDeviceVerification(error: unknown): boolean {
  if (error instanceof ApiRequestError) {
    if (error.status === 401 || error.status === 403 || error.status === 410) return false;
    if (
      error.status === 409 &&
      (error.code === "ATTENDANCE_NOT_PENDING" ||
        error.code === "NO_REGISTERED_CREDENTIAL")
    ) return false;
  }
  return true;
}

async function authorizedPost(path: string, body?: unknown) {
  const token = getStudentToken();
  if (!token) {
    throw new ApiRequestError(
      "Сеанс истёк. Войди в аккаунт заново.",
      401,
      "SESSION_EXPIRED"
    );
  }

  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new ApiRequestError(
        "Сервер не ответил вовремя. Проверь подключение и попробуй ещё раз.",
        503,
        "REQUEST_TIMEOUT"
      );
    }

    if (error instanceof TypeError) {
      throw new ApiRequestError(
        "Не удалось связаться с сервером. Проверь подключение и попробуй ещё раз.",
        503,
        "NETWORK_ERROR"
      );
    }

    throw error;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const code = data?.code;

    if (response.status === 409 && code === "NO_REGISTERED_CREDENTIAL") {
      throw new ApiRequestError(
        "На аккаунте ещё нет зарегистрированного ключа. Сначала зарегистрируй устройство.",
        response.status,
        code
      );
    }

    if (response.status === 409 && code === "ATTENDANCE_NOT_PENDING") {
      throw new ApiRequestError(
        "Эта отметка больше не ожидает подтверждения. Повторить проверку устройства нельзя.",
        response.status,
        code
      );
    }

    if (response.status === 403 && code === "ACCESS_DENIED") {
      throw new ApiRequestError(
        "Проверка устройства недоступна для этой отметки или аккаунта.",
        response.status,
        code
      );
    }

    if (response.status === 400 && code === "VERIFICATION_FAILED") {
      throw new ApiRequestError(
        "Системная проверка устройства не подтвердилась. Попробуй ещё раз.",
        response.status,
        code
      );
    }

    if (response.status === 410 || code === "CHALLENGE_EXPIRED_OR_USED") {
      throw new ApiRequestError(
        data?.message || "Срок проверки устройства истёк.",
        response.status,
        code
      );
    }

    if (response.status === 401) {
      throw new ApiRequestError(
        "Сеанс истёк. Войди в аккаунт заново.",
        response.status,
        "UNAUTHORIZED"
      );
    }

    throw new ApiRequestError(
      data?.message || "Не удалось выполнить проверку на сервере.",
      response.status,
      code
    );
  }

  return data;
}

export async function registerStudentDevice() {
  const optionsResponse = (await authorizedPost(
    "/api/devices/webauthn/register/options"
  )) as OptionsResponse;

  if (!optionsResponse.requestId || !optionsResponse.options) {
    throw new Error("Backend вернул неполные параметры регистрации WebAuthn.");
  }

  const credential = await startRegistration({
    optionsJSON: optionsResponse.options as unknown as Parameters<
      typeof startRegistration
    >[0]["optionsJSON"],
  });

  const result = await authorizedPost(
    "/api/devices/webauthn/register/verify",
    {
      requestId: optionsResponse.requestId,
      credential,
    }
  );

  if (result?.verified !== true) {
    throw new Error("Backend не подтвердил регистрацию устройства.");
  }
}

export async function verifyAttendanceDevice(attendanceId: number) {
  async function runVerification() {
    const optionsResponse = (await authorizedPost(
      `/api/attendance/${attendanceId}/device/options`
    )) as OptionsResponse;

    if (!optionsResponse.requestId || !optionsResponse.options) {
      throw new Error("Backend вернул неполные параметры проверки WebAuthn.");
    }

    const credential = await startAuthentication({
      optionsJSON: optionsResponse.options as unknown as Parameters<
        typeof startAuthentication
      >[0]["optionsJSON"],
    });

    return authorizedPost(
      `/api/attendance/${attendanceId}/device/verify`,
      {
        requestId: optionsResponse.requestId,
        credential,
      }
    );
  }

  let result: Awaited<ReturnType<typeof runVerification>>;

  try {
    result = await runVerification();
  } catch (error) {
    if (
      !(error instanceof ApiRequestError) ||
      (error.status !== 410 &&
        error.code !== "CHALLENGE_EXPIRED_OR_USED")
    ) {
      throw error;
    }

    // Если challenge истёк или был использован, пока окно проверки
    // посещения ещё открыто, запрашиваем новые параметры WebAuthn
    // для той же записи посещения. Повторно сканировать QR не нужно.
    try {
      result = await runVerification();
    } catch (retryError) {
      if (
        retryError instanceof ApiRequestError &&
        (retryError.status === 410 ||
          retryError.code === "CHALLENGE_EXPIRED_OR_USED")
      ) {
        throw new ApiRequestError(
          "Окно проверки устройства истекло. Отметка сохранена и остаётся на рассмотрении преподавателя.",
          410,
          "CHALLENGE_EXPIRED_OR_USED"
        );
      }

      throw retryError;
    }
  }

  if (result?.verified !== true || result?.status !== "PENDING") {
    throw new Error("Backend не подтвердил проверку устройства.");
  }
}

function getCurrentPosition(): Promise<GeolocationPosition> {
  if (!navigator.geolocation) {
    return Promise.reject(
      new LocationVerificationError(
        "Этот браузер не поддерживает определение местоположения.",
        false
      )
    );
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(
            new LocationVerificationError(
              "Доступ к местоположению запрещён. Разреши его в настройках браузера и повтори попытку.",
              true
            )
          );
        } else if (error.code === error.TIMEOUT) {
          reject(
            new LocationVerificationError(
              "Время ожидания определения местоположения истекло. Попробуй ещё раз.",
              true
            )
          );
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          reject(
            new LocationVerificationError(
              "Устройство не смогло определить местоположение. Проверь настройки геолокации и попробуй ещё раз.",
              true
            )
          );
        } else {
          reject(
            new LocationVerificationError(
              "Не удалось определить местоположение. Попробуй ещё раз.",
              true
            )
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });
}

function mapLocationApiError(error: unknown): LocationVerificationError {
  if (!(error instanceof ApiRequestError)) {
    if (error instanceof TypeError) {
      return new LocationVerificationError(
        "Не удалось связаться с сервером. Проверь подключение и попробуй ещё раз.",
        true
      );
    }

    return new LocationVerificationError(
      error instanceof Error ? error.message : "Не удалось проверить геолокацию.",
      false
    );
  }

  const known: Record<string, { message: string; retryable: boolean }> = {
    LOCATION_CAPTURE_TIME_OUTSIDE_WINDOW: {
      message: "Координаты получены вне допустимого времени проверки. Повтори запрос, пока окно проверки ещё открыто.",
      retryable: true,
    },
    LOCATION_WINDOW_EXPIRED: {
      message: "Время проверки геолокации истекло. Повторить её уже нельзя.",
      retryable: false,
    },
    LOCATION_ACCURACY_TOO_LOW: {
      message: "Точность геолокации недостаточна. Попробуй ещё раз на открытом месте.",
      retryable: true,
    },
    LOCATION_OUTSIDE_RADIUS: {
      message: "Ты находишься за пределами допустимой зоны аудитории.",
      retryable: true,
    },
    ATTENDANCE_NOT_PENDING: {
      message: "Отметка больше не ожидает проверок. Повторить геолокацию нельзя.",
      retryable: false,
    },
  };

  if (error.code && known[error.code]) {
    const item = known[error.code];
    return new LocationVerificationError(item.message, item.retryable);
  }

  if (error.status === 401 || error.status === 403 || error.status === 410) {
    return new LocationVerificationError(
      error.message || "Проверка геолокации больше недоступна для этой отметки.",
      false
    );
  }

  if (error.status >= 500) {
    return new LocationVerificationError(
      "Сервер временно не смог проверить геолокацию. Попробуй ещё раз.",
      true
    );
  }

  return new LocationVerificationError(
    error.message || "Сервер отклонил проверку геолокации.",
    error.status < 400 || error.status >= 500
  );
}

export async function verifyAttendanceLocation(
  attendanceId: number,
  onStage?: (stage: LocationVerificationStage) => void
) {
  onStage?.("locating");

  let position: GeolocationPosition;
  try {
    position = await getCurrentPosition();
  } catch (error) {
    if (error instanceof LocationVerificationError) throw error;
    throw new LocationVerificationError(
      "Не удалось определить местоположение. Попробуй ещё раз.",
      true
    );
  }

  onStage?.("sending");
  const capturedAt = new Date().toISOString();

  let result: Record<string, unknown>;
  try {
    result = await authorizedPost(
      `/api/attendance/${attendanceId}/location`,
      {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy,
        capturedAt,
      }
    ) as Record<string, unknown>;
  } catch (error) {
    throw mapLocationApiError(error);
  }

  if (result?.locationChecked !== true) {
    const reason = typeof result?.reason === "string" ? result.reason : "";
    const mapped = mapLocationApiError(
      new ApiRequestError("Backend не подтвердил геолокацию.", 422, reason)
    );
    throw mapped;
  }
}
