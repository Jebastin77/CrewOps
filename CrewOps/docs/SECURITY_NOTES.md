# Security Notes

- Secrets live only in git-ignored env files (`backend/src/config/config.env`, `frontend/.env`).
- `WEBHOOK_API_KEY` is never sent to the browser. The simulator calls `/api/demo/alerts`, which builds the
  payload on the server from a preset id.
- Passwords are hashed with bcrypt (cost 12). Login uses a dummy hash comparison for unknown emails so response time does not reveal which accounts exist.
- JWTs are HS256, verified with an explicit algorithm allowlist, and expire according to `JWT_EXPIRES_IN`.
- Assignment and comment authorship always come from `req.user`. Client-supplied assignees are rejected (422).
- Webhook keys are compared with `crypto.timingSafeEqual` over SHA-256 digests.
- Helmet, CORS limited to `CLIENT_ORIGIN`, a 10 kb JSON body limit, and rate limiting on login and registration (disabled only under NODE_ENV=test).
- Error responses never include stack traces outside `NODE_ENV=development`, and do not echo submitted keys, values or connection strings.
- No credentials are ever placed in frontend environment variables or the browser bundle. The demo account uses the normal login endpoint with a password the developer chooses; it is development-only and must not reuse a real password.
- Limitations: no CSRF protection is needed because auth uses a bearer header, not cookies. Tokens are stored in localStorage, which is exposed to XSS. A httpOnly cookie design would be stronger. No refresh tokens or token revocation are implemented.
