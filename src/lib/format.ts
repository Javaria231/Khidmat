export const prettyDate = (date: string) => new Intl.DateTimeFormat('en-PK', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
}).format(new Date(`${date}T12:00:00`));

export const prettyTime = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' })
    .format(new Date(2000, 0, 1, hours, minutes));
};

export const karachiDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);

export const addCalendarDays = (date: string, days: number) => {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
