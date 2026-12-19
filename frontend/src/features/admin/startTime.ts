/** Read "8:29", "0:08:29" or "509" (seconds) as milliseconds; null when it is not a time. */
export function parseStartTime(value: string): number | null {
  const match = value.trim().match(/^(?:(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)|(\d+))(?:\.\d+)?$/);
  if (!match) return null;
  const [, hours, minutes, seconds, plain] = match;
  if (plain) return Number(plain) * 1000;
  if (hours && Number(minutes) > 59) return null;
  return (Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000;
}
