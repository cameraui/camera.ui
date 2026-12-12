import { AutomationsService } from '../../api/services/automations.service.js';
import { inject } from '../../container.js';

import type { ActionContext } from './types.js';

export async function actionAutomation(ctx: ActionContext, data: Record<string, unknown>): Promise<void> {
  const automationId = data.automationId as string;
  if (data.mode === 'enable' || data.mode === 'disable') {
    await new AutomationsService().setEnabled(automationId, data.mode === 'enable');
    return;
  }

  const inputs: Record<string, string> = {};
  for (const { key, value } of (data.inputs as { key: string; value: string }[]) ?? []) {
    if (key) inputs[key] = ctx.resolve(value ?? '');
  }

  const run = inject('automationEngine').callAutomation(automationId, inputs, ctx.chain);
  if (!data.wait) {
    run.catch((error: unknown) => ctx.logger.debug(`Automation "${ctx.flowName}": called automation failed: ${error instanceof Error ? error.message : String(error)}`));
    return;
  }

  const output = await run;
  ctx.variables.set('automation.output', JSON.stringify(output));
  for (const [key, value] of Object.entries(output)) {
    // output labels are free text, a variable name takes letters, digits and _
    ctx.variables.set(`automation.output.${key.replace(/\W+/g, '_')}`, value);
  }
}
