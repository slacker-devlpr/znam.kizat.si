// Vercel serverless funkcija (catch-all za /api/*).
import { handleApi } from '../server/handle.js';

// Daljši čas izvajanja za počasne AI klice (tutor, slike).
export const config = { maxDuration: 60 };

export default function handler(req, res) {
  return handleApi(req, res);
}
