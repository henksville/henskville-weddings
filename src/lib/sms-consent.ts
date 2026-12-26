// The exact words a guest agrees to before we text them. Shown on the RSVP form and as an inactive example on the SMS
// terms page, and saved with each guest's agreement. If the wording changes, update the Twilio registration too: its
// picture and description must match.
import { PLATFORM } from "./platform.ts";

export const smsConsentText = (couple: string) =>
  `Yes, text me about ${couple}'s wedding: my entry pass, event reminders, and changes to times or places. ` +
  `Texts are sent by ${PLATFORM.brand} on behalf of ${couple}. Message frequency varies. Msg & data rates may apply. ` +
  "Reply STOP to opt out or HELP for help.";
