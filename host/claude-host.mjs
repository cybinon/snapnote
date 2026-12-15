// Chrome native messaging host (registered by install.sh): one shot in, one short note out ({ text } or { error }).
// It runs your own `claude` CLI, so it uses your Claude login (subscription): no API key, nothing stored here.
// Kept fast (about 2.5 s a note): no tools, no settings, hooks, plugins, MCP servers or saved session.
import { spawn } from 'node:child_process';

const CLAUDE = process.env.SNAPNOTE_CLAUDE || 'claude';
const MODEL = process.env.SNAPNOTE_MODEL || 'sonnet';
const PROMPT = `You turn a screenshot from a product feedback meeting into a short note for the developer.
The pen marks, boxes, arrows and text drawn on the picture, and the speaker's note, are the feedback.
Write one short sentence, at most 20 words, saying what should change. Name the exact button, field or section.
Describe only what you can see; do not guess.
Write in the language of the speaker's note; in Mongolian if there is no note. Plain text, no preamble, no markdown.`;

function reply(msg) {
  const body = Buffer.from(JSON.stringify(msg));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(body.length);
  process.stdout.write(Buffer.concat([len, body]), () => process.exit(0));
}

// Chrome's framing: a 4-byte little-endian length, then that much JSON.
let buf = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  if (buf.length < 4 || buf.length < 4 + buf.readUInt32LE(0)) return;
  process.stdin.pause();
  ask(JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0))));
});

function ask({ img, note, title, url }) {
  const [, type, data] = img.match(/^data:(image\/\w+);base64,(.*)$/);
  const message = {
    type: 'user',
    message: {
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: type, data } },
        { type: 'text', text: `Page: ${title} (${url})\nSpeaker's note: ${note || '(none)'}` },
      ],
    },
  };
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', MODEL,
    '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands',
    '--system-prompt', PROMPT];
  const p = spawn(CLAUDE, args);
  const timer = setTimeout(() => p.kill(), 90_000);
  let out = '', err = '';
  p.stdout.on('data', (c) => (out += c));
  p.stderr.on('data', (c) => (err += c));
  p.on('error', (e) => reply({ error: e.message }));
  p.on('close', () => {
    clearTimeout(timer);
    const result = out.split('\n').map((l) => { try { return JSON.parse(l); } catch {} }).find((m) => m?.type === 'result');
    if (result && !result.is_error) reply({ text: result.result.trim() });
    else reply({ error: result?.result || err.trim().slice(-300) || 'claude stopped without an answer' });
  });
  p.stdin.end(JSON.stringify(message) + '\n');
}
