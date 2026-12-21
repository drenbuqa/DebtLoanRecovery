import { Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { PerformanceService } from './performance.service';
import { RolesGuard, RequireRoles } from '../auth/roles.guard';

@Controller('performance')
@UseGuards(RolesGuard)
export class PerformanceController {
  constructor(private svc: PerformanceService) {}

  @Get('officers')
  officers(@Query() q: any, @Req() req: any) {
    const user = req.user;
    let { officerId, officeId } = q;
    // Officer sees only their own performance
    if (user?.role === 'OFFICER') { officerId = user.id; officeId = undefined; }
    else if (user?.role === 'MANAGER' && !officeId) { officeId = user.officeId; }
    return this.svc.officerStats({ from: q.from, to: q.to, officeId, officerId });
  }

  @Get('offices')
  offices(@Query() q: any) {
    return this.svc.officeStats({ from: q.from, to: q.to });
  }

  @Get('institutions')
  institutions(@Query() q: any, @Req() req: any) {
    const user = req.user;
    let officerId: string | undefined;
    let officeId: string | undefined = q.officeId;
    if (user?.role === 'OFFICER') { officerId = user.id; }
    else if (user?.role === 'MANAGER' && !officeId) { officeId = user.officeId; }
    return this.svc.institutionStats({ from: q.from, to: q.to, institutionId: q.institutionId, officerId, officeId });
  }

  @Get('activity-breakdown')
  activityBreakdown(@Query() q: any, @Req() req: any) {
    const user = req.user;
    let { officerId, officeId } = q;
    if (user?.role === 'OFFICER') { officerId = user.id; officeId = undefined; }
    else if (user?.role === 'MANAGER' && !officeId) { officeId = user.officeId; }
    return this.svc.activityBreakdown({ from: q.from, to: q.to, officeId, officerId });
  }

  @Get('promise-fulfillment')
  promiseFulfillment(@Query() q: any, @Req() req: any) {
    const user = req.user;
    let { officerId, officeId } = q;
    if (user?.role === 'OFFICER') { officerId = user.id; officeId = undefined; }
    else if (user?.role === 'MANAGER' && !officeId) { officeId = user.officeId; }
    return this.svc.promiseFulfillment({ from: q.from, to: q.to, officeId, officerId });
  }


  // ── Charts ────────────────────────────────────────────────────────────────

  /** Collections + number of payments per month (last 12). Officer/manager can switch own ↔ all of DLR. */
  @Get('monthly-series')
  monthlySeries(@Query() q: any, @Req() req: any) {
    const user = req.user;
    let officerId: string | undefined;
    let officeId: string | undefined = q.officeId;
    const wantsAll = q.scope === 'all';
    if (user?.role === 'OFFICER') { officerId = wantsAll ? undefined : user.id; officeId = undefined; }
    else if (user?.role === 'MANAGER') { officeId = wantsAll ? undefined : (user.officeId ?? undefined); }
    return this.svc.monthlySeries({ officerId, officeId, months: q.months ? +q.months : 12 });
  }

  /** Every officer of DLR with collections and activities for a period, default this month (visible to everybody). */
  @Get('team-month')
  teamMonth(@Query() q: any) {
    return this.svc.teamMonth({ from: q.from, to: q.to });
  }

  /** Clients whose follow-up / promise / late / failed date has passed — scoped to the user. */
  @Get('overdue-monitor')
  overdueMonitor(@Query() q: any, @Req() req: any) {
    const { officerId, officeId } = this.scopeOf(q, req.user);
    return this.svc.overdueMonitor({ officerId, officeId });
  }

  /** Clients grouped by payment history and how many of them paid this month — scoped to the user. */
  @Get('payment-history')
  paymentHistory(@Query() q: any, @Req() req: any) {
    const { officerId, officeId } = this.scopeOf(q, req.user);
    return this.svc.paymentHistory({ officerId, officeId });
  }

  private scopeOf(q: any, user: any): { officerId?: string; officeId?: string } {
    if (user?.role === 'OFFICER') return { officerId: user.id };
    if (user?.role === 'MANAGER') return { officeId: user.officeId ?? undefined };
    return { officeId: q.officeId || undefined };
  }
}
