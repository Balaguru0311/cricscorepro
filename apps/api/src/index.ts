// Where Cloudflare starts the server. Only /api/ addresses reach it (see wrangler.jsonc).
import { handle } from './app';
import type { Env } from './d1';
import { googleKeys } from './google';

export { LiveRoom } from './room';

export default {
  fetch: (request: Request, env: Env) => handle(request, env, googleKeys),
};
