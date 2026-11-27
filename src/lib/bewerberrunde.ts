// Bewerberrunde Sales Career Program: eine Quelle für Funnel, Kalender-Datei und Bestätigungsmail.
// Termin ändern = nur hier. 08.12. liegt in der Winterzeit, also MEZ = UTC+1 (17:00 Uhr = 16:00Z).
// Termin und Link von Filip (WhatsApp 27.11.2026).

export const RUNDE = {
  titel: 'Bewerberrunde Sales Career Program',
  startUtc: '2026-12-08T16:00:00Z',
  // abkürzung: Platzhalter bis Filip liefert, Dauer der Runde nicht genannt, 60 Minuten angenommen
  endeUtc: '2026-12-08T17:00:00Z',
  datumText: 'Dienstag, 8. Dezember 2026',
  zeitText: '17:00 Uhr',
  // Leitet per Cloudflare auf Filips Zoom-Raum weiter
  link: 'https://sales.fitontime.ch',
  // Öffentliche Adresse der Kalender-Datei (für die Mail, dort zählt nur der absolute Link)
  icsUrl: 'https://start.fitontime.ch/api/bewerberrunde.ics',
};

// 20261208T160000Z
function icsStamp(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function beschreibung(): string {
  return [
    'Filip stellt dir das Sales Career Program von Fit on Time vor. Danach ist Zeit für deine Fragen.',
    `Hier kommst du rein: ${RUNDE.link}`,
  ].join('\n\n');
}

// Kalender-Datei für Apple und Outlook
export function buildRundeIcs(): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fit on Time//Bewerberrunde//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:bewerberrunde-2026-12-08@fitontime.ch',
    `DTSTAMP:${icsStamp(new Date().toISOString())}`,
    `DTSTART:${icsStamp(RUNDE.startUtc)}`,
    `DTEND:${icsStamp(RUNDE.endeUtc)}`,
    `SUMMARY:${esc(RUNDE.titel + ' bei Fit on Time')}`,
    `DESCRIPTION:${esc(beschreibung())}`,
    `LOCATION:${esc(RUNDE.link)}`,
    `URL:${RUNDE.link}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    'DESCRIPTION:Die Bewerberrunde startet in einer Stunde',
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-PT10M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Die Bewerberrunde startet in 10 Minuten',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

// Ein Klick in den Google Kalender
export function rundeGoogleCalUrl(): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: RUNDE.titel + ' bei Fit on Time',
    dates: `${icsStamp(RUNDE.startUtc)}/${icsStamp(RUNDE.endeUtc)}`,
    details: beschreibung(),
    location: RUNDE.link,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
