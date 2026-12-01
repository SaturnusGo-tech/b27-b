import { setDefaultResultOrder } from "node:dns";

export function configureNodeDnsResultOrder(): void {
  setDefaultResultOrder("ipv4first");
}
