import {
  Controller, Get, Post, Delete, Param, Request, BadRequestException, ForbiddenException,
  UseInterceptors, UploadedFile, Body, Res, HttpCode, UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import * as fs from 'fs';
import { DocumentsService } from './documents.service';
import { StorageService } from '../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { RolesGuard, RequireRoles } from '../auth/roles.guard';

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv',
]);

const MAGIC: Array<{ mime: string; bytes: number[] }> = [
  { mime: 'application/pdf',   bytes: [0x25, 0x50, 0x44, 0x46] },
  { mime: 'image/jpeg',        bytes: [0xFF, 0xD8, 0xFF] },
  { mime: 'image/png',         bytes: [0x89, 0x50, 0x4E, 0x47] },
  { mime: 'image/gif',         bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp',        bytes: [0x52, 0x49, 0x46, 0x46] },
  { mime: 'application/msword',bytes: [0xD0, 0xCF, 0x11, 0xE0] },
  { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: [0x50, 0x4B, 0x03, 0x04] },
  { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',       bytes: [0x50, 0x4B, 0x03, 0x04] },
];

function validateMagicBytes(buf: Buffer, declaredMime: string): boolean {
  if (declaredMime === 'text/plain' || declaredMime === 'text/csv') return true;
  const match = MAGIC.find((m) => m.mime === declaredMime);
  if (!match) return false;
  const matches = match.bytes.every((b, i) => buf[i] === b);
  if (declaredMime === 'image/webp' && matches) {
    return buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50;
  }
  return matches;
}

@Controller('documents')
@UseGuards(RolesGuard)
export class DocumentsController {
  constructor(
    private svc: DocumentsService,
    private storage: StorageService,
    private audit: AuditService,
  ) {}

  @Get('case/:caseId')
  findByCaseId(@Param('caseId') caseId: string) {
    return this.svc.findByCaseId(caseId);
  }

  @Post('case/:caseId/upload')
  @RequireRoles('ADMIN', 'MANAGER', 'OFFICER')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (ALLOWED_MIME.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error(`File type not allowed: ${file.mimetype}`), false);
      }
    },
  }))
  async upload(
    @Param('caseId') caseId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('documentType') documentType: string,
    @Body('notes') notes: string,
    @Request() req: any,
  ) {
    if (!validateMagicBytes(file.buffer, file.mimetype)) {
      throw new BadRequestException('Lloji i skedarit nuk përputhet me përmbajtjen e tij');
    }

    const storageKey = await this.storage.upload(file.buffer, file.originalname, file.mimetype, 'case-documents');

    const doc = await this.svc.create({
      caseId,
      uploadedById: req.user.id,
      documentType: documentType || 'OTHER',
      fileName: file.originalname,
      fileSize: file.size,
      mimeType: file.mimetype,
      storagePath: storageKey,
      notes: notes || undefined,
    });
    await this.audit.log({
      userId: req.user.id, username: req.user.username,
      action: 'DOCUMENT_UPLOAD', entity: 'Document', entityId: doc.id,
      details: `${file.originalname} (${documentType}) on case ${caseId}`,
    });
    return doc;
  }

  @Get(':id/download')
  @RequireRoles('ADMIN', 'MANAGER', 'OFFICER', 'VIEWER')
  async download(@Param('id') id: string, @Request() req: any, @Res() res: Response) {
    const { filePath, fileName, mimeType } = await this.svc.getFilePath(id);
    await this.audit.log({
      userId: req.user.id, username: req.user.username,
      action: 'DOCUMENT_DOWNLOAD', entity: 'Document', entityId: id,
    });

    if (filePath.startsWith('local:')) {
      const localPath = this.storage.localPath(filePath)!;
      if (!fs.existsSync(localPath)) {
        throw new BadRequestException('Skedari nuk u gjet. Ju lutemi ngarkoni përsëri dokumentin.');
      }
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
      fs.createReadStream(localPath).pipe(res);
      return;
    }

    const url = await this.storage.getSignedUrl(filePath);
    res.redirect(url);
  }

  @Delete(':id')
  @HttpCode(200)
  @RequireRoles('ADMIN', 'MANAGER', 'OFFICER')
  async delete(@Param('id') id: string, @Request() req: any) {
    await this.audit.log({
      userId: req.user.id, username: req.user.username,
      action: 'DOCUMENT_DELETE', entity: 'Document', entityId: id,
    });
    return this.svc.delete(id, this.storage, req.user.id, req.user.role);
  }
}
