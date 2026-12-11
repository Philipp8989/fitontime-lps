// Bewerberrunde FoT Sales Accelerator (früher Sales Career Program): eine Quelle für Funnel, Kalender-Datei und Bestätigungsmail.
// Termin ändern = nur hier. 17.12. liegt in der Winterzeit, also MEZ = UTC+1 (17:00 Uhr = 16:00Z).
// Termin und Link von Filip (WhatsApp 27.11.2026), auf 10.12. verschoben (Philipp 02.12.2026), zweite Runde 17.12. (Philipp 11.12.2026).

export const RUNDE = {
  titel: 'Bewerberrunde FoT Sales Accelerator',
  startUtc: '2026-12-17T16:00:00Z',
  // abkürzung: Platzhalter bis Filip liefert, Dauer der Runde nicht genannt, 60 Minuten angenommen
  endeUtc: '2026-12-17T17:00:00Z',
  datumText: 'Donnerstag, 17. Dezember 2026',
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
    'Filip stellt dir den FoT Sales Accelerator vor. Danach ist Zeit für deine Fragen.',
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
    `UID:bewerberrunde-${RUNDE.startUtc.slice(0, 10)}@fitontime.ch`,
    `DTSTAMP:${icsStamp(new Date().toISOString())}`,
    `DTSTART:${icsStamp(RUNDE.startUtc)}`,
    `DTEND:${icsStamp(RUNDE.endeUtc)}`,
    `SUMMARY:${esc(RUNDE.titel)}`,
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
    text: RUNDE.titel,
    dates: `${icsStamp(RUNDE.startUtc)}/${icsStamp(RUNDE.endeUtc)}`,
    details: beschreibung(),
    location: RUNDE.link,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
