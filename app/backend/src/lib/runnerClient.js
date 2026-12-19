/**
 * Client for the isolated runner service (app/runner).
 * The API never executes learner code itself.
 */
export class RunnerUnavailableError extends Error {}

const REQUEST_TIMEOUT_MS = 70_000;

export async function runInRunner(payload) {
  let baseUrl = (process.env.RUNNER_URL || '').trim().replace(/\/+$/, '');
  // Render's private-network `hostport` has no scheme.
  if (baseUrl && !/^https?:\/\//.test(baseUrl)) baseUrl = `http://${baseUrl}`;
  const secret = process.env.RUNNER_SECRET || '';
  if (!baseUrl || !secret) {
    throw new RunnerUnavailableError(
      'The code runner is not configured. Set RUNNER_URL and RUNNER_SECRET (locally: `npm start` in app/runner).',
    );
  }

  let response;
  try {
    response = await fetch(`${baseUrl}/v1/exec`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new RunnerUnavailableError('The code runner is unreachable right now. Please try again shortly.');
  }

  const data = await response.json().catch(() => null);
  if (response.status === 503) throw new RunnerUnavailableError(data?.error || 'The code runner is busy. Try again in a moment.');
  if (!response.ok || !data) throw new Error(data?.error || `Runner responded with ${response.status}`);
  return data;
}
