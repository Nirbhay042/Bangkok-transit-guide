import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../lib/auth-client';
import { adminFetch } from '../lib/admin-fetch';

type AdminAccess = { canAdmin: boolean };

async function fetchAdminAccess(): Promise<AdminAccess> {
  const response = await adminFetch('/api/admin/access');
  if (response.status === 401 || response.status === 403) return { canAdmin: false };
  if (!response.ok) throw new Error('Admin access check failed');
  const result = await response.json() as { canAdmin?: boolean };
  return { canAdmin: result.canAdmin === true };
}

export function useAdminAccess() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const query = useQuery({
    queryKey: ['admin-access', userId],
    queryFn: fetchAdminAccess,
    enabled: Boolean(isLoaded && isSignedIn),
    retry: false,
    staleTime: 60_000,
  });

  return {
    canAdmin: Boolean(isLoaded && isSignedIn && query.data?.canAdmin === true),
    isLoading: !isLoaded || Boolean(isSignedIn && query.isPending),
  };
}
