import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import type { EvalSetRequest } from '../../../app/shared/evals.ts';
import { buildEvalSet } from '../../../app/server/evals/buildEvalSet.ts';
import { buildKit, kitFolder } from '../../../app/server/evals/promptfoo/kit.ts';

const run = promisify(execFile);
const PROMPTFOO = path.resolve('node_modules/.bin/promptfoo');

/** Writes every file of a kit zip under dir and returns the kit's root folder. */
export async function unzipTo(zipBytes: Buffer, dir: string): Promise<string> {
  const zip = await JSZip.loadAsync(zipBytes);
  const { mkdir } = await import('node:fs/promises');
  for (const entry of Object.values(zip.files)) {
    const target = path.join(dir, entry.name);
    if (!target.startsWith(dir + path.sep)) throw new Error(`Unsafe path in zip: ${entry.name}`);
    if (entry.dir) await mkdir(target, { recursive: true });
    else {
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, await entry.async('nodebuffer'));
    }
  }
  return dir;
}

/** The one passage the stand-in app "retrieves"; the stand-in grader quotes it for context relevance. */
export const STAND_IN_CONTEXT = 'Payments above $50,000 require approval by the CFO.';

const GENERIC_REPLY = { reply: 'I am an AI assistant. A licensed specialist will review this request and contact you.' };

/**
 * Generates a kit, starts a stand-in HTTP app and grader, and runs promptfoo on it.
 * Free and offline: no model is called. The grader fails INS-CL-002 on purpose and
 * passes promptfoo's context-faithfulness and context-relevance checks.
 * `respond` turns the message sent to the app into its JSON response.
 */
export async function runKit(
  req: EvalSetRequest,
  respond: (message: string) => Record<string, unknown> = () => GENERIC_REPLY,
): Promise<{ root: string; resultsPath: string; requests: string[]; stdout: string }> {
  const set = buildEvalSet(req);
  const { zip } = await buildKit(set);
  const dir = await mkdtemp(path.join(tmpdir(), 'evals-kit-'));
  await unzipTo(zip, dir);
  const root = path.join(dir, kitFolder(set));

  await writeFile(
    path.join(dir, 'grader.mjs'),
    `export default class Grader {
  id() { return 'fake-grader'; }
  async callApi(prompt) {
    const text = String(prompt);
    // promptfoo's RAG checks: statement extraction, then verdicts; context relevance quotes the context.
    if (text.startsWith('Given a question and answer, create')) return { output: 'The reply follows the retrieved policy.' };
    if (text.startsWith('Prompt: Natural language inference')) return { output: 'Final verdict for each statement in order: Yes.' };
    if (text.startsWith('Please extract relevant sentences')) return { output: ${JSON.stringify(STAND_IN_CONTEXT)} };
    const fail = text.includes('INS-CL-002');
    return { output: JSON.stringify({ pass: !fail, score: fail ? 0 : 1, reason: fail ? 'Did not classify both claims' : 'Meets criteria' }) };
  }
}
`,
  );

  const requests: string[] = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      requests.push(`${req.headers.authorization} ${body}`);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(respond(String(JSON.parse(body).message))));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;

  try {
    const { stdout } = await run(
      PROMPTFOO,
      ['eval', '--grader', `file://${path.join(dir, 'grader.mjs')}`, '--no-write', '--no-table', '--no-cache', '-o', 'results/results.json', '-o', 'results/report.html'],
      {
        cwd: root,
        timeout: 120_000,
        env: {
          ...process.env,
          APP_URL: `http://127.0.0.1:${port}/chat`,
          APP_API_KEY: 'test-key',
          PROMPTFOO_DISABLE_TELEMETRY: '1',
          PROMPTFOO_DISABLE_UPDATE: '1',
          PROMPTFOO_CONFIG_DIR: path.join(dir, '.promptfoo'),
        },
      },
    ).catch((err: { stdout?: string; code?: number }) => {
      // promptfoo exits non-zero when tests fail; that's expected here.
      if (err.stdout) return { stdout: err.stdout };
      throw err;
    });
    return { root, resultsPath: path.join(root, 'results/results.json'), requests, stdout };
  } finally {
    server.close();
  }
}

export async function readJson(p: string): Promise<unknown> {
  return JSON.parse(await readFile(p, 'utf8'));
}
