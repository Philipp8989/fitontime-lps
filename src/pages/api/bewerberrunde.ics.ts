import type { APIRoute } from 'astro';
import { buildRundeIcs } from '../../lib/bewerberrunde';

// Kalender-Eintrag Bewerberrunde FoT Sales Accelerator. Verlinkt von der Danke-Seite und aus der Bestätigungsmail.
export const GET: APIRoute = () =>
  new Response(buildRundeIcs(), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="bewerberrunde-fitontime.ics"',
      'Cache-Control': 'public, max-age=300',
    },
  });
