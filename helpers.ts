import request from "supertest";

import type { Express } from "express";

export async function registerAndLogin(app: Express): Promise<string> {
  const email = `test-${Date.now()}@example.com`;
  const password = "Password123";

  const res = await request(app).post("/auth/register").send({ email, password });
  return res.body.token as string;
}
