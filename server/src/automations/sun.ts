import { tryInject } from '../container.js';

export type SunEvent = 'sunrise' | 'sunset' | 'dawn' | 'dusk';

export interface GeoLocation {
  latitude: number;
  longitude: number;
}

export const SUN_EVENTS: SunEvent[] = ['dawn', 'sunrise', 'sunset', 'dusk'];

const DAY_MS = 86_400_000;
const J1970 = 2440587.5;
const J2000 = 2451545;
const RAD = Math.PI / 180;
const OBLIQUITY = 23.4397 * RAD;
const ALTITUDE: Record<SunEvent, number> = { sunrise: -0.833, sunset: -0.833, dawn: -6, dusk: -6 };

export function instanceLocation(): GeoLocation | undefined {
  return tryInject('dbs')?.settingsDB.get('settings')?.location;
}

export function isSunEvent(value: unknown): value is SunEvent {
  return typeof value === 'string' && (SUN_EVENTS as string[]).includes(value);
}

export function sunEventTime(event: SunEvent, day: Date, location: GeoLocation): Date | undefined {
  const noon = new Date(day);
  noon.setHours(12, 0, 0, 0);
  const daysSinceJ2000 = noon.getTime() / DAY_MS + J1970 - J2000;
  const meanNoon = Math.round(daysSinceJ2000 + location.longitude / 360) - location.longitude / 360;

  const anomaly = ((357.5291 + 0.98560028 * meanNoon) % 360) * RAD;
  const center = 1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly);
  const longitude = ((anomaly / RAD + center + 180 + 102.9372) % 360) * RAD;
  const transit = J2000 + meanNoon + 0.0053 * Math.sin(anomaly) - 0.0069 * Math.sin(2 * longitude);
  const declination = Math.asin(Math.sin(longitude) * Math.sin(OBLIQUITY));

  const latitude = location.latitude * RAD;
  const cosHourAngle = (Math.sin(ALTITUDE[event] * RAD) - Math.sin(latitude) * Math.sin(declination)) / (Math.cos(latitude) * Math.cos(declination));
  // polar day or night, the sun does not cross this altitude today
  if (cosHourAngle < -1 || cosHourAngle > 1) return undefined;

  const hourAngle = Math.acos(cosHourAngle) / RAD / 360;
  const julian = event === 'sunrise' || event === 'dawn' ? transit - hourAngle : transit + hourAngle;
  return new Date((julian - J1970) * DAY_MS);
}

export function nextSunEvent(event: SunEvent, offsetMs: number, after: Date, location: GeoLocation): Date | undefined {
  let next: Date | undefined;
  for (let day = -1; day <= 2; day++) {
    const time = sunEventTime(event, new Date(after.getTime() + day * DAY_MS), location);
    if (!time) continue;
    const due = new Date(time.getTime() + offsetMs);
    if (due > after && (!next || due < next)) next = due;
  }
  return next;
}

export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}
