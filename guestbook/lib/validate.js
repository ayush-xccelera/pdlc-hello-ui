// Pure input checks for the guestbook API. No database, no I/O: tested with `node --test`.

export const NAME_MAX = 60;
export const MESSAGE_MAX = 500;
export const LIMIT_DEFAULT = 50;
export const LIMIT_MAX = 100;

// Length in Unicode code points, the same unit Postgres char_length() uses.
function length(text) {
  return [...text].length;
}

function checkText(value, field, max) {
  if (value === undefined || value === null) return { error: `${field} is required` };
  if (typeof value !== 'string') return { error: `${field} must be text` };
  if (value.includes('\u0000')) return { error: `${field} contains an invalid character` };
  const trimmed = value.trim();
  if (trimmed.length === 0) return { error: `${field} is required` };
  if (length(trimmed) > max) return { error: `${field} must be at most ${max} characters` };
  return { value: trimmed };
}

// Turns a request body (object, JSON string or missing) into a plain object, or null.
export function parseBody(body) {
  if (body === undefined || body === null || body === '') return null;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  if (typeof body !== 'object' || Array.isArray(body)) return null;
  return body;
}

// Validates a new message. Returns { value: { name, message } }, { error }, or { spam: true }.
export function validateMessage(body) {
  const data = parseBody(body);
  if (!data) return { error: 'Send a JSON object with name and message' };

  // Honeypot: the page keeps this field empty and hidden; simple bots fill it in.
  if (data.website !== undefined && data.website !== '') return { spam: true };

  const name = checkText(data.name, 'name', NAME_MAX);
  if (name.error) return name;
  const message = checkText(data.message, 'message', MESSAGE_MAX);
  if (message.error) return message;
  return { value: { name: name.value, message: message.value } };
}

// Validates the optional ?limit= query value. Returns { value } or { error }.
export function parseLimit(raw) {
  if (raw === undefined || raw === null || raw === '') return { value: LIMIT_DEFAULT };
  if (Array.isArray(raw) || !/^\d{1,3}$/.test(String(raw))) {
    return { error: `limit must be a whole number from 1 to ${LIMIT_MAX}` };
  }
  const value = Number(raw);
  if (value < 1 || value > LIMIT_MAX) {
    return { error: `limit must be a whole number from 1 to ${LIMIT_MAX}` };
  }
  return { value };
}
