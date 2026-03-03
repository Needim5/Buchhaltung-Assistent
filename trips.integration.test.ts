import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";

import { createApp } from "../app.js";
import { store } from "../services/store.js";
import { registerAndLogin } from "./helpers.js";

describe("trip flow", () => {
  beforeEach(() => {
    store.reset();
  });

  it("creates customer and trip in sequence", async () => {
    const app = createApp();
    const token = await registerAndLogin(app);

    const customerRes = await request(app)
      .post("/customers")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "ACME GmbH",
        email: "kontakt@acme.de",
        phone: "+491234",
        address: "Berlin",
        taxId: "DE123456789"
      })
      .expect(201);

    const tripRes = await request(app)
      .post("/trips")
      .set("Authorization", `Bearer ${token}`)
      .send({
        date: "2026-03-01",
        kilometers: 42.5,
        customerId: customerRes.body.id,
        purpose: "Werbefilm Dreh",
        notes: "Anfahrt Studio"
      })
      .expect(201);

    expect(tripRes.body.customerId).toBe(customerRes.body.id);

    const listRes = await request(app)
      .get("/trips?month=2026-03")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(listRes.body.totalKilometers).toBeCloseTo(42.5, 4);
    expect(listRes.body.data).toHaveLength(1);
  });
});
