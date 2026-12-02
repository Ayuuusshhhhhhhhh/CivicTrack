import type { Request, Response } from 'express';
import * as adminService from '../services/admin.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import type { AnalyticsQuery } from '../validators/admin.validators.js';

export async function stats(_req: Request, res: Response) {
  sendSuccess(res, { stats: await adminService.getStats() });
}

export async function analytics(req: Request, res: Response) {
  const analytics = await adminService.getAnalytics(req.query as unknown as AnalyticsQuery);
  sendSuccess(res, { analytics });
}
