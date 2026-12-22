import { Controller, Get, Param, Query, Request, UseGuards, ForbiddenException } from '@nestjs/common';
import { MonitoringService } from './monitoring.service';
import { RolesGuard, RequireRoles } from '../auth/roles.guard';

@Controller('monitoring')
@UseGuards(RolesGuard)
@RequireRoles('ADMIN', 'MANAGER')
export class MonitoringController {
  constructor(private svc: MonitoringService) {}

  /** Managers only see the officers of their own office. */
  private async assertMayView(user: any, officerId: string) {
    if (user?.role !== 'MANAGER') return;
    if (!(await this.svc.isInOffice(officerId, user.officeId))) {
      throw new ForbiddenException('Mund të shihni vetëm oficerët e zyrës suaj');
    }
  }

  @Get('officers')
  officers(@Request() req: any, @Query('officeId') officeId?: string) {
    const user = req.user;
    if (user?.role === 'MANAGER') officeId = user.officeId ?? undefined;
    return this.svc.officerList({ officeId });
  }

  @Get('officers/:id')
  async officerDetail(@Request() req: any, @Param('id') id: string) {
    await this.assertMayView(req.user, id);
    return this.svc.officerDetail(id);
  }

  /** The officer's clients — exactly the Klientët page's list, limited to this officer. */
  @Get('officers/:id/cases')
  async officerCases(@Request() req: any, @Param('id') id: string, @Query() q: any) {
    await this.assertMayView(req.user, id);
    return this.svc.officerCases(id, q);
  }

  @Get('officers/:id/activities')
  async officerActivities(@Request() req: any, @Param('id') id: string, @Query() q: any) {
    await this.assertMayView(req.user, id);
    return this.svc.officerActivities(id, q);
  }
}
