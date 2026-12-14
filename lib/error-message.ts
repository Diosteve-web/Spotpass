function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function findMessage(value: unknown, depth = 0): string | undefined {
  if (depth > 5) return undefined;
  if (typeof value === "string" && value.trim()) return value;

  if (!isRecord(value)) {
    return value instanceof Error && value.message.trim()
      ? value.message
      : undefined;
  }

  const response = value.response;
  if (isRecord(response) && "data" in response) {
    const data = response.data;
    if (isRecord(data)) {
      const apiError = findMessage(data.error, depth + 1);
      if (apiError) return apiError;

      const apiMessage = findMessage(data.message, depth + 1);
      if (apiMessage) return apiMessage;
    }

    const dataMessage = findMessage(data, depth + 1);
    if (dataMessage) return dataMessage;
  }

  const nestedError = findMessage(value.error, depth + 1);
  if (nestedError) return nestedError;

  const message = findMessage(value.message, depth + 1);
  if (message) return message;

  return value instanceof Error && value.message.trim()
    ? value.message
    : undefined;
}

export function getDisplayErrorMessage(value: unknown, fallback: string) {
  return findMessage(value) ?? fallback;
}
