'use client';

import { useSyncExternalStore } from 'react';

const dateOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
} satisfies Intl.DateTimeFormatOptions;

const subscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimeZone = () => 'UTC';

/** A date and time in the student's own time zone. */
export default function DeadlineTime({ isoDate }: { isoDate: string }) {
  // Use UTC for the server render and initial hydration, then read the browser's time zone.
  const timeZone = useSyncExternalStore(subscribe, browserTimeZone, serverTimeZone);
  const local = new Intl.DateTimeFormat('en-US', { ...dateOptions, timeZone }).format(new Date(isoDate));
  return <time dateTime={isoDate}>{local}</time>;
}
