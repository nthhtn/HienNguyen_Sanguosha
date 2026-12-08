import { Type } from '@sinclair/typebox';
import { PASSWORD_MAX } from '../limits';

// Shape checks only: the server compares them with the configured admin.
export const AdminSignInBodySchema = Type.Object({ username: Type.String({ minLength: 1, maxLength: 100 }), password: Type.String({ minLength: 1, maxLength: PASSWORD_MAX }) }, { additionalProperties: false });

const UUID = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
// A user id in a path. Postgres rejects anything that is not a UUID, so the shape is checked first.
export const AdminUserParamsSchema = Type.Object({ id: Type.String({ pattern: UUID }) });
