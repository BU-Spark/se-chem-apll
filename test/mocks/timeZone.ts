// Pretends the browser is in the given time zone, so date tests pass on any machine.
// Undo it with jest.restoreAllMocks().
export function mockTimeZone(timeZone: string) {
  const options = Intl.DateTimeFormat().resolvedOptions();
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...options, timeZone });
}
