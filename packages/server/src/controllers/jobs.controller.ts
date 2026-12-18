import { HTTP_STATUS } from "@constants/http.constants.js";
import { jobRepository, toJobResponse } from "@repositories/job.repository.js";
import { AppError } from "@utils/app-error.js";
import type { Request, Response } from "express";

export async function getJobById(req: Request, res: Response): Promise<void> {
	const id = typeof req.params.id === "string" ? req.params.id : "";
	const job = await jobRepository.findById(id);
	if (!job) {
		throw AppError.notFound(`Job not found: ${id}`);
	}
	res.status(HTTP_STATUS.OK).json(toJobResponse(job));
}
