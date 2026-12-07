import { setTimeout as pause } from 'node:timers/promises';

// Request-local recovery for read-only model calls. Output validation remains in each workflow.
// Retry only before any stream text escaped, and only once within a shared request budget.
export function agentFailureCode(error) {
  if(error?.name==='AbortError')return 'cancelled';
  if(error?.name==='TimeoutError')return 'timeout';
  if(error?.code==='UPSTREAM_FAILED')return 'upstream_failed';
  if(error?.code==='TOOL_BUDGET')return 'tool_budget';
  switch(error?.message){
    case 'Unsupported number': return 'unsupported_number';
    case 'Unknown citation': return 'unknown_citation';
    case 'Missing legend boundary': return 'missing_legend_boundary';
    case 'Unsupported claim': return 'unsupported_claim';
    case 'Repetitive advice phrasing': return 'repetitive_advice';
    case 'Invalid selection': return 'invalid_selection';
    default: return error instanceof SyntaxError?'invalid_json':'invalid_response';
  }
}

export function resilientAgentProviders(providers, { signal, onMetric = () => {}, now = Date.now, budgetMs = 55000, maxRetries = 2 } = {}) {
  const started = now();
  let retries = 0;
  const wrap = method => async (messages, options = {}) => {
    let emitted = false;
      const defaults = method === 'generate' || method === 'verifyEvidence' ? 12000 : 30000;
    const timeout = options.timeoutMs ?? defaults;
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const remaining = budgetMs - (now() - started);
      // Preserve the normal provider timeout; only recovery spends the remaining budget.
      const callOptions = { ...options, ...(attempt ? { timeoutMs: Math.min(timeout, remaining) } : {}) };
      if (method === 'generateStream') callOptions.onDelta = delta => {
        signal?.throwIfAborted();
        if (typeof delta === 'string' && delta) emitted = true;
        options.onDelta?.(delta);
      };
      try { return await providers[method](messages, callOptions); }
      catch (error) {
        signal?.throwIfAborted();
        if (error?.code !== 'UPSTREAM_FAILED' || emitted || attempt || retries >= maxRetries || budgetMs - (now() - started) < 2000) throw error;
        retries++;
        onMetric({ operation: 'agent_recovery', method, status: 'retrying', attempt: retries });
        await pause(200, undefined, { signal });
        signal?.throwIfAborted();
        if(budgetMs - (now() - started) < 2000)throw error;
      }
    }
  };
  return { ...providers,
    ...(typeof providers.generate === 'function' ? { generate: wrap('generate') } : {}),
    ...(typeof providers.verifyEvidence === 'function' ? { verifyEvidence: wrap('verifyEvidence') } : {}),
    ...(typeof providers.generateStream === 'function' ? { generateStream: wrap('generateStream') } : {}),
  };
}
