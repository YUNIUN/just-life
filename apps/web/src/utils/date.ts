export function formatCommentDay(value: string | Date = new Date()) {
  const date = typeof value === 'string' ? new Date(value) : value
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export function formatEntryTime(value: string) {
  const date = new Date(value)
  return {
    date: formatCommentDay(date),
    weekday: `周${'日一二三四五六'[date.getDay()]}`,
    time: `${String(date.getHours()).padStart(2, '0')}:${String(
      date.getMinutes(),
    ).padStart(2, '0')}`,
  }
}
