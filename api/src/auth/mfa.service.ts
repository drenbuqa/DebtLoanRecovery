import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class MfaService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async generateSecret(userId: string): Promise<{ otpauthUrl: string; qrCode: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { username: true } });
    if (!user) throw new UnauthorizedException();

    const secret = speakeasy.generateSecret({
      name: `DLR (${user.username})`,
      issuer: 'DLR Collection',
      length: 32,
    });

    // Store secret temporarily (not enabled yet — user must verify first)
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpSecret: secret.base32, totpEnabled: false },
    });

    const qrCode = await QRCode.toDataURL(secret.otpauth_url!);
    return { otpauthUrl: secret.otpauth_url!, qrCode };
  }

  async enableMfa(userId: string, token: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { totpSecret: true, totpEnabled: true, username: true },
    });
    if (!user || !user.totpSecret) throw new BadRequestException('MFA setup nuk është iniciuar');

    const valid = speakeasy.totp.verify({
      secret: user.totpSecret,
      encoding: 'base32',
      token,
      window: 1,
    });
    if (!valid) throw new BadRequestException('Kodi MFA është i pasaktë');

    await this.prisma.user.update({ where: { id: userId }, data: { totpEnabled: true } });
    await this.audit.log({ userId, username: user.username, action: 'MFA_ENABLED' });
  }

  async disableMfa(userId: string, token: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { totpSecret: true, totpEnabled: true, username: true },
    });
    if (!user || !user.totpEnabled || !user.totpSecret) {
      throw new BadRequestException('MFA nuk është aktivizuar');
    }

    const valid = speakeasy.totp.verify({
      secret: user.totpSecret,
      encoding: 'base32',
      token,
      window: 1,
    });
    if (!valid) throw new BadRequestException('Kodi MFA është i pasaktë');

    await this.prisma.user.update({ where: { id: userId }, data: { totpEnabled: false, totpSecret: null } });
    await this.audit.log({ userId, username: user.username, action: 'MFA_DISABLED' });
  }

  async getMfaStatus(userId: string): Promise<{ totpEnabled: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { totpEnabled: true } });
    return { totpEnabled: user?.totpEnabled ?? false };
  }

  verifyToken(secret: string, token: string): boolean {
    return speakeasy.totp.verify({ secret, encoding: 'base32', token, window: 1 });
  }
}
