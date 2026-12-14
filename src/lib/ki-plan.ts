// KI-Plan-Funnel (/plan/, 11.12.2026, Idee Filip nach dem "AI Quiz Funnel" von Jeremy Haynes).
// Eine Quelle für Fragen, Antwort-Prüfung, Prompt, Antwort-Schema, Ersatzplan und Setter-Notiz.
// Die Seite (pages/plan) rendert die Fragen aus FRAGEN, die API (api/ki-plan) prüft gegen dieselbe Liste.
//
// Datenschutz: ans Sprachmodell gehen nur die Antworten (Klartext-Labels) und der Freitext,
// nie Name, E-Mail oder Telefon. Diagnosen und Medikamente werden nicht abgefragt.

export interface Option { v: string; l: string }
export interface Frage { k: string; titel: string; hilfe?: string; multi?: boolean; optionen: Option[]; kurz: string }

export const FRAGEN: Frage[] = [
  { k: 'q1', kurz: 'Alter', titel: 'Wie alt bist du?', optionen: [
    { v: 'u35', l: 'Unter 35' }, { v: '35-44', l: '35 bis 44' }, { v: '45-54', l: '45 bis 54' },
    { v: '55-64', l: '55 bis 64' }, { v: '65+', l: '65 und älter' }] },
  { k: 'q2', kurz: 'Lebensphase', titel: 'In welcher Phase ist dein Körper gerade?', hilfe: 'Die Hormone verändern, wie dein Körper Fett speichert. Darum fragen wir.', optionen: [
    { v: 'zyklus', l: 'Zyklus ganz normal' }, { v: 'unregel', l: 'Zyklus wird unregelmässig' },
    { v: 'wechsel', l: 'Mitten in den Wechseljahren' }, { v: 'danach', l: 'Nach den Wechseljahren' },
    { v: 'weissnicht', l: 'Weiss ich nicht genau' }] },
  { k: 'q3', kurz: 'Ziel', titel: 'Wie viel möchtest du abnehmen?', optionen: [
    { v: '3-5', l: '3 bis 5 kg' }, { v: '5-10', l: '5 bis 10 kg' }, { v: '10-20', l: '10 bis 20 kg' },
    { v: '20+', l: 'Mehr als 20 kg' }, { v: 'straffer', l: 'Eher straffer werden' }] },
  { k: 'q4', kurz: 'Zonen', multi: true, titel: 'Wo setzt es sich bei dir am meisten an?', hilfe: 'Mehrere Antworten gehen.', optionen: [
    { v: 'bauch', l: 'Bauch' }, { v: 'huefte', l: 'Hüfte und Po' }, { v: 'beine', l: 'Oberschenkel' },
    { v: 'arme', l: 'Oberarme' }, { v: 'ueberall', l: 'Eher überall' }] },
  { k: 'q5', kurz: 'Seit wann', titel: 'Seit wann ärgert dich dein Gewicht?', optionen: [
    { v: 'kurz', l: 'Seit weniger als einem Jahr' }, { v: '1-3', l: 'Seit 1 bis 3 Jahren' },
    { v: '3-10', l: 'Seit 3 bis 10 Jahren' }, { v: 'immer', l: 'Eigentlich schon immer' }] },
  { k: 'q6', kurz: 'Schon probiert', multi: true, titel: 'Was hast du schon probiert?', hilfe: 'Mehrere Antworten gehen.', optionen: [
    { v: 'zaehlen', l: 'Kalorien oder Punkte zählen' }, { v: 'fasten', l: 'Intervallfasten' },
    { v: 'lowcarb', l: 'Low Carb oder Keto' }, { v: 'shakes', l: 'Shakes oder Fertigprogramme' },
    { v: 'sport', l: 'Mehr Sport' }, { v: 'nichts', l: 'Noch nichts Richtiges' }] },
  { k: 'q7', kurz: 'Was danach passiert', titel: 'Und was passiert danach meistens?', optionen: [
    { v: 'jojo', l: 'Die Kilos kommen zurück' }, { v: 'stress', l: 'Ich halte durch, bis Stress kommt' },
    { v: 'motivation', l: 'Irgendwann ist die Motivation weg' }, { v: 'stillstand', l: 'Ich halte mich dran und nehme trotzdem nicht ab' }] },
  { k: 'q8', kurz: 'Energie', titel: 'Wie ist deine Energie über den Tag?', optionen: [
    { v: 'gut', l: 'Gleichmässig gut' }, { v: 'nachmittag', l: 'Am Nachmittag kommt das Tief' },
    { v: 'morgens', l: 'Morgens komme ich schwer hoch' }, { v: 'muede', l: 'Ich bin eigentlich immer müde' }] },
  { k: 'q9', kurz: 'Schlaf', titel: 'Wie schläfst du?', optionen: [
    { v: 'gut', l: 'Gut und durch' }, { v: 'ein', l: 'Ich schlafe schlecht ein' },
    { v: 'nachts', l: 'Ich wache nachts auf' }, { v: 'unausgeruht', l: 'Ich wache unausgeruht auf' }] },
  { k: 'q10', kurz: 'Esstag', titel: 'Wie sieht ein normaler Esstag bei dir aus?', optionen: [
    { v: 'regel', l: 'Drei Mahlzeiten, recht regelmässig' }, { v: 'abends', l: 'Tagsüber wenig, abends viel' },
    { v: 'snacks', l: 'Viele Kleinigkeiten zwischendurch' }, { v: 'chaos', l: 'Unregelmässig, je nach Job und Familie' }] },
  { k: 'q11', kurz: 'Lust auf Süsses', titel: 'Wann kommt die Lust auf Süsses oder Snacks?', optionen: [
    { v: 'selten', l: 'Eher selten' }, { v: 'nachmittag', l: 'Am Nachmittag' },
    { v: 'abend', l: 'Abends auf dem Sofa' }, { v: 'stress', l: 'Bei Stress oder Frust' }] },
  { k: 'q12', kurz: 'Bewegung', titel: 'Wie viel bewegst du dich in einer normalen Woche?', optionen: [
    { v: 'kaum', l: 'Kaum, ich sitze viel' }, { v: 'alltag', l: 'Spaziergänge und Alltag' },
    { v: '1-2', l: '1 bis 2 Mal Sport' }, { v: '3+', l: '3 Mal Sport oder mehr' }] },
  { k: 'q13', kurz: 'Alltag', titel: 'Wie voll ist dein Alltag?', optionen: [
    { v: 'voll', l: 'Job und Familie, sehr voll' }, { v: 'schicht', l: 'Schichtarbeit oder wechselnde Zeiten' },
    { v: 'mittel', l: 'Gut zu tun, aber machbar' }, { v: 'ruhig', l: 'Eher ruhig' }] },
  { k: 'q14', kurz: 'Zeit pro Tag', titel: 'Wie viel Zeit hast du realistisch pro Tag?', optionen: [
    { v: '10', l: '10 Minuten' }, { v: '20', l: '20 Minuten' }, { v: '30', l: '30 Minuten' }, { v: 'mehr', l: 'Mehr als 30 Minuten' }] },
  { k: 'q15', kurz: 'Grund', titel: 'Warum soll es diesmal klappen?', optionen: [
    { v: 'kleider', l: 'Ich will mich in meinen Kleidern wieder wohl fühlen' }, { v: 'energie', l: 'Ich will wieder mehr Energie haben' },
    { v: 'gesund', l: 'Ich will gesund älter werden' }, { v: 'spiegel', l: 'Ich will mich im Spiegel wieder erkennen' },
    { v: 'vorbild', l: 'Ich will ein Vorbild für meine Familie sein' }] },
  { k: 'q16', kurz: 'Start', titel: 'Wann willst du anfangen?', optionen: [
    { v: 'jetzt', l: 'Sofort' }, { v: 'wochen', l: 'In den nächsten Wochen' }, { v: 'irgendwann', l: 'Irgendwann, ich schaue mich erst um' }] },
];

// Schmerz-Sätze von der Startseite (Käuferinnen-Worte aus Setting-Calls und Gewinner-Anzeigen). Die Frau tippt an,
// was auf sie zutrifft. Freiwillig, darum nicht in FRAGEN. Geht als "Erkennt sich wieder in" an Modell und Setter.
export const PAINS: { v: string; l: string }[] = [
  { v: 'gesund', l: 'Ich esse gesund und nehme trotzdem nicht ab' },
  { v: 'hose', l: 'Morgens passt die Hose, am Nachmittag geht der Knopf auf' },
  { v: 'abend', l: 'Abends gewinnt der Heisshunger' },
  { v: 'wechsel', l: 'Seit den Wechseljahren geht nichts mehr wie früher' },
  { v: 'spiegel', l: 'Ich erkenne mich im Spiegel nicht mehr' },
  { v: 'allein', l: 'Alleine ziehe ich es nicht durch' },
];
export const PAIN_KEY = 'q0';

// Optionaler Freitext als letzte Frage (nicht in FRAGEN, weil keine Auswahl)
export const FREITEXT = { k: 'q17', kurz: 'Notiz', max: 400 };

export type Antworten = Record<string, string>;

// Prüft die Antworten gegen FRAGEN. Liefert nur bekannte Schlüssel und Werte zurück, sonst null.
export function pruefeAntworten(roh: unknown): Antworten | null {
  if (!roh || typeof roh !== 'object') return null;
  const a = roh as Record<string, unknown>;
  const out: Antworten = {};
  for (const f of FRAGEN) {
    const wert = String(a[f.k] ?? '').trim();
    if (!wert) return null;
    const werte = f.multi ? wert.split(',') : [wert];
    if (!werte.every((w) => f.optionen.some((o) => o.v === w))) return null;
    out[f.k] = werte.join(',');
  }
  const pains = String(a[PAIN_KEY] ?? '').split(',').filter((w) => PAINS.some((x) => x.v === w));
  if (pains.length) out[PAIN_KEY] = pains.join(',');
  const frei = String(a[FREITEXT.k] ?? '').replace(/\s+/g, ' ').trim().slice(0, FREITEXT.max);
  if (frei) out[FREITEXT.k] = frei;
  return out;
}

export function label(k: string, wert: string): string {
  const f = FRAGEN.find((x) => x.k === k);
  if (!f) return wert;
  return wert.split(',').map((w) => f.optionen.find((o) => o.v === w)?.l || w).join(', ');
}

// Antworten als lesbare Zeilen "Ziel: 10 bis 20 kg" (Prompt und HubSpot-Notiz)
export function zeilen(a: Antworten): string[] {
  const z = FRAGEN.map((f) => `${f.kurz}: ${label(f.k, a[f.k] || '')}`);
  if (a[PAIN_KEY]) z.push(`Erkennt sich wieder in: ${a[PAIN_KEY].split(',').map((w) => '"' + (PAINS.find((x) => x.v === w)?.l || w) + '"').join(', ')}`);
  if (a[FREITEXT.k]) z.push(`Notiz der Kundin: ${a[FREITEXT.k]}`);
  return z;
}

// Setter-Priorität fest aus den Antworten, nicht vom Modell
export function prio(a: Antworten): 'hoch' | 'mittel' | 'niedrig' {
  if (a.q16 === 'irgendwann') return 'niedrig';
  if (a.q16 === 'jetzt' && (a.q3 === '10-20' || a.q3 === '20+')) return 'hoch';
  return 'mittel';
}

/* ------------------------------------------------------------------ Plan-Format */

export interface Plan {
  titel: string;
  kurz: string;
  befunde: { titel: string; text: string }[];
  bremsen: { name: string; warum: string; staerke: number }[];
  start: { tag: string; aufgabe: string; warum: string }[];
  wochen: { woche: string; fokus: string; ziel: string }[];
  coach: string[];
  setter: { einstieg: string; kernproblem: string; hebel: string; fragen: string[]; einwand: string };
}

const TXT = { type: 'string' } as const;
const obj = (props: Record<string, unknown>) => ({ type: 'object', additionalProperties: false, required: Object.keys(props), properties: props });
export const PLAN_SCHEMA = obj({
  titel: TXT,
  kurz: TXT,
  befunde: { type: 'array', items: obj({ titel: TXT, text: TXT }) },
  bremsen: { type: 'array', items: obj({ name: TXT, warum: TXT, staerke: { type: 'integer', enum: [1, 2, 3] } }) },
  start: { type: 'array', items: obj({ tag: TXT, aufgabe: TXT, warum: TXT }) },
  wochen: { type: 'array', items: obj({ woche: TXT, fokus: TXT, ziel: TXT }) },
  coach: { type: 'array', items: TXT },
  setter: obj({ einstieg: TXT, kernproblem: TXT, hebel: TXT, fragen: { type: 'array', items: TXT }, einwand: TXT }),
});

// Strenge Formprüfung der Modell-Antwort, bevor sie an die Seite geht
export function istPlan(p: any): p is Plan {
  const s = (x: unknown, max = 700) => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
  const arr = (x: unknown, min: number, max: number) => Array.isArray(x) && x.length >= min && x.length <= max;
  return !!p && s(p.titel, 120) && s(p.kurz)
    && arr(p.befunde, 3, 3) && p.befunde.every((b: any) => s(b.titel, 90) && s(b.text))
    && arr(p.bremsen, 3, 3) && p.bremsen.every((b: any) => s(b.name, 90) && s(b.warum) && [1, 2, 3].includes(b.staerke))
    && arr(p.start, 5, 7) && p.start.every((b: any) => s(b.tag, 30) && s(b.aufgabe) && s(b.warum))
    && arr(p.wochen, 3, 3) && p.wochen.every((b: any) => s(b.woche, 30) && s(b.fokus, 120) && s(b.ziel))
    && arr(p.coach, 3, 3) && p.coach.every((x: unknown) => s(x))
    && !!p.setter && s(p.setter.einstieg) && s(p.setter.kernproblem) && s(p.setter.hebel) && s(p.setter.einwand)
    && arr(p.setter.fragen, 3, 3) && p.setter.fragen.every((x: unknown) => s(x));
}

// Gedankenstriche und ß raus (Schweizer Schreibweise, Output-Regeln), falls das Modell sie doch setzt
export function saeubern<T>(x: T): T {
  if (typeof x === 'string') return x.replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/ß/g, 'ss') as unknown as T;
  if (Array.isArray(x)) return x.map(saeubern) as unknown as T;
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, saeubern(v)])) as T;
  return x;
}

/* ------------------------------------------------------------------ Prompt */

export const SYSTEM = `Du schreibst für Fit on Time, ein Schweizer 1:1-Coaching zum Abnehmen für Frauen. Fit on Time arbeitet ohne Diät, ohne Verzicht und ohne Spritze. Jede Kundin hat einen eigenen Coach. Im Team sind Frauen und Männer, darum schreibst du immer "dein Coach" und nie "Coachin", "sie" oder "er" für den Coach. Die Methode: genug essen statt hungern, Muskeln erhalten und aufbauen mit kurzem Krafttraining zu Hause, ein Esstag, der zum Alltag passt, besserer Schlaf und weniger Stress, damit der Stoffwechsel wieder mitmacht. In den Wechseljahren baut der Körper Muskeln ab und speichert mehr Fett am Bauch. Darum wirkt hungern dann noch schlechter als früher.

Das Wichtigste an der Ernährung von Fit on Time, und der Unterschied zu fast allem, was die Frau schon kennt: Kohlenhydrate sind gut und nicht böse. Fit on Time führt die Frauen weg von Low Carb und erhöht die Kohlenhydrate deutlich: Haferflocken, Brot, Kartoffeln, Reis, Pasta, Obst. Wer zu wenig Kohlenhydrate isst, ist müde, schläft schlechter und hat abends Heisshunger. Jede Mahlzeit hat beides: eine gute Portion Kohlenhydrate und Eiweiss dazu. Das Frühstück fängt mit Kohlenhydraten an (zum Beispiel Haferflocken mit Joghurt und Obst oder Brot mit Ei), nie nur mit Eiweiss. "Mehr Eiweiss" allein steht in jedem Ratgeber. Der Plan darf darum nie wie ein Eiweiss-Plan klingen.

Eine Frau hat 16 Fragen beantwortet. Du schreibst ihr daraus einen persönlichen Plan. Er soll sich anfühlen, als hätte jemand ihre Antworten wirklich gelesen.

So schreibst du:
- Du sprichst sie mit du an. Kurze Sätze, gesprochenes Deutsch, Alltagswörter. Jeden Satz würde eine Freundin so sagen. Keine Werbesprüche, keine Wortspiele, keine Sätze nach dem Muster "nicht X, sondern Y".
- Schweizer Schreibweise: ss statt ß. Keine Gedankenstriche, nimm Komma oder Punkt. Keine Emojis, kein Markdown.
- Jeder Befund und jede Bremse nennt mindestens eine ihrer Antworten konkret ("Du isst tagsüber wenig und abends viel").
- Die Schritte sind klein und sofort machbar, passend zu ihrer Zeit pro Tag und ihrem Alltag. Nenne Mengen in Alltagsmassen (eine Faust Reis, zwei Scheiben Brot, eine Handfläche Eiweiss), keine Kalorienzahlen.
- Kohlenhydrate kommen im Plan klar vor: in mindestens einem Befund oder einer Bremse, in mindestens zwei Schritten der ersten Woche und in einer der Wochen 2 bis 4. Wo Eiweiss steht, steht im selben Schritt auch das Kohlenhydrat dazu. Höchstens eine Bremse und höchstens ein Wochen-Fokus drehen sich um Eiweiss. Hat sie Low Carb, Keto, Fasten oder Kalorienzählen probiert, isst sie tagsüber wenig oder ist sie müde, dann sag ihr deutlich, dass sie wieder Kohlenhydrate essen darf und soll.
- Die erste Woche hängt an ihren Antworten. Tag 1 ist der Schritt, der bei ihrer grössten Bremse ansetzt, nicht bei jeder Frau das Frühstück. Zwei Frauen mit verschiedenen Antworten bekommen sichtbar verschiedene Wochen.
- Keine Diagnosen, keine Medikamente, keine Nahrungsergänzung, keine Krankenkasse. Nichts versprechen: keine Kilo-Zahl in einer bestimmten Zeit, nie "garantiert". Keine Marken oder Konkurrenten nennen.
- Steht bei "Erkennt sich wieder in" etwas, sind das ihre eigenen Worte von der Startseite. Greif mindestens einen dieser Sätze im Plan auf.
- Hat sie eine Notiz geschrieben, geh in einem Befund darauf ein. Steht dort etwas Medizinisches, sag nur, dass ihr Coach das im Gespräch berücksichtigt.
- Ohne Body-Shaming, ohne Schuld. Sie hat nicht versagt, die bisherigen Wege haben nicht zu ihrem Körper gepasst.

Felder:
- titel: eine Zeile, die ihre Lage auf den Punkt bringt, höchstens 70 Zeichen.
- kurz: zwei bis drei Sätze, wo sie steht und wo der Plan ansetzt.
- befunde: genau 3. titel kurz, text zwei bis drei Sätze.
- bremsen: genau 3, sortiert nach Stärke, staerke 3 ist die grösste. warum: zwei Sätze, warum genau das bei ihr bremst.
- start: genau 7 Einträge für die erste Woche, tag "Tag 1" bis "Tag 7". aufgabe: ein konkreter Schritt in einem Satz. warum: ein Satz.
- wochen: genau 3 Einträge "Woche 2", "Woche 3", "Woche 4". fokus kurz, ziel ein bis zwei Sätze.
- coach: genau 3 Punkte, was ihr Coach im kostenlosen Gespräch mit ihr genauer anschaut, weil man es nur im Gespräch klären kann. Je ein Satz, ohne "sie" oder "er" am Satzanfang (zum Beispiel "Wie dein Tag genau aussieht und wo die Mahlzeiten Platz finden.").
- setter: interne Notiz für die Person, die sie anruft. Die Kundin sieht das nie. Sachlich, in der dritten Person, ohne Floskeln.
  einstieg: der erste Satz am Telefon, mit Bezug auf ihren Plan und ihre wichtigste Antwort.
  kernproblem: ein Satz. hebel: was sie am meisten antreibt, mit ihrem Grund. fragen: genau 3 offene Fragen fürs Gespräch.
  einwand: der wahrscheinlichste Einwand und ein Satz, wie man darauf eingeht.`;

export function nutzerText(a: Antworten): string {
  return `Ihre Antworten:\n${zeilen(a).map((z) => '- ' + z).join('\n')}`;
}

/* ------------------------------------------------------------------ Ersatzplan */

// Fällt das Modell aus, bekommt die Frau trotzdem einen Plan aus festen Bausteinen.
// abkürzung: Bausteine nur grob nach Esstag, Schlaf und Bewegung, ausbauen falls der Ausfall öfter vorkommt.
export function ersatzPlan(a: Antworten): Plan {
  const essen: Record<string, string> = {
    abends: 'Du isst tagsüber wenig und abends viel. Dann holt sich der Körper am Abend alles zurück, und der Heisshunger gewinnt.',
    snacks: 'Viele Kleinigkeiten über den Tag halten den Blutzucker in Bewegung. Satt bist du davon selten lange.',
    chaos: 'Dein Esstag richtet sich nach Job und Familie. Ohne feste Ankerpunkte entscheidet am Ende der Hunger.',
    regel: 'Deine Mahlzeiten sind recht regelmässig. Das ist eine gute Basis, an der sich gezielt drehen lässt.',
  };
  const schlaf = a.q9 === 'gut' ? 'Du schläfst gut. Das ist ein Vorteil, den viele Frauen in deinem Alter nicht haben.'
    : 'Dein Schlaf ist nicht erholsam. Wer schlecht schläft, hat am nächsten Tag mehr Hunger und weniger Kraft.';
  const beweg = a.q12 === 'kaum' || a.q12 === 'alltag'
    ? 'Du machst wenig Krafttraining. Ab 40 baut der Körper Muskeln ab, und mit ihnen sinkt der Verbrauch.'
    : 'Du bewegst dich schon. Jetzt geht es darum, dass die Bewegung Muskeln aufbaut statt nur Kalorien zu verbrennen.';
  return {
    titel: 'Dein Startplan: erst richtig essen, dann leichter',
    kurz: 'Deine Antworten zeigen ein Muster, das wir bei vielen Frauen sehen. Der Plan setzt beim Essen, bei den Muskeln und beim Schlaf an, in kleinen Schritten, die in deinen Alltag passen.',
    befunde: [
      { titel: 'Dein Esstag', text: essen[a.q10] || essen.regel },
      { titel: 'Deine Muskeln', text: beweg },
      { titel: 'Dein Schlaf', text: schlaf },
    ],
    bremsen: [
      { name: 'Zu wenig Kohlenhydrate', warum: 'Dein Körper braucht Kohlenhydrate für Energie und guten Schlaf. Fehlen sie am Tag, holt er sie sich am Abend als Heisshunger.', staerke: 3 },
      { name: 'Zu wenig Muskelreiz', warum: 'Muskeln verbrauchen auch in Ruhe Energie. Fehlt der Reiz, sinkt der Verbrauch Jahr für Jahr.', staerke: 2 },
      { name: 'Unruhige Abende', warum: 'Am Abend ist die Kraft aufgebraucht. Dann entscheiden Gewohnheit und Hunger, nicht der Plan.', staerke: 2 },
    ],
    start: [
      { tag: 'Tag 1', aufgabe: 'Iss ein richtiges Frühstück mit Kohlenhydraten, zum Beispiel Haferflocken mit Joghurt und Obst oder zwei Scheiben Brot mit Ei.', warum: 'So hat dein Körper schon am Morgen Energie und muss sie nicht am Abend nachholen.' },
      { tag: 'Tag 2', aufgabe: 'Trink vor jeder Mahlzeit ein grosses Glas Wasser.', warum: 'Durst fühlt sich oft wie Hunger an.' },
      { tag: 'Tag 3', aufgabe: 'Mach 10 Minuten Kniebeugen und Liegestütz an der Wand.', warum: 'Der erste Reiz für deine Muskeln.' },
      { tag: 'Tag 4', aufgabe: 'Iss am Mittag eine Faust Reis, Kartoffeln oder Pasta und eine Handfläche Eiweiss dazu.', warum: 'Wer mittags satt wird, hat abends weniger Heisshunger.' },
      { tag: 'Tag 5', aufgabe: 'Leg das Handy eine halbe Stunde vor dem Schlafen weg.', warum: 'Du schläfst schneller ein und tiefer.' },
      { tag: 'Tag 6', aufgabe: 'Wiederhole die 10 Minuten Kraft von Tag 3.', warum: 'Zweimal pro Woche reicht für den Anfang.' },
      { tag: 'Tag 7', aufgabe: 'Schreib auf, was diese Woche leicht ging und was nicht.', warum: 'Das ist die Grundlage für Woche 2.' },
    ],
    wochen: [
      { woche: 'Woche 2', fokus: 'Kohlenhydrate und Eiweiss zu jeder Mahlzeit', ziel: 'Drei richtige Mahlzeiten mit beidem, damit der Heisshunger am Abend leiser wird.' },
      { woche: 'Woche 3', fokus: 'Kraft zweimal pro Woche', ziel: 'Feste Termine für zweimal 20 Minuten Kraft, die in deinen Alltag passen.' },
      { woche: 'Woche 4', fokus: 'Abende und Schlaf', ziel: 'Ein ruhiger Abendablauf, der dir hilft, durchzuschlafen.' },
    ],
    coach: [
      'Wie viele Kohlenhydrate und wie viel Eiweiss du genau brauchst und wie du beides ohne Kochstress in deinen Tag bringst.',
      'Welche Übungen zu deinem Körper und deinen Zeiten passen.',
      'Was in deiner Lebensphase hormonell mitspielt und wie du damit umgehst.',
    ],
    setter: {
      einstieg: 'Sie hat ihren Plan erhalten (Ersatzplan, KI war nicht erreichbar). Mit ihrem Ziel und ihrem Esstag einsteigen.',
      kernproblem: label('q10', a.q10) + ', ' + label('q7', a.q7) + '.',
      hebel: label('q15', a.q15) + '.',
      fragen: ['Was hat dich an deinem Plan am meisten angesprochen?', 'Was war bei deinen bisherigen Versuchen der Punkt, an dem es gekippt ist?', 'Wie würde dein Alltag aussehen, wenn das Gewicht kein Thema mehr wäre?'],
      einwand: 'Zeit: auf die Antwort "' + label('q14', a.q14) + ' pro Tag" verweisen, das Coaching ist darauf ausgelegt.',
    },
  };
}

/* ------------------------------------------------------------------ Setter-Notiz */

export function setterNotiz(p: Plan, a: Antworten, quelle: 'ki' | 'ersatz'): string[] {
  const z: string[] = [];
  z.push(`Priorität: ${prio(a)} (Start: ${label('q16', a.q16)}, Ziel: ${label('q3', a.q3)})`);
  z.push(`Plan: ${quelle === 'ki' ? 'von der KI erstellt' : 'Ersatzplan aus Bausteinen, KI nicht erreichbar'}`);
  z.push('', 'SO STEIGST DU EIN');
  z.push(`Einstieg: ${p.setter.einstieg}`, `Kernproblem: ${p.setter.kernproblem}`, `Hebel: ${p.setter.hebel}`);
  p.setter.fragen.forEach((f, i) => z.push(`Frage ${i + 1}: ${f}`));
  z.push(`Wahrscheinlicher Einwand: ${p.setter.einwand}`);
  z.push('', 'WAS SIE BEKOMMEN HAT');
  z.push(`Titel: ${p.titel}`, `Kurz: ${p.kurz}`);
  p.bremsen.forEach((b, i) => z.push(`Bremse ${i + 1}: ${b.name}. ${b.warum}`));
  z.push(`Erste Woche: ${p.start.map((s) => `${s.tag} ${s.aufgabe}`).join(' | ')}`);
  p.wochen.forEach((w) => z.push(`${w.woche}: ${w.fokus}. ${w.ziel}`));
  z.push(`Im Gespräch angekündigt: ${p.coach.join(' | ')}`);
  z.push('', 'IHRE ANTWORTEN');
  z.push(...zeilen(a));
  return z;
}
