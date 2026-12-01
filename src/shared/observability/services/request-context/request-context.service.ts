import { Injectable } from "@nestjs/common";
import { AsyncLocalStorage } from "node:async_hooks";

import type { RequestContext } from "../../types/request-context/request-context.types";

@Injectable()
export class RequestContextService {
  private readonly store = new AsyncLocalStorage<RequestContext>();

  run<T>(context: RequestContext, work: () => T): T {
    return this.store.run(context, work);
  }

  get(): RequestContext | null {
    return this.store.getStore() ?? null;
  }

  extend<T>(patch: Partial<RequestContext>, work: () => T): T {
    const current = this.get();
    return this.run(
      {
        requestId: current?.requestId ?? "background",
        correlationId: current?.correlationId ?? current?.requestId ?? "background",
        ...current,
        ...patch,
      },
      work,
    );
  }
}
