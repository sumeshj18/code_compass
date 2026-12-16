import { z } from "zod";
import { HEALTH_STATUS } from "../constants/health.constants.js";

export const serviceHealthStatusSchema = z.enum([
	HEALTH_STATUS.SERVICE.OK,
	HEALTH_STATUS.SERVICE.DEGRADED,
]);
export type ServiceHealthStatus = z.infer<typeof serviceHealthStatusSchema>;

export const databaseHealthStatusSchema = z.enum([
	HEALTH_STATUS.DATABASE.CONNECTED,
	HEALTH_STATUS.DATABASE.DISCONNECTED,
]);
export type DatabaseHealthStatus = z.infer<typeof databaseHealthStatusSchema>;

export const healthResponseSchema = z.object({
	status: serviceHealthStatusSchema,
	database: databaseHealthStatusSchema,
	timestamp: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const validationIssueSchema = z.object({
	path: z.string(),
	message: z.string(),
	code: z.string(),
});
export type ValidationIssue = z.infer<typeof validationIssueSchema>;

export const apiErrorPayloadSchema = z.object({
	code: z.string(),
	message: z.string(),
	requestId: z.string().optional(),
	details: z.unknown().optional(),
});
export type ApiErrorPayload = z.infer<typeof apiErrorPayloadSchema>;

export const apiErrorResponseSchema = z.object({
	error: apiErrorPayloadSchema,
});
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
