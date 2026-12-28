export function bearerToken(request: Request): string | null {
  return /^Bearer ([^\s]+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1] ?? null;
}
