import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '@flux-ops/shared';

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  async validateToken(token: string): Promise<JwtPayload | null> {
    try {
      return await this.jwtService.verifyAsync(token) as JwtPayload;
    } catch {
      return null;
    }
  }

  async generateToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): Promise<string> {
    return this.jwtService.sign(payload);
  }

  // Dev mode: generate a token for testing
  async generateDevToken(): Promise<string> {
    return this.generateToken({
      sub: 'dev-user',
      tenantId: 'dev-tenant',
      email: 'dev@example.com',
      role: 'admin',
    });
  }
}
