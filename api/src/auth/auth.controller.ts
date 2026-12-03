import { Controller, Post, Body, UseGuards, Get, Request, Res, HttpCode } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { AuditService } from '../audit/audit.service';
import { Public } from './public.decorator';
import { LoginThrottlerGuard } from './login-throttler.guard';

const COOKIE_NAME = 'dlr_token';

function cookieOpts() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'none' as const,
    maxAge: 8 * 60 * 60 * 1000, // 8 hours
    path: '/',
  };
}

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private mfa: MfaService, private audit: AuditService) {}

  @Public()
  @Post('login')
  @UseGuards(LoginThrottlerGuard, AuthGuard('local'))
  @Throttle({ default: { ttl: 900000, limit: process.env.NODE_ENV === 'production' ? 5 : 50 } })
  async login(@Request() req: any, @Res({ passthrough: true }) res: Response) {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() ?? req.socket?.remoteAddress;
    const result = await this.auth.login(req.user, ip);
    if (result.mfaRequired) {
      return { mfaRequired: true, pendingToken: result.pendingToken };
    }
    res.cookie(COOKIE_NAME, result.accessToken!, cookieOpts());
    return { user: result.user };
  }

  @Public()
  @Post('mfa-verify')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async mfaVerify(
    @Body() body: { pendingToken: string; totpToken: string },
    @Res({ passthrough: true }) res: Response,
    @Request() req: any,
  ) {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() ?? req.socket?.remoteAddress;
    const result = await this.auth.completeMfaLogin(body.pendingToken, body.totpToken, ip);
    res.cookie(COOKIE_NAME, result.accessToken, cookieOpts());
    return { user: result.user };
  }

  // MFA setup endpoints (authenticated)
  @Post('mfa/setup')
  @HttpCode(200)
  async mfaSetup(@Request() req: any) {
    return this.mfa.generateSecret(req.user.id);
  }

  @Post('mfa/enable')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async mfaEnable(@Request() req: any, @Body() body: { token: string }) {
    await this.mfa.enableMfa(req.user.id, body.token);
    return { message: 'MFA u aktivizua me sukses' };
  }

  @Post('mfa/disable')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async mfaDisable(@Request() req: any, @Body() body: { token: string }) {
    await this.mfa.disableMfa(req.user.id, body.token);
    return { message: 'MFA u çaktivizua' };
  }

  @Get('mfa/status')
  async mfaStatus(@Request() req: any) {
    return this.mfa.getMfaStatus(req.user.id);
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Request() req: any, @Res({ passthrough: true }) res: Response) {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() ?? req.socket?.remoteAddress;
    if (req.user?.id) {
      await this.audit.log({ userId: req.user.id, username: req.user.username, action: 'LOGOUT', ipAddress: ip });
    }
    res.clearCookie(COOKIE_NAME, { path: '/' });
    return { message: 'Logged out' };
  }

  @Get('me')
  me(@Request() req: any) {
    return this.auth.me(req.user.id);
  }

  @Post('change-password')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  async changePassword(
    @Request() req: any,
    @Res({ passthrough: true }) res: Response,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    const result = await this.auth.changePassword(req.user.id, body.currentPassword, body.newPassword);
    // Password changed — clear cookie so this session is also invalidated
    res.clearCookie(COOKIE_NAME, { path: '/' });
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async refresh(@Request() req: any, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) {
      res.status(401).json({ message: 'No session' });
      return;
    }
    const result = await this.auth.refreshFromToken(token);
    res.cookie(COOKIE_NAME, result.accessToken, cookieOpts());
    return { ok: true };
  }
}
