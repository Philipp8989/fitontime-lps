import type { APIRoute } from 'astro';
import { google } from 'googleapis';
import { waitUntil } from '@vercel/functions';
import { registerWebinarJam } from '../../lib/webinarjam';
import { sendCapiEvent, clientMeta } from '../../lib/capi';
import { normalizePhone } from '../../lib/phone';
import { invalidLeadFields } from '../../lib/leadValidation';
import { buildAttribution } from '../../lib/attribution';
import { sendOpenAiAdsEvent } from '../../lib/openaiAds';
import { KA_SHEET } from '../../lib/koerperalter-sheet';
import { upsertHubspotContact, addHubspotNote } from '../../lib/hubspot';

// A/B-Kennung (vom CookieBanner angehängt) in die Antworten fürs Dashboard übernehmen
function mitAb(data: any): Record<string, any> {
  const a = { ...(data?.answers || {}) };
  const t = typeof data?.ab?.test === 'string' ? data.ab.test.slice(0, 80) : '';
  const v = typeof data?.ab?.variant === 'string' ? data.ab.variant.slice(0, 20) : '';
  if (t && v && !a.ab_test) { a.ab_test = t; a.ab_variant = v; }
  // WhatsApp-Opt-in mitschreiben: der Bot-Watchdog zählt nur Leads mit Haken (seit fc-whatsapp-freiwillig ist er optional)
  if (typeof data?.wa_optin === 'boolean') a.wa_optin = data.wa_optin;
  return a;
}

// Pro LP: Sheet-ID + Spalten-Schema. Fehlt der Eintrag, wird kein Sheet-Write gemacht.
type SheetConfig = {
  id: string;
  range: string;
  buildRow: (datum: string, data: any) => (string | number)[];
};

const SHEETS: Record<string, SheetConfig> = {
  // Schilddruesen-Check (figur-check): Datum | Name | E-Mail | Telefon | Geschlecht
  // | Abnehmen schwer | Frieren | Erschoepfung | Wassereinlagerungen | Alter
  // | Gewicht | schon probiert.
  // ACHTUNG: Spaltenbelegung ab dem Quiz-Umbau (7 statt 9 Fragen) neu — aeltere
  // Zeilen im selben Blatt folgen noch der alten q1..q9-Reihenfolge.
  'schilddruesen-report': {
    id: '1pKSK2fB3tjL9sxHMbM95a3NGdHZyeW0g29sIYnzh4js',
    range: 'Tabellenblatt1!A:L',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      return [datum, d.name, d.email, d.phone || '', a.gender || '', a.q1||'', a.q2||'', a.q3||'', a.q4||'', a.q5||'', a.q6||'', a.q7||''];
    },
  },
  // Ab-40 VSL-Funnel: Datum | Name | E-Mail | Telefon (Opt-in vor dem VSL, Qualifier-Antworten laufen als Events ins Dashboard)
  'ab-40': {
    id: '1VGtODlUlyWDftRYYf96JL_GhHTJxnPLwDBAqp_Dgbkc',
    range: 'Tabellenblatt1!A:D',
    buildRow: (datum, d) => [datum, d.name, d.email, d.phone || ''],
  },
  // VSL-Trust-Funnel "So funktioniert FOT" (frueher schilddruesen-analyse, umbenannt 27.08.2026):
  // schreibt ins Ab-40-Sheet (gleiches Angebot, gleicher Call), Marker unterscheidet die Quelle.
  // Spalten: Datum | Name | E-Mail | Telefon | Funnel-Marker | Gate 1 | Gate 2 | Gate 3
  'so-funktioniert-fot': {
    id: '1VGtODlUlyWDftRYYf96JL_GhHTJxnPLwDBAqp_Dgbkc',
    range: 'Tabellenblatt1!A:I',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      return [datum, d.name, d.email, d.phone || '', 'So-funktioniert-FOT', a.g1 || '', a.g2 || '', a.g3 || ''];
    },
  },
  // 1:1-Workshop, Splittest Variante A (Opt-in vor dem Kalender). Kevins Sheet "1:1 Workshop Leads":
  // Datum | Name | Email | Tel-Nr
  'workshop': {
    id: '1K1q6hV_oYK4xJihVpdyGhfENmcU2g8g21J_utLfoljM',
    range: 'Tabellenblatt1!A:D',
    buildRow: (datum, d) => [datum, d.name, d.email, d.phone || ''],
  },
  // Variante C (Neuentwurf der Ads-Variante A, 12.11.2026): gleiches Sheet, gleiche Spalten.
  'workshop-c': {
    id: '1K1q6hV_oYK4xJihVpdyGhfENmcU2g8g21J_utLfoljM',
    range: 'Tabellenblatt1!A:D',
    buildRow: (datum, d) => [datum, d.name, d.email, d.phone || ''],
  },
  // InsulinCheck (Quiz, 1:1-Nachbau des Netlify-Prototyps insulin.hormon-check.ch).
  // Eigenes Sheet "Insulin-Check Leads". Spaltenschema exakt wie der Zapier-Flow
  // des Prototyps, damit beide Quellen in dieselbe Liste schreiben koennen:
  // Datum | Name | Email | Tel-Nr | F1..F9 (F8 mehrfach, mit " | " getrennt).
  // Zeitformat ebenfalls wie Zapier (YYYY-MM-DD HH:mm:ss, Europe/Zurich), nicht de-CH.
  'insulin-check': {
    id: '1iIg9hOQMHmkEo_9iCVb7BNqATxHX2AWUQPraLy5xZb4',
    range: 'Tabellenblatt1!A:M',
    buildRow: (_datum, d) => {
      const a = d.answers || {};
      const p = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Zurich',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      }).format(new Date()).replace('T', ' ');
      return [
        p, d.name, d.email, d.phone || '',
        a.f1_alter || '', a.f2_nach_mahlzeit || '', a.f3_heisshunger || '',
        a.f4_fettverteilung || '', a.f5_morgen || '', a.f6_jojo || '',
        a.f7_defizit || '', a.f8_begleiter || '', a.f9_bereitschaft || '',
      ];
    },
  },
  // Alias: alte Slug-Version, solange noch Tabs mit der alten URL offen sein koennen
  'schilddruesen-analyse': {
    id: '1VGtODlUlyWDftRYYf96JL_GhHTJxnPLwDBAqp_Dgbkc',
    range: 'Tabellenblatt1!A:I',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      return [datum, d.name, d.email, d.phone || '', 'So-funktioniert-FOT', a.g1 || '', a.g2 || '', a.g3 || ''];
    },
  },

  // Stoffwechsel-Report: Datum | Name | Email | Telefon | Geschlecht | q1..q7
  'stoffwechsel-report': {
    id: '1EsXQzYwL-fxCA3yiczCX_Qv1lMyFt3LmFFQ1sY-klj8',
    range: 'Tabellenblatt1!A:L',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      return [datum, d.name, d.email, d.phone || '', a.gender || '', a.q1 || '', a.q2 || '', a.q3 || '', a.q4 || '', a.q5 || '', a.q6 || '', a.q7 || ''];
    },
  },

  // === v2 Clean-Domain-Funnel (go.abnehmen-ohne-stress.ch) -> jeweils selbes Sheet wie Original ===
  'figur-check': {
    id: '1pKSK2fB3tjL9sxHMbM95a3NGdHZyeW0g29sIYnzh4js',
    range: 'Tabellenblatt1!A:M',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      return [datum, d.name, d.email, d.phone || '', a.q1||'', a.q2||'', a.q3||'', a.q4||'', a.q5||'', a.q6||'', a.q7||'', a.q8||'', a.q9||''];
    },
  },
  'koerper-report': {
    id: '1EsXQzYwL-fxCA3yiczCX_Qv1lMyFt3LmFFQ1sY-klj8',
    range: 'Tabellenblatt1!A:L',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      return [datum, d.name, d.email, d.phone || '', a.gender || '', a.q1 || '', a.q2 || '', a.q3 || '', a.q4 || '', a.q5 || '', a.q6 || '', a.q7 || ''];
    },
  },
  'koerpertyp-test': {
    id: '1UGaXbNqfPGXk4EN4BXgvWkwmNekioCYAICY2SzIZrOA',
    range: 'Leads!A:K',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      const fullName = (d.name || '').trim();
      const parts = fullName.split(/\s+/);
      const vorname = parts[0] || '';
      const nachname = parts.slice(1).join(' ') || '';
      const typMap: Record<string, string> = { staemmig: 'Stämmig', soft: 'Soft', zierlich: 'Zierlich' };
      const typ = typMap[a.profile_type] || a.profile_type || '';
      const zielMap: Record<string, string> = { aussehen: 'Besser aussehen', gesundheit: 'Mehr Gesundheit', wohlbefinden: 'Mehr Wohlbefinden', abnehmen: 'Nachhaltig abnehmen' };
      const zielText = zielMap[a.q2_val] || a.q2_val || '';
      const ziel = typ ? `${zielText} · Typ: ${typ}` : zielText;
      const ausgelastet = a.q1_val === 'ja' ? 'Ja' : a.q1_val === 'nein' ? 'Nein' : '';
      return [datum, vorname, nachname, d.email, d.phone || '', ziel, ausgelastet, '', '', '', ''];
    },
  },

  // Longevity-Check (Bioalter-Quiz). Eigenes Sheet "FitonTime Longevity Leads"
  // (mit Service-Account leads-writer@ geteilt). Header: Datum | Vorname | E-Mail |
  // Telefon | Bioalter | Reales Alter | Verlorene Jahre | Rueckgewinn Jahre | Stufe |
  // Kritischer Hebel | Alter (Angabe) | Ziel | Lebensphase | Risikofaktoren
  'longevity': {
    id: '1d998DSbOB2u7s2l6jijdZXNZ9Z8x5LMK3DvHkwJVQcY',
    // Spalte O = A/B-Variante (a = Original, b = Reframe erfolgreiche Frauen, seit 06.07.)
    range: 'Leads!A:O',
    buildRow: (datum, d) => {
      const a = d.answers || {};
      const vorname = (d.name || '').trim().split(/\s+/)[0] || '';
      const bioAge = a.longevity_bio_age ?? '';
      const realAge = a.longevity_real_age ?? '';
      const lostYears = a.longevity_lost_years ?? '';
      const regainYears = a.longevity_regain_years ?? '';
      const stufeName = a.longevity_stufe_name || '';
      const critDim = a.longevity_crit_dim_label || '';
      const alter = a.q1 || '';
      const ziel = (a.q12 || '').replace(/\n+/g, ' ').slice(0, 500);
      const lebensphase = Array.isArray(a.q11_val) ? a.q11_val.join(', ') : (a.q11 || '');
      const risiko = Array.isArray(a.q9_val) ? a.q9_val.join(', ') : (a.q9 || '');
      const variant = a.lp_variant || 'a';
      return [datum, vorname, d.email, d.phone || '', bioAge, realAge, lostYears, regainYears, stufeName, critDim, alter, ziel, lebensphase, risiko, variant];
    },
  },
};

// Bauchfett-Check (3-Bremsen-Methode). Sheet "FitonTime Bauchfett Leads" (Owner Philipp,
// mit leads-writer@ geteilt). Header: Datum | Vorname | Nachname | E-Mail | Telefon |
// Bremsen-Typ | Wo | Bauchgefühl | Schlaf | Nach dem Essen | Zyklus | Alter | Gewicht |
// Schon probiert | Cortisol % | Insulin % | Hormon % | WhatsApp Opt-in
SHEETS['bauchfett'] = {
  id: '1C2GqiZqtHCkWWVPo-DUOVCFCFIU6fqJD0F3olmAS1XA',
  range: 'Leads!A:R',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const parts = (d.name || '').trim().split(/\s+/);
    const vorname = parts[0] || '';
    const nachname = parts.slice(1).join(' ') || '';
    return [datum, vorname, nachname, d.email, d.phone || '', a.bf_main_label || '',
      a.q1_label || '', a.q2_label || '', a.q3_label || '', a.q4_label || '', a.q5_label || '',
      a.q6_label || '', a.q7_label || '', a.q8_label || '',
      a.bf_cortisol ?? '', a.bf_insulin ?? '', a.bf_hormon ?? '', d.wa_optin === true ? 'Ja' : 'Nein'];
  },
};

// Körperalter-Test: Sheet-Konfiguration liegt in lib/koerperalter-sheet.ts, weil der
// WhatsApp-Lead (Variante b, api/koerperalter-lead) dieselbe Zeile schreibt.
SHEETS['koerperalter'] = KA_SHEET;

// Nach der Spritze (Abnehmspritze, Weiche A/B/C + Rechner). Sheet "FitonTime Spritze Leads"
// (Owner Philipp, mit leads-writer@ geteilt). Header: Datum | Vorname | Nachname | E-Mail |
// Telefon | Setter-Prio | Pfad | Stand | Kilo | Kommen zurück (kg) | Frage 3 | Selbstzahlerin |
// Alter | WhatsApp Opt-in
SHEETS['nach-der-spritze'] = {
  id: '1wKsHQ1Ee9DDoL0gwAMfXpfrnX1hadtjdYFS-MEX63Vg',
  range: 'Leads!A:N',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const parts = (d.name || '').trim().split(/\s+/);
    const vorname = parts[0] || '';
    const nachname = parts.slice(1).join(' ') || '';
    return [datum, vorname, nachname, d.email, d.phone || '', a.setter_prio || '',
      a.pfad_label || '', a.q1_label || '', a.kg_label || '', a.rueckkehr_kg ?? '',
      a.q3_label || '', a.selbstzahlerin || '', a.q4_label || '', d.wa_optin === true ? 'Ja' : 'Nein'];
  },
};

// Partner-Programm (Studios als Empfehlungs-Partner, B2B, kein Bot, kein WhatsApp).
// Sheet "FitonTime Partner Leads": Datum | Status | Studio-Typ | Studio | Ort | Vorname
// | Nachname | E-Mail | Telefon | Kundinnen pro Woche | Notiz | Datenschutz.
// Status startet auf "Neu eingegangen", Fabian pflegt per Dropdown.
SHEETS['partner'] = {
  id: '11oQxaqVQ7KtG3T_D3k_m5bORZhVPBoKROXFHdqeDYmc',
  range: 'Leads!A:L',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const parts = (d.name || '').trim().split(/\s+/);
    const vorname = parts[0] || '';
    const nachname = parts.slice(1).join(' ') || '';
    return [datum, 'Neu eingegangen', a.studio_typ || '', a.studio || '', a.ort || '', vorname, nachname,
      d.email, d.phone || '', a.kundinnen_woche || '', '', d.datenschutz ? 'Ja' : ''];
  },
};

// Reset-Abend (Webinar 27.10.2026). Sheet "FitonTime Reset-Abend Anmeldungen" (Owner Philipp,
// mit leads-writer@ geteilt). Header: Datum | Vorname | Nachname | E-Mail | Telefon | Quelle | Weg |
// WhatsApp ok | utm_source | utm_campaign | utm_content | Setter-Anruf | Erschienen | Erstgespräch gebucht
// (die letzten drei pflegen die Setter von Hand).
const splitName = (n: string) => {
  const parts = (n || '').trim().split(/\s+/);
  return [parts[0] || '', parts.slice(1).join(' ') || ''];
};
SHEETS['webinar'] = {
  id: '1UGeHsRfG99zxe2YEEuKuZpqE_33ctjdGTNnKouL5M04',
  range: 'Leads!A:N',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const u = d.attr || {};
    const [vorname, nachname] = splitName(d.name);
    return [datum, vorname, nachname, d.email, d.phone || '', a.quelle || '', d.oneclick ? 'Ein-Klick' : 'Formular',
      d.wa_ok === true ? 'Ja' : 'Nein', u.utm_source || '', u.utm_campaign || '', u.utm_content || ''];
  },
};

// Hot-Seat-Fragebogen nach der Anmeldung (Vorlage Hardbeat: zeigt pro Ad, ob die richtigen Frauen
// kommen). Sheet "FitonTime Reset-Abend Hot-Seat". Header: Datum | Vorname | Nachname | E-Mail |
// Telefon | Setter-Prio | Alter | Abnehmziel | Grösste Bremse | Schon probiert | Bereit 6 Monate |
// Wunsch bis Weihnachten | Live-Fall | utm_campaign | utm_content
function webinarPrio(a: any): string {
  const bereit = String(a.bereit || '');
  const viel = /10 bis 20|Über 20/.test(String(a.ziel || ''));
  if (bereit.startsWith('Ja')) return viel ? 'Hoch' : 'Mittel';
  return bereit.startsWith('Vielleicht') ? 'Mittel' : 'Tief';
}
SHEETS['webinar-hotseat'] = {
  id: '1oDD8Lfn_yYzLBpzGqzeXykLfAPh_ZesW7qw4GtXdAxc',
  range: 'Leads!A:O',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const u = d.attr || {};
    const [vorname, nachname] = splitName(d.name);
    return [datum, vorname, nachname, d.email, d.phone || '', webinarPrio(a), a.alter || '', a.ziel || '',
      a.bremse || '', a.probiert || '', a.bereit || '', String(a.wunsch || '').slice(0, 500), a.live || '',
      u.utm_campaign || '', u.utm_content || ''];
  },
};

// Nervensystem-Check, Variante A des A/B-Tests mit Kevins LP (Variante B schreibt über ihr LP-Tool
// in dieselbe Liste). Sheet "Nervensystem A/B-Test · Leadliste (FitonTime)", Tab Leads, Spaltenfolge
// im Tab "So kommen Leads rein". Gemeinsame Spalten A bis L, M bis W nur Variante A.
SHEETS['nervensystem'] = {
  id: '1f_eFLtj12f0C8BoEg79AWtqq5pYrN4Wwyh2MJNuYG7s',
  range: 'Leads!A:W',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const u = d.attr || {};
    const [vorname, nachname] = splitName(d.name);
    return [datum, 'A · Philipp', 'https://go.abnehmen-ohne-stress.ch/nervensystem/', vorname, nachname, d.email, d.phone || '',
      a.ns_typ_label || '', a.ns_score ?? '', u.utm_source || '', u.utm_campaign || '', u.utm_content || '',
      a.q1_label || '', a.q2_label || '', a.q3_label || '', a.q4_label || '', a.q5_label || '', a.q6_label || '',
      a.q7_label || '', a.q8_label || '', a.q9_label || '', a.q10_label || '', a.bereit || ''];
  },
};

// Figur-Check Fassung T "Die Einladung" (/einladung/, seit 13.11.2026): gleiches Sheet und gleiche Spalten
// wie Fassung A, damit Setter und HubSpot nichts umstellen. Slug enthält "figur-check", damit der
// WhatsApp-Bot denselben Gesprächsrahmen nutzt. Getrennt ausgewertet wird über lp_slug im Dashboard.
SHEETS['figur-check-einladung'] = SHEETS['figur-check'];

// Termin-Funnel /auswertung/ (26.11.2026): eigenes Sheet ohne Zap "FitonTime Auswertung Leads (Termin-Funnel)", Tab Leads.
// Bewusst NICHT das Figur-Check-Sheet: dessen Zap legt in HubSpot einen zweiten Kontakt-Eintrag mit Quelle Schilddrüse an.
// HubSpot läuft direkt (HUBSPOT_DIRECT, Workflow "Auswertung -> Deal erstellen"), die Antworten gehen als Notiz an den Kontakt.
SHEETS['auswertung'] = {
  id: '1MmTHIWguZo4HQZY05dPAGXt82aepQoUO8RayYsMeFX8',
  range: 'Leads!A:O',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const u = d.attr || {};
    const [vorname, nachname] = splitName(d.name);
    return [datum, vorname, nachname, d.email, d.phone || '', a.q1 || '', a.q2 || '', a.q3 || '', a.q4 || '', a.q5 || '', a.q6 || '', a.q7 || '',
      u.utm_source || '', u.utm_campaign || '', u.utm_content || ''];
  },
};

// Termin-Funnel /abnehm-auswertung/ (Textfassung mit Brief, 30.11.2026): gleiches Sheet wie /auswertung/, eigener Tab
// "Leads Brief", weil das Quiz 9 statt 7 Fragen hat (Setting-Skript plus die drei SMS-Vorbereitungsfragen).
// HubSpot gleiche Quelle Auswertung (Workflow "Auswertung -> Deal erstellen"), Antworten als Notiz an den Kontakt.
SHEETS['abnehm-auswertung'] = {
  id: '1MmTHIWguZo4HQZY05dPAGXt82aepQoUO8RayYsMeFX8',
  range: "'Leads Brief'!A:Q",
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const u = d.attr || {};
    const [vorname, nachname] = splitName(d.name);
    return [datum, vorname, nachname, d.email, d.phone || '', a.q1 || '', a.q2 || '', a.q3 || '', a.q4 || '', a.q5 || '',
      a.q6 || '', a.q7 || '', a.q8 || '', a.q9 || '', u.utm_source || '', u.utm_campaign || '', u.utm_content || ''];
  },
};

// Nervensystem-Quiz Variante B (Kevins Funnel, /nervensystem-b/): gleiche A/B-Leadliste wie Variante A.
// Die Anmeldung dort ist zugleich die Webinar-Anmeldung (siehe handleLead: Webinar-Liste + WebinarJam).
SHEETS['nervensystem-b'] = {
  id: '1f_eFLtj12f0C8BoEg79AWtqq5pYrN4Wwyh2MJNuYG7s',
  range: 'Leads!A:W',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const u = d.attr || {};
    const [vorname, nachname] = splitName(d.name);
    const stufe = ({ hoch: 'Hohe Belastung', mittel: 'Erhöhte Belastung', niedrig: 'Wenig Hinweise' } as any)[a.level] || '';
    return [datum, 'B · Kevin', 'https://go.abnehmen-ohne-stress.ch/nervensystem-b/', vorname, nachname, d.email, d.phone || '',
      stufe, a.score ?? '', u.utm_source || '', u.utm_campaign || '', u.utm_content || '',
      a.q1_label || '', a.q2_label || '', a.q3_label || '', a.q4_label || '', a.q5_label || '', a.q6_label || '',
      a.q7_label || '', '', '', '', 'Webinar angemeldet'];
  },
};

// 5-Jahres-Prognose (Wechseljahre-Funnel, /prognose/). Sheet "FitonTime 5-Jahres-Prognose Leads", Tab Leads.
// Setter-Prio: hoch = ab 10 kg Ziel und Ja zu 15 Minuten am Tag, niedrig = Nein, sonst mittel.
SHEETS['prognose'] = {
  id: '1Mb25Oe4SooXBBIh6zyr9UzaAeAbQl69pFmXgxMZiWeA',
  range: 'Leads!A:U',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const u = d.attr || {};
    const [vorname, nachname] = splitName(d.name);
    const prio = a.bereit === 'Nein' ? 'niedrig' : (a.q9 === '10-20' || a.q9 === '20+') && a.bereit === 'Ja' ? 'hoch' : 'mittel';
    return [datum, vorname, nachname, d.email, d.phone || '', prio, a.prog_kg ?? '', a.q9_label || '', a.q2_label || '',
      a.q3_label || '', a.groesse ?? '', a.gewicht ?? '', a.q1_label || '', a.q5_label || '', a.q6_label || '',
      a.q7 ?? '', a.q8_label || '', a.bereit || '', u.utm_source || '', u.utm_campaign || '', u.utm_content || ''];
  },
};

// Funnels ohne Zap: Slug -> lead_quelle in HubSpot
// ki-plan: die Antworten stehen in der Setter-Notiz von /api/ki-plan, darum keine zweite Notiz über HUBSPOT_NOTIZ.
// Seit 15.12.2026 laufen ALLE Funnels mit HubSpot-Anbindung direkt, Zapier ist abgelöst (Ansage Philipp).
// Anlass: die Zaps Körperalter + Insulin-Check legten ab 06./07.12. keine Kontakte mehr an.
// Quelle wortgleich wie der frühere Zap (aus der Property-Historie der Zap-Kontakte gelesen), damit die
// Workflows "<Quelle> -> Deal erstellen" weiter greifen. Felder wie der Zap: Name, Telefon, Quelle, Datumsfelder.
// Quellen 1:1 aus den Zap-Einstellungen (Zapier, Konto Filip, 15.12.). Abgeschaltet: die Zaps dieser Sheets.
// Ohne HubSpot (nie per Zap angebunden): nervensystem, koerpertyp-test, webinar, partner.
// Die Zaps legten zusätzlich Opportunities in HighLevel (GHL) an, das entfällt mit dem Abschalten.
const HUBSPOT_DIRECT: Record<string, string> = {
  prognose: 'Prognose', auswertung: 'Auswertung', 'abnehm-auswertung': 'Auswertung', 'ki-plan': 'KI-Plan',
  koerperalter: 'Körperalter', 'insulin-check': 'Insulin-Check',
  'schilddruesen-report': 'Schilddrüse', 'figur-check': 'Schilddrüse', 'figur-check-einladung': 'Schilddrüse',
  'stoffwechsel-report': 'Stoffwechsel 2026', 'koerper-report': 'Stoffwechsel 2026',
  bauchfett: 'bauchfett',
  'ab-40': 'Schalter', 'so-funktioniert-fot': 'Schalter', 'schilddruesen-analyse': 'Schalter',
  'modus-check': 'WebseiteNeu',
  workshop: '1zu1Workshop', 'workshop-c': '1zu1Workshop',
  longevity: 'longevity', 'nach-der-spritze': 'Spritze',
};

// Funnels, deren Quiz-Antworten als Notiz am HubSpot-Kontakt landen (Setter eröffnen mit dem Quiz-Resultat)
const HUBSPOT_NOTIZ: Record<string, [string, string][]> = {
  auswertung: [['q1', 'Ziel'], ['q2', 'Seit'], ['q3', 'Schon probiert'], ['q4', 'Grösste Hürde'], ['q5', 'Alter'], ['q6', 'Grund'], ['q7', 'Wie wichtig jetzt']],
  'abnehm-auswertung': [['q1', 'Ziel'], ['q2', 'Seit wann'], ['q3', 'Schon probiert'], ['q4', 'Gewicht letzte 12 Monate'], ['q5', 'Esstag'], ['q6', 'Alltag'], ['q7', 'Grösste Hürde'], ['q8', 'Alter'], ['q9', 'Grund']],
};

// Ein-Klick-Anmeldungen aus der Mail und Hot-Seat-Antworten sind keine neuen Leads: kein CRM-Eintrag
// (sonst Doppel-Lead plus Benachrichtigung je Listen-Kontakt) und kein Meta-Lead (sonst stimmt der CPL nicht).
const isWebinarFollowUp = (slug: string, d: any) => slug === 'webinar-hotseat' || (slug === 'webinar' && d.oneclick === true);

// Zusätzliche Zeile in der Webinar-Liste (für Funnels, deren Anmeldung zugleich die Webinar-Anmeldung ist).
async function appendWebinarRow(datum: string, d: any) {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: import.meta.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: (import.meta.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const cfg = SHEETS['webinar'];
  await google.sheets({ version: 'v4', auth }).spreadsheets.values.append({
    spreadsheetId: cfg.id,
    range: 'Leads!A:A',
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [cfg.buildRow(datum, d)] },
  });
}

// Modus-Check (Quiz "Schutzmodus oder Arbeitsmodus?"), eingebaut auf fitontime.ch (Ralphis Seite).
// Kommt von einer fremden Domain, darum die CORS-Freigabe unten. Kein Pixel, kein Bot.
// Sheet "Website Leads" (Kevin verbindet es mit HubSpot). Header: Datum | Vorname | Nachname | E-Mail | Telefon | Modus
// | Punkte (0 bis 15) | Lautestes Zeichen | Gewicht | Energie | Heisshunger | Schlaf | Diäten | Seite
SHEETS['modus-check'] = {
  id: '1wpvCYDnU9oew7W4IgHwcuKxdewxoUcTKpfd5Z2I2MtQ',
  range: 'Leads!A:N',
  buildRow: (datum, d) => {
    const a = d.answers || {};
    const parts = (d.name || '').trim().split(/\s+/);
    const vorname = parts[0] || '';
    const nachname = parts.slice(1).join(' ') || '';
    return [datum, vorname, nachname, d.email, d.phone || '', a.modus || '', a.punkte ?? '', a.zeichen || '',
      a.q1_label || '', a.q2_label || '', a.q3_label || '', a.q4_label || '', a.q5_label || '',
      (d.attr && d.attr.landing_path) || ''];
  },
};

// Fremde Domains, die Leads an diese Schnittstelle schicken dürfen (nur die Hauptseite).
const CORS_ORIGINS = ['https://fitontime.ch', 'https://www.fitontime.ch'];
function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin') || '';
  if (!CORS_ORIGINS.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

// Vorab-Anfrage des Browsers bei Aufrufen von einer fremden Domain
export const OPTIONS: APIRoute = async ({ request }) => new Response(null, { status: 204, headers: corsHeaders(request) });

// Hängt die CORS-Freigabe an jede Antwort, die Lead-Logik selbst bleibt unverändert
export const POST: APIRoute = async (ctx) => {
  const res = await handleLead(ctx);
  for (const [k, v] of Object.entries(corsHeaders(ctx.request))) res.headers.set(k, v);
  return res;
};

const handleLead: APIRoute = async ({ request }) => {
  try {
    const data = await request.json();

    // Telefonnummer serverseitig saeubern (Defense-in-depth, siehe lib/phone.ts).
    if (data.phone) data.phone = normalizePhone(data.phone);

    // Telefon ist NICHT generell Pflicht: E-Mail-only-Funnels (z.B. figur-check /
    // Schilddruesen-Report v2) sammeln bewusst nur Name + E-Mail. Frueher erzwang
    // die Validierung phone und 400te jede Absendung dieser Funnels -> Totalausfall.
    if (!data.name || !data.email) {
      return new Response(JSON.stringify({ error: 'Name und E-Mail sind Pflicht' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Modus-Check kommt server-zu-server von fitontime.ch (Cloudflare) und muss X-Lead-Secret mitschicken.
    // Steht vor der Format-Prüfung, damit auch abgelehnte Testanfragen zeigen, ob der Header ankommt.
    // Geblockt wird erst mit MODUS_CHECK_SECRET_ENFORCE=1, vorher nur Log-Eintrag (Übergangsphase).
    const modusSecret = import.meta.env.MODUS_CHECK_SECRET;
    if (data.lp_slug === 'modus-check' && modusSecret) {
      if (request.headers.get('x-lead-secret') !== modusSecret) {
        if (import.meta.env.MODUS_CHECK_SECRET_ENFORCE === '1') {
          console.warn('[sheets] modus-check ohne gültiges Secret abgelehnt');
          return new Response(JSON.stringify({ error: 'Nicht erlaubt' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        console.warn('[sheets] modus-check ohne gültiges Secret (noch nicht blockiert)');
      } else if (import.meta.env.MODUS_CHECK_SECRET_ENFORCE !== '1') {
        console.log('[sheets] modus-check Secret ok');
      }
    }

    // Format-Pruefung: haelt Junk wie Name "b", Mail "a", Telefon "+417" aus Sheet, CRM und Bot raus.
    const invalid = invalidLeadFields(data);
    if (invalid.length) {
      console.warn('[sheets] Lead abgelehnt', data.lp_slug, invalid.join(','));
      return new Response(JSON.stringify({ error: 'Ungueltige Angaben', fields: invalid }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const lpSlug = (data.lp_slug || 'schilddruesen-report').toString();
    const config = SHEETS[lpSlug];

    // Datum (Schweizer Zeit)
    const datum = new Date().toLocaleString('de-CH', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: 'Europe/Zurich',
    });

    if (config) {
      const auth = new google.auth.GoogleAuth({
        credentials: {
          client_email: import.meta.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
          private_key: (import.meta.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
        },
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
      });
      const sheets = google.sheets({ version: 'v4', auth });
      const row = config.buildRow(datum, data);

      // Atomarer Append statt read-count-then-update: Letzteres hatte eine Race
      // Condition (zwei gleichzeitige Leads berechnen dieselbe nextRow und
      // ueberschreiben sich), wodurch Leads aus dem Sheet verschwanden und nie
      // in HubSpot LOT landeten. append() mit festem A:A-Anker + INSERT_ROWS ist
      // serverseitig atomar und verschiebt keine Werte durch Table-Detection.
      const sheetName = (config.range.split('!')[0] || 'Sheet1').replace(/['"]/g, '');

      await sheets.spreadsheets.values.append({
        spreadsheetId: config.id,
        range: `${sheetName}!A:A`,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [row] },
      });
    }

    // Lead an zentrale Dashboard-API senden (Postgres-CRM für Reporting + Mail-Notification).
    // Sheet ist Source-of-Truth (oben bereits synchron geschrieben). Dashboard-Insert
    // laeuft via waitUntil mit Retry: Funktion bleibt bis Insert+Mail durch sind, aber
    // der Client kriegt sofort 200, sobald das Sheet steht. Verhindert User-Resubmits
    // bei transienten DB-/Quota-Fehlern (siehe Neon-402-Incident).
    // Herkunft einmal zentral bestimmen: ohne gclid kein Offline-Conversion-Upload zu
    // Google Ads, ohne UTMs keine Kanal-Auswertung pro Lead im CRM — und die
    // OpenAI-Conversion weiter unten braucht dieselbe Quelle (oppref).
    const attribution = buildAttribution(data, request);

    const dashUrl = import.meta.env.DASHBOARD_LEADS_URL;
    const dashKey = import.meta.env.DASHBOARD_LEADS_KEY;
    const followUp = isWebinarFollowUp(lpSlug, data);
    if (dashUrl && dashKey && !followUp) {
      const payload = JSON.stringify({
        name: data.name,
        email: data.email,
        phone: data.phone || '',
        lp_slug: lpSlug,
        lp_name: data.lp_name || lpSlug,
        quiz_answers: mitAb(data),
        gclid: attribution.gclid,
        utms: attribution.utms,
      });
      waitUntil((async () => {
        const delays = [0, 1500, 5000]; // 3 Versuche: sofort, +1.5s, +5s
        for (let i = 0; i < delays.length; i++) {
          if (delays[i] > 0) await new Promise((r) => setTimeout(r, delays[i]));
          try {
            const res = await fetch(dashUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-api-key': dashKey },
              body: payload,
            });
            if (res.ok) return;
            const detail = await res.text().catch(() => '');
            console.error(`Dashboard Lead Insert try ${i + 1} non-OK:`, res.status, detail);
          } catch (e: any) {
            console.error(`Dashboard Lead Insert try ${i + 1} error:`, e?.message || e);
          }
        }
        console.error('Dashboard Lead Insert FINAL FAIL, Lead nur im Sheet:', { lpSlug, email: data.email });
      })());
    }

    // Reset-Abend: jede Anmeldung (Formular und Ein-Klick) auch an WebinarJam,
    // dort laufen Bestätigung, Erinnerungen und der Link zum Live-Raum.
    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim();
    let liveLink = '';
    if (lpSlug === 'webinar') {
      waitUntil(registerWebinarJam({ name: data.name, email: data.email, phone: data.phone, ip }));
    }
    // Variante B meldet direkt zum Webinar an: zusätzlich in die Webinar-Liste und auf den Live-Link warten,
    // den die Danke-Seite zeigt.
    if (lpSlug === 'nervensystem-b') {
      const [jam] = await Promise.all([
        registerWebinarJam({ name: data.name, email: data.email, phone: data.phone, ip }),
        appendWebinarRow(datum, { ...data, answers: { quelle: 'nervensystem-b' } }).catch((e) => console.error('[sheets] Webinar-Liste B', e?.message || e)),
      ]);
      liveLink = jam;
    }

    // HubSpot direkt statt Zapier (alle Funnels seit 15.12.2026).
    // Der Workflow "<Quelle> -> Deal erstellen" in HubSpot legt danach Deal und Setter an.
    // 3 Versuche wie beim Dashboard-Insert: HubSpot-Suche hat ein Sekundenlimit, gleichzeitige Leads laufen sonst in 429.
    const hubspotToken = import.meta.env.HUBSPOT_TOKEN;
    if (!hubspotToken && HUBSPOT_DIRECT[lpSlug]) console.error('[sheets] HUBSPOT_TOKEN fehlt, Lead nicht in HubSpot', lpSlug);
    if (hubspotToken && HUBSPOT_DIRECT[lpSlug] && !followUp) {
      const [vorname, nachname] = splitName(data.name);
      const felder = HUBSPOT_NOTIZ[lpSlug];
      const lead = { vorname, nachname, email: data.email, phone: data.phone || '', quelle: HUBSPOT_DIRECT[lpSlug] };
      waitUntil((async () => {
        const delays = [0, 2000, 6000];
        for (let i = 0; ; i++) {
          if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
          try { return await upsertHubspotContact(hubspotToken, lead); } catch (e: any) {
            if (i === delays.length - 1) throw e;
            console.warn(`[sheets] HubSpot Versuch ${i + 1}`, lpSlug, e?.message || e);
          }
        }
      })().then((kontakt: any) => {
        if (!felder || !kontakt?.id) return;
        const a = data.answers || {};
        const zeilen = felder.filter(([k]) => a[k]).map(([k, label]) => `${label}: ${String(a[k]).slice(0, 300)}`);
        return addHubspotNote(hubspotToken, kontakt.id, `Quiz-Antworten ${data.lp_name || lpSlug}`, zeilen);
      }).catch((e) => console.error('[sheets] HubSpot', lpSlug, e?.message || e)));
    }

    // WhatsApp-Bot-Intake: nur bei explizitem WhatsApp-Opt-in. Server-seitig,
    // damit das Shared-Secret nie im Client landet. Fire-and-forget via waitUntil.
    const botUrl = import.meta.env.BOT_INTAKE_URL;
    const botSecret = import.meta.env.BOT_INTAKE_SECRET;
    if (botUrl && botSecret && data.wa_optin === true && data.phone) {
      const firstName = (data.first_name || String(data.name || '').trim().split(/\s+/)[0] || '').toString();
      const botPayload = JSON.stringify({
        phone: data.phone,
        first_name: firstName,
        // E-Mail ist doppelt nötig: Abgleich im /intake/booked-Webhook (hat der Lead
        // selbst gebucht?) und Direktbuchung durch den Bot ohne Rückfrage im Chat.
        email: data.email || '',
        score: data.score ?? '',
        answers: data.answers || {},
        lp_slug: lpSlug,
        optin_ts: new Date().toISOString(),
      });
      waitUntil((async () => {
        const delays = [0, 1500, 5000];
        for (let i = 0; i < delays.length; i++) {
          if (delays[i] > 0) await new Promise((r) => setTimeout(r, delays[i]));
          try {
            const res = await fetch(botUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-Intake-Secret': botSecret },
              body: botPayload,
            });
            if (res.ok) return;
            const detail = await res.text().catch(() => '');
            console.error(`Bot-Intake try ${i + 1} non-OK:`, res.status, detail);
          } catch (e: any) {
            console.error(`Bot-Intake try ${i + 1} error:`, e?.message || e);
          }
        }
        console.error('Bot-Intake FINAL FAIL:', { lpSlug, phone: data.phone });
      })());
    }

    // KEIN synthetisches lead_submit hier. Alle LPs mit Sheet-Anbindung feuern das Event
    // selbst im Browser (nach erfolgreichem Insert), mit echter Session-ID. Der zusaetzliche
    // Server-Call hat jeden Lead doppelt in den Blob-Store geschrieben und bei LPs ohne
    // session im Body eine Phantom-Session "server-side" erzeugt. Source of Truth fuer
    // Leads bleibt das Google Sheet.

    // Meta Conversions API, Lead, dedupliziert via event_id (gleiche ID feuert der Browser-Pixel).
    // NUR bei Marketing-Consent (data.meta.consent), sonst DSGVO-Verstoss. fbp/fbc aus Body (Client) + Cookie-Fallback.
    const meta = data.meta || {};
    if (meta.consent === true && !followUp) {
      const cookieHdr = request.headers.get('cookie') || '';
      const fbpCookie = (cookieHdr.match(/(?:^|; )_fbp=([^;]*)/) || [])[1] || '';
      const fbcCookie = (cookieHdr.match(/(?:^|; )_fbc=([^;]*)/) || [])[1] || '';
      const fullName = String(data.name || '').trim();
      const fn = fullName.split(/\s+/)[0] || '';
      const ln = fullName.split(/\s+/).slice(1).join(' ');
      const { client_ip, client_user_agent } = clientMeta(request);
      // Gesundheitssignale aus event_source_url entfernen: nur Origin senden,
      // nie den Funnel-Pfad (z.B. /schilddruesen-report) oder Query-Parameter.
      let sourceOrigin = '';
      try { sourceOrigin = new URL(request.headers.get('referer') || '').origin; } catch { sourceOrigin = ''; }
      sendCapiEvent({
        event_name: 'Lead',
        event_id: meta.event_id || `lead_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
        event_source_url: sourceOrigin,
        // Longevity hat einen eigenen, isolierten Pixel (nicht den geteilten Health-Pixel).
        // Browser-Pixel auf /longevity/* feuert auf dieselbe ID -> Dedup via event_id bleibt intakt.
        // Zieldatum läuft auf der Clean-Domain go.abnehmen-ohne-stress.ch und feuert im
        // Browser auf 1316450223953563. Ohne Override ginge die CAPI an PUBLIC_META_PIXEL_ID
        // (= der gesperrte Health-Pixel), damit wäre die Dedup über event_id kaputt.
        pixel_id_override:
          lpSlug === 'longevity' ? '1214902253584066'
            // Eigener Pixel, damit das Medikamenten-Thema den geteilten Pixel nie trifft.
            // Ohne Env kein CAPI-Override auf einen fremden Pixel: dann geht nichts raus (siehe unten).
            : lpSlug === 'nach-der-spritze' ? ((import.meta.env.PUBLIC_FOT_SPRITZE_PIXEL_ID || '').trim() || 'none')
            : (lpSlug === 'workshop' || lpSlug === 'workshop-c' || lpSlug === 'figur-check-einladung' || lpSlug === 'auswertung' || lpSlug === 'abnehm-auswertung' || lpSlug === 'ki-plan' || lpSlug === 'insulin-check' || lpSlug === 'bauchfett' || lpSlug === 'koerperalter' || lpSlug === 'webinar' || lpSlug === 'nervensystem' || lpSlug === 'nervensystem-b' || lpSlug === 'prognose') ? '1316450223953563'
              : undefined,
        // Nur Longevity: geschaetzter Lead-Wert (reine Zahl, KEINE Gesundheitsdaten) behebt Meta-Diagnose "gueltige Preisinfo".
        // value/currency muessen mit dem Browser-Pixel (longevity/index.astro) uebereinstimmen. Platzhalter 50 CHF.
        custom_data: lpSlug === 'longevity'
          ? { content_name: 'FoT Lead', value: 50, currency: 'CHF' }
          : { content_name: 'FoT Lead' },
        user_data: {
          em: data.email || '',
          ph: data.phone || '',
          fn,
          ln,
          fbp: meta.fbp || fbpCookie,
          fbc: meta.fbc || fbcCookie,
          client_ip,
          client_user_agent,
        },
      }).catch((e: any) => console.error('[CAPI Lead] Fehler:', e?.message || e));
    }

    // OpenAI Ads Conversions API (ChatGPT Ads), Conversion-Ereignis "Koerpertyp-Test Lead"
    // (Basisereignis lead_created).
    //
    // Zwei Gates, beide noetig:
    //   1. Nur der koerpertyp-test-Funnel. Im Ads Manager haengt genau ein
    //      Conversion-Ereignis an dieser LP, andere Funnels wuerden es verwaessern.
    //   2. Nur nachweisbare ChatGPT-Klicks (oppref oder utm_source=openai/chatgpt).
    //      Auf derselben LP laufen parallel Meta- und Google-Ads. Ohne dieses Gate
    //      meldet die Seite jeden fremden Lead als OpenAI-Conversion und der CPL
    //      im Ads Manager waere frei erfunden.
    // Consent-Gate wie bei Meta: gehashte Personendaten gehen nur mit Marketing-Consent raus.
    const oaiUtms = attribution.utms || {};
    const oaiSrc = (oaiUtms.utm_source || '').toLowerCase();
    const fromOpenAi = !!oaiUtms.oppref || oaiSrc === 'openai' || oaiSrc === 'chatgpt';
    if (lpSlug === 'koerpertyp-test' && fromOpenAi && meta.consent === true) {
      const oaiName = String(data.name || '').trim();
      const { client_ip, client_user_agent } = clientMeta(request);
      sendOpenAiAdsEvent({
        id: meta.event_id || `oai_lead_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
        type: 'lead_created',
        sourceUrl: 'https://go.abnehmen-ohne-stress.ch/koerpertyp-test/',
        user: {
          email: data.email || '',
          phone: data.phone || '',
          firstName: oaiName.split(/\s+/)[0] || '',
          lastName: oaiName.split(/\s+/).slice(1).join(' '),
          oppref: oaiUtms.oppref || '',
          ip: client_ip,
          userAgent: client_user_agent,
          country: 'CH',
        },
      }).catch((e: any) => console.error('[OAI-ADS Lead] Fehler:', e?.message || e));
    }

    return new Response(JSON.stringify(liveLink ? { ok: true, liveLink } : { ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('Sheets API Fehler:', err?.message || err);
    return new Response(JSON.stringify({ error: 'Interner Fehler' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
