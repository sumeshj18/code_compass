export interface UserPayload {
	email: string;
	age: number;
}

/**
 * Validate an incoming user creation request payload.
 */
export function validateUserPayload(payload: UserPayload): string[] {
	const errors: string[] = [];
	if (!payload.email.includes("@")) {
		errors.push("email must contain @");
	}
	if (!Number.isInteger(payload.age) || payload.age < 18) {
		errors.push("age must be an integer >= 18");
	}
	return errors;
}
