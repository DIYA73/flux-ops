/**
 * Multi-tenancy types for flux-ops
 */

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
  plan: 'free' | 'pro' | 'enterprise';
  settings: TenantSettings;
}

export interface TenantSettings {
  retentionDays: number;
  maxServices: number;
  maxUsers: number;
  alertingEnabled: boolean;
  aiAnalysisEnabled: boolean;
}

export interface User {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  role: Role;
  createdAt: Date;
}

export type Role = 'owner' | 'admin' | 'member' | 'viewer';

export interface JwtPayload {
  sub: string; // user id
  tenantId: string;
  email: string;
  role: Role;
  iat: number;
  exp: number;
}
