// KI-Plan (/plan/): erstellt aus den Quiz-Antworten den persönlichen Plan und hängt danach
// eine Setter-Notiz (Einstieg, Kernproblem, Fragen, Einwand, was sie bekommen hat) an den HubSpot-Kontakt.
// Der Lead selbst (Sheet, Dashboard, HubSpot-Kontakt, Meta) läuft vorher über /api/sheets mit lp_slug "ki-plan".
//
// Ans Modell gehen nur die Antworten, nie Name, E-Mail oder Telefon (lib/ki-plan.ts).
// Fällt das Modell aus oder liefert ein ungültiges Format, kommt der Ersatzplan, damit niemand leer ausgeht.
import type { APIRoute } from 'astro';
import Anthropic from '@anthropic-ai/sdk';
import { waitUntil } from '@vercel/functions';
import { isValidEmail } from '../../lib/leadValidation';
import { addHubspotNote, findHubspotContactId } from '../../lib/hubspot';
import { pruefeAntworten, istPlan, saeubern, ersatzPlan, setterNotiz, SYSTEM, nutzerText, PLAN_SCHEMA, prio, type Plan, type Antworten } from '../../lib/ki-plan';

export const prerender = false;

const ERLAUBT = /^https:\/\/(go\.abnehmen-ohne-stress\.ch|[a-z0-9-]+\.vercel\.app)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function erstelle(a: Antworten): Promise<{ plan: Plan; quelle: 'ki' | 'ersatz' }> {
  const key = import.meta.env.ANTHROPIC_API_KEY;
  if (!key) { console.error('[ki-plan] ANTHROPIC_API_KEY fehlt'); return { plan: ersatzPlan(a), quelle: 'ersatz' }; }
  const client = new Anthropic({ apiKey: key, timeout: 50_000, maxRetries: 2 });
  try {
    const res: any = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 6000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: PLAN_SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: nutzerText(a) }],
    } as any);
    if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') {
      console.error('[ki-plan] Modell stoppte mit', res.stop_reason, res.stop_details?.category || '');
      return { plan: ersatzPlan(a), quelle: 'ersatz' };
    }
    const text = (res.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    const plan = saeubern(JSON.parse(text));
    if (!istPlan(plan)) { console.error('[ki-plan] Format ungültig', text.slice(0, 300)); return { plan: ersatzPlan(a), quelle: 'ersatz' }; }
    return { plan, quelle: 'ki' };
  } catch (e: any) {
    if (e instanceof Anthropic.RateLimitError) console.error('[ki-plan] Rate-Limit');
    else if (e instanceof Anthropic.APIError) console.error('[ki-plan] API-Fehler', e.status, e.message);
    else console.error('[ki-plan] Fehler', e?.message || e);
    console.error('[ki-plan] Ersatzplan wegen Fehler', e?.name || '', e?.status || '');
    return { plan: ersatzPlan(a), quelle: 'ersatz' };
  }
}

// Notiz an den Kontakt. /api/sheets legt ihn per waitUntil an, darum bis zu 6 Versuche über rund 40 s.
async function notizAnHubspot(token: string, email: string, plan: Plan, a: Antworten, quelle: 'ki' | 'ersatz') {
  const warte = [0, 2000, 4000, 8000, 12000, 15000];
  for (const ms of warte) {
    if (ms) await new Promise((r) => setTimeout(r, ms));
    try {
      const id = await findHubspotContactId(token, email);
      if (!id) continue;
      await addHubspotNote(token, id, `KI-Plan für Setter (Priorität ${prio(a)})`, setterNotiz(plan, a, quelle));
      return;
    } catch (e: any) {
      console.error('[ki-plan] HubSpot-Notiz', e?.message || e);
    }
  }
  console.error('[ki-plan] HubSpot-Notiz FINAL FAIL, Kontakt nicht gefunden', email);
}

export const POST: APIRoute = async ({ request }) => {
  const origin = request.headers.get('origin') || '';
  if (origin && !ERLAUBT.test(origin)) return json({ error: 'Nicht erlaubt' }, 403);
  let body: any;
  try { body = await request.json(); } catch { return json({ error: 'Ungültige Anfrage' }, 400); }

  const a = pruefeAntworten(body?.answers);
  const email = String(body?.email || '').trim();
  if (!a) return json({ error: 'Antworten unvollständig' }, 400);

  // Vorschau ohne Lead (?vorschau=1 auf der Seite): Ersatzplan, kein Modell, kein HubSpot
  if (body?.vorschau === true) { const { setter: _s, ...vp } = ersatzPlan(a); return json({ plan: vp, quelle: 'ersatz' }); }
  if (!isValidEmail(email)) return json({ error: 'E-Mail fehlt' }, 400);

  const { plan, quelle } = await erstelle(a);

  const token = import.meta.env.HUBSPOT_TOKEN;
  if (token) waitUntil(notizAnHubspot(token, email, plan, a, quelle));
  else console.error('[ki-plan] HUBSPOT_TOKEN fehlt, Setter-Notiz nicht geschrieben');

  // Die Setter-Felder bleiben intern
  const { setter: _intern, ...fuerSie } = plan;
  return json({ plan: fuerSie, quelle });
};
