import { Controller, Get, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ReportsService } from './reports.service';
import { RolesGuard, RequireRoles } from '../auth/roles.guard';

@Controller('reports')
@UseGuards(RolesGuard)
@RequireRoles('ADMIN', 'MANAGER', 'OFFICER', 'VIEWER')
export class ReportsController {
  constructor(private svc: ReportsService) {}

  /**
   * Whose data a download may contain. Officers: their own. Managers: their whole office by default, or one person
   * of that office (themselves or an officer) when they pick one — never more. Admins and viewers: whatever they ask for.
   */
  private async scopeFor(user: any, officeId?: string, officerId?: string): Promise<{ officeId?: string; officerId?: string }> {
    if (user?.role === 'OFFICER') return { officerId: user.id };
    if (user?.role !== 'MANAGER') return { officeId, officerId };
    const picked = await this.svc.pickedOfficer(user, officerId);
    return picked ? { officerId: picked } : { officeId: user.officeId ?? undefined };
  }

  @Get('case/:id/pdf')
  caseDetail(@Param('id') id: string, @Res() res: Response) {
    return this.svc.caseDetailPdf(id, res);
  }

  @Get('portfolio/pdf')
  portfolio(@Query('officeId') rawOfficeId: string, @Query('status') status: string, @Req() req: Request, @Res() res: Response) {
    const user = (req as any).user;
    let officeId: string | undefined = rawOfficeId;
    let officerId: string | undefined;
    if (user?.role === 'OFFICER') { officerId = user.id; officeId = undefined; }
    else if (user?.role === 'MANAGER') { officeId = user.officeId; }
    return this.svc.portfolioPdf({ officeId, officerId, status }, res);
  }

  @Get('payments/csv')
  paymentsCsv(
    @Query('dateFrom') dateFrom: string,
    @Query('dateTo') dateTo: string,
    @Query('officeId') rawOfficeId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = (req as any).user;
    let officeId: string | undefined = rawOfficeId;
    let officerId: string | undefined;
    if (user?.role === 'OFFICER') { officerId = user.id; officeId = undefined; }
    else if (user?.role === 'MANAGER') { officeId = user.officeId; }
    return this.svc.paymentsCsv({ dateFrom, dateTo, officeId, officerId }, res);
  }

  @Get('activities/csv')
  async activitiesCsv(
    @Query('dateFrom') dateFrom: string,
    @Query('dateTo') dateTo: string,
    @Query('officeId') rawOfficeId: string,
    @Query('officerId') rawOfficerId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, rawOfficeId, rawOfficerId);
    return this.svc.activitiesCsv({ dateFrom, dateTo, officeId, officerId }, res);
  }

  @Get('case-status/xlsx')
  async caseStatusXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.caseStatusXlsx({ officerId, officeId, dateFrom: q.dateFrom, dateTo: q.dateTo }, res);
  }

  @Get('collections/xlsx')
  async collectionsXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.collectionsXlsx({ officerId, officeId, dateFrom: q.dateFrom, dateTo: q.dateTo }, res);
  }

  @Get('agreement-status/xlsx')
  async agreementStatusXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.agreementStatusXlsx({ officerId, officeId, status: q.status, dateFrom: q.dateFrom, dateTo: q.dateTo }, res);
  }

  @Get('overdue-installments/xlsx')
  async overdueInstallmentsXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.overdueInstallmentsXlsx({ officerId, officeId, dateFrom: q.dateFrom, dateTo: q.dateTo }, res);
  }

  @Get('legal-cases/xlsx')
  async legalCasesXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.legalCasesXlsx({ officerId, officeId, dateFrom: q.dateFrom, dateTo: q.dateTo }, res);
  }

  @Get('activity-log/xlsx')
  async activityLogXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.activityLogXlsx({ officerId, officeId, dateFrom: q.dateFrom, dateTo: q.dateTo }, res);
  }

  @Get('overdue-clients/xlsx')
  async overdueClientsXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.overdueClientsXlsx({ officerId, officeId }, res);
  }

  @Get('promises/xlsx')
  async promisesXlsx(@Query() q: any, @Req() req: Request, @Res() res: Response) {
    const { officeId, officerId } = await this.scopeFor((req as any).user, q.officeId, q.officerId);
    return this.svc.promisesXlsx({ officerId, officeId, dateFrom: q.dateFrom, dateTo: q.dateTo, status: q.status }, res);
  }
}
