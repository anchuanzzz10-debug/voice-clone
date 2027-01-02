// Lets Claude (or another MCP client) prepare a script and hand back a link to this app,
// or make a voice file and get a short-lived download link for it (generate_voice).
// It cannot read takes, create cloned voices or see the Gemini and Hugging Face keys.
import crypto from 'node:crypto';
import type express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { encodeDraft, MAX_LINK_SCRIPT } from '../src/lib/draftLink.js';
import { VOICE_OPTIONS } from '../src/data/referenceVoice.js';
import { AUDIO_LINK_MINUTES, createAudioToken } from './_audioToken.js';

const CLONED_VOICE_ID = /^voice_[A-Za-z0-9_-]{1,200}$/;
const MAX_STYLE = 300;

const MIN_KEY_LENGTH = 24;

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest();
}

function appUrl(req: express.Request): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}/` : `${req.protocol}://${req.get('host')}/`;
}

function buildServer(baseUrl: string, mcpKey: string): McpServer {
  const server = new McpServer({ name: 'swara-studio', version: '1.0.0' });

  server.registerTool(
    'list_voices',
    {
      title: 'List voices',
      description: 'List the ready-made Swara Studio voices with their gender and character. Use it to pick a voice for a script.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => ({
      content: [
        {
          type: 'text',
          text:
            VOICE_OPTIONS.map((v) => `${v.id}: ${v.gender}, ${v.trait}`).join('\n') +
            "\n\nThe user's own cloned voices are not listed here. They can be used by name in create_voice_link.",
        },
      ],
    })
  );

  server.registerTool(
    'create_voice_link',
    {
      title: 'Create a Swara Studio link',
      description:
        'Make a link that opens Swara Studio with a script and voice filled in. It does not make audio: the user opens the link, ' +
        'signs in if asked, and presses Convert to Voice. Give the user the link exactly as returned, as a clickable link. ' +
        `Scripts can be Malayalam, English or a mix, up to ${MAX_LINK_SCRIPT} characters; make one link per part for longer ones. ` +
        'Optional cues inside the script: <breath>, <laugh>, <short pause>.',
      inputSchema: {
        script: z.string().trim().min(1).max(MAX_LINK_SCRIPT).describe('The exact words to speak'),
        voice: z
          .string()
          .trim()
          .max(60)
          .optional()
          .describe("A voice from list_voices, or the name of one of the user's cloned voices"),
        pace: z.enum(['Measured', 'Conversational', 'Upbeat']).optional(),
        energy: z.enum(['Calm', 'Engaged', 'High']).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ script, voice, pace, energy }) => {
      const stock = VOICE_OPTIONS.find((v) => v.id.toLowerCase() === voice?.toLowerCase());
      const link = `${baseUrl}#${await encodeDraft({ script, voice: stock?.id ?? voice, pace, energy })}`;
      const note =
        voice && !stock
          ? `\n\n"${voice}" is not a ready-made voice. It works only if it is a cloned voice saved where the link is opened.`
          : '';
      return { content: [{ type: 'text', text: `${link}${note}` }] };
    }
  );

  server.registerTool(
    'generate_voice',
    {
      title: 'Make a voice file',
      description:
        'Make a WAV voice file on the Swara Studio server with the free Gemini voices, and get back a private download link. ' +
        `The link works for ${AUDIO_LINK_MINUTES} minutes. Opening it makes the audio (this can take up to a minute for a long script) ` +
        'and returns audio/wav; an error comes back as JSON with an "error" field. Download it once, for example with ' +
        "curl -fL -o line.wav '<link>', because every download makes the audio again and counts toward the daily limit. " +
        `Scripts can be Malayalam, English or a mix, up to ${MAX_LINK_SCRIPT} characters; make one file per part for longer ones. ` +
        'Optional cues inside the script: <breath>, <laugh>, <short pause>. ' +
        'Use style to direct the acting, for example "an old father, tired and gentle, speaking slowly".',
      inputSchema: {
        script: z.string().trim().min(1).max(MAX_LINK_SCRIPT).describe('The exact words to speak'),
        voice: z
          .string()
          .trim()
          .min(1)
          .max(210)
          .describe('A voice from list_voices, or the id (voice_...) of a cloned voice'),
        pace: z.enum(['Measured', 'Conversational', 'Upbeat']).optional(),
        energy: z.enum(['Calm', 'Engaged', 'High']).optional(),
        style: z
          .string()
          .trim()
          .max(MAX_STYLE)
          .optional()
          .describe('How to act the lines: character, age, feeling, speed. Replaces the default creator style.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ script, voice, pace, energy, style }) => {
      const stock = VOICE_OPTIONS.find((v) => v.id.toLowerCase() === voice.toLowerCase());
      if (!stock && !CLONED_VOICE_ID.test(voice)) {
        return {
          isError: true,
          content: [{ type: 'text', text: `"${voice}" is not a Swara Studio voice. Use a name from list_voices or a cloned voice id (voice_...).` }],
        };
      }
      const token = createAudioToken({ script, voice: stock?.id ?? voice, pace, energy, style: style || undefined }, mcpKey);
      const link = `${baseUrl}api/mcp-audio?t=${token}`;
      return {
        content: [
          {
            type: 'text',
            text: `${link}\n\nVoice: ${stock?.id ?? voice}. Download it within ${AUDIO_LINK_MINUTES} minutes. Keep this link private.`,
          },
        ],
      };
    }
  );
  return server;
}

export async function handleMcp(req: express.Request, res: express.Response): Promise<void> {
  const key = process.env.MCP_KEY || '';
  if (key.length < MIN_KEY_LENGTH) {
    res.status(503).json({ error: `Set MCP_KEY (at least ${MIN_KEY_LENGTH} characters) on the server first.` });
    return;
  }
  const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!crypto.timingSafeEqual(sha256(given), sha256(key))) {
    res.setHeader('WWW-Authenticate', 'Bearer');
    res.status(401).json({ error: 'Wrong or missing key.' });
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Use POST.' });
    return;
  }
  const server = buildServer(appUrl(req), key);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
