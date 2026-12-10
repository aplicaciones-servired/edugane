declare module 'express' {
  export interface Request {
    headers: Record<string, string | string[] | undefined>;
    params: Record<string, string>;
    query: Record<string, string | string[] | undefined>;
    body: unknown;
    method: string;
    path: string;
    socket?: { remoteAddress?: string };
    [Symbol.asyncIterator](): AsyncIterableIterator<Buffer | Uint8Array>;
  }

  export interface Response {
    headersSent?: boolean;
    status(code: number): this;
    json(body: unknown): this;
    send(body?: unknown): this;
    sendStatus(code: number): this;
    setHeader(name: string, value: string | string[]): this;
    writeHead(statusCode: number, headers?: Record<string, string | number>): this;
    write(chunk: Uint8Array | Buffer | string): boolean;
    end(chunk?: Uint8Array | Buffer | string): this;
  }

  export type NextFunction = (err?: unknown) => void;

  export type RequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction
  ) => unknown;

  export type ErrorRequestHandler = (
    err: unknown,
    req: Request,
    res: Response,
    next: NextFunction
  ) => unknown;

  export interface Router {
    use(...handlers: Array<string | RequestHandler | ErrorRequestHandler | Router>): this;
    get(path: string, ...handlers: RequestHandler[]): this;
    post(path: string, ...handlers: RequestHandler[]): this;
    put(path: string, ...handlers: RequestHandler[]): this;
    patch(path: string, ...handlers: RequestHandler[]): this;
    delete(path: string, ...handlers: RequestHandler[]): this;
  }

  export interface Express extends Router {
    listen(port: number, callback?: () => void): unknown;
    disable(setting: string): this;
    set(setting: string, val: unknown): this;
  }

  interface ExpressFactory {
    (): Express;
    Router(): Router;
    json(options?: { limit?: string | number }): RequestHandler;
  }

  const express: ExpressFactory;
  export function Router(): Router;
  export default express;
}
