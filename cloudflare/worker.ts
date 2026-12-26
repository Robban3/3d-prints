import { DurableObject } from 'cloudflare:workers';
import { storefrontSeo } from './seo';

interface Env {
  ASSETS: Fetcher;
  SHOP: DurableObjectNamespace<Shop>;
  [name: string]: unknown;
}

const forwardedVariables = [
  'PUBLIC_URL', 'ADMIN_EMAIL', 'ADMIN_TOKEN', 'ORDER_ACCESS_SECRET', 'STATE_BUCKET', 'STATE_PREFIX',
  'S3_BUCKET', 'S3_ENDPOINT', 'S3_PREFIX', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY',
  'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM',
  'KLARNA_USERNAME', 'KLARNA_PASSWORD', 'KLARNA_ENV', 'KLARNA_NOTIFICATION_SECRET',
];

export class Shop extends DurableObject<Env> {
  private starting: Promise<void> | undefined;
  private initialized = false;
  private initializedImage: string | undefined;

  private async ready(targetImage: string): Promise<void> {
    const container = this.ctx.container!;
    const variables: Record<string, string> = { S3_REGION: 'auto', TRUST_PROXY_HOPS: '1' };
    for (const name of forwardedVariables) {
      if (typeof this.env[name] === 'string') variables[name] = this.env[name] as string;
    }
    for (const name of ['PUBLIC_URL', 'ADMIN_TOKEN', 'STATE_BUCKET', 'S3_BUCKET', 'S3_ENDPOINT', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']) {
      if (!variables[name]) throw new Error(`Configure Cloudflare variable or secret ${name}`);
    }
    variables.PUBLIC_BASE_URL = variables.PUBLIC_URL!;
    // Durable Object-managed containers keep their startup image across deploys.
    // Compare both image and runtime settings before reusing an existing instance.
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(variables)));
    const configuration = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const current = container.running ? await container.inspect() : null;
    if (current && (current.image !== targetImage || current.labels.configuration !== configuration)) {
      await container.destroy();
    }
    if (!container.running) {
      container.start({ image: targetImage, instance: 'lite', enableInternet: true, env: variables, labels: { configuration } });
    }
    await container.setInactivityTimeout(15 * 60 * 1000);
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        const response = await container.getTcpPort(4000).fetch('http://container/api/health', { signal: AbortSignal.timeout(1000) });
        await response.body?.cancel();
        if (response.ok) return;
      } catch { /* Wait for Node startup. */ }
      await scheduler.wait(200);
    }
    throw new Error('Shop container did not become ready');
  }

  async fetch(request: Request): Promise<Response> {
    // A named image update does not automatically replace running Containers.
    // Reconcile on image-map changes as well as startup, including when a
    // previously initialized Durable Object survives a deployment.
    const targetImage = this.ctx.container!.images.shop;
    if (!this.initialized || this.initializedImage !== targetImage || !this.ctx.container!.running) {
      this.starting ??= this.ready(targetImage).then(() => {
        this.initialized = true;
        this.initializedImage = targetImage;
      })
        .finally(() => { this.starting = undefined; });
      await this.starting;
    }
    const url = new URL(request.url);
    const originalHost = url.host;
    url.protocol = 'http:';
    url.host = 'container';
    const forwarded = new Request(url, request);
    forwarded.headers.delete('host');
    forwarded.headers.set('x-forwarded-proto', 'https');
    forwarded.headers.set('x-forwarded-host', originalHost);
    forwarded.headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') ?? 'unknown');
    try {
      const response = await this.ctx.container!.getTcpPort(4000).fetch(forwarded);
      if (response.status >= 500) this.initialized = false;
      return response;
    } catch (error) {
      this.initialized = false;
      // Do not retry mutations: the upstream may have already accepted them.
      throw error;
    }
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
      return storefrontSeo(request, env.ASSETS, catalogRequest =>
        env.SHOP.getByName('formlabb-shop').fetch(catalogRequest));
    }
    const cacheable = request.method === 'GET' && !url.search &&
      (/^\/api\/uploads\/[a-f0-9]{32}\/image\/(128|320|640|960|1536)$/.test(url.pathname)
        || /^\/images\/responsive\/[a-f0-9]+-\d+\.webp$/.test(url.pathname));
    if (cacheable) {
      const key = new Request(url.toString());
      const cached = await caches.default.match(key);
      if (cached) return cached;
      const response = await env.SHOP.getByName('formlabb-shop').fetch(request);
      if (response.ok && response.headers.get('Content-Type')?.startsWith('image/') && !response.headers.has('Set-Cookie')) {
        ctx.waitUntil(caches.default.put(key, response.clone()));
      }
      return response;
    }
    // A single named instance preserves the server's order and stock queues.
    // Do not load-balance file-based state across multiple containers.
    return env.SHOP.getByName('formlabb-shop').fetch(request);
  },
};
