import { Type } from '@sinclair/typebox';
import { PASSWORD_MAX } from '../limits';

// Shape checks only: the server compares them with the configured admin.
export const AdminSignInBodySchema = Type.Object({ username: Type.String({ minLength: 1, maxLength: 100 }), password: Type.String({ minLength: 1, maxLength: PASSWORD_MAX }) }, { additionalProperties: false });
