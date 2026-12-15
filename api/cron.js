// GET|POST /api/cron: daily newsletter editions, welcomes, reminders and sending (Vercel Cron, GitHub workflow, admin).
import { createCronHandler } from '../lib/jobs.js';
export default createCronHandler();
