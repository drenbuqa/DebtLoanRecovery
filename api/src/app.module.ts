import { Module, Controller, Get } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Public } from './auth/public.decorator';

@Controller('health')
export class HealthController {
  @Get()
  @Public()
  check() { return { status: 'ok' }; }

}
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { SchedulerModule } from './scheduler/scheduler.module';
import { ReportsModule } from './reports/reports.module';
import { ImportModule } from './import/import.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CasesModule } from './cases/cases.module';
import { ActivitiesModule } from './activities/activities.module';
import { PaymentsModule } from './payments/payments.module';
import { AgreementsModule } from './agreements/agreements.module';
import { LegalModule } from './legal/legal.module';
import { InstitutionsModule } from './institutions/institutions.module';
import { OfficesModule } from './offices/offices.module';
import { PerformanceModule } from './performance/performance.module';
import { DocumentsModule } from './documents/documents.module';
import { AuditModule } from './audit/audit.module';
import { StorageModule } from './storage/storage.module';
import { LeaveModule } from './leave/leave.module';
import { NotificationModule } from './notifications/notification.module';
import { HrDocumentsModule } from './hr-documents/hr-documents.module';
import { ConfidentialityModule } from './confidentiality/confidentiality.module';
import { MonitoringModule } from './monitoring/monitoring.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';

@Module({
  controllers: [HealthController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    CasesModule,
    ActivitiesModule,
    PaymentsModule,
    AgreementsModule,
    LegalModule,
    InstitutionsModule,
    OfficesModule,
    PerformanceModule,
    DocumentsModule,
    AuditModule,
    StorageModule,
    SchedulerModule,
    ReportsModule,
    ImportModule,
    LeaveModule,
    NotificationModule,
    HrDocumentsModule,
    ConfidentialityModule,
    MonitoringModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
