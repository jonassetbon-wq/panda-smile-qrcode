import { json, readToken, readAll, people } from "./lib/common.mjs";
import { attendees, WEBINAR, WEBINARS } from "./lib/webinar.mjs";
import { GAMES, readState } from "./lib/noel.mjs";
import { GALETTE } from "./lib/galette.mjs";

// Toutes les données brutes pour le tableau de bord. Réservé à l'administrateur.
export default async (req) => {
  const tok = await readToken(req);
  if (!tok?.admin) return json({ error: "Accès réservé" }, 401);
  const [scans, events, leads, logins, webi, webiEvents, noel, noelEvents, noelState, noelA, noelAEvents, noelAState, galette, galetteEvents] = await Promise.all([readAll("scans"), readAll("events"), readAll("leads"), readAll("logins"), readAll("webi"), readAll("webievents"), readAll("noel"), readAll("noelevents"), readState(GAMES.m), readAll("noela"), readAll("noelaevents"), readState(GAMES.a), readAll("galette"), readAll("galetteevents")]);
  return json({
    generatedAt: new Date().toISOString(),
    people: people.map(({ id, label, fullName }) => ({ id, label, fullName })),
    scans, events, leads, logins,
    webinar: { ...WEBINAR, attendees }, webinars: WEBINARS, webi, webiEvents,
    noelGame: GAMES.m, noel, noelEvents, noelState, // Noël M (Melun)
    noelGames: GAMES, noelA, noelAEvents, noelAState, // Noël A (Auxerre)
    galetteEvent: GALETTE, galette, galetteEvents,
  });
};

export const config = { path: "/api/admin/data" };
