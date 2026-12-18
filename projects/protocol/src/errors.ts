import { CHAT_BODY_MAX, DISPLAY_NAME_MAX, PASSWORD_MIN } from './limits';

export type ErrorCode =
  | 'invalid_body'
  | 'invalid_name'
  | 'weak_password'
  | 'email_taken'
  | 'invalid_credentials'
  | 'invalid_reset_token'
  | 'not_signed_in'
  | 'rate_limited'
  | 'bad_origin'
  | 'unsupported_media_type'
  | 'not_found'
  | 'internal'
  | 'version'
  | 'not_member'
  | 'not_host'
  | 'room_full'
  | 'in_progress'
  | 'name_taken'
  | 'host_must_be_registered'
  | 'already_in_room'
  | 'invalid_seat_count'
  | 'invalid_message'
  | 'not_full'
  | 'no_game'
  | 'not_your_turn'
  | 'stale'
  | 'illegal_action'
  | 'solo_exists'
  | 'chat_empty'
  | 'chat_too_long'
  | 'chat_rate_limited'
  | 'chat_unavailable'
  | 'registered_only'
  | 'unknown_mode'
  | 'invalid_content_pack'
  | 'mode_not_available'
  | 'invalid_side'
  | 'sides_unbalanced';

// Every error the server sends: a stable code for code, a message for people.
export interface ErrorBody {
  code: ErrorCode;
  message: string;
}

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  invalid_body: 'Some fields are missing or invalid',
  invalid_name: `Names need 1 to ${DISPLAY_NAME_MAX} characters and cannot start with [Bot]`,
  weak_password: `Passwords need at least ${PASSWORD_MIN} characters`,
  email_taken: 'That email already has an account',
  invalid_credentials: 'Email or password is incorrect',
  invalid_reset_token: 'This reset link is invalid or has expired',
  not_signed_in: 'Please sign in first',
  rate_limited: 'Too many attempts. Wait a few minutes and try again',
  bad_origin: 'Request blocked',
  unsupported_media_type: 'Requests must be sent as JSON',
  not_found: 'Not found',
  internal: 'Something went wrong. Please try again',
  version: 'Please reload to get the latest version',
  not_member: "You're not in this room",
  not_host: 'Only the host can do that',
  room_full: 'This room is full',
  in_progress: 'This room is already playing',
  name_taken: 'That name is already taken in this room. Choose another.',
  host_must_be_registered: 'Only registered players can host a room',
  already_in_room: "You're already in another room. Leave it first",
  invalid_seat_count: "That seat count doesn't fit this room",
  invalid_message: 'That request was not understood',
  not_full: 'Fill every seat to start',
  no_game: 'No game is running in this room',
  not_your_turn: "It's not your turn",
  stale: 'The game moved on. Try again',
  illegal_action: "That move isn't allowed",
  solo_exists: 'You already have a game against bots in progress',
  chat_empty: 'Write a message first',
  chat_too_long: `Messages can have at most ${CHAT_BODY_MAX} characters`,
  chat_rate_limited: 'You are sending messages too fast. Wait a moment',
  chat_unavailable: 'There is no chat in this room',
  registered_only: 'Sign in with an account to see your games',
  unknown_mode: "That game mode isn't available",
  invalid_content_pack: "That content pack doesn't fit this mode",
  mode_not_available: "This game mode isn't available on this server",
  invalid_side: "That side doesn't exist in this mode",
  sides_unbalanced: 'Every side needs its full number of players to start',
};
