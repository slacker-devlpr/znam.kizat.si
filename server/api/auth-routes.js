import {
  normalizeEmail,
  getUserWithTokens,
  createVerificationCode,
  verifyCode,
  completeRegistration,
  login,
  changePassword,
  requestPasswordReset,
  resetPassword,
  deleteAccount,
  deleteSession,
  rateLimit,
  claimInstallPrompt,
} from '../accounts/users.js';
import { listDecks } from '../database/db.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../accounts/mail.js';
import {
  readJson,
  sendJson,
  sendError,
  clientIp,
  appBaseUrl,
  setSessionCookie,
  clearSessionCookie,
  getSessionToken,
} from './http.js';
import { RATE } from './rate-limits.js';

export async function handlePublicAuthRoutes({ req, res, seg, method }) {
  if (seg[0] !== 'auth' || seg.length !== 2 || method !== 'POST') return false;

  if (seg[1] === 'register') {
    const body = await readJson(req);
    const ip = clientIp(req);
    const normalized = normalizeEmail(body.email);
    await rateLimit(`reg:ip:${ip}`, RATE.registerIp);
    await rateLimit(`reg:em:${normalized}`, RATE.registerEmail);
    let verification;
    try {
      verification = await createVerificationCode(body.email);
    } catch (err) {
      if (err.status === 409 || err.status === 403 || err.status === 429) {
        sendJson(res, 200, { ok: true });
        return true;
      }
      throw err;
    }
    const { email, code } = verification;
    try {
      await sendVerificationEmail(email, code);
    } catch (err) {
      console.error('E-pošte ni bilo mogoče poslati:', err);
      sendError(res, 502, 'Potrditvene kode ni bilo mogoče poslati. Poskusi znova čez trenutek.');
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (seg[1] === 'verify') {
    const body = await readJson(req);
    const normalized = normalizeEmail(body.email);
    await rateLimit(`verify:ip:${clientIp(req)}`, RATE.verifyIp);
    await rateLimit(`verify:em:${normalized}`, RATE.verifyEmail);
    const result = await verifyCode(body.email, body.code);
    sendJson(res, 200, {
      ok: true,
      email: result.email,
      registrationToken: result.registrationToken,
    });
    return true;
  }

  if (seg[1] === 'complete') {
    const body = await readJson(req);
    const result = await completeRegistration(body.registrationToken, body.password);
    setSessionCookie(req, res, result.token);
    sendJson(res, 200, { user: result.user });
    return true;
  }

  if (seg[1] === 'login') {
    const body = await readJson(req);
    const normalized = normalizeEmail(body.email);
    await rateLimit(`login:ip:${clientIp(req)}`, RATE.loginIp);
    await rateLimit(`login:em:${normalized}`, RATE.loginEmail);
    const result = await login(body.email, body.password);
    setSessionCookie(req, res, result.token);
    sendJson(res, 200, { user: result.user });
    return true;
  }

  if (seg[1] === 'logout') {
    const token = getSessionToken(req);
    if (token) await deleteSession(token);
    clearSessionCookie(req, res);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (seg[1] === 'forgot-password') {
    const body = await readJson(req);
    const normalized = normalizeEmail(body.email);
    await rateLimit(`forgot:ip:${clientIp(req)}`, RATE.forgotIp);
    await rateLimit(`forgot:em:${normalized}`, RATE.forgotEmail);
    const result = await requestPasswordReset(body.email);
    if (result) {
      try {
        const resetUrl = `${appBaseUrl(req)}/?reset=${encodeURIComponent(result.token)}`;
        await sendPasswordResetEmail(result.email, resetUrl);
      } catch (err) {
        console.error('E-pošte za ponastavitev gesla ni bilo mogoče poslati:', err);
      }
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (seg[1] === 'reset-password') {
    const body = await readJson(req);
    await rateLimit(`reset:ip:${clientIp(req)}`, RATE.resetIp);
    const result = await resetPassword(body.token, body.password);
    setSessionCookie(req, res, result.token);
    sendJson(res, 200, { user: result.user });
    return true;
  }

  return false;
}

export async function handleAccountRoutes({ req, res, seg, method, user }) {
  if (seg[0] === 'boot' && method === 'GET') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const [profile, decks] = await Promise.all([
      getUserWithTokens(user.id),
      listDecks(user.id),
    ]);
    sendJson(res, 200, {
      user: profile
        ? {
            email: profile.email,
            tokens: profile.tokens,
            nextTopUpHours: profile.nextTopUpHours,
          }
        : null,
      decks,
    });
    return true;
  }

  if (seg[0] === 'me' && seg[1] === 'install-prompt' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const show = await claimInstallPrompt(user.id);
    sendJson(res, 200, { show });
    return true;
  }

  if (seg[0] === 'me' && method === 'GET') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const profile = await getUserWithTokens(user.id);
    sendJson(res, 200, {
      user: {
        email: profile.email,
        tokens: profile.tokens,
        nextTopUpHours: profile.nextTopUpHours,
      },
    });
    return true;
  }

  if (seg[0] === 'auth' && seg[1] === 'change-password' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    await rateLimit(`password:user:${user.id}`, RATE.passwordAttempt);
    await rateLimit(`password:ip:${clientIp(req)}`, RATE.passwordIp);
    const body = await readJson(req);
    const result = await changePassword(user.id, body.currentPassword, body.newPassword);
    setSessionCookie(req, res, result.token);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (seg[0] === 'auth' && seg[1] === 'delete' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    await rateLimit(`password:user:${user.id}`, RATE.passwordAttempt);
    await rateLimit(`password:ip:${clientIp(req)}`, RATE.passwordIp);
    const body = await readJson(req);
    await deleteAccount(user.id, body.password);
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}
