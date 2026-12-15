// POST /api/newsletter (subscription), and the links of the newsletter emails: ?a=confirm, ?a=prefs, ?a=go
import { createNewsletterHandler } from '../lib/handlers.js';
export default createNewsletterHandler();
