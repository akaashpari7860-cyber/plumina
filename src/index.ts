import { app } from './app';
import { runDailyCurator } from './lib/daily-curator';
import type { AppBindings } from './types/app';

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> {
    return app.fetch(request, env as AppBindings, ctx);
  },

  scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): void {
    ctx.waitUntil(runDailyCurator(env as AppBindings, { trigger: controller.cron }));
  },
} satisfies ExportedHandler<Env>;
