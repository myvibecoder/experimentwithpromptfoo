import { Router, type Request, type Response } from 'express';
import type { ErrorCode } from '../../shared/types.ts';
import { buildEvalSet, catalogInfo, catalogProblems, previewOf, validateRequest } from './buildEvalSet.ts';
import { allEvals, listDomainDefinitions } from './catalog/index.ts';
import { rateLimit } from '../rateLimit.ts';
import { buildWorkbook } from './workbook.ts';

/** Fails fast at startup if the catalog is malformed, rather than shipping a bad workbook. */
export function assertCatalogSound() {
  const problems = catalogProblems(allEvals(), listDomainDefinitions().flatMap((d) => d.useCases));
  if (problems.length > 0) throw new Error(`Eval catalog has problems:\n  ${problems.join('\n  ')}`);
}

function sendError(res: Response, status: number, code: ErrorCode, message: string) {
  res.status(status).json({ error: { code, message } });
}

// Generation is cheap but not free; cap it per client so one caller can't hog the CPU.
const generateLimit = rateLimit({ windowMs: 60_000, max: Number(process.env.GENERATE_RATE_LIMIT ?? 30) });

export const evalsRouter = Router();

evalsRouter.get('/catalog', (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json(catalogInfo());
});

evalsRouter.post('/preview', (req: Request, res: Response) => {
  const v = validateRequest(req.body);
  if (!v.ok) return sendError(res, 400, 'BAD_REQUEST', v.message);
  res.json(previewOf(buildEvalSet(v.value)));
});

evalsRouter.post('/generate', generateLimit, async (req: Request, res: Response) => {
  const v = validateRequest(req.body);
  if (!v.ok) return sendError(res, 400, 'BAD_REQUEST', v.message);
  try {
    const set = buildEvalSet(v.value);
    const file = await buildWorkbook(set);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${set.fileName}"; filename*=UTF-8''${encodeURIComponent(set.fileName)}`,
      'Content-Length': String(file.length),
      'Cache-Control': 'no-store',
      'X-Eval-Count': String(set.rows.length),
      'X-Catalog-Version': set.catalogVersion,
    });
    res.send(file);
  } catch (err) {
    console.error('generate failed:', err instanceof Error ? err.message : err);
    sendError(res, 500, 'INTERNAL', 'Could not build the workbook. Please try again.');
  }
});
