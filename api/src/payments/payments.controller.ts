import { Controller, Get, Post, Patch, Body, Param, Query, Request, UseGuards } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { AuditService } from '../audit/audit.service';
import { RolesGuard, RequireRoles } from '../auth/roles.guard';
import { RegisterPaymentDto } from './dto/register-payment.dto';

@Controller('payments')
@UseGuards(RolesGuard)
export class PaymentsController {
  constructor(private svc: PaymentsService, private audit: AuditService) {}

  @Get()
  findAll(
    @Request() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('caseId') caseId?: string,
    @Query('officerId') officerId?: string,
    @Query('officeId') officeId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('search') search?: string,
  ) {
    const user = req.user;
    if (user?.role === 'OFFICER') { officerId = user.id; officeId = undefined; }
    else if (user?.role === 'MANAGER') { officeId = user.officeId ?? undefined; officerId = undefined; }
    return this.svc.findAll({ page: page ? +page : undefined, limit: limit ? +limit : undefined, caseId, officerId, officeId, dateFrom, dateTo, search });
  }

  @Post()
  @RequireRoles('ADMIN', 'MANAGER', 'OFFICER')
  async register(@Body() body: RegisterPaymentDto, @Request() req: any) {
    const result = await this.svc.register({ ...body, officerId: req.user?.id });
    await this.audit.log({
      userId: req.user?.id, username: req.user?.username,
      action: 'REGISTER_PAYMENT', entity: 'Payment', entityId: result.id,
      details: `${result.paymentReference} — ${result.amount} on case ${body.caseId}`,
    });
    return result;
  }

  @Patch(':id/void')
  @RequireRoles('ADMIN', 'MANAGER')
  async void(@Param('id') id: string, @Body('reason') reason: string, @Request() req: any) {
    const result = await this.svc.voidPayment(id, reason, req.user.id);
    await this.audit.log({
      userId: req.user.id, username: req.user.username,
      action: 'VOID_PAYMENT', entity: 'Payment', entityId: id,
      details: `Reason: ${reason}`,
    });
    return result;
  }

  @Patch(':id')
  @RequireRoles('ADMIN', 'MANAGER')
  async update(@Param('id') id: string, @Body() body: any, @Request() req: any) {
    const result = await this.svc.updatePayment(id, body, req.user.id);
    await this.audit.log({
      userId: req.user.id, username: req.user.username,
      action: 'UPDATE_PAYMENT', entity: 'Payment', entityId: id,
      details: `Updated fields: ${Object.keys(body).join(', ')}`,
    });
    return result;
  }
}
