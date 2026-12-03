import { Injectable, ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Keys rate-limiting by username instead of IP so employees on the same
 * office network (same public IP) each get their own attempt bucket.
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected async generateKey(
    context: ExecutionContext,
    suffix: string,
    throttlerName: string,
  ): Promise<string> {
    const req = context.switchToHttp().getRequest();
    const username = (req.body?.username ?? '').toLowerCase().trim();
    return `login:${username}:${throttlerName}:${suffix}`;
  }
}
