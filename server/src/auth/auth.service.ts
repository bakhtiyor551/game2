import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

export type AuthUser = {
  id: number;
  email: string;
  displayName: string;
};

/**
 * In-memory auth for Stage 7. Swap for JWT + MySQL later.
 */
@Injectable()
export class AuthService {
  private users = new Map<string, AuthUser & { password: string }>();
  private tokens = new Map<string, AuthUser>();
  private seq = 1;

  register(email: string, password: string, displayName: string): {
    user: AuthUser;
    token: string;
  } {
    if (this.users.has(email)) {
      throw new Error('Email already registered');
    }
    const user: AuthUser & { password: string } = {
      id: this.seq++,
      email,
      password,
      displayName: sanitizeName(displayName) || `Player${this.seq}`,
    };
    this.users.set(email, user);
    const publicUser = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
    };
    return { user: publicUser, token: this.issueToken(publicUser) };
  }

  login(email: string, password: string): {
    user: AuthUser;
    token: string;
  } | null {
    const user = this.users.get(email);
    if (!user || user.password !== password) return null;
    const publicUser = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
    };
    return { user: publicUser, token: this.issueToken(publicUser) };
  }

  /** Quick join without email — for browser playtests. */
  guest(displayName?: string): { user: AuthUser; token: string } {
    const id = this.seq++;
    const user: AuthUser = {
      id,
      email: `guest${id}@local`,
      displayName: sanitizeName(displayName) || `Guest${id}`,
    };
    return { user, token: this.issueToken(user) };
  }

  validateToken(token: string | undefined | null): AuthUser | null {
    if (!token) return null;
    return this.tokens.get(token) ?? null;
  }

  private issueToken(user: AuthUser): string {
    const token = `dev-${user.id}-${randomBytes(8).toString('hex')}`;
    this.tokens.set(token, user);
    return token;
  }
}

function sanitizeName(name: string | undefined): string {
  return (name ?? '').trim().slice(0, 20).replace(/[<>]/g, '');
}
