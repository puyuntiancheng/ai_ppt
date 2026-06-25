export type OwnedResource = {
  userId?: string | null;
  project?: {
    userId?: string | null;
  } | null;
};

export function assertOwnedByUser(resource: OwnedResource | null, userId: string) {
  if (!resource) {
    throw new Error('NOT_FOUND');
  }

  const ownerId = resource.userId ?? resource.project?.userId;

  if (ownerId !== userId) {
    throw new Error('FORBIDDEN');
  }
}
