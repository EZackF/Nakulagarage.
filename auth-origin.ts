export function previewAuthOrigin(value: string | undefined): string {
  const host = value?.trim().toLowerCase();
  const labels = host?.split('.') ?? [];
  if (!host || !host.endsWith('.vercel.app') || labels.length < 3 || labels.some(label =>
    label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  )) {
    throw new Error('Preview Better Auth requires a valid Vercel deployment URL.');
  }
  return `https://${host}`;
}
