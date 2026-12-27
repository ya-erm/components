import { createHash } from "node:crypto";
import { z } from "zod";

export const issuer = "https://id.ya-erm.ru";

export function catalogId(subject: string, ownerSubject: string, ownerId: string) {
  z.string().uuid().parse(ownerSubject);
  z.string().uuid().parse(ownerId);
  z.string().min(1).parse(subject);
  if (subject === ownerSubject) return ownerId;
  // Password accounts use UUIDs. Keep new OIDC catalogs in a distinct namespace.
  return "pid-" + createHash("sha256").update(issuer + "\0" + subject).digest("hex");
}
