import app from "@src/app.js";
import request from "supertest";
import { describe, expect, it } from "vitest";

describe("API integration", () => {
	it("GET /api/v1/health returns structured health status", async () => {
		const res = await request(app).get("/api/v1/health");

		expect([200, 503]).toContain(res.status);
		expect(res.body).toHaveProperty("status");
		expect(res.body).toHaveProperty("timestamp");
	});

	it("POST /api/v1/repos rejects invalid body with 400 validation error", async () => {
		const res = await request(app).post("/api/v1/repos").send({});

		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("VALIDATION_ERROR");
	});

	it("POST /api/v1/ask rejects missing question with 400 validation error", async () => {
		const res = await request(app)
			.post("/api/v1/ask")
			.send({ repoId: "507f1f77bcf86cd799439011" });

		expect(res.status).toBe(400);
		expect(res.body.error.code).toBe("VALIDATION_ERROR");
	});

	it("returns structured 404 for unknown routes", async () => {
		const res = await request(app).get("/api/v1/does-not-exist");

		expect(res.status).toBe(404);
		expect(res.body.error.code).toBe("NOT_FOUND");
	});
});
