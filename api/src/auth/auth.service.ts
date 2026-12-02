import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as speakeasy from 'speakeasy';
import { UsersService } from '../users/users.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

function validatePasswordStrength(password: string): void {
  if (password.length < 8) throw new BadRequestException('Fjalëkalimi duhet të ketë të paktën 8 karaktere');
  if (!/[A-Z]/.test(password)) throw new BadRequestException('Fjalëkalimi duhet të përmbajë të paktën një shkronjë të madhe');
  if (!/[0-9]/.test(password)) throw new BadRequestException('Fjalëkalimi duhet të përmbajë të paktën një numër');
  if (!/[^A-Za-z0-9]/.test(password)) throw new BadRequestException('Fjalëkalimi duhet të përmbajë të paktën një karakter special');
}

@Injectable()
export class AuthService {
  constructor(
    private users: UsersService,
    private jwt: JwtService,
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async validateUser(username: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true, username: true, passwordHash: true, fullName: true,
        role: true, officeId: true, isActive: true,
        tokenVersion: true, totpEnabled: true, totpSecret: true,
      },
    });

    if (!user) {
      await this.audit.log({ action: 'LOGIN_FAILED', details: `Unknown username: ${username}` });
      throw new UnauthorizedException('Kredencialet janë të pasakta');
    }

    if (!user.isActive) {
      await this.audit.log({ userId: user.id, username: user.username, action: 'LOGIN_BLOCKED', details: 'Account inactive' });
      throw new UnauthorizedException('Llogaria është joaktive');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      await this.audit.log({ userId: user.id, username: user.username, action: 'LOGIN_FAILED', details: 'Wrong password' });
      throw new UnauthorizedException('Kredencialet janë të pasakta');
    }

    return { ...user, totpEnabled: user.totpEnabled ?? false, totpSecret: user.totpSecret ?? null };
  }

  async login(user: { id: string; username: string; role: string; fullName: string; officeId: string | null; tokenVersion: number; totpEnabled?: boolean }, ipAddress?: string) {
    if (user.totpEnabled) {
      // MFA required — issue short-lived pending token; real login happens at /auth/mfa-verify
      const pendingToken = this.jwt.sign(
        { sub: user.id, mfa_pending: true },
        { expiresIn: '5m' },
      );
      return { mfaRequired: true, pendingToken };
    }

    const payload = { sub: user.id, username: user.username, role: user.role, officeId: user.officeId, tv: user.tokenVersion };
    await this.audit.log({ userId: user.id, username: user.username, action: 'LOGIN', ipAddress });
    return {
      mfaRequired: false,
      accessToken: this.jwt.sign(payload),
      user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role, officeId: user.officeId },
    };
  }

  async completeMfaLogin(pendingToken: string, totpToken: string, ipAddress?: string) {
    let payload: any;
    try {
      payload = this.jwt.verify(pendingToken);
    } catch {
      throw new UnauthorizedException('Sesioni MFA ka skaduar ose është i pavlefshëm');
    }
    if (!payload?.sub || !payload?.mfa_pending) {
      throw new UnauthorizedException('Token i pavlefshëm');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, username: true, fullName: true, role: true, officeId: true, tokenVersion: true, totpSecret: true, totpEnabled: true, isActive: true },
    });
    if (!user || !user.isActive || !user.totpEnabled || !user.totpSecret) {
      throw new UnauthorizedException('Llogaria nuk u gjet ose MFA nuk është aktiv');
    }

    const valid = speakeasy.totp.verify({ secret: user.totpSecret, encoding: 'base32', token: totpToken, window: 1 });
    if (!valid) throw new UnauthorizedException('Kodi MFA është i pasaktë');

    const jwtPayload = { sub: user.id, username: user.username, role: user.role, officeId: user.officeId, tv: user.tokenVersion };
    await this.audit.log({ userId: user.id, username: user.username, action: 'LOGIN', ipAddress });
    return {
      accessToken: this.jwt.sign(jwtPayload),
      user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role, officeId: user.officeId },
    };
  }

  async me(userId: string) {
    const user = await this.users.findOne(userId);
    if (!user) throw new Error('Përdoruesi nuk u gjet');
    return { id: user.id, username: user.username, fullName: user.fullName, role: user.role, officeId: user.officeId, office: (user as any).office };
  }

  async refreshFromToken(token: string) {
    let payload: any;
    try {
      payload = this.jwt.verify(token, { ignoreExpiration: true });
    } catch {
      throw new UnauthorizedException('Sesioni është i pavlefshëm');
    }
    if (!payload?.sub) throw new UnauthorizedException('Sesioni është i pavlefshëm');

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, username: true, role: true, officeId: true, isActive: true, tokenVersion: true },
    });
    if (!user || !user.isActive) throw new UnauthorizedException('Llogaria nuk u gjet ose është joaktive');

    // Reject tokens issued before a password change or forced logout
    if (payload.tv !== undefined && payload.tv !== user.tokenVersion) {
      throw new UnauthorizedException('Token has been invalidated');
    }

    const newPayload = { sub: user.id, username: user.username, role: user.role, officeId: user.officeId, tv: user.tokenVersion };
    return { accessToken: this.jwt.sign(newPayload) };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    validatePasswordStrength(newPassword);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Përdoruesi nuk u gjet');
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestException('Fjalëkalimi aktual është i pasaktë');
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      throw new BadRequestException('Fjalëkalimi i ri duhet të jetë i ndryshëm nga ai aktual');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    // Increment tokenVersion — invalidates all existing tokens across all devices
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
    await this.audit.log({ userId, username: user.username, action: 'PASSWORD_CHANGED' });
    return { message: 'Password updated successfully' };
  }
}
