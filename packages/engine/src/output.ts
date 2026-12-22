import type { Link, OutputField, Step } from './graph.ts';
// Plain text remains the wire format for nodes without a custom schema.
export function validOutput(text: string, fields?: OutputField[]) {
  if (!fields?.length) return !!text.trim();
  try {
    const data = JSON.parse(text);
    if (
      !data ||
      typeof data.result !== 'string' ||
      !data.result.trim() ||
      Object.keys(data).length !== fields.length + 1
    )
      return false;
    return fields.every(({ name, type }) => {
      if (!Object.hasOwn(data, name)) return false;
      const value = data[name];
      switch (type) {
        case 'text':
          return typeof value === 'string' && !!value.trim();
        case 'list':
          return Array.isArray(value) && value.every((x) => typeof x === 'string');
        case 'number':
          return Number.isFinite(value);
        case 'boolean':
          return typeof value === 'boolean';
      }
    });
  } catch {
    return false;
  }
}
export function projectOutput(text: string, step: Step, link: Link): string {
  if (!step.outputs?.length) return text;
  const data = JSON.parse(text);
  const fields = link.fields ?? ['result'];
  if (fields.length === 1 && fields[0] === 'result') return data.result;
  return JSON.stringify(Object.fromEntries(fields.map((k) => [k, data[k]])), null, 2);
}
