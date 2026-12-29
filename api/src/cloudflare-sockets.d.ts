/** Part of Cloudflare's runtime. Only the Worker can import it. */
declare module 'cloudflare:sockets' {
  export function connect(
    address: { hostname: string; port: number },
    options: { secureTransport: 'on'; allowHalfOpen: boolean },
  ): import('./foods/socket-request').Socket;
}
