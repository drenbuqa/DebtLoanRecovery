import {
  Controller, Post, Get, Delete, Param, Res, Request, Query, Body,
  UseInterceptors, UploadedFile,
  BadRequestException, NotFoundException, ForbiddenException, UseGuards, Inject,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { BULK_TYPES, BulkType, ImportService } from './import.service';
import { RolesGuard, RequireRoles } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { scanBuffer } from './clamscan';

// The content is checked when it is read; browsers disagree about MIME types
const fileInterceptor = () => FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/\.(xlsx|xls|csv)$/i.test(file.originalname)) cb(null, true);
    else cb(new BadRequestException('Vetëm dokumentë CSV ose Excel pranohen'), false);
  },
});

// Multer reads names as latin1; show ë/ç correctly in the history
const nameOf = (file: Express.Multer.File) => Buffer.from(file.originalname, 'latin1').toString('utf8');

@Controller('import')
@UseGuards(RolesGuard)
@RequireRoles('ADMIN')
export class ImportController {
  constructor(private svc: ImportService, private prisma: PrismaService) {}

  @Get('reference-data')
  async referenceData() {
    const [officers, institutions, cities, offices] = await Promise.all([
      this.prisma.user.findMany({
        where: { isActive: true, role: { in: ['OFFICER', 'MANAGER', 'ADMIN'] } },
        select: { id: true, userCode: true, fullName: true, role: true, office: { select: { name: true, code: true } } },
        orderBy: { userCode: 'asc' },
      }),
      this.prisma.institution.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true, shortName: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.city.findMany({
        select: { id: true, code: true, name: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.office.findMany({
        select: { id: true, code: true, name: true },
        orderBy: { code: 'asc' },
      }),
    ]);
    return { officers, institutions, cities, offices };
  }

  @Get('template')
  template(@Res() res: Response) {
    const buf = this.svc.templateXlsx();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="dlr-import-template.xlsx"');
    res.send(buf);
  }

  @Get('jobs')
  jobs(@Query('limit') limit?: string, @Query('type') type?: string) {
    return this.svc.listJobs(limit ? Math.min(parseInt(limit), 100) : 50, type);
  }

  @Post('bulk-update')
  @UseInterceptors(fileInterceptor())
  async bulkUpdate(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: any,
    @Body('type') type: string,
    @Body('preview') preview?: string,
  ) {
    if (!file) throw new BadRequestException('Asnjë dokument nuk u ngarkua');
    if (!(BULK_TYPES as readonly string[]).includes(type)) throw new BadRequestException('Lloji i pavlefshëm');
    await scanBuffer(file.buffer, file.originalname);
    return this.svc.bulkUpdate(file.buffer, type as BulkType, req.user.id, nameOf(file), preview === 'true');
  }

  @Get('jobs/:id/rollback-check')
  async rollbackCheck(@Param('id') id: string) {
    try {
      return await this.svc.rollbackCheck(id);
    } catch (e: any) {
      throw new NotFoundException(e.message);
    }
  }

  @Delete('jobs/:id')
  async rollback(@Param('id') id: string, @Request() req: any) {
    let check: any;
    try {
      check = await this.svc.rollbackCheck(id);
    } catch (e: any) {
      throw new NotFoundException(e.message);
    }
    if (!check.canRollback) throw new ForbiddenException(check.reason);
    return this.svc.rollback(id, req.user.id);
  }

  @Get('template-activities')
  templateActivities(@Res() res: Response) {
    const buf = this.svc.templateActivitiesXlsx();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="dlr-template-aktivitetet.xlsx"');
    res.send(buf);
  }

  @Get('template-payments')
  templatePayments(@Res() res: Response) {
    const buf = this.svc.templatePaymentsXlsx();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="dlr-template-pagesat.xlsx"');
    res.send(buf);
  }

  @Post('activities')
  @UseInterceptors(fileInterceptor())
  async importActivities(@UploadedFile() file: Express.Multer.File, @Request() req: any, @Body('preview') preview?: string) {
    if (!file) throw new BadRequestException('Asnjë dokument nuk u ngarkua');
    await scanBuffer(file.buffer, file.originalname);
    return this.svc.importActivities(file.buffer, req.user.id, nameOf(file), preview === 'true');
  }

  @Post('payments-bulk')
  @UseInterceptors(fileInterceptor())
  async importPayments(@UploadedFile() file: Express.Multer.File, @Request() req: any, @Body('preview') preview?: string) {
    if (!file) throw new BadRequestException('Asnjë dokument nuk u ngarkua');
    await scanBuffer(file.buffer, file.originalname);
    return this.svc.importPayments(file.buffer, req.user.id, nameOf(file), preview === 'true');
  }

  @Post('loans')
  @UseInterceptors(fileInterceptor())
  async importLoans(@UploadedFile() file: Express.Multer.File, @Request() req: any, @Body('preview') preview?: string) {
    if (!file) throw new BadRequestException('Asnjë dokument nuk u ngarkua');
    await scanBuffer(file.buffer, file.originalname);
    if (preview === 'true') return this.svc.previewPortfolio(file.buffer);
    // Saving runs in the background and returns a job ID, to avoid proxy timeouts
    const jobId = await this.svc.startImportJob(file.buffer, nameOf(file), req.user.id, req.user.username);
    return { jobId, status: 'PROCESSING' };
  }
}
