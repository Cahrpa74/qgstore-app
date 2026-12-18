import { createContext, useContext, useCallback, useEffect, useState } from 'react';

export type TeamRole = 'super_admin' | 'member';

export interface TeamPermissions {
  canViewOffice: boolean;
  canViewRadar: boolean;
  canViewOperations: boolean;
  canViewPricing: boolean;
  canViewAgents: boolean;
  canCommandAgents: boolean;
  canChatAgents: boolean;
  canManageShows: boolean;
  canManagePricing: boolean;
  canManageLeads: boolean;
}

export const EMPTY_TEAM_PERMISSIONS: TeamPermissions = {
  canViewOffice: false,
  canViewRadar: false,
  canViewOperations: false,
  canViewPricing: false,
  canViewAgents: false,
  canCommandAgents: false,
  canChatAgents: false,
  canManageShows: false,
  canManagePricing: false,
  canManageLeads: false,
};

export const SUPER_ADMIN_PERMISSIONS: TeamPermissions = {
  canViewOffice: true,
  canViewRadar: true,
  canViewOperations: true,
  canViewPricing: true,
  canViewAgents: true,
  canCommandAgents: true,
  canChatAgents: true,
  canManageShows: true,
  canManagePricing: true,
  canManageLeads: true,
};

export const DEFAULT_MEMBER_PERMISSIONS: TeamPermissions = {
  canViewOffice: true,
  canViewRadar: true,
  canViewOperations: true,
  canViewPricing: true,
  canViewAgents: true,
  canCommandAgents: false,
  canChatAgents: false,
  canManageShows: false,
  canManagePricing: false,
  canManageLeads: false,
};

export interface TeamUser {
  id: string;
  email: string;
  name: string;
  role: TeamRole;
  permissions: TeamPermissions;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TeamUserPublic extends Omit<TeamUser, 'password_hash'> {}

