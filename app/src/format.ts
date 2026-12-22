export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  const rest = `${pad(minutes)}:${pad(total % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

export function formatStartedAt(date: Date): string {
  const weekday = '일월화수목금토'[date.getDay()];
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${weekday}) ${formatClock(date)}`;
}

export function formatClock(date: Date): string {
  const hour = date.getHours();
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${minute}`;
}
