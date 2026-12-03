import type { Request, Response } from 'express';
import { requireUser } from '../middleware/auth.js';
import * as adminService from '../services/admin.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import type { AnalyticsQuery } from '../validators/admin.validators.js';

export async function stats(req: Request, res: Response) {
  sendSuccess(res, { stats: await adminService.getStats(requireUser(req)) });
}

export async function analytics(req: Request, res: Response) {
  const analytics = await adminService.getAnalytics(
    req.query as unknown as AnalyticsQuery,
    requireUser(req),
  );
  sendSuccess(res, { analytics });
}
